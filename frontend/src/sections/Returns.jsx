import { useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import ReturnModal from '../components/ReturnModal';
import { CheckIcon, ClockIcon, EyeIcon, ReturnIcon, SearchIcon, TrashIcon } from '../components/Icons';
import { formatDate, getConditionClass, getStatus, getStatusLabel, truncateText } from '../utils/format';

const TIPO_LABEL = { notebook: 'Notebook', item: 'Item' };

// Normaliza empréstimos de notebooks e de itens num formato único
const fromNotebookLoan = (l) => ({ ...l, tipo: 'notebook', nome: l.notebook_nome });
const fromItemLoan = (l) => ({ ...l, tipo: 'item', nome: l.item_nome });

function ViewReturnModal({ ret, onClose }) {
  const rows = ret
    ? [
        ['Tipo:', TIPO_LABEL[ret.tipo]],
        [`${TIPO_LABEL[ret.tipo]}:`, ret.nome || 'N/A'],
        ['Professor:', ret.professor_nome || 'N/A'],
        ['Data Saída:', formatDate(ret.data_saida)],
        ['Data Devolução:', formatDate(ret.data_devolucao)],
        ['Condição:', ret.condicao || '-'],
      ]
    : [];
  return (
    <Modal open={!!ret} title="Detalhes da Devolução" onClose={onClose}>
      {ret && (
        <>
          <div className="return-details">
            {rows.map(([label, value]) => (
              <div className="detail-row" key={label}>
                <label>{label}</label>
                <span>{value}</span>
              </div>
            ))}
            <div className="detail-row full-width">
              <label>Observações:</label>
              <p>{ret.observacoes || 'Sem observações'}</p>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Fechar</button>
          </div>
        </>
      )}
    </Modal>
  );
}

export default function Returns({ store, refresh, askDelete }) {
  const [search, setSearch] = useState('');
  const [tipo, setTipo] = useState('all');
  const [condition, setCondition] = useState('all');
  const [returning, setReturning] = useState(null);
  const [viewing, setViewing] = useState(null);

  const term = search.toLowerCase().trim();
  const matches = (x) =>
    (tipo === 'all' || x.tipo === tipo) &&
    (!term ||
      (x.nome || '').toLowerCase().includes(term) ||
      (x.professor_nome || '').toLowerCase().includes(term) ||
      (x.observacoes || '').toLowerCase().includes(term));

  // Tudo que ainda está na rua (notebooks + itens), atrasados primeiro
  const allOpen = [
    ...store.loans.filter((l) => !l.data_devolucao).map(fromNotebookLoan),
    ...store.itemLoans.filter((l) => !l.data_devolucao).map(fromItemLoan),
  ].sort((a, b) => String(a.data_prevista_devolucao).localeCompare(String(b.data_prevista_devolucao)));
  const pending = allOpen.filter(matches);
  const overdueCount = allOpen.filter((l) => getStatus(l) === 'overdue').length;

  // Histórico de devoluções (notebooks + itens)
  const allReturned = [
    ...store.returns.map((r) => ({ ...r, tipo: 'notebook', nome: r.notebook_nome, key: 'n' + r.id })),
    ...store.itemLoans
      .filter((l) => l.data_devolucao)
      .map((l) => ({ ...fromItemLoan(l), condicao: l.condicao_devolucao, key: 'i' + l.id })),
  ].sort((a, b) => String(b.data_devolucao).localeCompare(String(a.data_devolucao)));
  const history = allReturned.filter((r) => matches(r) && (condition === 'all' || r.condicao === condition));

  const remove = (r) =>
    r.tipo === 'item'
      ? askDelete('Tem certeza que deseja excluir este registro de devolução? O empréstimo do item também será removido.', () => API.deleteItemLoan(r.id), 'Registro de devolução excluído com sucesso')
      : askDelete('Tem certeza que deseja excluir este registro de devolução?', () => API.deleteReturn(r.id), 'Registro de devolução excluído com sucesso');

  const summary = [
    { cls: 'loaned', Icon: ClockIcon, value: allOpen.length, label: 'Aguardando devolução' },
    { cls: 'overdue', Icon: ClockIcon, value: overdueCount, label: 'Atrasadas' },
    { cls: 'available', Icon: CheckIcon, value: allReturned.length, label: 'Já devolvidas' },
  ];

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Devoluções</h2>
      </div>

      <div className="stats-grid">
        {summary.map(({ cls, Icon, value, label }) => (
          <div className="stat-card" key={label}>
            <div className={'stat-icon ' + cls}><Icon size={30} /></div>
            <div className="stat-info">
              <h3 className={'stat-value ' + cls}>{value}</h3>
              <p>{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="filters-bar">
        <div className="search-box">
          <SearchIcon />
          <input type="text" placeholder="Buscar por professor, notebook ou item..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="filter-select" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="all">Notebooks e Itens</option>
          <option value="notebook">Somente Notebooks</option>
          <option value="item">Somente Itens</option>
        </select>
      </div>

      <h3 className="returns-subtitle">Aguardando devolução</h3>
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tipo</th><th>Notebook / Item</th><th>Professor</th><th>Saída</th><th>Previsto</th><th>Status</th><th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {pending.map((l) => {
              const s = getStatus(l);
              return (
                <tr key={l.tipo + l.id}>
                  <td><span className="badge badge-tipo">{TIPO_LABEL[l.tipo]}</span></td>
                  <td>{l.nome || 'N/A'}{l.item_patrimonio ? ` (${l.item_patrimonio})` : ''}</td>
                  <td>{l.professor_nome || 'N/A'}</td>
                  <td>{formatDate(l.data_saida)}</td>
                  <td>{formatDate(l.data_prevista_devolucao)}</td>
                  <td><span className={'badge badge-' + s}>{getStatusLabel(s)}</span></td>
                  <td>
                    <button className="btn btn-primary" onClick={() => setReturning(l)}>
                      <ReturnIcon size={16} /> Dar baixa
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {pending.length === 0 && <p className="empty-state">Nada aguardando devolução 🎉</p>}
      </div>

      <h3 className="returns-subtitle">Histórico de devoluções</h3>
      <div className="filters-bar">
        <select className="filter-select" value={condition} onChange={(e) => setCondition(e.target.value)}>
          <option value="all">Todas as Condições</option>
          <option value="Bom">Bom Estado</option>
          <option value="Regular">Estado Regular</option>
          <option value="Danificado">Danificado</option>
          <option value="Manutenção Necessária">Manutenção Necessária</option>
        </select>
      </div>
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tipo</th><th>Notebook / Item</th><th>Professor</th><th>Data Devolução</th><th>Condição</th><th>Observações</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {history.map((r) => (
              <tr key={r.key}>
                <td><span className="badge badge-tipo">{TIPO_LABEL[r.tipo]}</span></td>
                <td>{r.nome || 'N/A'}</td>
                <td>{r.professor_nome || 'N/A'}</td>
                <td>{formatDate(r.data_devolucao)}</td>
                <td>
                  {r.condicao ? <span className={'badge badge-' + getConditionClass(r.condicao)}>{r.condicao}</span> : '-'}
                </td>
                <td title={r.observacoes || ''}>{truncateText(r.observacoes)}</td>
                <td>
                  <div className="table-actions">
                    <button className="btn-icon edit" title="Ver Detalhes" onClick={() => setViewing(r)}><EyeIcon /></button>
                    <button className="btn-icon delete" title="Excluir" onClick={() => remove(r)}><TrashIcon /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {history.length === 0 && <p className="empty-state">Nenhuma devolução registrada</p>}
      </div>

      <ReturnModal loan={returning} itemLoans={store.itemLoans} onClose={() => setReturning(null)} onSaved={refresh} />
      <ViewReturnModal ret={viewing} onClose={() => setViewing(null)} />
    </section>
  );
}
