import { useState, useRef } from 'react';
import API from '../api';
import Modal from '../components/Modal';
import { EditIcon, PlusIcon, TrashIcon, UploadIcon } from '../components/Icons';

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

function parseCSV(text) {
  const linhas = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (linhas.length === 0) return [];
  const cabecalho = linhas[0].split(',').map((c) => c.trim().replace(/"/g, ''));
  const dados = [];
  for (let i = 1; i < linhas.length; i++) {
    const valores = linhas[i].split(',').map((v) => v.trim().replace(/"/g, ''));
    const obj = {};
    cabecalho.forEach((chave, idx) => {
      obj[chave] = valores[idx] || '';
    });
    dados.push(obj);
  }
  return dados;
}

export default function Teachers({ store, refresh, askDelete }) {
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [previewMsg, setPreviewMsg] = useState('');
  const [importModalKey, setImportModalKey] = useState(0);
  const fileInputRef = useRef(null);
  const { teachers } = store;

  const remove = (t) => {
    if (t.total_emprestimos > 0) {
      alert(`❌ Não é possível excluir "${t.nome}". Possui ${t.total_emprestimos} empréstimo(s). Finalize ou exclua os empréstimos antes.`);
      return;
    }
    askDelete('Tem certeza que deseja excluir este professor?', () => API.deleteTeacher(t.id), 'Professor excluído com sucesso');
  };

  const handleCsvChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setCsvFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const professores = parseCSV(ev.target.result);
        setPreview(professores);
        const validos = professores.filter((p) => p.nome && p.matricula && p.disciplina && p.telefone);
        const invalidos = professores.length - validos.length;
        let msg = `${professores.length} professor(es) encontrado(s) no arquivo.`;
        if (invalidos > 0) msg += ` ${invalidos} não passarão pela validação.`;
        setPreviewMsg(msg);
      } catch (err) {
        setPreviewMsg('Erro ao processar o CSV.');
        setPreview([]);
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const openImportModal = () => {
    setImportModalKey((k) => k + 1);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setCsvFile(null);
    setPreview([]);
    setPreviewMsg('');
    setImporting(true);
  };

  const closeImportModal = () => {
    setImporting(false);
    setCsvFile(null);
    setPreview([]);
    setPreviewMsg('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImport = async () => {
    if (!csvFile) return;
    try {
      const validos = preview.filter((p) => p.nome && p.matricula && p.disciplina && p.telefone);
      const result = await API.importTeachers({ professores: validos });
      alert('✅ ' + result.message);
      if (result.data.erros && result.data.erros.length) {
        alert('⚠️ Erros: ' + result.data.erros.join('; '));
      }
      closeImportModal();
      refresh();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  return (
    <section className="content-section active">
      <div className="section-header">
        <h2>Gerenciar Professores</h2>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button className="btn btn-secondary" onClick={openImportModal}>
            <UploadIcon /> Importar em Massa
          </button>
          <button className="btn btn-primary" onClick={() => setEditing(null)}>
            <PlusIcon /> Adicionar Professor
          </button>
        </div>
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

      <Modal open={importing} title="Importar Professores em Massa (CSV)" onClose={() => setImporting(false)}>
        <div className="form-group">
          <label htmlFor="importTeachersFile">Arquivo CSV</label>
          <input id="importTeachersFile" type="file" accept=".csv" onChange={handleCsvChange} />
          <p style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: 4 }}>
            Colunas esperadas: nome, matricula, disciplina, telefone, email, observacoes
          </p>
        </div>
        {preview.length > 0 && (
          <>
            <p style={{ fontSize: '0.9rem', margin: '16px 0 8px 0' }}>{previewMsg}</p>
            <div style={{ maxHeight: 300, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--panel-light)' }}>
              <table className="data-table" style={{ fontSize: '0.85rem' }}>
                <thead>
                  <tr>
                    <th>#</th><th>Nome</th><th>Matrícula</th><th>Disciplina</th><th>Telefone</th><th>E-mail</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((p, i) => {
                    const matriculaDuplicada = preview.filter((pp) => pp.matricula === p.matricula).length > 1;
                    const valido = p.nome && p.matricula && p.disciplina && p.telefone && !matriculaDuplicada;
                    const status = valido ? 'Válido' : matriculaDuplicada ? 'Matrícula duplicada' : 'Campos obrigatórios ausentes';
                    return (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{p.nome || '-'}</td>
                        <td>{p.matricula || '-'}</td>
                        <td>{p.disciplina || '-'}</td>
                        <td>{p.telefone || '-'}</td>
                        <td>{p.email || '-'}</td>
                        <td>
                          <span style={{ fontSize: '0.78rem', color: valido ? 'var(--success)' : 'var(--danger)' }}>{status}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setImporting(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleImport}
                disabled={preview.filter((p) => p.nome && p.matricula && p.disciplina && p.telefone).length === 0}
              >
                Importar
              </button>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
