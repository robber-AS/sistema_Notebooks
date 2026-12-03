import { useState } from 'react';
import API from '../api';
import Modal from './Modal';
import { formatDate, todayISO } from '../utils/format';

const CONDICOES = [
  ['Bom', 'Bom Estado - Sem danos'],
  ['Regular', 'Estado Regular - Uso normal'],
  ['Danificado', 'Danificado - Com avarias'],
  ['Manutenção Necessária', 'Manutenção Necessária'],
];

function ReturnForm({ loan, itemLoans, onClose, onSaved }) {
  const today = todayISO();
  const isItem = loan.tipo === 'item';
  const label = isItem ? 'Item' : 'Notebook';
  const [date, setDate] = useState(today);
  const [condicao, setCondicao] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Itens em aberto do mesmo professor (só ao devolver notebook). Marcados por padrão.
  const openItems = isItem
    ? []
    : (itemLoans || []).filter((i) => !i.data_devolucao && i.professor_id === loan.professor_id);
  const [picked, setPicked] = useState(() => Object.fromEntries(openItems.map((i) => [i.id, 'Bom'])));
  const toggle = (id) =>
    setPicked((cur) => {
      const next = { ...cur };
      if (id in next) delete next[id];
      else next[id] = 'Bom';
      return next;
    });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (isItem) {
        await API.returnItemLoan({ id: loan.id, data_devolucao: date, condicao, observacoes });
      } else {
        const itens = Object.entries(picked).map(([id, c]) => ({ id: parseInt(id), condicao: c }));
        await API.registerReturn({ id: loan.id, data_devolucao: date, condicao, observacoes, itens });
      }
      alert('✅ Devolução registrada com sucesso');
      onClose();
      onSaved();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="form-group">
        <label>{label}</label>
        <input type="text" readOnly value={loan.nome || loan.notebook_nome || loan.item_nome || 'N/A'} />
      </div>
      <div className="form-group">
        <label>Professor</label>
        <input type="text" readOnly value={loan.professor_nome || 'N/A'} />
      </div>
      <div className="form-group">
        <label>Data de Saída</label>
        <input type="text" readOnly value={formatDate(loan.data_saida)} />
      </div>
      <div className="form-group">
        <label>Data Prevista</label>
        <input type="text" readOnly value={formatDate(loan.data_prevista_devolucao)} />
      </div>
      <div className="form-group">
        <label htmlFor="returnActualDate">Data da Devolução</label>
        <input id="returnActualDate" type="date" required min={loan.data_saida} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="form-group">
        <label htmlFor="returnCondition">Condição do {label}</label>
        <select id="returnCondition" required value={condicao} onChange={(e) => setCondicao(e.target.value)}>
          <option value="">Selecione a condição</option>
          {CONDICOES.map(([v, t]) => (
            <option key={v} value={v}>{t}</option>
          ))}
        </select>
      </div>
      {openItems.length > 0 && (
        <div className="form-group">
          <label>Devolver também os itens deste professor</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {openItems.map((i) => (
              <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 'normal', cursor: 'pointer', flex: 1, minWidth: 160 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={i.id in picked} onChange={() => toggle(i.id)} />
                  {i.item_nome}{i.item_patrimonio ? ` (${i.item_patrimonio})` : ''}
                </label>
                {i.id in picked && (
                  <select
                    style={{ width: 'auto' }}
                    value={picked[i.id]}
                    onChange={(e) => setPicked({ ...picked, [i.id]: e.target.value })}
                  >
                    {CONDICOES.map(([v, t]) => (
                      <option key={v} value={v}>{t}</option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="form-group">
        <label htmlFor="returnObservations">Observações</label>
        <textarea
          id="returnObservations"
          rows={4}
          placeholder={`Descreva o estado do ${label.toLowerCase()}, danos encontrados, acessórios devolvidos, etc.`}
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
        />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Confirmar Devolução</button>
      </div>
    </form>
  );
}

// `loan` = empréstimo a devolver (ou null para fechado)
export default function ReturnModal({ loan, itemLoans, onClose, onSaved }) {
  return (
    <Modal open={!!loan} title={loan ? `Dar baixa — ${loan.tipo === 'item' ? 'Item' : 'Notebook'}` : 'Dar baixa'} onClose={onClose}>
      {loan && <ReturnForm loan={loan} itemLoans={itemLoans} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}
