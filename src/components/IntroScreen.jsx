import "./IntroScreen.css";

const STARS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53.7) % 100,
  top: (i * 31.3) % 100,
  delay: (i % 6) * 0.4,
  size: 1 + (i % 3),
}));

const PETALS = Array.from({ length: 10 }, (_, i) => ({
  left: (i * 37.1) % 100,
  delay: (i % 5) * 1.3,
  duration: 9 + (i % 4) * 2,
  drift: (i % 2 ? 1 : -1) * (20 + (i % 3) * 14),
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
      <div className="intro-petals">
        {PETALS.map((p, i) => (
          <span
            key={i}
            className="intro-petal"
            style={{ left: `${p.left}%`, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s`, "--drift": `${p.drift}px` }}
          />
        ))}
      </div>

      <div className="intro-inner">
        <div className="intro-moon" />
        <p className="intro-sub reveal" style={{ animationDelay: "0.15s" }}>
          Đêm hội trăng rằm
        </p>
        <h1 className="reveal" style={{ animationDelay: "0.3s" }}>
          Trung Thu
        </h1>
        <button className="intro-btn reveal" type="button" style={{ animationDelay: "0.5s" }}>
          <i className="fas fa-play" /> Chạm để bắt đầu
        </button>
      </div>
    </div>
  );
}
