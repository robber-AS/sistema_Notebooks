require('dotenv').config();

const express = require('express');
const cors = require('cors');

const pool = require('./config/db');
const { authenticate } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const notebookRoutes = require('./routes/notebooks');
const teacherRoutes = require('./routes/teachers');
const loanRoutes = require('./routes/loans');
const returnRoutes = require('./routes/returns');
const reportRoutes = require('./routes/reports');
const itemRoutes = require('./routes/items');
const itemLoanRoutes = require('./routes/itemLoans');
const limpezaRoutes = require('./routes/limpeza');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Middlewares
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());

// ============================================================
// TESTE DE CONEXÃO
// GET /api/test
// ============================================================
app.get('/api/test', async (req, res) => {
  try {
    await pool.query('SELECT 1 AS ok');
    const [tabelas] = await pool.query(
      `SELECT table_name AS tabela
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN
         ('usuarios','professores','notebooks','emprestimos','devolucoes','manutencoes','itens','emprestimos_itens')
       ORDER BY table_name`
    );
    res.json({
      status: 'ok',
      mensagem: 'Conexão com o Supabase (PostgreSQL) realizada com sucesso!',
      node_version: process.version,
      tabelas,
    });
  } catch (error) {
    res.status(500).json({ status: 'erro', mensagem: 'Falha na conexão: ' + error.message });
  }
});

// ============================================================
// ROTAS - AUTH (login público)
// ============================================================
app.use('/api/auth', authRoutes);

// ============================================================
// ROTAS PROTEGIDAS (exigem token JWT)
// ============================================================
app.use('/api/notebooks', authenticate, notebookRoutes);
app.use('/api/teachers', authenticate, teacherRoutes);
app.use('/api/loans', authenticate, loanRoutes);
app.use('/api/returns', authenticate, returnRoutes);
app.use('/api/reports', authenticate, reportRoutes);
app.use('/api/items', authenticate, itemRoutes);
app.use('/api/item-loans', authenticate, itemLoanRoutes);
app.use('/api/limpeza-teste', authenticate, limpezaRoutes);

// ============================================================
// ROTA 404
// ============================================================
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Rota não encontrada.' });
});

// ============================================================
// INICIALIZAÇÃO
// Na Vercel o app roda como função serverless (exportado abaixo);
// localmente sobe o servidor normalmente na porta configurada.
// ============================================================
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log('==============================================');
    console.log('SISTEMA DE EMPRÉSTIMO DE NOTEBOOKS - BACKEND');
    console.log('==============================================');
    console.log(`Servidor rodando em: http://localhost:${PORT}`);
    console.log(`Teste de conexão:    http://localhost:${PORT}/api/test`);
    console.log('==============================================');
  });
}

module.exports = app;
