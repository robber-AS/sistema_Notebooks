const express = require('express');
const pool = require('../config/db');
const { INDISPONIVEIS } = require('./items');

const router = express.Router();

const CONDICOES_VALIDAS = ['Bom', 'Regular', 'Danificado', 'Manutenção Necessária'];

// Coluna "status" computada via CASE (MySQL não permite CURRENT_DATE em coluna gerada)
const STATUS_CASE = `CASE
        WHEN e.data_devolucao IS NOT NULL THEN 'Devolvido'
        WHEN e.data_prevista_devolucao < CURRENT_DATE THEN 'Atrasado'
        ELSE 'Pendente'
    END`;

// GET /api/loans
// GET /api/loans?status=pendente|atrasado|devolvido
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;

    let where = '';
    const params = [];

    const statusMap = {
      pendente: 'Pendente',
      atrasado: 'Atrasado',
      devolvido: 'Devolvido',
    };

    if (status && statusMap[status]) {
      where = `WHERE ${STATUS_CASE} = ?`;
      params.push(statusMap[status]);
    }

    const [rows] = await pool.query(
      `SELECT
          e.*,
          ${STATUS_CASE} AS status,
          CONCAT(n.marca, ' ', n.modelo) AS notebook_nome,
          n.patrimonio,
          p.nome AS professor_nome,
          p.matricula AS professor_matricula
       FROM emprestimos e
       INNER JOIN notebooks n ON n.id = e.notebook_id
       INNER JOIN professores p ON p.id = e.professor_id
       ${where}
       ORDER BY e.id DESC`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Erro ao listar empréstimos:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/loans  { notebook_id, professor_id, data_saida, data_prevista_devolucao }
router.post('/', async (req, res) => {
  const { notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes, itens } = req.body || {};

  if (!notebook_id || !professor_id || !data_saida || !data_prevista_devolucao) {
    return res.status(400).json({ success: false, message: 'Notebook, professor, data de saída e data prevista são obrigatórios.' });
  }

  if (data_prevista_devolucao < data_saida) {
    return res.status(400).json({ success: false, message: 'A data prevista não pode ser anterior à data de saída.' });
  }

  try {
    // Notebook existe e está disponível?
    const [notebooks] = await pool.query('SELECT id, estado FROM notebooks WHERE id = ?', [notebook_id]);
    if (notebooks.length === 0) {
      return res.status(404).json({ success: false, message: 'Notebook não encontrado.' });
    }

    const notebook = notebooks[0];
    if (['Em Manutenção', 'Baixado', 'Ruim'].includes(notebook.estado)) {
      return res.status(400).json({ success: false, message: 'Notebook não está disponível para empréstimo.' });
    }

    // Notebook já emprestado?
    const [emprestados] = await pool.query(
      'SELECT id FROM emprestimos WHERE notebook_id = ? AND data_devolucao IS NULL',
      [notebook_id]
    );
    if (emprestados.length > 0) {
      return res.status(400).json({ success: false, message: 'Notebook já está emprestado.' });
    }

    // Professor existe?
    const [professores] = await pool.query('SELECT id FROM professores WHERE id = ?', [professor_id]);
    if (professores.length === 0) {
      return res.status(404).json({ success: false, message: 'Professor não encontrado.' });
    }

    // Itens adicionais (ex.: controle remoto) emprestados junto com o notebook
    const itemIds = [...new Set((Array.isArray(itens) ? itens : []).map((v) => parseInt(v)).filter(Boolean))];
    for (const itemId of itemIds) {
      const [rows] = await pool.query('SELECT id, nome, estado, ativo FROM itens WHERE id = ?', [itemId]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: `Item #${itemId} não encontrado.` });
      }
      if (!rows[0].ativo || INDISPONIVEIS.includes(rows[0].estado)) {
        return res.status(400).json({ success: false, message: `Item "${rows[0].nome}" não está disponível para empréstimo.` });
      }
      const [abertos] = await pool.query('SELECT id FROM emprestimos_itens WHERE item_id = ? AND data_devolucao IS NULL', [itemId]);
      if (abertos.length > 0) {
        return res.status(400).json({ success: false, message: `Item "${rows[0].nome}" já está emprestado.` });
      }
    }

    // Transação: notebook + todos os itens, ou nada
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [result] = await connection.query(
        `INSERT INTO emprestimos
           (notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes)
         VALUES (?, ?, ?, ?, ?)`,
        [notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes || null]
      );

      for (const itemId of itemIds) {
        await connection.query(
          `INSERT INTO emprestimos_itens
             (item_id, professor_id, data_saida, data_prevista_devolucao, observacoes)
           VALUES (?, ?, ?, ?, ?)`,
          [itemId, professor_id, data_saida, data_prevista_devolucao, `Emprestado junto com o empréstimo de notebook #${result.insertId}`]
        );
      }

      await connection.commit();
      res.status(201).json({
        success: true,
        message: 'Empréstimo registrado com sucesso',
        data: { id: result.insertId, itens: itemIds.length },
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Erro ao criar empréstimo:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/loans/:id/return
// Body: { data_devolucao, condicao, observacoes }
router.post('/:id/return', async (req, res) => {
  const { id } = req.params;
  const { data_devolucao, condicao, observacoes, itens } = req.body || {};
  const itensDevolvidos = Array.isArray(itens) ? itens : [];

  if (!data_devolucao || !condicao) {
    return res.status(400).json({ success: false, message: 'Data de devolução e condição são obrigatórias.' });
  }

  if (!CONDICOES_VALIDAS.includes(condicao)) {
    return res.status(400).json({ success: false, message: 'Condição inválida.' });
  }

  try {
    // Busca o empréstimo
    const [emprestimos] = await pool.query(
      'SELECT e.*, n.id AS nb_id FROM emprestimos e INNER JOIN notebooks n ON n.id = e.notebook_id WHERE e.id = ?',
      [id]
    );

    if (emprestimos.length === 0) {
      return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    }

    const emprestimo = emprestimos[0];

    if (emprestimo.data_devolucao) {
      return res.status(400).json({ success: false, message: 'Este empréstimo já foi devolvido.' });
    }

    // Transaction: atualiza empréstimo + grava devolução + atualiza estado do notebook
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        `UPDATE emprestimos
         SET data_devolucao = ?, condicao_devolucao = ?, observacoes = ?
         WHERE id = ?`,
        [data_devolucao, condicao, observacoes || null, id]
      );

      await connection.query(
        `INSERT INTO devolucoes
           (emprestimo_id, notebook_id, professor_id, data_devolucao, condicao, observacoes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, emprestimo.notebook_id, emprestimo.professor_id, data_devolucao, condicao, observacoes || null]
      );

      // Atualiza estado do notebook conforme a condição
      if (condicao === 'Danificado') {
        await connection.query('UPDATE notebooks SET estado = ? WHERE id = ?', ['Ruim', emprestimo.notebook_id]);
      } else if (condicao === 'Manutenção Necessária') {
        await connection.query('UPDATE notebooks SET estado = ? WHERE id = ?', ['Em Manutenção', emprestimo.notebook_id]);
      }

      // Itens do mesmo professor devolvidos junto: [{ id, condicao }]
      for (const it of itensDevolvidos) {
        const itemLoanId = parseInt(it && it.id);
        const condItem = (it && it.condicao) || condicao;
        if (!CONDICOES_VALIDAS.includes(condItem)) {
          throw Object.assign(new Error('Condição inválida para um dos itens.'), { status: 400 });
        }
        const [rows] = await connection.query(
          'SELECT id, item_id, professor_id, data_saida, data_devolucao FROM emprestimos_itens WHERE id = ?',
          [itemLoanId]
        );
        const row = rows[0];
        if (!row || row.data_devolucao || row.professor_id !== emprestimo.professor_id) {
          throw Object.assign(new Error('Item inválido: já devolvido ou de outro professor.'), { status: 400 });
        }
        if (data_devolucao < row.data_saida) {
          throw Object.assign(new Error('A devolução de um item não pode ser anterior à data de saída.'), { status: 400 });
        }
        await connection.query(
          'UPDATE emprestimos_itens SET data_devolucao = ?, condicao_devolucao = ? WHERE id = ?',
          [data_devolucao, condItem, itemLoanId]
        );
        if (condItem === 'Danificado') {
          await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Ruim', row.item_id]);
        } else if (condItem === 'Manutenção Necessária') {
          await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Em Manutenção', row.item_id]);
        }
      }

      await connection.commit();
      res.json({ success: true, message: 'Devolução registrada com sucesso', data: { itens: itensDevolvidos.length } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('Erro ao registrar devolução:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// DELETE /api/loans/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [existente] = await pool.query('SELECT id FROM emprestimos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    }

    // Devoluções vinculadas são removidas via CASCADE
    await pool.query('DELETE FROM emprestimos WHERE id = ?', [id]);

    res.json({ success: true, message: 'Empréstimo excluído com sucesso' });
  } catch (error) {
    console.error('Erro ao excluir empréstimo:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

module.exports = router;