import { useState } from 'react';
import API from '../api';
import Modal from './Modal';
import { AlertTriangleIcon } from '../components/Icons';

export default function LimpezaTesteModal({ open, onClose, onFinished }) {
  const [executando, setExecutando] = useState(false);
  const [resultado, setResultado] = useState(null);

  const executar = async () => {
    setExecutando(true);
    setResultado(null);
    try {
      const result = await API.limpezaTeste();
      setResultado({ tipo: 'sucesso', mensagem: result.message || 'Limpeza concluída com sucesso.' });
      if (onFinished) onFinished(result);
    } catch (error) {
      setResultado({ tipo: 'erro', mensagem: error.message || 'Erro ao executar limpeza.' });
    } finally {
      setExecutando(false);
    }
  };

  if (!open) return null;

  return (
    <Modal open={open} title="Limpeza de Banco — Ambiente de Teste" onClose={onClose} small>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <AlertTriangleIcon size={24} style={{ color: 'var(--warning)' }} />
        <span style={{ fontWeight: 600, color: 'var(--warning)' }}>Atenção: operação destrutiva</span>
      </div>

      <p style={{ marginBottom: 12, fontSize: '14px' }}>
        Esta ação irá <strong>apagar todos os empréstimos, devoluções, itens emprestados e manutenções</strong> do banco de dados.
      </p>

      <p style={{ marginBottom: 16, fontSize: '14px', color: 'var(--info-text)' }}>
        Serão mantidos apenas:<br />
        • 1 notebook (id 1)<br />
        • 1 item — Controle Remoto (id 1)<br />
        • 1 professor — Professor Teste (id 1)<br />
        Estrutura (tabelas, triggers, views) não é alterada.
      </p>

      {resultado && (
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            marginBottom: 16,
            fontSize: '13px',
            background: resultado.tipo === 'sucesso' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
            color: resultado.tipo === 'sucesso' ? 'var(--success)' : 'var(--danger)',
            border: `1px solid ${resultado.tipo === 'sucesso' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          }}
        >
          {resultado.mensagem}
        </div>
      )}

      <div className="form-actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onClose}
          disabled={executando}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={executar}
          disabled={executando}
        >
          {executando ? 'Executando...' : 'Confirmar Limpeza'}
        </button>
      </div>
    </Modal>
  );
}
