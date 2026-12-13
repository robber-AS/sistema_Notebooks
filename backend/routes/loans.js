const express = require('express');
const pool = require('../config/db');
const { INDISPONIVEIS } = require('./items');

const router = express.Router();

const CONDICOES_VALIDAS = ['Bom', 'Regular', 'Danificado', 'Manutenção Necessária'];

// Coluna "status" computada via CASE (MySQL não permite CURRENT_DATE em coluna gerada)
const STATUS_CASE = `CASE
        WHEN e.data_devolucao IS NOT NULL THEN 'Devolvido'
        WHEN e.data_prevista_devolucao < CURRENT_DATE THEN 'Atrasado'
        ELSE 'Pendente'
    END`;

// GET /api/loans
// GET /api/loans?status=pendente|atrasado|devolvido
router.get('/', async (req, res) => {
  try {
    const { status, action, id } = req.query;

    // ====================================================
    // GERAR TERMO DE RESPONSABILIDADE (para impressão)
    // ====================================================
    if (action === 'termo') {
      const loanId = parseInt(id);
      if (!loanId) {
        return res.status(400).json({ success: false, message: 'ID do empréstimo é obrigatório.' });
      }

      const [rows] = await pool.query(
        `SELECT
            e.*,
            CONCAT(n.marca, ' ', n.modelo) AS notebook_nome,
            n.patrimonio,
            n.numero_serie,
            p.nome AS professor_nome,
            p.matricula AS professor_matricula,
            p.disciplina,
            p.telefone AS professor_telefone,
            p.email AS professor_email
         FROM emprestimos e
         INNER JOIN notebooks n ON n.id = e.notebook_id
         INNER JOIN professores p ON p.id = e.professor_id
         WHERE e.id = ?`,
        [loanId]
      );

      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
      }

      const e = rows[0];
      const dias = Math.max(1, Math.round((new Date(e.data_prevista_devolucao) - new Date(e.data_saida)) / (1000 * 60 * 60 * 24)));

      const html = gerarHtmlTermo(e, dias);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    }

    let where = '';
    const params = [];

    const statusMap = {
      pendente: 'Pendente',
      atrasado: 'Atrasado',
      devolvido: 'Devolvido',
    };

    if (status && statusMap[status]) {
      where = `WHERE ${STATUS_CASE} = ?`;
      params.push(statusMap[status]);
    }

    const [rows] = await pool.query(
      `SELECT
          e.*,
          ${STATUS_CASE} AS status,
          CONCAT(n.marca, ' ', n.modelo) AS notebook_nome,
          n.patrimonio,
          p.nome AS professor_nome,
          p.matricula AS professor_matricula
       FROM emprestimos e
       INNER JOIN notebooks n ON n.id = e.notebook_id
       INNER JOIN professores p ON p.id = e.professor_id
       ${where}
       ORDER BY e.id DESC`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Erro ao listar empréstimos:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/loans  { notebook_id, professor_id, data_saida, data_prevista_devolucao }
router.post('/', async (req, res) => {
  const { notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes, itens, termo_assinado } = req.body || {};

  if (!notebook_id || !professor_id || !data_saida || !data_prevista_devolucao) {
    return res.status(400).json({ success: false, message: 'Notebook, professor, data de saída e data prevista são obrigatórios.' });
  }

  if (data_prevista_devolucao < data_saida) {
    return res.status(400).json({ success: false, message: 'A data prevista não pode ser anterior à data de saída.' });
  }

  try {
    // Notebook existe e está disponível?
    const [notebooks] = await pool.query('SELECT id, estado FROM notebooks WHERE id = ?', [notebook_id]);
    if (notebooks.length === 0) {
      return res.status(404).json({ success: false, message: 'Notebook não encontrado.' });
    }

    const notebook = notebooks[0];
    if (['Em Manutenção', 'Baixado', 'Ruim'].includes(notebook.estado)) {
      return res.status(400).json({ success: false, message: 'Notebook não está disponível para empréstimo.' });
    }

    // Notebook já emprestado?
    const [emprestados] = await pool.query(
      'SELECT id FROM emprestimos WHERE notebook_id = ? AND data_devolucao IS NULL',
      [notebook_id]
    );
    if (emprestados.length > 0) {
      return res.status(400).json({ success: false, message: 'Notebook já está emprestado.' });
    }

    // Professor existe?
    const [professores] = await pool.query('SELECT id FROM professores WHERE id = ?', [professor_id]);
    if (professores.length === 0) {
      return res.status(404).json({ success: false, message: 'Professor não encontrado.' });
    }

    // Itens adicionais (ex.: controle remoto) emprestados junto com o notebook
    const itemIds = [...new Set((Array.isArray(itens) ? itens : []).map((v) => parseInt(v)).filter(Boolean))];
    for (const itemId of itemIds) {
      const [rows] = await pool.query('SELECT id, nome, estado, ativo FROM itens WHERE id = ?', [itemId]);
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: `Item #${itemId} não encontrado.` });
      }
      if (!rows[0].ativo || INDISPONIVEIS.includes(rows[0].estado)) {
        return res.status(400).json({ success: false, message: `Item "${rows[0].nome}" não está disponível para empréstimo.` });
      }
      const [abertos] = await pool.query('SELECT id FROM emprestimos_itens WHERE item_id = ? AND data_devolucao IS NULL', [itemId]);
      if (abertos.length > 0) {
        return res.status(400).json({ success: false, message: `Item "${rows[0].nome}" já está emprestado.` });
      }
    }

    // Transação: notebook + todos os itens, ou nada
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [result] = await connection.query(
        `INSERT INTO emprestimos
           (notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes, termo_assinado, data_assinatura_termo, termo_versao)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes || null,
         termo_assinado ? 1 : 0, termo_assinado ? new Date().toISOString().split('T')[0] : null, '1.0']
      );

      for (const itemId of itemIds) {
        await connection.query(
          `INSERT INTO emprestimos_itens
             (item_id, professor_id, data_saida, data_prevista_devolucao, observacoes)
           VALUES (?, ?, ?, ?, ?)`,
          [itemId, professor_id, data_saida, data_prevista_devolucao, `Emprestado junto com o empréstimo de notebook #${result.insertId}`]
        );
      }

      await connection.commit();
      res.status(201).json({
        success: true,
        message: 'Empréstimo registrado com sucesso',
        data: { id: result.insertId, itens: itemIds.length },
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Erro ao criar empréstimo:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// POST /api/loans/:id/return
// Body: { data_devolucao, condicao, observacoes }
router.post('/:id/return', async (req, res) => {
  const { id } = req.params;
  const { data_devolucao, condicao, observacoes, itens } = req.body || {};
  const itensDevolvidos = Array.isArray(itens) ? itens : [];

  if (!data_devolucao || !condicao) {
    return res.status(400).json({ success: false, message: 'Data de devolução e condição são obrigatórias.' });
  }

  if (!CONDICOES_VALIDAS.includes(condicao)) {
    return res.status(400).json({ success: false, message: 'Condição inválida.' });
  }

  try {
    // Busca o empréstimo
    const [emprestimos] = await pool.query(
      'SELECT e.*, n.id AS nb_id FROM emprestimos e INNER JOIN notebooks n ON n.id = e.notebook_id WHERE e.id = ?',
      [id]
    );

    if (emprestimos.length === 0) {
      return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    }

    const emprestimo = emprestimos[0];

    if (emprestimo.data_devolucao) {
      return res.status(400).json({ success: false, message: 'Este empréstimo já foi devolvido.' });
    }

    // Transaction: atualiza empréstimo + grava devolução + atualiza estado do notebook
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        `UPDATE emprestimos
         SET data_devolucao = ?, condicao_devolucao = ?, observacoes = ?
         WHERE id = ?`,
        [data_devolucao, condicao, observacoes || null, id]
      );

      await connection.query(
        `INSERT INTO devolucoes
           (emprestimo_id, notebook_id, professor_id, data_devolucao, condicao, observacoes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, emprestimo.notebook_id, emprestimo.professor_id, data_devolucao, condicao, observacoes || null]
      );

      // Atualiza estado do notebook conforme a condição
      if (condicao === 'Danificado') {
        await connection.query('UPDATE notebooks SET estado = ? WHERE id = ?', ['Ruim', emprestimo.notebook_id]);
      } else if (condicao === 'Manutenção Necessária') {
        await connection.query('UPDATE notebooks SET estado = ? WHERE id = ?', ['Em Manutenção', emprestimo.notebook_id]);
      }

      // Itens do mesmo professor devolvidos junto: [{ id, condicao }]
      for (const it of itensDevolvidos) {
        const itemLoanId = parseInt(it && it.id);
        const condItem = (it && it.condicao) || condicao;
        if (!CONDICOES_VALIDAS.includes(condItem)) {
          throw Object.assign(new Error('Condição inválida para um dos itens.'), { status: 400 });
        }
        const [rows] = await connection.query(
          'SELECT id, item_id, professor_id, data_saida, data_devolucao FROM emprestimos_itens WHERE id = ?',
          [itemLoanId]
        );
        const row = rows[0];
        if (!row || row.data_devolucao || row.professor_id !== emprestimo.professor_id) {
          throw Object.assign(new Error('Item inválido: já devolvido ou de outro professor.'), { status: 400 });
        }
        if (data_devolucao < row.data_saida) {
          throw Object.assign(new Error('A devolução de um item não pode ser anterior à data de saída.'), { status: 400 });
        }
        await connection.query(
          'UPDATE emprestimos_itens SET data_devolucao = ?, condicao_devolucao = ? WHERE id = ?',
          [data_devolucao, condItem, itemLoanId]
        );
        if (condItem === 'Danificado') {
          await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Ruim', row.item_id]);
        } else if (condItem === 'Manutenção Necessária') {
          await connection.query('UPDATE itens SET estado = ? WHERE id = ?', ['Em Manutenção', row.item_id]);
        }
      }

      await connection.commit();
      res.json({ success: true, message: 'Devolução registrada com sucesso', data: { itens: itensDevolvidos.length } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ success: false, message: error.message });
    console.error('Erro ao registrar devolução:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

// DELETE /api/loans/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [existente] = await pool.query('SELECT id FROM emprestimos WHERE id = ?', [id]);
    if (existente.length === 0) {
      return res.status(404).json({ success: false, message: 'Empréstimo não encontrado.' });
    }

    // Devoluções vinculadas são removidas via CASCADE
    await pool.query('DELETE FROM emprestimos WHERE id = ?', [id]);

    res.json({ success: true, message: 'Empréstimo excluído com sucesso' });
  } catch (error) {
    console.error('Erro ao excluir empréstimo:', error.message);
    res.status(500).json({ success: false, message: 'Erro interno no servidor.' });
  }
});

/**
 * Gera o HTML do Termo de Responsabilidade de Empréstimo de Notebook.
 * Layout otimizado para impressão (A4, retrato).
 */
function gerarHtmlTermo(e, dias) {
  const saida = new Date(e.data_saida).toLocaleDateString('pt-BR');
  const prevista = new Date(e.data_prevista_devolucao).toLocaleDateString('pt-BR');
  const assinatura = e.termo_assinado ? new Date(e.data_assinatura_termo || e.data_saida).toLocaleDateString('pt-BR') : '';
  const statusAssinatura = e.termo_assinado ? 'ASSINADO' : 'PENDENTE DE ASSINATURA';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Termo de Responsabilidade - Empréstimo #${e.id}</title>
    <style>
        @page { size: A4; margin: 15mm; }
        body { font-family: "DejaVu Sans", Arial, Helvetica, sans-serif; font-size: 11px; color: #000; line-height: 1.4; margin: 0; }
        .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 14px; }
        .header h1 { font-size: 15px; margin: 0 0 4px 0; text-transform: uppercase; letter-spacing: 1px; }
        .header .sub { font-size: 9px; color: #333; }
        .titulo-termo { text-align: center; font-size: 13px; font-weight: bold; margin: 10px 0 16px 0; text-transform: uppercase; border: 1px solid #000; padding: 6px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
        td { border: 1px solid #000; padding: 5px 7px; vertical-align: top; font-size: 10.5px; }
        td.label { background: #f2f2f2; font-weight: bold; width: 34%; }
        td.val { width: 66%; }
        .clausulas { margin: 16px 0; font-size: 10.5px; text-align: justify; }
        .clausulas p { margin: 0 0 8px 0; }
        .clausulas ol { margin: 0 0 8px 0; padding-left: 20px; }
        .clausulas li { margin-bottom: 5px; text-align: justify; }
        .assinaturas { margin-top: 22px; }
        .assinaturas table { margin-bottom: 0; }
        .assinaturas td { border: none; padding: 3px 7px; }
        .linha-assinatura { border-top: 1px solid #000; margin-top: 26px; padding-top: 4px; font-size: 9.5px; text-align: center; }
        .status-badge { display: inline-block; border: 1px solid #000; padding: 2px 8px; font-weight: bold; font-size: 10px; text-transform: uppercase; margin-bottom: 6px; }
        .rodape { margin-top: 20px; font-size: 8.5px; color: #555; border-top: 1px solid #999; padding-top: 6px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>ROBTEC - Sistema de Empréstimo de Notebooks</h1>
        <div class="sub">Instituição de Ensino Técnico - Controle de Patrimônio</div>
    </div>

    <div class="titulo-termo">TERMO DE RESPONSABILIDADE - EMPRÉSTIMO DE NOTEBOOK</div>

    <span class="status-badge">Status: ${statusAssinatura}</span>

    <table>
        <tr>
            <td class="label">Nº do Empréstimo</td>
            <td class="val">${e.id}</td>
        </tr>
        <tr>
            <td class="label">Data de Saída</td>
            <td class="val">${saida}</td>
        </tr>
        <tr>
            <td class="label">Data Prevista de Devolução</td>
            <td class="val">${prevista} (${dias} dia(s))</td>
        </tr>
        <tr>
            <td class="label">Notebook</td>
            <td class="val">${e.notebook_nome} - Patrimônio: ${e.patrimonio} - Série: ${e.numero_serie || '-'}</td>
        </tr>
        <tr>
            <td class="label">Professor (Responsável)</td>
            <td class="val">${e.professor_nome} - Matrícula: ${e.professor_matricula} - Disciplina: ${e.disciplina}</td>
        </tr>
        <tr>
            <td class="label">Contato</td>
            <td class="val">Tel: ${e.professor_telefone || '-'} | E-mail: ${e.professor_email || '-'}</td>
        </tr>
        <tr>
            <td class="label">Data da Assinatura do Termo</td>
            <td class="val">${assinatura || '-'}</td>
        </tr>
    </table>

    <div class="clausulas">
        <p><strong>Cláusula Primeira - Do Objeto</strong></p>
        <p>Por meio deste termo, o professor acima identificado declara ter recebido, em bom estado de funcionamento, o notebook descrito, juntamente com seus acessórios (carregador e, quando aplicável, mochila), para fins exclusivamente educacionais e pedagógicos, vinculados à sua disciplina.</p>

        <p><strong>Cláusula Segunda - Do Prazo</strong></p>
        <p>O empréstimo tem vigência de <strong>${dias} dia(s)</strong>, devendo o notebook ser devolvido até a data prevista acima. Em caso de necessidade de prorrogação, o professor deverá solicitar formalmente junto à coordenação antes do vencimento.</p>

        <p><strong>Cláusula Terceira - Das Obrigações do Responsável</strong></p>
        <ol>
            <li>Zelar pela conservação, integridade e segurança do notebook e acessórios emprestados.</li>
            <li>Utilizar o equipamento exclusivamente para atividades acadêmicas, sob sua responsabilidade.</li>
            <li>Não realizar instalação de softwares não autorizados, nem alterar configurações de sistema que comprometam o funcionamento.</li>
            <li>Não emprestar, ceder ou transferir o notebook a terceiros.</li>
            <li>Devolver o notebook na data prevista, nas mesmas condições de recebimento, salvo desgaste natural do uso.</li>
        </ol>

        <p><strong>Cláusula Quarta - Da Responsabilidade por Danos e Extravios</strong></p>
        <p>O professor responde integralmente por qualquer dano, extravio, furto ou roubo do notebook e acessórios durante o período do empréstimo, comprometendo-se a arcar com os custos de reparo ou reposição, conforme apuração da comissão técnica da instituição.</p>

        <p><strong>Cláusula Quinta - Da Devolução</strong></p>
        <p>Ao final do empréstimo, o notebook será vistoriado. Constatado mau funcionamento, danos ou ausência de acessórios, será lavrado auto de devolução com a respectiva condição, podendo gerar responsabilização administrativa e/ou patrimonial.</p>

        <p><strong>Cláusula Sexta - Do Aceite</strong></p>
        <p>Ao assinar este termo, o professor declara que leu, compreendeu e concorda com todas as cláusulas acima, assumindo a responsabilidade pelo equipamento emprestado.</p>
    </div>

    <div class="assinaturas">
        <table>
            <tr>
                <td class="label">Assinatura do Professor (Responsável)</td>
                <td class="val">${e.termo_assinado ? 'Assinado em ' + assinatura : '______________________________'}</td>
            </tr>
            <tr>
                <td class="label">Assinatura da Coordenação / Setor de Patrimônio</td>
                <td class="val">______________________________</td>
            </tr>
        </table>

        <div class="linha-assinatura">Nome do Professor: ${e.professor_nome} - Matrícula: ${e.professor_matricula}</div>
        <div class="linha-assinatura">Data: ${new Date().toLocaleDateString('pt-BR')}</div>
    </div>

    <div class="rodape">
        Termo de Responsabilidade v1.0 - Gerado em ${new Date().toLocaleString('pt-BR')} - Empréstimo #${e.id} - Documento válido para impressão e arquivamento.
    </div>
</body>
</html>`;
}

module.exports = router;