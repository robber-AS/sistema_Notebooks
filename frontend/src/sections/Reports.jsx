import { useState } from 'react';
import { BarsIcon, ClockIcon, DownloadIcon, FileIcon, LaptopIcon } from '../components/Icons';
import exportReport from '../utils/exportReport';
import { formatDate, getConditionClass, getStatus, getStatusLabel, truncateText, todayISO } from '../utils/format';

const DAY = 1000 * 60 * 60 * 24;

const PERIODOS = [
  { value: 'all', label: 'Todos' },
  { value: 'weekly', label: 'Semanal (7 dias)' },
  { value: 'biweekly', label: 'Quinzenal (15 dias)' },
  { value: 'monthly', label: 'Mensal (30 dias)' },
];

function StatList({ entries, empty = 'Nenhum dado disponível' }) {
  if (entries.length === 0) return <p className="empty-state">{empty}</p>;
  return entries.map(([label, value, style]) => (
    <div className="report-stat-item" key={label}>
      <span className="report-stat-label">{label}</span>
      <span className="report-stat-value" style={style}>{value}</span>
    </div>
  ));
}

function countBy(items, keyFn) {
  const counts = {};
  items.forEach((i) => {
    const k = keyFn(i);
    if (k) counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}

function filtrarPorPeriodo(items, periodo, campoData = 'data_saida') {
  if (periodo === 'all') return items;
  const hoje = new Date(todayISO());
  let dias = 0;
  if (periodo === 'weekly') dias = 7;
  else if (periodo === 'biweekly') dias = 15;
  else if (periodo === 'monthly') dias = 30;
  const limite = new Date(hoje);
  limite.setDate(limite.getDate() - dias);
  return items.filter((i) => {
    const d = i[campoData];
    if (!d) return false;
    return new Date(d) >= limite;
  });
}

export default function Reports({ store }) {
  const { notebooks, loans, returns } = store;
  const [periodo, setPeriodo] = useState('all');
  const now = new Date();

  const loansFiltrados = filtrarPorPeriodo(loans, periodo);
  const returnsFiltrados = filtrarPorPeriodo(returns, periodo, 'data_devolucao');

  const states = Object.entries(countBy(notebooks, (n) => n.estado));
  const byTeacher = Object.entries(countBy(loansFiltrados, (l) => l.professor_nome)).sort((a, b) => b[1] - a[1]);
  const overdue = loansFiltrados
    .filter((l) => getStatus(l) === 'overdue')
    .slice(0, 5)
    .map((l) => [
      l.notebook_nome || 'N/A',
      Math.floor((now - new Date(l.data_prevista_devolucao)) / DAY) + ' dias',
      { color: 'var(--danger)' },
    ]);
  const monthly = Object.entries(
    countBy(loansFiltrados, (l) => {
      const d = new Date(l.data_saida);
      return `${d.getMonth() + 1}/${d.getFullYear()}`;
    })
  )
    .sort((a, b) => {
      const [mA, yA] = a[0].split('/');
      const [mB, yB] = b[0].split('/');
      return yB - yA || mB - mA;
    })
    .slice(0, 5);

  const cards = [
    { title: 'Estado dos Notebooks', icon: <LaptopIcon size={30} stroke="var(--primary)" />, entries: states },
    { title: 'Empréstimos por Professor', icon: <FileIcon size={30} stroke="var(--info-text)" />, entries: byTeacher },
    { title: 'Empréstimos Atrasados', icon: <ClockIcon stroke="var(--primary)" />, entries: overdue, empty: 'Nenhum empréstimo atrasado' },
    { title: 'Atividade Mensal', icon: <BarsIcon size={30} stroke="var(--danger-text)" />, entries: monthly },
  ];

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Relatórios</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--info-text)' }}>Período:</label>
          <select className="filter-select" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
            {PERIODOS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          <button className="btn btn-primary" onClick={() => exportReport({ ...store })}>
            <DownloadIcon /> Exportar Relatório
          </button>
        </div>
      </div>

      <div className="reports-grid">
        {cards.map((c) => (
          <div className="report-card" key={c.title}>
            <div className="report-icon">{c.icon}</div>
            <h3>{c.title}</h3>
            <div className="report-stats">
              <StatList entries={c.entries} empty={c.empty} />
            </div>
          </div>
        ))}
      </div>

      <div className="report-table-container">
        <h3>Condição dos Notebooks na Devolução</h3>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th><th>Notebook</th><th>Professor</th><th>Data Devolução</th><th>Condição</th><th>Observações</th>
              </tr>
            </thead>
            <tbody>
              {returnsFiltrados.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.notebook_nome || 'N/A'}</td>
                  <td>{r.professor_nome || 'N/A'}</td>
                  <td>{formatDate(r.data_devolucao)}</td>
                  <td><span className={'badge badge-' + getConditionClass(r.condicao)}>{r.condicao}</span></td>
                  <td title={r.observacoes || ''}>{truncateText(r.observacoes, 40)}</td>
                </tr>
              ))}
              {returnsFiltrados.length === 0 && <p className="empty-state">Nenhuma devolução registrada no período selecionado</p>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="report-table-container">
        <h3>Histórico Completo de Empréstimos</h3>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th><th>Notebook</th><th>Professor</th><th>Data Saída</th><th>Data Devolução</th><th>Duração (dias)</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loansFiltrados.map((l) => {
                const s = getStatus(l);
                const end = l.data_devolucao ? new Date(l.data_devolucao) : now;
                const duration = Math.ceil((end - new Date(l.data_saida)) / DAY);
                return (
                  <tr key={l.id}>
                    <td>{l.id}</td>
                    <td>{l.notebook_nome || 'N/A'}</td>
                    <td>{l.professor_nome || 'N/A'}</td>
                    <td>{formatDate(l.data_saida)}</td>
                    <td>{formatDate(l.data_devolucao)}</td>
                    <td>{duration} dias</td>
                    <td><span className={'badge badge-' + s}>{getStatusLabel(s)}</span></td>
                  </tr>
                );
              })}
              {loansFiltrados.length === 0 && <p className="empty-state">Nenhum dado disponível no período selecionado</p>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
