const express = require('express');
const pool = require('../config/db');

const router = express.Router();
const ESTADOS = ['Bom', 'Regular', 'Ruim', 'Em Manutenção', 'Baixado'];
const INDISPONIVEIS = ['Em Manutenção', 'Baixado', 'Ruim'];

// GET /api/items            -> todos os itens (com flag "emprestado")
// GET /api/items?disponiveis=true -> apenas itens livres para empréstimo
router.get('/', async (req, res) => {
  try {
    const disponiveis = req.query.disponiveis === 'true' || req.query.disponiveis === '1';
    const [rows] = await pool.query(
      `SELECT i.*,
              (SELECT COUNT(*) FROM emprestimos_itens e
               WHERE e.item_id = i.id AND e.data_devolucao IS NULL) AS emprestado
       FROM itens i
       ${disponiveis ? `WHERE i.ativo = 1
         AND i.estado NOT IN ('Em Manutenção', 'Baixado', 'Ruim')
         AND NOT EXISTS (SELECT 1 FROM emprestimos_itens e WHERE e.item_id = i.id AND e.data_devolucao IS NULL)` : ''}
       ORDER BY ${disponiveis ? 'i.nome, i.id' : 'i.id'}`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Erro ao listar itens:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/items  { nome, descricao, patrimonio, estado }
router.post('/', async (req, res) => {
  const { nome, descricao, patrimonio, estado = 'Bom' } = req.body || {};

  if (!nome || !String(nome).trim()) {
    return res.status(400).json({ success: false, message: 'O nome do item é obrigatório.' });
  }
  if (!ESTADOS.includes(estado)) {
    return res.status(400).json({ success: false, message: 'Estado inválido.' });
  }

  try {
    if (patrimonio) {
      const [dup] = await pool.query('SELECT id FROM itens WHERE patrimonio = ?', [patrimonio]);
      if (dup.length > 0) {
        return res.status(400).json({ success: false, message: 'Já existe um item com este patrimônio.' });
      }
    }
    const [result] = await pool.query(
      'INSERT INTO itens (nome, descricao, patrimonio, estado) VALUES (?, ?, ?, ?)',
      [String(nome).trim(), descricao || null, patrimonio || null, estado]
    );
    res.status(201).json({ success: true, message: 'Item cadastrado com sucesso', data: { id: result.insertId } });
  } catch (error) {
    console.error('Erro ao criar item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// PUT /api/items/:id
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { nome, descricao, patrimonio, estado, ativo } = req.body || {};

  if (estado !== undefined && !ESTADOS.includes(estado)) {
    return res.status(400).json({ success: false, message: 'Estado inválido.' });
  }

  try {
    const [existente] = await pool.query('SELECT id FROM itens WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ success: false, message: 'Item não encontrado.' });
    }

    if (patrimonio) {
      const [dup] = await pool.query('SELECT id FROM itens WHERE patrimonio = ? AND id <> ?', [patrimonio, id]);
      if (dup.length > 0) {
        return res.status(400).json({ success: false, message: 'Já existe um item com este patrimônio.' });
      }
    }

    const novos = { nome, descricao, patrimonio: patrimonio === '' ? null : patrimonio, estado, ativo };
    const colunas = [];
    const valores = [];
    for (const [chave, valor] of Object.entries(novos)) {
      if (valor !== undefined) {
        colunas.push(`"${chave}" = ?`);
        valores.push(valor);
      }
    }
    if (colunas.length === 0) {
      return res.status(400).json({ success: false, message: 'Nenhum campo para atualizar.' });
    }

    valores.push(id);
    await pool.query(`UPDATE itens SET ${colunas.join(', ')} WHERE id = ?`, valores);
    res.json({ success: true, message: 'Item atualizado com sucesso' });
  } catch (error) {
    console.error('Erro ao atualizar item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// DELETE /api/items/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [existente] = await pool.query('SELECT id FROM itens WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ success: false, message: 'Item não encontrado.' });
    }

    const [emprestimos] = await pool.query('SELECT COUNT(*) AS total FROM emprestimos_itens WHERE item_id = ?', [id]);
    if (emprestimos[0].total > 0) {
      return res.status(409).json({
        success: false,
        message: 'Não é possível excluir: o item possui empréstimos registrados. Você pode marcá-lo como "Baixado".',
      });
    }

    await pool.query('DELETE FROM itens WHERE id = ?', [id]);
    res.json({ success: true, message: 'Item excluído com sucesso' });
  } catch (error) {
    console.error('Erro ao excluir item:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

module.exports = router;
module.exports.INDISPONIVEIS = INDISPONIVEIS;
