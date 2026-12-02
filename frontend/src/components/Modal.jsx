// Modal controlado. O conteúdo só é montado quando aberto, então os formulários
// internos reiniciam o estado a cada abertura.
export default function Modal({ open, title, onClose, small = false, children }) {
  if (!open) return null;
  return (
    <div className="modal active" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal-content' + (small ? ' modal-small' : '')}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
