export function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr + (dateStr.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR');
}

export function getStatus(loan) {
  if (loan.data_devolucao) return 'returned';
  // Compara só a data (YYYY-MM-DD): vence hoje = ainda pendente, igual ao backend
  if (loan.data_prevista_devolucao.slice(0, 10) < todayISO()) return 'overdue';
  return 'pending';
}

export function getStatusLabel(status) {
  return { returned: 'Devolvido', pending: 'Pendente', overdue: 'Atrasado' }[status] || status;
}

export function getStateClass(state) {
  return { Bom: 'good', Regular: 'regular', Ruim: 'bad', 'Em Manutenção': 'maintenance' }[state] || 'regular';
}

export function getConditionClass(condition) {
  return (
    {
      Bom: 'bom',
      Regular: 'regular',
      Danificado: 'danificado',
      'Manutenção Necessária': 'manutenção-necessária',
    }[condition] || 'regular'
  );
}

export function truncateText(text, maxLength = 30) {
  if (!text) return '-';
  return text.length > maxLength ? text.substring(0, maxLength) + '...' : text;
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
