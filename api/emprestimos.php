<?php
// ============================================================
// API DE EMPRÉSTIMOS
// GET    /api/emprestimos.php            -> lista todos (com detalhes)
// GET    /api/emprestimos.php?status=X   -> filtra por status
// POST   /api/emprestimos.php            -> cria novo
// POST   /api/emprestimos.php?action=devolver&id=X  -> registra devolução
// DELETE /api/emprestimos.php?id=1       -> exclui
// ============================================================

require_once __DIR__ . '/config/config.php';

$pdo = getConnection();
$method = $_SERVER['REQUEST_METHOD'];
$body = getRequestBody();

switch ($method) {
    case 'GET':
        $action = $_GET['action'] ?? '';

        // ====================================================
        // GERAR TERMO DE RESPONSABILIDADE (para impressão)
        // ====================================================
        if ($action === 'termo') {
            $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
            if ($id <= 0) {
                errorResponse('ID do empréstimo é obrigatório.', 400);
            }

            $stmt = $pdo->prepare("
                SELECT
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
                WHERE e.id = :id
            ");
            $stmt->execute([':id' => $id]);
            $emprestimo = $stmt->fetch();

            if (!$emprestimo) {
                errorResponse('Empréstimo não encontrado.', 404);
            }

            $dias = (int) round((strtotime($emprestimo['data_prevista_devolucao']) - strtotime($emprestimo['data_saida'])) / 86400);
            if ($dias < 1) $dias = 1;

            $termoHtml = gerarHtmlTermo($emprestimo, $dias);

            header('Content-Type: text/html; charset=utf-8');
            echo $termoHtml;
            exit;
        }

        // Filtros
        $where = [];
        $params = [];

        if (isset($_GET['status']) && $_GET['status'] !== '') {
            $statusMap = [
                'pendente'  => 'Pendente',
                'atrasado'  => 'Atrasado',
                'devolvido' => 'Devolvido',
            ];
            $status = $statusMap[$_GET['status']] ?? null;
            if ($status) {
                $where[] = "CASE
                    WHEN e.data_devolucao IS NOT NULL THEN 'Devolvido'
                    WHEN e.data_prevista_devolucao < CURDATE() THEN 'Atrasado'
                    ELSE 'Pendente'
                END = :status";
                $params[':status'] = $status;
            }
        }

        $whereSql = empty($where) ? '' : 'WHERE ' . implode(' AND ', $where);

        $stmt = $pdo->prepare("
            SELECT
                e.*,
                CASE
                    WHEN e.data_devolucao IS NOT NULL THEN 'Devolvido'
                    WHEN e.data_prevista_devolucao < CURDATE() THEN 'Atrasado'
                    ELSE 'Pendente'
                END AS status,
                CONCAT(n.marca, ' ', n.modelo) AS notebook_nome,
                n.patrimonio,
                p.nome AS professor_nome,
                p.matricula AS professor_matricula
            FROM emprestimos e
            INNER JOIN notebooks n ON n.id = e.notebook_id
            INNER JOIN professores p ON p.id = e.professor_id
            $whereSql
            ORDER BY e.id DESC
        ");
        $stmt->execute($params);

        success($stmt->fetchAll());
        break;

    case 'POST':
        $action = $_GET['action'] ?? 'criar';

        // ====================================================
        // CRIAR EMPRÉSTIMO
        // ====================================================
        if ($action === 'criar') {
            $notebookId = (int)($body['notebook_id'] ?? 0);
            $professorId = (int)($body['professor_id'] ?? 0);
            $dataSaida = trim($body['data_saida'] ?? '');
            $dataPrevista = trim($body['data_prevista_devolucao'] ?? '');
            $observacoes = trim($body['observacoes'] ?? '');
            $termoAssinado = !empty($body['termo_assinado']);

            if ($notebookId <= 0 || $professorId <= 0 || empty($dataSaida) || empty($dataPrevista)) {
                errorResponse('Notebook, professor, data de saída e data prevista são obrigatórios.');
            }

            if ($dataPrevista < $dataSaida) {
                errorResponse('A data prevista não pode ser anterior à data de saída.');
            }

            // Notebook existe e está disponível?
            $stmt = $pdo->prepare('SELECT estado FROM notebooks WHERE id = :id');
            $stmt->execute([':id' => $notebookId]);
            $notebook = $stmt->fetch();

            if (!$notebook) {
                errorResponse('Notebook não encontrado.', 404);
            }

            if (in_array($notebook['estado'], ['Em Manutenção', 'Baixado', 'Ruim'])) {
                errorResponse('Notebook não está disponível para empréstimo.');
            }

            // Notebook já emprestado?
            $stmt = $pdo->prepare('
                SELECT COUNT(*) FROM emprestimos
                WHERE notebook_id = :id AND data_devolucao IS NULL
            ');
            $stmt->execute([':id' => $notebookId]);
            if ($stmt->fetchColumn() > 0) {
                errorResponse('Notebook já está emprestado.');
            }

            // Professor existe?
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM professores WHERE id = :id');
            $stmt->execute([':id' => $professorId]);
            if ($stmt->fetchColumn() == 0) {
                errorResponse('Professor não encontrado.', 404);
            }

            $stmt = $pdo->prepare('
                INSERT INTO emprestimos
                    (notebook_id, professor_id, data_saida, data_prevista_devolucao, observacoes, termo_assinado, data_assinatura_termo, termo_versao)
                VALUES
                    (:notebook_id, :professor_id, :data_saida, :data_prevista, :observacoes, :termo_assinado, :data_assinatura_termo, :termo_versao)
            ');
            $stmt->execute([
                ':notebook_id' => $notebookId,
                ':professor_id' => $professorId,
                ':data_saida' => $dataSaida,
                ':data_prevista' => $dataPrevista,
                ':observacoes' => $observacoes,
                ':termo_assinado' => $termoAssinado ? 1 : 0,
                ':data_assinatura_termo' => $termoAssinado ? date('Y-m-d') : null,
                ':termo_versao' => '1.0',
            ]);

            created(['id' => $pdo->lastInsertId()], 'Empréstimo registrado com sucesso');
        }

        // ====================================================
        // REGISTRAR DEVOLUÇÃO (direto no empréstimo)
        // ====================================================
        if ($action === 'devolver') {
            $id = (int)($body['id'] ?? 0);
            $dataDevolucao = trim($body['data_devolucao'] ?? '');
            $condicao = trim($body['condicao'] ?? '');
            $observacoes = trim($body['observacoes'] ?? '');

            if ($id <= 0 || empty($dataDevolucao) || empty($condicao)) {
                errorResponse('ID, data de devolução e condição são obrigatórios.');
            }

            $condicoesValidas = ['Bom', 'Regular', 'Danificado', 'Manutenção Necessária'];
            if (!in_array($condicao, $condicoesValidas)) {
                errorResponse('Condição inválida.');
            }

            // Busca o empréstimo
            $stmt = $pdo->prepare('
                SELECT e.*, n.id AS nb_id
                FROM emprestimos e
                INNER JOIN notebooks n ON n.id = e.notebook_id
                WHERE e.id = :id
            ');
            $stmt->execute([':id' => $id]);
            $emprestimo = $stmt->fetch();

            if (!$emprestimo) {
                errorResponse('Empréstimo não encontrado.', 404);
            }

            if ($emprestimo['data_devolucao']) {
                errorResponse('Este empréstimo já foi devolvido.');
            }

            // Atualiza o empréstimo
            $stmt = $pdo->prepare('
                UPDATE emprestimos
                SET data_devolucao = :data_devolucao,
                    condicao_devolucao = :condicao,
                    observacoes = :observacoes
                WHERE id = :id
            ');
            $stmt->execute([
                ':data_devolucao' => $dataDevolucao,
                ':condicao' => $condicao,
                ':observacoes' => $observacoes,
                ':id' => $id,
            ]);

            // Grava na tabela devolucoes
            $stmt = $pdo->prepare('
                INSERT INTO devolucoes
                    (emprestimo_id, notebook_id, professor_id, data_devolucao, condicao, observacoes)
                VALUES
                    (:emprestimo_id, :notebook_id, :professor_id, :data_devolucao, :condicao, :observacoes)
            ');
            $stmt->execute([
                ':emprestimo_id' => $id,
                ':notebook_id' => $emprestimo['notebook_id'],
                ':professor_id' => $emprestimo['professor_id'],
                ':data_devolucao' => $dataDevolucao,
                ':condicao' => $condicao,
                ':observacoes' => $observacoes,
            ]);

            // O TRIGGER trg_devolucao_atualiza_notebook atualiza o estado automaticamente

            success([], 'Devolução registrada com sucesso');
        }

        errorResponse('Ação inválida.');
        break;

    case 'DELETE':
        $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

        if ($id <= 0) {
            errorResponse('ID do empréstimo é obrigatório.');
        }

        $check = $pdo->prepare('SELECT COUNT(*) FROM emprestimos WHERE id = :id');
        $check->execute([':id' => $id]);
        if ($check->fetchColumn() == 0) {
            errorResponse('Empréstimo não encontrado.', 404);
        }

        // As devoluções vinculadas serão removidas por CASCADE
        $stmt = $pdo->prepare('DELETE FROM emprestimos WHERE id = :id');
        $stmt->execute([':id' => $id]);

        success([], 'Empréstimo excluído com sucesso');
        break;

    default:
        errorResponse('Método não permitido.', 405);
}

/**
 * Gera o HTML do Termo de Responsabilidade de Empréstimo de Notebook.
 * Layout otimizado para impressão (A4, retrato).
 */
function gerarHtmlTermo(array $e, int $dias): string {
    $saida = date('d/m/Y', strtotime($e['data_saida']));
    $prevista = date('d/m/Y', strtotime($e['data_prevista_devolucao']));
    $assinatura = $e['termo_assinado'] ? date('d/m/Y', strtotime($e['data_assinatura_termo'] ?? $e['data_saida'])) : '';
    $statusAssinatura = $e['termo_assinado'] ? 'ASSINADO' : 'PENDENTE DE ASSINATURA';

    ob_start();
    ?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Termo de Responsabilidade - Empréstimo #<?= (int)$e['id'] ?></title>
    <style>
        @page { size: A4; margin: 15mm; }
        body { font-family: "DejaVu Sans", Arial, Helvetica, sans-serif; font-size: 11px; color: #000; line-height: 1.4; margin: 0; }
        .no-print { display: none; }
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
        .page-break { page-break-before: always; }
        .rodape { margin-top: 20px; font-size: 8.5px; color: #555; border-top: 1px solid #999; padding-top: 6px; }
        @media print {
            body { -webkit-print-color-adjust: exact; }
            .no-print { display: none !important; }
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>ROBTEC - Sistema de Empréstimo de Notebooks</h1>
        <div class="sub">Instituição de Ensino Técnico - Controle de Patrimônio</div>
    </div>

    <div class="titulo-termo">TERMO DE RESPONSABILIDADE - EMPRÉSTIMO DE NOTEBOOK</div>

    <span class="status-badge">Status: <?= htmlspecialchars($statusAssinatura) ?></span>

    <table>
        <tr>
            <td class="label">Nº do Empréstimo</td>
            <td class="val"><?= (int)$e['id'] ?></td>
        </tr>
        <tr>
            <td class="label">Data de Saída</td>
            <td class="val"><?= htmlspecialchars($saida) ?></td>
        </tr>
        <tr>
            <td class="label">Data Prevista de Devolução</td>
            <td class="val"><?= htmlspecialchars($prevista) ?> (<?= $dias ?> dia(s))</td>
        </tr>
        <tr>
            <td class="label">Notebook</td>
            <td class="val"><?= htmlspecialchars($e['notebook_nome']) ?> - Patrimônio: <?= htmlspecialchars($e['patrimonio']) ?> - Série: <?= htmlspecialchars($e['numero_serie'] ?? '-') ?></td>
        </tr>
        <tr>
            <td class="label">Professor (Responsável)</td>
            <td class="val"><?= htmlspecialchars($e['professor_nome']) ?> - Matrícula: <?= htmlspecialchars($e['professor_matricula']) ?> - Disciplina: <?= htmlspecialchars($e['disciplina']) ?></td>
        </tr>
        <tr>
            <td class="label">Contato</td>
            <td class="val">Tel: <?= htmlspecialchars($e['professor_telefone'] ?? '-') ?> | E-mail: <?= htmlspecialchars($e['professor_email'] ?? '-') ?></td>
        </tr>
        <tr>
            <td class="label">Data da Assinatura do Termo</td>
            <td class="val"><?= htmlspecialchars($assinatura ?: '-') ?></td>
        </tr>
    </table>

    <div class="clausulas">
        <p><strong>Cláusula Primeira - Do Objeto</strong></p>
        <p>Por meio deste termo, o professor acima identificado declara ter recebido, em bom estado de funcionamento, o notebook descrito, juntamente com seus acessórios (carregador e, quando aplicável, mochila), para fins exclusivamente educacionais e pedagógicos, vinculados à sua disciplina.</p>

        <p><strong>Cláusula Segunda - Do Prazo</strong></p>
        <p>O empréstimo tem vigência de <strong><?= $dias ?> dia(s)</strong>, devendo o notebook ser devolvido até a data prevista acima. Em caso de necessidade de prorrogação, o professor deverá solicitar formalmente junto à coordenação antes do vencimento.</p>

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
                <td class="val"><?= $e['termo_assinado'] ? 'Assinado em ' . htmlspecialchars($assinatura) : '______________________________' ?></td>
            </tr>
            <tr>
                <td class="label">Assinatura da Coordenação / Setor de Patrimônio</td>
                <td class="val">______________________________</td>
            </tr>
        </table>

        <div class="linha-assinatura">Nome do Professor: <?= htmlspecialchars($e['professor_nome']) ?> - Matrícula: <?= htmlspecialchars($e['professor_matricula']) ?></div>
        <div class="linha-assinatura">Data: <?= date('d/m/Y') ?></div>
    </div>

    <div class="rodape">
        Termo de Responsabilidade v1.0 - Gerado em <?= date('d/m/Y H:i') ?> - Empréstimo #<?= (int)$e['id'] ?> - Documento válido para impressão e arquivamento.
    </div>
</body>
</html>
    <?php
    return ob_get_clean();
}