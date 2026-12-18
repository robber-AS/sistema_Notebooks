import { useEffect, useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import ReturnModal from '../components/ReturnModal';
import NegativeHistoryModal from '../components/NegativeHistoryModal';
import { PlusIcon, ReturnIcon, SearchIcon, TrashIcon } from '../components/Icons';
import { formatDate, getStatus, getStatusLabel, todayISO } from '../utils/format';

// Abre a janela em branco no clique (evita bloqueio de pop-up) e depois preenche com o termo
function openTermWindow() {
  const win = window.open('', '_blank');
  if (win) win.document.write('<p style="font-family:sans-serif;padding:16px">Gerando termo...</p>');
  return win;
}

async function printTerm(loanId, win) {
  if (!win) {
    alert('❌ Não foi possível abrir o termo. Permita pop-ups neste site.');
    return;
  }
  try {
    const html = await API.getLoanTermHtml(loanId);
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 400);
  } catch (error) {
    win.close();
    alert('❌ ' + error.message);
  }
}

function LoanForm({ onClose, onSaved, loans = [], returns = [] }) {
  const [notebooks, setNotebooks] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const today = todayISO();
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const [form, setForm] = useState({ notebook_id: '', professor_id: '', data_saida: today, data_prevista_devolucao: nextWeek.toISOString().split('T')[0] });
  const [items, setItems] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);
  const [termoAceito, setTermoAceito] = useState(false);
  const [negativeOpen, setNegativeOpen] = useState(false);
  const [negativePending, setNegativePending] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggleItem = (id) =>
    setSelectedItems((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  useEffect(() => {
    Promise.all([API.getNotebooks(true), API.getTeachers(), API.getItems(true)])
      .then(([n, t, i]) => {
        setNotebooks(n.data);
        setTeachers(t.data.filter((x) => x.ativo == 1));
        setItems(i.data);
      })
      .catch((error) => alert('❌ Erro ao carregar opções: ' + error.message));
  }, []);

  const hoje = new Date().toISOString().slice(0, 10);

  const temHistoricoNegativo = (professorId) => {
    return loans.some((l) => {
      if (parseInt(l.professor_id) !== parseInt(professorId)) return false;
      const atrasado = !l.data_devolucao && l.data_prevista_devolucao.slice(0, 10) < hoje;
      const danificado = l.data_devolucao && (l.condicao_devolucao === 'Danificado' || l.condicao_devolucao === 'Manutenção Necessária');
      const atrasoDevolvido = l.data_devolucao && l.data_prevista_devolucao && new Date(l.data_devolucao) > new Date(l.data_prevista_devolucao);
      return atrasado || danificado || atrasoDevolvido;
    });
  };

  const emprestimosNegativos = (professorId) =>
    loans.filter((l) => {
      if (parseInt(l.professor_id) !== parseInt(professorId)) return false;
      const atrasado = !l.data_devolucao && l.data_prevista_devolucao.slice(0, 10) < hoje;
      const danificado = l.data_devolucao && (l.condicao_devolucao === 'Danificado' || l.condicao_devolucao === 'Manutenção Necessária');
      const atrasoDevolvido = l.data_devolucao && l.data_prevista_devolucao && new Date(l.data_devolucao) > new Date(l.data_prevista_devolucao);
      return atrasado || danificado || atrasoDevolvido;
    });

  const criarEmprestimo = async () => {
    try {
      const result = await API.createLoan({
        notebook_id: parseInt(form.notebook_id),
        professor_id: parseInt(form.professor_id),
        data_saida: form.data_saida,
        data_prevista_devolucao: form.data_prevista_devolucao,
        itens: selectedItems,
        termo_assinado: termoAceito,
      });
      alert('✅ Empréstimo registrado com sucesso' + (selectedItems.length ? ` (notebook + ${selectedItems.length} item(ns))` : ''));
      onClose();
      onSaved();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (temHistoricoNegativo(form.professor_id)) {
      setNegativePending(emprestimosNegativos(form.professor_id));
      setNegativeOpen(true);
      return;
    }
    await criarEmprestimo();
  };

  return (
    <>
      <form onSubmit={submit}>
        <div className="form-group">
          <label htmlFor="loanNotebook">Notebook</label>
          <select id="loanNotebook" required value={form.notebook_id} onChange={set('notebook_id')}>
            <option value="">Selecione um notebook</option>
            {notebooks.map((n) => (
              <option key={n.id} value={n.id}>{n.marca} {n.modelo} ({n.patrimonio})</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Itens adicionais (opcional)</label>
          {items.length === 0 ? (
            <p style={{ margin: 0, opacity: 0.7 }}>Nenhum item disponível</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
              {items.map((i) => (
                <label key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 'normal', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={selectedItems.includes(i.id)}
                    onChange={() => toggleItem(i.id)}
                  />
                  {i.nome}{i.patrimonio ? ` (${i.patrimonio})` : ''}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="form-group">
          <label htmlFor="loanTeacher">Professor</label>
          <select id="loanTeacher" required value={form.professor_id} onChange={set('professor_id')}>
            <option value="">Selecione um professor</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>{t.nome}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label htmlFor="loanDate">Data de Saída</label>
          <input id="loanDate" type="date" required min={today} value={form.data_saida} onChange={set('data_saida')} />
        </div>
        <div className="form-group">
          <label htmlFor="returnDate">Data Prevista de Devolução</label>
          <input id="returnDate" type="date" required min={today} value={form.data_prevista_devolucao} onChange={set('data_prevista_devolucao')} />
        </div>
        <div className="form-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 'normal', cursor: 'pointer' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={termoAceito} onChange={(e) => setTermoAceito(e.target.checked)} />
            O professor leu e aceitou o Termo de Responsabilidade
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary">Registrar Empréstimo</button>
        </div>
      </form>
      <NegativeHistoryModal
        open={negativeOpen}
        onClose={() => setNegativeOpen(false)}
        professorNome={teachers.find((t) => String(t.id) === String(form.professor_id))?.nome || 'Professor'}
        emprestimos={negativePending || []}
        onConfirm={() => {
          setNegativeOpen(false);
          criarEmprestimo();
        }}
      />
    </>
  );
}

export default function Loans({ store, refresh, askDelete }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [newOpen, setNewOpen] = useState(false);
  const [returning, setReturning] = useState(null);

  const term = search.toLowerCase();
  const loans = store.loans.filter(
    (l) =>
      (!term ||
        (l.notebook_nome || '').toLowerCase().includes(term) ||
        (l.professor_nome || '').toLowerCase().includes(term) ||
        String(l.id).includes(term)) &&
      (status === 'all' || getStatus(l) === status)
  );

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Gerenciar Empréstimos</h2>
        <button className="btn btn-primary" onClick={() => setNewOpen(true)}>
          <PlusIcon /> Novo Empréstimo
        </button>
      </div>

      <div className="filters-bar">
        <div className="search-box">
          <SearchIcon />
          <input type="text" placeholder="Buscar empréstimos..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="filter-select" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Todos os Status</option>
          <option value="pending">Pendentes</option>
          <option value="returned">Devolvidos</option>
          <option value="overdue">Atrasados</option>
        </select>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th><th>Notebook</th><th>Professor</th><th>Data Saída</th><th>Data Prevista</th><th>Data Devolução</th><th>Status</th><th>Termo</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((l) => {
              const s = getStatus(l);
              const returned = !!l.data_devolucao;
              return (
                <tr key={l.id}>
                  <td>{l.id}</td>
                  <td>{l.notebook_nome || 'N/A'}</td>
                  <td>{l.professor_nome || 'N/A'}</td>
                  <td>{formatDate(l.data_saida)}</td>
                  <td>{formatDate(l.data_prevista_devolucao)}</td>
                  <td>{formatDate(l.data_devolucao)}</td>
                  <td><span className={'badge badge-' + s}>{getStatusLabel(s)}</span></td>
                  <td>{l.termo_assinado ? 'Assinado' : 'Pendente'}</td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="btn-icon"
                        title={l.termo_assinado ? 'Reimprimir Termo' : 'Imprimir Termo de Responsabilidade'}
                        onClick={() => printTerm(l.id, openTermWindow())}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="6 9 6 2 18 2 18 9" />
                          <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                          <rect x="6" y="14" width="12" height="8" />
                        </svg>
                      </button>
                      {!returned && (
                        <button className="btn-icon return" title="Devolver" onClick={() => setReturning(l)}>
                          <ReturnIcon size={18} />
                        </button>
                      )}
                      <button
                        className="btn-icon delete"
                        title="Excluir"
                        disabled={returned}
                        style={returned ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        onClick={() =>
                          askDelete('Tem certeza que deseja excluir este registro de empréstimo?', () => API.deleteLoan(l.id), 'Empréstimo excluído com sucesso')
                        }
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loans.length === 0 && <p className="empty-state">Nenhum empréstimo registrado</p>}
      </div>

      <Modal open={newOpen} title="Novo Empréstimo" onClose={() => setNewOpen(false)}>
        <LoanForm onClose={() => setNewOpen(false)} onSaved={refresh} loans={store.loans} returns={store.returns} />
      </Modal>
      <ReturnModal loan={returning} itemLoans={store.itemLoans} onClose={() => setReturning(null)} onSaved={refresh} />
    </section>
  );
}
