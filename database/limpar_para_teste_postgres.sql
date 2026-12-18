-- ============================================================
-- SCRIPT DE LIMPEZA PARA AMBIENTE DE TESTE
-- Mantém apenas: 1 notebook, 1 item (controle remoto), 1 professor
-- Não afeta a estrutura (tabelas, triggers, views, RLS)
-- ============================================================
-- PostgreSQL / Supabase
-- Execute no SQL Editor do Supabase ou via psql
-- ============================================================

-- 1) Limpa tabelas de transação (filhas primeiro). CASCADE lida com dependências.
TRUNCATE emprestimos_itens RESTART IDENTITY CASCADE;
TRUNCATE emprestimos      RESTART IDENTITY CASCADE;
TRUNCATE devolucoes       RESTART IDENTITY CASCADE;
TRUNCATE manutencoes      RESTART IDENTITY CASCADE;

-- 2) Mantém apenas 1 notebook (o de id = 1). Se não existir, insere um.
DELETE FROM notebooks WHERE id > 1;

-- 3) Mantém apenas 1 professor (o de id = 1). Se não existir, insere um.
DELETE FROM professores WHERE id > 1;

-- 4) Mantém apenas 1 item (o de id = 1). Se não existir, insere um.
DELETE FROM itens WHERE id > 1;

-- 5) Reajusta sequências para começar em 2 nas tabelas mantidas, 1 nas limpas
SELECT setval(pg_get_serial_sequence('notebooks','id'), COALESCE(MAX(id),1), true) FROM notebooks;
SELECT setval(pg_get_serial_sequence('professores','id'), COALESCE(MAX(id),1), true) FROM professores;
SELECT setval(pg_get_serial_sequence('itens','id'), COALESCE(MAX(id),1), true) FROM itens;
SELECT setval(pg_get_serial_sequence('emprestimos','id'), 1, false);
SELECT setval(pg_get_serial_sequence('devolucoes','id'), 1, false);
SELECT setval(pg_get_serial_sequence('emprestimos_itens','id'), 1, false);
SELECT setval(pg_get_serial_sequence('manutencoes','id'), 1, false);

-- 6) Garante que existam os registros mínimos de teste (idempotente)
INSERT INTO notebooks (id, marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao, ativo)
SELECT 1, 'Dell', 'Notebook Teste', 'NB-TESTE-001', 'Bom', 'DL-TEST-001', 'Intel Core i3', '8GB', '256GB SSD', 2024, 1
WHERE NOT EXISTS (SELECT 1 FROM notebooks WHERE id = 1);

INSERT INTO professores (id, nome, matricula, disciplina, telefone, email, ativo)
SELECT 1, 'Professor Teste', 'PROF-TEST-001', 'Informática', '(11) 90000-0000', 'teste@escola.edu.br', 1
WHERE NOT EXISTS (SELECT 1 FROM professores WHERE id = 1);

INSERT INTO itens (id, nome, descricao, patrimonio, estado, ativo)
SELECT 1, 'Controle Remoto', 'Controle remoto para projetor/TV da sala', 'CTRL-001', 'Bom', 1
WHERE NOT EXISTS (SELECT 1 FROM itens WHERE id = 1);

-- Reajusta sequências novamente após as inserções idempotentes
SELECT setval(pg_get_serial_sequence('notebooks','id'), COALESCE(MAX(id),1), true) FROM notebooks;
SELECT setval(pg_get_serial_sequence('professores','id'), COALESCE(MAX(id),1), true) FROM professores;
SELECT setval(pg_get_serial_sequence('itens','id'), COALESCE(MAX(id),1), true) FROM itens;

-- ============================================================
-- FIM
-- ============================================================
