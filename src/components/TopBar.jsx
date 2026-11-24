import "./TopBar.css";

export default function TopBar({ audioPlaying, onToggleAudio, onResetCamera, onOpenMailbox }) {
  return (
    <div className="top-bar">
      <button className="icon-btn" id="mailbox-btn" onClick={onOpenMailbox} title="Hòm thư">
        <i className="fas fa-envelope" />
      </button>
      <button className="icon-btn" onClick={onToggleAudio} title="Bật/Tắt Nhạc">
        <i className={`fas ${audioPlaying ? "fa-volume-up" : "fa-music"}`} style={audioPlaying ? undefined : { opacity: 0.5 }} />
      </button>
      <button className="icon-btn" onClick={onResetCamera} title="Góc nhìn ban đầu">
        <i className="fas fa-compress-arrows-alt" />
      </button>
    </div>
  );
}
