-- ============================================================
-- MIGRAÇÃO: Adicionar colunas de Termo de Responsabilidade
-- Execute este script em bancos de dados JÁ CRIADOS (versões anteriores).
-- SGBD: MySQL 8.0+
-- ============================================================

USE sistema_notebooks;

ALTER TABLE emprestimos
    ADD COLUMN termo_assinado TINYINT(1) DEFAULT 0 AFTER observacoes,
    ADD COLUMN data_assinatura_termo DATE NULL AFTER termo_assinado,
    ADD COLUMN termo_versao VARCHAR(20) DEFAULT '1.0' AFTER data_assinatura_termo;

-- ============================================================
-- FIM DA MIGRAÇÃO
-- ============================================================
