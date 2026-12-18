-- ============================================================
-- SCRIPT DE LIMPEZA PARA AMBIENTE DE TESTE
-- Mantém apenas: 1 notebook, 1 item (controle remoto), 1 professor
-- Não afeta a estrutura (tabelas, triggers, views, RLS)
-- ============================================================
-- MySQL / MariaDB
-- Execute no seu cliente MySQL (Workbench, phpMyAdmin, linha de comando)
-- ============================================================

-- 1) Desabilita verificações de FK temporariamente para limpar em qualquer ordem
SET FOREIGN_KEY_CHECKS = 0;

-- 2) Limpa tabelas de transação (filhas primeiro)
DELETE FROM emprestimos_itens;
DELETE FROM emprestimos;
DELETE FROM devolucoes;
DELETE FROM manutencoes;

-- 3) Mantém apenas 1 notebook (o de id = 1). Se não existir, insere um.
DELETE FROM notebooks WHERE id > 1;

-- 4) Mantém apenas 1 professor (o de id = 1). Se não existir, insere um.
DELETE FROM professores WHERE id > 1;

-- 5) Mantém apenas 1 item (o de id = 1). Se não existir, insere um.
DELETE FROM itens WHERE id > 1;

-- Reabilita verificações de FK
SET FOREIGN_KEY_CHECKS = 1;

-- 6) Garante que existam os registros mínimos de teste (idempotente)
-- Notebook de teste
INSERT INTO notebooks (id, marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao, ativo)
SELECT 1, 'Dell', 'Notebook Teste', 'NB-TESTE-001', 'Bom', 'DL-TEST-001', 'Intel Core i3', '8GB', '256GB SSD', 2024, 1
WHERE NOT EXISTS (SELECT 1 FROM notebooks WHERE id = 1);

-- Professor de teste
INSERT INTO professores (id, nome, matricula, disciplina, telefone, email, ativo)
SELECT 1, 'Professor Teste', 'PROF-TEST-001', 'Informática', '(11) 90000-0000', 'teste@escola.edu.br', 1
WHERE NOT EXISTS (SELECT 1 FROM professores WHERE id = 1);

-- Item de teste (controle remoto)
INSERT INTO itens (id, nome, descricao, patrimonio, estado, ativo)
SELECT 1, 'Controle Remoto', 'Controle remoto para projetor/TV da sala', 'CTRL-001', 'Bom', 1
WHERE NOT EXISTS (SELECT 1 FROM itens WHERE id = 1);

-- 7) Reajusta auto_increment para não deixar lacunas estranhas (opcional)
ALTER TABLE notebooks AUTO_INCREMENT = 2;
ALTER TABLE professores AUTO_INCREMENT = 2;
ALTER TABLE itens AUTO_INCREMENT = 2;
ALTER TABLE emprestimos AUTO_INCREMENT = 1;
ALTER TABLE devolucoes AUTO_INCREMENT = 1;
ALTER TABLE emprestimos_itens AUTO_INCREMENT = 1;
ALTER TABLE manutencoes AUTO_INCREMENT = 1;

-- ============================================================
-- FIM
-- ============================================================
