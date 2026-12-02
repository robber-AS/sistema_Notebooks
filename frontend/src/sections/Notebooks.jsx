import { useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import { EditIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { getStateClass } from '../utils/format';

const EMPTY = { marca: '', modelo: '', patrimonio: '', estado: 'Bom', observacoes: '' };

function NotebookForm({ notebook, onClose, onSaved }) {
  const [form, setForm] = useState(notebook ? { ...EMPTY, ...notebook, observacoes: notebook.observacoes || '' } : EMPTY);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const data = {
      marca: form.marca,
      modelo: form.modelo,
      patrimonio: form.patrimonio,
      estado: form.estado,
      observacoes: form.observacoes,
    };
    try {
      if (notebook) {
        await API.updateNotebook(notebook.id, data);
        alert('✅ Notebook atualizado com sucesso');
      } else {
        await API.createNotebook(data);
        alert('✅ Notebook cadastrado com sucesso');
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
        <label htmlFor="notebookBrand">Marca</label>
        <input id="notebookBrand" type="text" placeholder="Ex: Dell, HP, Lenovo" required value={form.marca} onChange={set('marca')} />
      </div>
      <div className="form-group">
        <label htmlFor="notebookModel">Modelo</label>
        <input id="notebookModel" type="text" placeholder="Ex: Inspiron 15, ProBook 450" required value={form.modelo} onChange={set('modelo')} />
      </div>
      <div className="form-group">
        <label htmlFor="notebookPatrimony">Patrimônio</label>
        <input id="notebookPatrimony" type="text" placeholder="Número do patrimônio" required value={form.patrimonio} onChange={set('patrimonio')} />
      </div>
      <div className="form-group">
        <label htmlFor="notebookState">Estado</label>
        <select id="notebookState" required value={form.estado} onChange={set('estado')}>
          {['Bom', 'Regular', 'Ruim', 'Em Manutenção', 'Baixado'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="notebookObservations">Observações</label>
        <textarea id="notebookObservations" rows={3} placeholder="Configurações, estado físico, acessórios, etc." value={form.observacoes} onChange={set('observacoes')} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Salvar</button>
      </div>
    </form>
  );
}

export default function Notebooks({ store, refresh, askDelete }) {
  // false = fechado, null = novo, objeto = edição
  const [editing, setEditing] = useState(false);
  const { notebooks } = store;

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Gerenciar Notebooks</h2>
        <button className="btn btn-primary" onClick={() => setEditing(null)}>
          <PlusIcon /> Adicionar Notebook
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th><th>Marca</th><th>Modelo</th><th>Patrimônio</th><th>Estado</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {notebooks.map((n) => {
              const isLoaned = n.emprestado > 0;
              return (
                <tr key={n.id}>
                  <td>{n.id}</td>
                  <td>{n.marca}</td>
                  <td>{n.modelo}</td>
                  <td>{n.patrimonio}</td>
                  <td><span className={'badge badge-' + getStateClass(n.estado)}>{n.estado}</span></td>
                  <td>
                    <div className="table-actions">
                      <button className="btn-icon edit" title="Editar" onClick={() => setEditing(n)}>
                        <EditIcon />
                      </button>
                      <button
                        className="btn-icon delete"
                        title="Excluir"
                        disabled={isLoaned}
                        style={isLoaned ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        onClick={() =>
                          askDelete('Tem certeza que deseja excluir este notebook?', () => API.deleteNotebook(n.id), 'Notebook excluído com sucesso')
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
        {notebooks.length === 0 && <p className="empty-state">Nenhum notebook cadastrado</p>}
      </div>

      <Modal open={editing !== false} title={editing ? 'Editar Notebook' : 'Adicionar Notebook'} onClose={() => setEditing(false)}>
        <NotebookForm notebook={editing || null} onClose={() => setEditing(false)} onSaved={refresh} />
      </Modal>
    </section>
  );
}
