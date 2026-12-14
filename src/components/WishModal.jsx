import "./WishModal.css";

// Thư của người lạ / AI luôn render dạng text. Chỉ 6 lời chúc có sẵn trong mã nguồn (data.html === true) mới dùng innerHTML.
export default function WishModal({ data, open, onClose }) {
  if (!data) return null;

  return (
    <div
      className={`wish-modal${open ? " active" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wish-card">
        <button className="close-btn" onClick={onClose} aria-label="Đóng">
          <i className="fas fa-times" />
        </button>
        <h3>{data.title}</h3>

        <div className="wish-crane" aria-hidden="true">
          <svg viewBox="0 0 120 80" width="132" height="88">
            <rect x="12" y="14" width="96" height="58" rx="5" fill="#d8383a" />
            <polygon points="12,14 108,14 60,48" fill="#b52a2e" />
            <polygon points="12,72 56,40 64,40 108,72" fill="#e04a4a" />
            <circle cx="60" cy="46" r="9" fill="#ffd95a" />
            <polygon points="60,40 62,45 67,45 63,48 65,53 60,50 55,53 57,48 53,45 58,45" fill="#e0a020" />
          </svg>
        </div>

        {data.html ? <p className="wish-plain" dangerouslySetInnerHTML={{ __html: data.text }} /> : <p className="wish-plain">{data.text}</p>}
        <div className="tag">{data.tag}</div>
      </div>
    </div>
  );
}
