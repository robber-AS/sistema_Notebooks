import { useState } from 'react';
import API from '../api';
import Modal from './Modal';
import { formatDate, todayISO } from '../utils/format';

function ReturnForm({ loan, onClose, onSaved }) {
  const today = todayISO();
  const isItem = loan.tipo === 'item';
  const label = isItem ? 'Item' : 'Notebook';
  const [date, setDate] = useState(today);
  const [condicao, setCondicao] = useState('');
  const [observacoes, setObservacoes] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    try {
      const send = loan.tipo === 'item' ? API.returnItemLoan : API.registerReturn;
      await send({ id: loan.id, data_devolucao: date, condicao, observacoes });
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
          <option value="Bom">Bom Estado - Sem danos</option>
          <option value="Regular">Estado Regular - Uso normal</option>
          <option value="Danificado">Danificado - Com avarias</option>
          <option value="Manutenção Necessária">Manutenção Necessária</option>
        </select>
      </div>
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
export default function ReturnModal({ loan, onClose, onSaved }) {
  return (
    <Modal open={!!loan} title={loan ? `Dar baixa — ${loan.tipo === 'item' ? 'Item' : 'Notebook'}` : 'Dar baixa'} onClose={onClose}>
      {loan && <ReturnForm loan={loan} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}
