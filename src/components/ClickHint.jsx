import "./ClickHint.css";

export default function ClickHint({ visible }) {
  return (
    <div className={`click-hint${visible ? " show" : ""}`}>
      Chạm phong thư để đọc lời nhắn · chạm ông già Noel để trò chuyện · chạm hòm thư để viết thư
    </div>
  );
}
