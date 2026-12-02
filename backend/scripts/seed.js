require('dotenv').config();

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');

// ============================================================
// SETUP DO BANCO (Supabase / PostgreSQL)
// Uso: npm run seed
// Cria as tabelas (database/supabase.sql), o admin e dados de exemplo
// ============================================================

async function main() {
  console.log('==============================================');
  console.log('SISTEMA DE EMPRÉSTIMO DE NOTEBOOKS - SETUP');
  console.log('==============================================\n');

  console.log('Criando tabelas, triggers e políticas de segurança...');
  const schema = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'supabase.sql'), 'utf8');
  await db.raw.query(schema);

  console.log('Verificando usuário admin...');
  const [admin] = await db.query(`SELECT id FROM usuarios WHERE usuario = 'admin' OR email = 'admin@escola.edu.br'`);
  if (admin.length === 0) {
    const senhaHash = await bcrypt.hash('admin123', 10);
    await db.query(
      `INSERT INTO usuarios (nome, usuario, senha, email) VALUES ('Administrador do Sistema', 'admin', ?, 'admin@escola.edu.br')`,
      [senhaHash]
    );
    console.log('  -> Usuário admin criado (senha: admin123)');
  } else {
    console.log('  -> Usuário admin já existe, mantido');
  }

  const [profs] = await db.query('SELECT COUNT(*) AS total FROM professores');
  if (!profs[0].total) {
    console.log('Inserindo professores de exemplo...');
    await db.query(`
      INSERT INTO professores (nome, matricula, disciplina, telefone, email) VALUES
      ('Maria Silva', 'PROF001', 'Matemática', '(11) 99999-1234', 'maria.silva@escola.edu.br'),
      ('João Santos', 'PROF002', 'Português', '(11) 99999-5678', 'joao.santos@escola.edu.br'),
      ('Ana Oliveira', 'PROF003', 'Administração', '(11) 98888-9123', 'ana.oliveira@escola.edu.br'),
      ('Carlos Pereira', 'PROF004', 'Informática', '(11) 97777-4567', 'carlos.pereira@escola.edu.br'),
      ('Fernanda Costa', 'PROF005', 'Inglês', '(11) 96666-7890', 'fernanda.costa@escola.edu.br')
      RETURNING id
    `);
  }

  const [nbs] = await db.query('SELECT COUNT(*) AS total FROM notebooks');
  if (!nbs[0].total) {
    console.log('Inserindo notebooks de exemplo...');
    await db.query(`
      INSERT INTO notebooks (marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao) VALUES
      ('Dell', 'Inspiron 15 3000', 'NB001', 'Bom', 'DL-INSP-001', 'Intel Core i5', '8GB', '256GB SSD', 2023),
      ('Dell', 'Inspiron 15 3000', 'NB002', 'Bom', 'DL-INSP-002', 'Intel Core i5', '8GB', '256GB SSD', 2023),
      ('HP', 'ProBook 450 G8', 'NB003', 'Regular', 'HP-PROB-003', 'Intel Core i5', '8GB', '512GB SSD', 2022),
      ('Lenovo', 'ThinkPad E14', 'NB004', 'Bom', 'LE-TP-004', 'AMD Ryzen 5', '16GB', '512GB SSD', 2024),
      ('Acer', 'Aspire 5', 'NB005', 'Em Manutenção', 'AC-ASP-005', 'Intel Core i3', '4GB', '128GB SSD', 2021),
      ('Dell', 'Latitude 5420', 'NB006', 'Bom', 'DL-LAT-006', 'Intel Core i7', '16GB', '512GB SSD', 2023),
      ('Samsung', 'Galaxy Book', 'NB007', 'Regular', 'SM-GB-007', 'Intel Core i5', '8GB', '256GB SSD', 2022),
      ('Positivo', 'Motion Q464C', 'NB008', 'Bom', 'PO-MOT-008', 'Intel Celeron', '4GB', '128GB SSD', 2024)
      RETURNING id
    `);
  }

  console.log('\n==============================================');
  console.log('SETUP CONCLUÍDO COM SUCESSO!');
  console.log('Inicie o servidor com: npm start');
  console.log('Acesse: http://localhost:3000/api/test');
  console.log('==============================================\n');

  await db.end();
}

main().catch((error) => {
  console.error('\nERRO NO SETUP:', error.message);
  console.error('Verifique a DATABASE_URL em backend/.env (string de conexão do Supabase).');
  process.exit(1);
});
