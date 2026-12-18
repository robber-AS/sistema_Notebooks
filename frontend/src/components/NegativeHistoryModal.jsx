import Modal from './Modal';
import { formatDate, getStatus } from '../utils/format';

export default function NegativeHistoryModal({ open, onClose, professorNome, emprestimos, onConfirm }) {
  const hoje = new Date().toISOString().slice(0, 10);

  const problemas = emprestimos.filter((l) => {
    const atrasado = !l.data_devolucao && l.data_prevista_devolucao.slice(0, 10) < hoje;
    const danificado = l.data_devolucao && (l.condicao_devolucao === 'Danificado' || l.condicao_devolucao === 'Manutenção Necessária');
    const atrasoDevolvido = l.data_devolucao && l.data_prevista_devolucao && new Date(l.data_devolucao) > new Date(l.data_prevista_devolucao);
    return atrasado || danificado || atrasoDevolvido;
  });

  if (!open || problemas.length === 0) return null;

  return (
    <Modal open={open} title={`Atenção: Histórico Negativo — ${professorNome}`} onClose={onClose} small>
      <p style={{ marginBottom: 12 }}>
        Este professor possui <strong>{problemas.length}</strong> empréstimo(s) com problema(s) no histórico:
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginBottom: 12 }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid #ccc' }}>
            <th style={{ padding: '4px 8px' }}>ID</th>
            <th style={{ padding: '4px 8px' }}>Notebook</th>
            <th style={{ padding: '4px 8px' }}>Previsto</th>
            <th style={{ padding: '4px 8px' }}>Devolução</th>
            <th style={{ padding: '4px 8px' }}>Condição</th>
            <th style={{ padding: '4px 8px' }}>Problema</th>
          </tr>
        </thead>
        <tbody>
          {problemas.map((l) => {
            const atrasado = !l.data_devolucao && l.data_prevista_devolucao.slice(0, 10) < hoje;
            const danificado = l.data_devolucao && (l.condicao_devolucao === 'Danificado' || l.condicao_devolucao === 'Manutenção Necessária');
            const atrasoDevolvido = l.data_devolucao && l.data_prevista_devolucao && new Date(l.data_devolucao) > new Date(l.data_prevista_devolucao);
            let problemaTexto = '';
            if (atrasado) problemaTexto = 'Atrasado';
            else if (danificado) problemaTexto = `Devolvido com ${l.condicao_devolucao}`;
            else if (atrasoDevolvido) problemaTexto = 'Devolução com atraso';
            return (
              <tr key={l.id} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: '4px 8px' }}>{l.id}</td>
                <td style={{ padding: '4px 8px' }}>{l.notebook_nome || 'N/A'}</td>
                <td style={{ padding: '4px 8px' }}>{formatDate(l.data_prevista_devolucao)}</td>
                <td style={{ padding: '4px 8px' }}>{formatDate(l.data_devolucao)}</td>
                <td style={{ padding: '4px 8px' }}>{l.condicao_devolucao || '-'}</td>
                <td style={{ padding: '4px 8px', fontWeight: 'bold', color: '#b30000' }}>{problemaTexto}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p style={{ marginBottom: 16, fontSize: '13px', color: '#666' }}>
        Deseja prosseguir com o novo empréstimo mesmo assim?
      </p>
      <div className="form-actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancelar
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          Confirmar empréstimo
        </button>
      </div>
    </Modal>
  );
}
