import "./WishModal.css";

// data.plain = true → văn bản do người dùng viết, chỉ render dạng text.
// Chỉ lời chúc dựng sẵn trong mã nguồn mới được dùng dangerouslySetInnerHTML.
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

        <div className="wish-image-container">
          <img src={data.img} alt="Hình ảnh Trung Thu" />
        </div>

        {data.plain ? <p className="wish-plain">{data.text}</p> : <p dangerouslySetInnerHTML={{ __html: data.text }} />}
        <div className="tag">{data.tag}</div>
      </div>
    </div>
  );
}
