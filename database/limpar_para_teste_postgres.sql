-- ============================================================
-- SCRIPT DE LIMPEZA PARA AMBIENTE DE TESTE
-- Mantém apenas: 1 notebook, 1 item (controle remoto), 1 professor
-- Não afeta a estrutura (tabelas, triggers, views, RLS)
-- Compatível com PostgreSQL 14 e anteriores (Supabase)
-- ============================================================

-- 1) Limpa tabelas de transação (filhas primeiro). CASCADE lida com dependências.
TRUNCATE emprestimos_itens RESTART IDENTITY CASCADE;
TRUNCATE emprestimos      RESTART IDENTITY CASCADE;
TRUNCATE devolucoes       RESTART IDENTITY CASCADE;
TRUNCATE manutencoes      RESTART IDENTITY CASCADE;

-- 2) Mantém apenas os registros existentes com id = 1, remove o resto
DELETE FROM notebooks WHERE id <> 1;
DELETE FROM professores WHERE id <> 1;
DELETE FROM itens WHERE id <> 1;

-- 3) Insere registros de teste apenas se a tabela estiver vazia
-- (não força ID específico, deixa o banco gerar automaticamente)
INSERT INTO notebooks (marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao, ativo)
SELECT 'Dell', 'Notebook Teste', 'NB-TESTE-001', 'Bom', 'DL-TEST-001', 'Intel Core i3', '8GB', '256GB SSD', 2024, 1
WHERE NOT EXISTS (SELECT 1 FROM notebooks);

INSERT INTO professores (nome, matricula, disciplina, telefone, email, ativo)
SELECT 'Professor Teste', 'PROF-TEST-001', 'Informática', '(11) 90000-0000', 'teste@escola.edu.br', 1
WHERE NOT EXISTS (SELECT 1 FROM professores);

INSERT INTO itens (nome, descricao, patrimonio, estado, ativo)
SELECT 'Controle Remoto', 'Controle remoto para projetor/TV da sala', 'CTRL-001', 'Bom', 1
WHERE NOT EXISTS (SELECT 1 FROM itens);

-- 4) Reajusta sequências
SELECT setval(pg_get_serial_sequence('notebooks','id'), COALESCE(MAX(id),1), true) FROM notebooks;
SELECT setval(pg_get_serial_sequence('professores','id'), COALESCE(MAX(id),1), true) FROM professores;
SELECT setval(pg_get_serial_sequence('itens','id'), COALESCE(MAX(id),1), true) FROM itens;
SELECT setval(pg_get_serial_sequence('emprestimos','id'), 1, false);
SELECT setval(pg_get_serial_sequence('devolucoes','id'), 1, false);
SELECT setval(pg_get_serial_sequence('emprestimos_itens','id'), 1, false);
SELECT setval(pg_get_serial_sequence('manutencoes','id'), 1, false);

-- ============================================================
-- FIM
-- ============================================================
