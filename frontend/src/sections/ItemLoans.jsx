import { useEffect, useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import ReturnModal from '../components/ReturnModal';
import { PlusIcon, ReturnIcon, SearchIcon, TrashIcon } from '../components/Icons';
import { formatDate, getStatus, getStatusLabel, todayISO } from '../utils/format';

function ItemLoanForm({ onClose, onSaved }) {
  const [items, setItems] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const today = todayISO();
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const [form, setForm] = useState({
    item_id: '', professor_id: '', data_saida: today,
    data_prevista_devolucao: nextWeek.toISOString().split('T')[0], observacoes: '',
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    Promise.all([API.getItems(true), API.getTeachers()])
      .then(([i, t]) => {
        setItems(i.data);
        setTeachers(t.data.filter((x) => x.ativo == 1));
      })
      .catch((error) => alert('❌ Erro ao carregar opções: ' + error.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await API.createItemLoan({ ...form, item_id: parseInt(form.item_id), professor_id: parseInt(form.professor_id) });
      alert('✅ Empréstimo registrado com sucesso');
      onClose();
      onSaved();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="form-group">
        <label htmlFor="ilItem">Item</label>
        <select id="ilItem" required value={form.item_id} onChange={set('item_id')}>
          <option value="">{items.length ? 'Selecione um item' : 'Nenhum item disponível'}</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>{i.nome}{i.patrimonio ? ` (${i.patrimonio})` : ''}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="ilTeacher">Professor</label>
        <select id="ilTeacher" required value={form.professor_id} onChange={set('professor_id')}>
          <option value="">Selecione um professor</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>{t.nome}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="ilDate">Data de Saída</label>
        <input id="ilDate" type="date" required min={today} value={form.data_saida} onChange={set('data_saida')} />
      </div>
      <div className="form-group">
        <label htmlFor="ilReturn">Data Prevista de Devolução</label>
        <input id="ilReturn" type="date" required min={today} value={form.data_prevista_devolucao} onChange={set('data_prevista_devolucao')} />
      </div>
      <div className="form-group">
        <label htmlFor="ilObs">Observações</label>
        <textarea id="ilObs" rows={2} value={form.observacoes} onChange={set('observacoes')} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Registrar Empréstimo</button>
      </div>
    </form>
  );
}

export default function ItemLoans({ store, refresh, askDelete }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [newOpen, setNewOpen] = useState(false);
  const [returning, setReturning] = useState(null);

  const term = search.toLowerCase();
  const loans = store.itemLoans.filter(
    (l) =>
      (!term || (l.item_nome || '').toLowerCase().includes(term) || (l.professor_nome || '').toLowerCase().includes(term) || String(l.id).includes(term)) &&
      (status === 'all' || getStatus(l) === status)
  );

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Empréstimo de Itens</h2>
        <button className="btn btn-primary" onClick={() => setNewOpen(true)}>
          <PlusIcon /> Novo Empréstimo de Item
        </button>
      </div>

      <div className="filters-bar">
        <div className="search-box">
          <SearchIcon />
          <input type="text" placeholder="Buscar por item ou professor..." value={search} onChange={(e) => setSearch(e.target.value)} />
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
              <th>ID</th><th>Item</th><th>Professor</th><th>Data Saída</th><th>Data Prevista</th><th>Data Devolução</th><th>Status</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((l) => {
              const s = getStatus(l);
              const returned = !!l.data_devolucao;
              return (
                <tr key={l.id}>
                  <td>{l.id}</td>
                  <td>{l.item_nome}{l.item_patrimonio ? ` (${l.item_patrimonio})` : ''}</td>
                  <td>{l.professor_nome}</td>
                  <td>{formatDate(l.data_saida)}</td>
                  <td>{formatDate(l.data_prevista_devolucao)}</td>
                  <td>{formatDate(l.data_devolucao)}</td>
                  <td><span className={'badge badge-' + s}>{getStatusLabel(s)}</span></td>
                  <td>
                    <div className="table-actions">
                      {!returned && (
                        <button className="btn-icon return" title="Dar baixa" onClick={() => setReturning({ ...l, tipo: 'item', nome: l.item_nome })}>
                          <ReturnIcon size={18} />
                        </button>
                      )}
                      <button
                        className="btn-icon delete"
                        title="Excluir"
                        onClick={() => askDelete('Tem certeza que deseja excluir este registro de empréstimo?', () => API.deleteItemLoan(l.id), 'Empréstimo excluído com sucesso')}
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
        {loans.length === 0 && <p className="empty-state">Nenhum empréstimo de item registrado</p>}
      </div>

      <Modal open={newOpen} title="Novo Empréstimo de Item" onClose={() => setNewOpen(false)}>
        <ItemLoanForm onClose={() => setNewOpen(false)} onSaved={refresh} />
      </Modal>
      <ReturnModal loan={returning} onClose={() => setReturning(null)} onSaved={refresh} />
    </section>
  );
}
