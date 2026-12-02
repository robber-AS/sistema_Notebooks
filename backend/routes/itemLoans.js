const express = require('express');
const pool = require('../config/db');
const { INDISPONIVEIS } = require('./items');

const router = express.Router();

const STATUS_CASE = `CASE
    WHEN e.data_devolucao IS NOT NULL THEN 'Devolvido'
    WHEN e.data_prevista_devolucao < CURRENT_DATE THEN 'Atrasado'
    ELSE 'Pendente'
  END`;

// GET /api/item-loans
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT e.*, ${STATUS_CASE} AS status,
              i.nome AS item_nome, i.patrimonio AS item_patrimonio,
              p.nome AS professor_nome
       FROM emprestimos_itens e
       INNER JOIN itens i ON i.id = e.item_id
       INNER JOIN professores p ON p.id = e.professor_id
       ORDER BY e.id DESC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Erro ao listar empréstimos de itens:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/item-loans  { item_id, professor_id, data_saida, data_prevista_devolucao, observacoes }
router.post('/', async (req, res) => {
  const { item_id, professor_id, data_saida, data_prevista_devolucao, observacoes } = req.body || {};

  if (!item_id || !professor_id || !data_saida || !data_prevista_devolucao) {
    return res.status(400).json({ success: false, message: 'Item, professor, data de saída e data prevista são obrigatórios.' });
  }
  if (data_prevista_devolucao < data_saida) {
    return res.status(400).json({ success: false, message: 'A data prevista não pode ser anterior à data de saída.' });
  }

  try {
    const [itens] = await pool.query('SELECT id, estado, ativo FROM itens WHERE id = ?', [item_id]);
    if (itens.length === 0) return res.status(404).json({ success: false, message: 'Item não encontrado.' });
    if (!itens[0].ativo || INDISPONIVEIS.includes(itens[0].estado)) {
      return res.status(400).json({ success: false, message: 'Item não está disponível para empréstimo.' });
    }

    const [abertos] = await pool.query('SELECT id FROM emprestimos_itens WHERE item_id = ? AND data_devolucao IS NULL', [item_id]);
    if (abertos.length > 0) {
      return res.status(400).json({ success: false, message: 'Item já está emprestado.' });
    }

    const [prof] = await pool.query('SELECT id FROM professores WHERE id = ?', [professor_id]);
    if (prof.length === 0) return res.status(404).json({ success: false, message: 'Professor não encontrado.' });

    const [result] = await pool.query(
      `INSERT INTO emprestimos_itens (item_id, professor_id, data_saida, data_prevista_devolucao, observacoes)
       VALUES (?, ?, ?, ?, ?)`,
      [item_id, professor_id, data_saida, data_prevista_devolucao, observacoes || null]
    );
    res.status(201).json({ success: true, message: 'Empréstimo registrado com sucesso', data: { id: result.insertId } });
  } catch (error) {
    console.error('Erro ao criar empréstimo de item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/item-loans/:id/return  { data_devolucao, condicao, observacoes }
const CONDICOES = ['Bom', 'Regular', 'Danificado', 'Manutenção Necessária'];

router.post('/:id/return', async (req, res) => {
  const { id } = req.params;
  const { data_devolucao, condicao, observacoes } = req.body || {};

  if (!data_devolucao || !condicao) {
    return res.status(400).json({ success: false, message: 'Data de devolução e condição são obrigatórias.' });
  }
  if (!CONDICOES.includes(condicao)) {
    return res.status(400).json({ success: false, message: 'Condição inválida.' });
  }

  try {
    const [rows] = await pool.query('SELECT id, item_id, data_saida, data_devolucao FROM emprestimos_itens WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    if (rows[0].data_devolucao) return res.status(400).json({ success: false, message: 'Este empréstimo já foi devolvido.' });
    if (data_devolucao < rows[0].data_saida) {
      return res.status(400).json({ success: false, message: 'A devolução não pode ser anterior à data de saída.' });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        'UPDATE emprestimos_itens SET data_devolucao = ?, condicao_devolucao = ?, observacoes = COALESCE(?, observacoes) WHERE id = ?',
        [data_devolucao, condicao, observacoes || null, id]
      );

      // Mesmo comportamento dos notebooks: o estado do item acompanha a condição
      if (condicao === 'Danificado') {
        await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Ruim', rows[0].item_id]);
      } else if (condicao === 'Manutenção Necessária') {
        await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Em Manutenção', rows[0].item_id]);
      }

      await connection.commit();
      res.json({ success: true, message: 'Devolução registrada com sucesso' });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Erro ao devolver item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// DELETE /api/item-loans/:id
router.delete('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id FROM emprestimos_itens WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    await pool.query('DELETE FROM emprestimos_itens WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Empréstimo excluído com sucesso' });
  } catch (error) {
    console.error('Erro ao excluir empréstimo de item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

module.exports = router;
