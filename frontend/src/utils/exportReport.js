import { formatDate, getStatus, getStatusLabel } from './format';

const escXml = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const cell = (value) => {
  const type = typeof value === 'number' ? 'Number' : 'String';
  return `<Cell><Data ss:Type="${type}">${escXml(value)}</Data></Cell>`;
};
const row = (cells) => `<Row>${cells.map(cell).join('')}</Row>`;
const sheet = (name, rows) => `<Worksheet ss:Name="${escXml(name)}"><Table>${rows}</Table></Worksheet>`;

export default function exportReport({ notebooks, teachers, loans, returns }) {
  const now = new Date();
  const resumo = [
    row(['Métrica', 'Valor']),
    row(['Data de Geração', now.toLocaleDateString('pt-BR')]),
    row(['Total de Notebooks', notebooks.length]),
    row(['Total de Professores', teachers.length]),
    row(['Total de Empréstimos', loans.length]),
    row(['Empréstimos Ativos', loans.filter((l) => !l.data_devolucao).length]),
    row(['Empréstimos Atrasados', loans.filter((l) => getStatus(l) === 'overdue').length]),
    row(['Total de Devoluções', returns.length]),
  ].join('');

  let loansRows = row(['ID', 'Notebook', 'Professor', 'Data Saída', 'Data Prevista', 'Data Devolução', 'Status', 'Condição', 'Observações']);
  loansRows += loans.length
    ? loans
        .map((l) =>
          row([
            l.id,
            l.notebook_nome || 'N/A',
            l.professor_nome || 'N/A',
            formatDate(l.data_saida),
            formatDate(l.data_prevista_devolucao),
            l.data_devolucao ? formatDate(l.data_devolucao) : 'Pendente',
            getStatusLabel(getStatus(l)),
            l.condicao_devolucao || 'N/A',
            l.observacoes || '',
          ])
        )
        .join('')
    : row(['Nenhum empréstimo registrado.']);

  let returnsRows = '';
  if (returns.length) {
    returnsRows =
      row(['ID', 'Notebook', 'Professor', 'Data Devolução', 'Condição', 'Observações']) +
      returns
        .map((r) =>
          row([r.id, r.notebook_nome || 'N/A', r.professor_nome || 'N/A', formatDate(r.data_devolucao), r.condicao, r.observacoes || ''])
        )
        .join('');
  }

  let sheets = sheet('Resumo', resumo) + sheet('Empréstimos', loansRows);
  if (returnsRows) sheets += sheet('Devoluções', returnsRows);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
${sheets}
</Workbook>`;

  const blob = new Blob(['﻿' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `relatorio-emprestimos-${now.toISOString().split('T')[0]}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
