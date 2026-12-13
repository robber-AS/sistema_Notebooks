require('dotenv').config();

const { Pool, types } = require('pg');

// DATE -> string 'YYYY-MM-DD' (evita deslocamento de fuso ao virar objeto Date)
types.setTypeParser(1082, (v) => v);
// BIGINT (COUNT, etc.) e NUMERIC -> number
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1700, (v) => parseFloat(v));

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL não definida. Copie .env.example para .env e informe a string de conexão do Supabase.');
}

// No Supabase, o "Session pooler" (porta 5432) limita 15 conexões e estoura em serverless
// (EMAXCONNSESSION). Na Vercel usamos o "Transaction pooler" (porta 6543), que compartilha conexões.
let connectionString = process.env.DATABASE_URL;
if (process.env.VERCEL && connectionString) {
  connectionString = connectionString.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
}

// Conexão com o Postgres do Supabase (Project Settings > Database > Connection string)
const pool = new Pool({
  connectionString,
  idleTimeoutMillis: 10000, // solta conexões ociosas rápido
  ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
  max: process.env.VERCEL ? 1 : 10, // serverless: 1 conexão por instância
});

// ------------------------------------------------------------
// Camada de compatibilidade: mantém a API usada nas rotas
//   const [rows] = await pool.query('... WHERE id = ?', [id])
//   const [result] = await pool.query('INSERT ...')  -> result.insertId
// ------------------------------------------------------------
const toPg = (sql) => {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + ++i);
};

async function run(client, sql, params = []) {
  const isInsert = /^\s*INSERT/i.test(sql);
  const text = toPg(sql) + (isInsert && !/RETURNING/i.test(sql) ? ' RETURNING id' : '');
  const res = await client.query(text, params);
  if (/^\s*(INSERT|UPDATE|DELETE)/i.test(sql)) {
    return [{ insertId: res.rows[0] ? res.rows[0].id : undefined, affectedRows: res.rowCount }];
  }
  return [res.rows];
}

module.exports = {
  query: (sql, params) => run(pool, sql, params),
  async getConnection() {
    const client = await pool.connect();
    return {
      query: (sql, params) => run(client, sql, params),
      beginTransaction: () => client.query('BEGIN'),
      commit: () => client.query('COMMIT'),
      rollback: () => client.query('ROLLBACK'),
      release: () => client.release(),
    };
  },
  end: () => pool.end(),
  raw: pool,
};
