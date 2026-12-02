import Modal from './Modal';

// `confirm` = { message, onConfirm } | null
export default function ConfirmModal({ confirm, onClose }) {
  const handle = async () => {
    await confirm.onConfirm();
    onClose();
  };
  return (
    <Modal open={!!confirm} title="Confirmar Exclusão" onClose={onClose} small>
      <p>{confirm?.message}</p>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancelar
        </button>
        <button type="button" className="btn btn-danger" onClick={handle}>
          Excluir
        </button>
      </div>
    </Modal>
  );
}
