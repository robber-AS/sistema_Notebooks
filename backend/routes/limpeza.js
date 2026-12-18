const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// POST /api/limpeza-teste
// Limpa dados de transação e mantém apenas 1 notebook, 1 item e 1 professor de teste.
// Exige body { confirm: true } para evitar execução acidental.
router.post('/', async (req, res) => {
  const client = await pool.getConnection();
  try {
    const { confirm } = req.body || {};
    if (confirm !== true) {
      return res.status(400).json({ success: false, message: 'Confirmação ausente. Informe confirm: true no corpo da requisição.' });
    }

    await client.query('BEGIN');

    // Desabilita triggers temporariamente para limpar com segurança (Postgres)
    await client.query("ALTER TABLE emprestimos_itens DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE emprestimos DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE devolucoes DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE manutencoes DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE notebooks DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE professores DISABLE TRIGGER ALL;");
    await client.query("ALTER TABLE itens DISABLE TRIGGER ALL;");

    // Limpa tabelas filhas primeiro
    await client.query('TRUNCATE emprestimos_itens RESTART IDENTITY CASCADE;');
    await client.query('TRUNCATE emprestimos RESTART IDENTITY CASCADE;');
    await client.query('TRUNCATE devolucoes RESTART IDENTITY CASCADE;');
    await client.query('TRUNCATE manutencoes RESTART IDENTITY CASCADE;');

    // Mantém apenas id = 1 nas tabelas mestres
    await client.query('DELETE FROM notebooks WHERE id <> 1;');
    await client.query('DELETE FROM professores WHERE id <> 1;');
    await client.query('DELETE FROM itens WHERE id <> 1;');

    // Reabilita triggers
    await client.query("ALTER TABLE emprestimos_itens ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE emprestimos ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE devolucoes ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE manutencoes ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE notebooks ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE professores ENABLE TRIGGER ALL;");
    await client.query("ALTER TABLE itens ENABLE TRIGGER ALL;");

    // Garante registros mínimos de teste (idempotente)
    await client.query(
      `INSERT INTO notebooks (id, marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao, ativo)
       SELECT 1, 'Dell', 'Notebook Teste', 'NB-TESTE-001', 'Bom', 'DL-TEST-001', 'Intel Core i3', '8GB', '256GB SSD', 2024, 1
       WHERE NOT EXISTS (SELECT 1 FROM notebooks WHERE id = 1);`
    );
    await client.query(
      `INSERT INTO professores (id, nome, matricula, disciplina, telefone, email, ativo)
       SELECT 1, 'Professor Teste', 'PROF-TEST-001', 'Informática', '(11) 90000-0000', 'teste@escola.edu.br', 1
       WHERE NOT EXISTS (SELECT 1 FROM professores WHERE id = 1);`
    );
    await client.query(
      `INSERT INTO itens (id, nome, descricao, patrimonio, estado, ativo)
       SELECT 1, 'Controle Remoto', 'Controle remoto para projetor/TV da sala', 'CTRL-001', 'Bom', 1
       WHERE NOT EXISTS (SELECT 1 FROM itens WHERE id = 1);`
    );

    // Reajusta sequências
    await client.query("SELECT setval(pg_get_serial_sequence('notebooks','id'), COALESCE(MAX(id),1), true) FROM notebooks;");
    await client.query("SELECT setval(pg_get_serial_sequence('professores','id'), COALESCE(MAX(id),1), true) FROM professores;");
    await client.query("SELECT setval(pg_get_serial_sequence('itens','id'), COALESCE(MAX(id),1), true) FROM itens;");
    await client.query("SELECT setval(pg_get_serial_sequence('emprestimos','id'), 1, false);");
    await client.query("SELECT setval(pg_get_serial_sequence('devolucoes','id'), 1, false);");
    await client.query("SELECT setval(pg_get_serial_sequence('emprestimos_itens','id'), 1, false);");
    await client.query("SELECT setval(pg_get_serial_sequence('manutencoes','id'), 1, false);");

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Banco limpo com sucesso. Mantidos: 1 notebook, 1 item (Controle Remoto) e 1 professor de teste.',
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Erro na limpeza de teste:', error.message);
    return res.status(500).json({ success: false, message: 'Erro ao limpar banco: ' + error.message });
  } finally {
    client.release();
  }
});

module.exports = router;
