import "./ClickHint.css";

export default function ClickHint({ visible }) {
  return (
    <div className={`click-hint${visible ? " show" : ""}`}>
      Chạm vào lồng đèn để mở lời chúc · chạm vào chú thỏ để xem nó nhảy
    </div>
  );
}
