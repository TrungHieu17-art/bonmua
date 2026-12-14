import "./Brand.css";

export default function Brand({ visible }) {
  return (
    <div className={`brand${visible ? " show" : ""}`}>
      <svg className="brand-crane" viewBox="0 0 100 100" aria-hidden="true">
        <polygon points="50,4 61,36 95,36 67,57 78,90 50,70 22,90 33,57 5,36 39,36" fill="#ffd95a" />
      </svg>
      <span className="brand-text">
        <b>Trạm gửi lời nhắn</b>
        <small>đêm Giáng sinh</small>
      </span>
    </div>
  );
}
