-- ============================================================
-- Sistema de Empréstimo de Notebooks - Schema para Supabase (PostgreSQL)
-- Execute no SQL Editor do Supabase (ou via `npm run seed` no backend).
-- É idempotente: pode ser executado mais de uma vez.
-- ============================================================

-- Função para manter "alterado_em" atualizado
CREATE OR REPLACE FUNCTION public.set_alterado_em()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.alterado_em = now();
  RETURN NEW;
END $$;

-- ------------------------------------------------------------
-- USUÁRIOS (acesso administrativo)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usuarios (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome        VARCHAR(100) NOT NULL,
  usuario     VARCHAR(50)  NOT NULL UNIQUE,
  senha       VARCHAR(255) NOT NULL,
  email       VARCHAR(150) UNIQUE,
  ativo       SMALLINT NOT NULL DEFAULT 1,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- PROFESSORES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.professores (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome        VARCHAR(150) NOT NULL,
  matricula   VARCHAR(30)  NOT NULL UNIQUE,
  disciplina  VARCHAR(100) NOT NULL,
  telefone    VARCHAR(20)  NOT NULL,
  email       VARCHAR(150) UNIQUE,
  ativo       SMALLINT NOT NULL DEFAULT 1,
  observacoes TEXT,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_professores_telefone   ON public.professores (telefone);
CREATE INDEX IF NOT EXISTS idx_professores_disciplina ON public.professores (disciplina);

-- ------------------------------------------------------------
-- NOTEBOOKS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notebooks (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  marca         VARCHAR(50)  NOT NULL,
  modelo        VARCHAR(100) NOT NULL,
  patrimonio    VARCHAR(30)  NOT NULL UNIQUE,
  estado        VARCHAR(20)  NOT NULL DEFAULT 'Bom'
                CHECK (estado IN ('Bom', 'Regular', 'Ruim', 'Em Manutenção', 'Baixado')),
  numero_serie  VARCHAR(50) UNIQUE,
  processador   VARCHAR(50),
  memoria_ram   VARCHAR(20),
  armazenamento VARCHAR(20),
  ano_aquisicao SMALLINT,
  observacoes   TEXT,
  ativo         SMALLINT NOT NULL DEFAULT 1,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notebooks_marca  ON public.notebooks (marca);
CREATE INDEX IF NOT EXISTS idx_notebooks_estado ON public.notebooks (estado);

-- ------------------------------------------------------------
-- EMPRÉSTIMOS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emprestimos (
  id                      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notebook_id             INTEGER NOT NULL REFERENCES public.notebooks(id)   ON DELETE RESTRICT ON UPDATE CASCADE,
  professor_id            INTEGER NOT NULL REFERENCES public.professores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  data_saida              DATE NOT NULL,
  data_prevista_devolucao DATE NOT NULL,
  data_devolucao          DATE,
  condicao_devolucao      VARCHAR(30)
                          CHECK (condicao_devolucao IN ('Bom', 'Regular', 'Danificado', 'Manutenção Necessária')),
  observacoes             TEXT,
  termo_assinado          BOOLEAN NOT NULL DEFAULT false,
  data_assinatura_termo   DATE,
  termo_versao            VARCHAR(20) DEFAULT '1.0',
  criado_em               TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_emprestimos_datas     ON public.emprestimos (data_saida, data_prevista_devolucao);
CREATE INDEX IF NOT EXISTS idx_emprestimos_professor ON public.emprestimos (professor_id);
CREATE INDEX IF NOT EXISTS idx_emprestimos_notebook  ON public.emprestimos (notebook_id);
CREATE INDEX IF NOT EXISTS idx_emprestimos_status    ON public.emprestimos (data_devolucao);

-- ------------------------------------------------------------
-- DEVOLUÇÕES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.devolucoes (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  emprestimo_id  INTEGER NOT NULL REFERENCES public.emprestimos(id) ON DELETE CASCADE  ON UPDATE CASCADE,
  notebook_id    INTEGER NOT NULL REFERENCES public.notebooks(id)   ON DELETE RESTRICT ON UPDATE CASCADE,
  professor_id   INTEGER NOT NULL REFERENCES public.professores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  data_devolucao DATE NOT NULL,
  condicao       VARCHAR(30) NOT NULL
                 CHECK (condicao IN ('Bom', 'Regular', 'Danificado', 'Manutenção Necessária')),
  observacoes    TEXT,
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_devolucoes_data       ON public.devolucoes (data_devolucao);
CREATE INDEX IF NOT EXISTS idx_devolucoes_condicao   ON public.devolucoes (condicao);
CREATE INDEX IF NOT EXISTS idx_devolucoes_emprestimo ON public.devolucoes (emprestimo_id);
CREATE INDEX IF NOT EXISTS idx_devolucoes_notebook   ON public.devolucoes (notebook_id);
CREATE INDEX IF NOT EXISTS idx_devolucoes_professor  ON public.devolucoes (professor_id);

-- ------------------------------------------------------------
-- MANUTENÇÕES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.manutencoes (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notebook_id INTEGER NOT NULL REFERENCES public.notebooks(id) ON DELETE CASCADE ON UPDATE CASCADE,
  data_inicio DATE NOT NULL,
  data_fim    DATE,
  tipo        VARCHAR(20) NOT NULL CHECK (tipo IN ('Preventiva', 'Corretiva', 'Atualização')),
  descricao   TEXT NOT NULL,
  custo       NUMERIC(10,2) DEFAULT 0.00,
  tecnico     VARCHAR(100)
);
CREATE INDEX IF NOT EXISTS idx_manutencoes_data     ON public.manutencoes (data_inicio);
CREATE INDEX IF NOT EXISTS idx_manutencoes_notebook ON public.manutencoes (notebook_id);

-- ------------------------------------------------------------
-- TRIGGERS: alterado_em
-- ------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['usuarios','professores','notebooks','emprestimos','devolucoes'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_alterado_em ON public.%1$s', t);
    EXECUTE format('CREATE TRIGGER trg_%1$s_alterado_em BEFORE UPDATE ON public.%1$s
                    FOR EACH ROW EXECUTE FUNCTION public.set_alterado_em()', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- TRIGGERS: regras de negócio
-- ------------------------------------------------------------

-- Devolução danificada/manutenção -> atualiza estado do notebook
CREATE OR REPLACE FUNCTION public.fn_devolucao_atualiza_notebook()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.condicao = 'Danificado' THEN
    UPDATE notebooks SET estado = 'Ruim' WHERE id = NEW.notebook_id;
  ELSIF NEW.condicao = 'Manutenção Necessária' THEN
    UPDATE notebooks SET estado = 'Em Manutenção' WHERE id = NEW.notebook_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_devolucao_atualiza_notebook ON public.devolucoes;
CREATE TRIGGER trg_devolucao_atualiza_notebook
  AFTER INSERT ON public.devolucoes
  FOR EACH ROW EXECUTE FUNCTION public.fn_devolucao_atualiza_notebook();

-- Impede empréstimo de notebook indisponível
CREATE OR REPLACE FUNCTION public.fn_emprestimo_notebook_disponivel()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_estado VARCHAR(20); v_emprestado INT;
BEGIN
  SELECT estado INTO v_estado FROM notebooks WHERE id = NEW.notebook_id;
  SELECT COUNT(*) INTO v_emprestado FROM emprestimos
   WHERE notebook_id = NEW.notebook_id AND data_devolucao IS NULL;

  IF v_estado IN ('Em Manutenção', 'Baixado', 'Ruim') THEN
    RAISE EXCEPTION 'Notebook não está disponível para empréstimo.';
  END IF;
  IF v_emprestado > 0 AND NEW.data_devolucao IS NULL THEN
    RAISE EXCEPTION 'Notebook já está emprestado.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_emprestimo_notebook_disponivel ON public.emprestimos;
CREATE TRIGGER trg_emprestimo_notebook_disponivel
  BEFORE INSERT ON public.emprestimos
  FOR EACH ROW EXECUTE FUNCTION public.fn_emprestimo_notebook_disponivel();

-- Impede devolução duplicada
CREATE OR REPLACE FUNCTION public.fn_devolucao_nao_duplicada()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM emprestimos WHERE id = NEW.emprestimo_id) THEN
    RAISE EXCEPTION 'Empréstimo não encontrado.';
  END IF;
  IF EXISTS (SELECT 1 FROM devolucoes WHERE emprestimo_id = NEW.emprestimo_id) THEN
    RAISE EXCEPTION 'Este empréstimo já foi devolvido.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_devolucao_nao_duplicada ON public.devolucoes;
CREATE TRIGGER trg_devolucao_nao_duplicada
  BEFORE INSERT ON public.devolucoes
  FOR EACH ROW EXECUTE FUNCTION public.fn_devolucao_nao_duplicada();

-- ------------------------------------------------------------
-- SEGURANÇA: o Supabase expõe o schema "public" via API REST (anon key).
-- Com RLS ligado e SEM policies, a API pública não lê nem escreve nada.
-- O backend Express conecta como "postgres" (ignora RLS) e continua funcionando.
-- ------------------------------------------------------------
ALTER TABLE public.usuarios     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professores  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notebooks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimos  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devolucoes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manutencoes  ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- ITENS EMPRESTÁVEIS (controle remoto, cabos, projetor, etc.)
-- Cada registro é uma unidade física (ex.: "Controle Remoto 01").
-- ============================================================
CREATE TABLE IF NOT EXISTS public.itens (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome        VARCHAR(100) NOT NULL,
  descricao   TEXT,
  patrimonio  VARCHAR(30) UNIQUE,
  estado      VARCHAR(20) NOT NULL DEFAULT 'Bom'
              CHECK (estado IN ('Bom', 'Regular', 'Ruim', 'Em Manutenção', 'Baixado')),
  ativo       SMALLINT NOT NULL DEFAULT 1,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.emprestimos_itens (
  id                      INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id                 INTEGER NOT NULL REFERENCES public.itens(id)       ON DELETE RESTRICT ON UPDATE CASCADE,
  professor_id            INTEGER NOT NULL REFERENCES public.professores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  data_saida              DATE NOT NULL,
  data_prevista_devolucao DATE NOT NULL,
  data_devolucao          DATE,
  observacoes             TEXT,
  criado_em               TIMESTAMPTZ NOT NULL DEFAULT now(),
  alterado_em             TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Condição do item na devolução (Bom, Regular, Danificado, Manutenção Necessária)
ALTER TABLE public.emprestimos_itens ADD COLUMN IF NOT EXISTS condicao_devolucao VARCHAR(30);
CREATE INDEX IF NOT EXISTS idx_emp_itens_professor ON public.emprestimos_itens (professor_id);
CREATE INDEX IF NOT EXISTS idx_emp_itens_item      ON public.emprestimos_itens (item_id);
-- Um item só pode ter um empréstimo em aberto por vez
CREATE UNIQUE INDEX IF NOT EXISTS uq_emp_itens_aberto ON public.emprestimos_itens (item_id) WHERE data_devolucao IS NULL;

DROP TRIGGER IF EXISTS trg_itens_alterado_em ON public.itens;
CREATE TRIGGER trg_itens_alterado_em BEFORE UPDATE ON public.itens
  FOR EACH ROW EXECUTE FUNCTION public.set_alterado_em();
DROP TRIGGER IF EXISTS trg_emprestimos_itens_alterado_em ON public.emprestimos_itens;
CREATE TRIGGER trg_emprestimos_itens_alterado_em BEFORE UPDATE ON public.emprestimos_itens
  FOR EACH ROW EXECUTE FUNCTION public.set_alterado_em();

ALTER TABLE public.itens             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimos_itens ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- DADOS INICIAIS (opcional - pode apagar esta parte se não quiser exemplos)
-- Idempotente: não duplica se executado novamente.
-- ============================================================

-- Usuário administrador  ->  login: admin  |  senha: admin123  (troque depois!)
INSERT INTO public.usuarios (nome, usuario, senha, email)
VALUES ('Administrador do Sistema', 'admin', '$2a$10$m/KJn8v5ea6DpRBMqhVdROCO3n93mzaZAzGb3tM2hi9XlsYlDhdDO', 'admin@escola.edu.br')
ON CONFLICT DO NOTHING;

INSERT INTO public.professores (nome, matricula, disciplina, telefone, email) VALUES
  ('Maria Silva',    'PROF001', 'Matemática',    '(11) 99999-1234', 'maria.silva@escola.edu.br'),
  ('João Santos',    'PROF002', 'Português',     '(11) 99999-5678', 'joao.santos@escola.edu.br'),
  ('Ana Oliveira',   'PROF003', 'Administração', '(11) 98888-9123', 'ana.oliveira@escola.edu.br'),
  ('Carlos Pereira', 'PROF004', 'Informática',   '(11) 97777-4567', 'carlos.pereira@escola.edu.br'),
  ('Fernanda Costa', 'PROF005', 'Inglês',        '(11) 96666-7890', 'fernanda.costa@escola.edu.br')
ON CONFLICT DO NOTHING;

INSERT INTO public.notebooks (marca, modelo, patrimonio, estado, numero_serie, processador, memoria_ram, armazenamento, ano_aquisicao) VALUES
  ('Dell',     'Inspiron 15 3000', 'NB001', 'Bom',           'DL-INSP-001', 'Intel Core i5',  '8GB',  '256GB SSD', 2023),
  ('Dell',     'Inspiron 15 3000', 'NB002', 'Bom',           'DL-INSP-002', 'Intel Core i5',  '8GB',  '256GB SSD', 2023),
  ('HP',       'ProBook 450 G8',   'NB003', 'Regular',       'HP-PROB-003', 'Intel Core i5',  '8GB',  '512GB SSD', 2022),
  ('Lenovo',   'ThinkPad E14',     'NB004', 'Bom',           'LE-TP-004',   'AMD Ryzen 5',    '16GB', '512GB SSD', 2024),
  ('Acer',     'Aspire 5',         'NB005', 'Em Manutenção', 'AC-ASP-005',  'Intel Core i3',  '4GB',  '128GB SSD', 2021),
  ('Dell',     'Latitude 5420',    'NB006', 'Bom',           'DL-LAT-006',  'Intel Core i7',  '16GB', '512GB SSD', 2023),
  ('Samsung',  'Galaxy Book',      'NB007', 'Regular',       'SM-GB-007',   'Intel Core i5',  '8GB',  '256GB SSD', 2022),
  ('Positivo', 'Motion Q464C',     'NB008', 'Bom',           'PO-MOT-008',  'Intel Celeron',  '4GB',  '128GB SSD', 2024)
ON CONFLICT DO NOTHING;

INSERT INTO public.itens (nome, descricao, patrimonio, estado) VALUES
  ('Controle Remoto 01', 'Controle remoto do projetor da sala 1', 'CR-001', 'Bom'),
  ('Controle Remoto 02', 'Controle remoto do projetor da sala 2', 'CR-002', 'Bom'),
  ('Cabo HDMI 01',       'Cabo HDMI 2m',                          'HD-001', 'Bom'),
  ('Adaptador VGA/HDMI', 'Adaptador para projetores antigos',     'AD-001', 'Regular')
ON CONFLICT DO NOTHING;
