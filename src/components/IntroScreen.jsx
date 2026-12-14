import "./IntroScreen.css";

const STARS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53.7) % 100,
  top: (i * 31.3) % 100,
  delay: (i % 6) * 0.4,
  size: 1 + (i % 3),
}));

const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37.1) % 100,
  delay: (i % 7) * 1.1,
  duration: 8 + (i % 5) * 2,
  drift: (i % 2 ? 1 : -1) * (14 + (i % 3) * 12),
  size: 3 + (i % 3) * 2,
}));

export default function IntroScreen({ visible, onStart }) {
  return (
    <div className={`intro${visible ? "" : " hidden"}`} onClick={onStart}>
      <div className="intro-stars">
        {STARS.map((s, i) => (
          <span
            key={i}
            className="intro-star"
            style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.delay}s`, width: s.size, height: s.size }}
          />
        ))}
      </div>
      <div className="intro-flakes">
        {FLAKES.map((p, i) => (
          <span
            key={i}
            className="intro-flake"
            style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s`, "--drift": `${p.drift}px` }}
          />
        ))}
      </div>

      <div className="intro-inner">
        <div className="intro-portal">
          <span className="intro-portal-ring" />
          <svg className="intro-crane" viewBox="0 0 100 120" aria-hidden="true">
            <rect x="44" y="92" width="12" height="16" fill="#8a5a3a" />
            <polygon points="50,34 18,70 82,70" fill="#2f8f5a" />
            <polygon points="50,48 12,92 88,92" fill="#2c7a50" />
            <polygon points="50,22 26,52 74,52" fill="#3aa06a" />
            <polygon points="50,2 55,15 69,15 58,23 62,37 50,29 38,37 42,23 31,15 45,15" fill="#ffd95a" />
            <circle cx="38" cy="62" r="4" fill="#ff5a5a" /><circle cx="60" cy="78" r="4" fill="#ffd96a" /><circle cx="34" cy="84" r="4" fill="#7ad0ff" /><circle cx="64" cy="58" r="3.5" fill="#fff" />
          </svg>
        </div>
        <p className="intro-sub reveal" style={{ animationDelay: "0.15s" }}>
          Đêm Giáng sinh
        </p>
        <h1 className="reveal" style={{ animationDelay: "0.3s" }}>
          Trạm gửi lời nhắn
        </h1>
        <button className="intro-btn reveal" type="button" style={{ animationDelay: "0.5s" }}>
          <i className="fas fa-play" /> Chạm để bắt đầu
        </button>
      </div>
    </div>
  );
}
