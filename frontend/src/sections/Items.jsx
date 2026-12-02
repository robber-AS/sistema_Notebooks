import { useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import { EditIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { getStateClass } from '../utils/format';

const EMPTY = { nome: '', descricao: '', patrimonio: '', estado: 'Bom' };

function ItemForm({ item, onClose, onSaved }) {
  const [form, setForm] = useState(
    item ? { nome: item.nome, descricao: item.descricao || '', patrimonio: item.patrimonio || '', estado: item.estado } : EMPTY
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (item) {
        await API.updateItem(item.id, form);
        alert('✅ Item atualizado com sucesso');
      } else {
        await API.createItem(form);
        alert('✅ Item cadastrado com sucesso');
      }
      onClose();
      onSaved();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="form-group">
        <label htmlFor="itemName">Nome do Item</label>
        <input id="itemName" type="text" placeholder="Ex: Controle Remoto, Cabo HDMI, Projetor" required value={form.nome} onChange={set('nome')} />
      </div>
      <div className="form-group">
        <label htmlFor="itemPatrimony">Patrimônio / Identificação (opcional)</label>
        <input id="itemPatrimony" type="text" placeholder="Ex: CR-001" value={form.patrimonio} onChange={set('patrimonio')} />
      </div>
      <div className="form-group">
        <label htmlFor="itemState">Estado</label>
        <select id="itemState" value={form.estado} onChange={set('estado')}>
          {['Bom', 'Regular', 'Ruim', 'Em Manutenção', 'Baixado'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="itemDesc">Descrição</label>
        <textarea id="itemDesc" rows={3} placeholder="Detalhes, acessórios, observações..." value={form.descricao} onChange={set('descricao')} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Salvar</button>
      </div>
    </form>
  );
}

export default function Items({ store, refresh, askDelete }) {
  const [editing, setEditing] = useState(false);
  const { items } = store;

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Itens para Empréstimo</h2>
        <button className="btn btn-primary" onClick={() => setEditing(null)}>
          <PlusIcon /> Adicionar Item
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th><th>Item</th><th>Patrimônio</th><th>Descrição</th><th>Estado</th><th>Situação</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const loaned = i.emprestado > 0;
              return (
                <tr key={i.id}>
                  <td>{i.id}</td>
                  <td>{i.nome}</td>
                  <td>{i.patrimonio || '-'}</td>
                  <td title={i.descricao || ''}>{i.descricao ? (i.descricao.length > 30 ? i.descricao.slice(0, 30) + '...' : i.descricao) : '-'}</td>
                  <td><span className={'badge badge-' + getStateClass(i.estado)}>{i.estado}</span></td>
                  <td><span className={'badge badge-' + (loaned ? 'pending' : 'returned')}>{loaned ? 'Emprestado' : 'Disponível'}</span></td>
                  <td>
                    <div className="table-actions">
                      <button className="btn-icon edit" title="Editar" onClick={() => setEditing(i)}>
                        <EditIcon />
                      </button>
                      <button
                        className="btn-icon delete"
                        title="Excluir"
                        disabled={loaned}
                        style={loaned ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        onClick={() => askDelete('Tem certeza que deseja excluir este item?', () => API.deleteItem(i.id), 'Item excluído com sucesso')}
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
        {items.length === 0 && <p className="empty-state">Nenhum item cadastrado. Clique em "Adicionar Item" para começar.</p>}
      </div>

      <Modal open={editing !== false} title={editing ? 'Editar Item' : 'Adicionar Item'} onClose={() => setEditing(false)}>
        <ItemForm item={editing || null} onClose={() => setEditing(false)} onSaved={refresh} />
      </Modal>
    </section>
  );
}
