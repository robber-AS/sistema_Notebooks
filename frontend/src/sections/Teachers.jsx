import { useState } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import { EditIcon, PlusIcon, TrashIcon } from '../components/Icons';

const EMPTY = { nome: '', matricula: '', disciplina: '', telefone: '' };

function TeacherForm({ teacher, onClose, onSaved }) {
  const [form, setForm] = useState(
    teacher ? { nome: teacher.nome, matricula: teacher.matricula, disciplina: teacher.disciplina, telefone: teacher.telefone } : EMPTY
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (teacher) {
        await API.updateTeacher(teacher.id, form);
        alert('✅ Professor atualizado com sucesso');
      } else {
        await API.createTeacher(form);
        alert('✅ Professor cadastrado com sucesso');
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
        <label htmlFor="teacherName">Nome Completo</label>
        <input id="teacherName" type="text" placeholder="Nome do professor" required value={form.nome} onChange={set('nome')} />
      </div>
      <div className="form-group">
        <label htmlFor="teacherRegistration">Matrícula</label>
        <input id="teacherRegistration" type="text" placeholder="Número da matrícula" required value={form.matricula} onChange={set('matricula')} />
      </div>
      <div className="form-group">
        <label htmlFor="teacherSubject">Disciplina</label>
        <input id="teacherSubject" type="text" placeholder="Ex: Matemática, Português" required value={form.disciplina} onChange={set('disciplina')} />
      </div>
      <div className="form-group">
        <label htmlFor="teacherPhone">Telefone</label>
        <input id="teacherPhone" type="tel" placeholder="(00) 00000-0000" required value={form.telefone} onChange={set('telefone')} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Salvar</button>
      </div>
    </form>
  );
}

export default function Teachers({ store, refresh, askDelete }) {
  const [editing, setEditing] = useState(false);
  const { teachers } = store;

  const remove = (t) => {
    if (t.total_emprestimos > 0) {
      alert(`❌ Não é possível excluir "${t.nome}". Possui ${t.total_emprestimos} empréstimo(s). Finalize ou exclua os empréstimos antes.`);
      return;
    }
    askDelete('Tem certeza que deseja excluir este professor?', () => API.deleteTeacher(t.id), 'Professor excluído com sucesso');
  };

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Gerenciar Professores</h2>
        <button className="btn btn-primary" onClick={() => setEditing(null)}>
          <PlusIcon /> Adicionar Professor
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th><th>Nome</th><th>Matrícula</th><th>Disciplina</th><th>Telefone</th><th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {teachers.map((t) => {
              const hasLoans = t.total_emprestimos > 0;
              return (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{t.nome}</td>
                  <td>{t.matricula}</td>
                  <td>{t.disciplina}</td>
                  <td>{t.telefone}</td>
                  <td>
                    <div className="table-actions">
                      <button className="btn-icon edit" title="Editar" onClick={() => setEditing(t)}>
                        <EditIcon />
                      </button>
                      <button
                        className="btn-icon delete"
                        title={hasLoans ? 'Possui empréstimos' : 'Excluir'}
                        disabled={hasLoans}
                        style={hasLoans ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        onClick={() => remove(t)}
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
        {teachers.length === 0 && <p className="empty-state">Nenhum professor cadastrado</p>}
      </div>

      <Modal open={editing !== false} title={editing ? 'Editar Professor' : 'Adicionar Professor'} onClose={() => setEditing(false)}>
        <TeacherForm teacher={editing || null} onClose={() => setEditing(false)} onSaved={refresh} />
      </Modal>
    </section>
  );
}
