import { useCallback, useEffect, useState } from "react";
import { api, fetchOptions, setSession, useSession } from "../api/client.js";
import "./MailboxModal.css";

const MAX_LEN = 500;
const STATUS_LABEL = { DRAFT: "Nháp", SENT: "Đã gửi", HIDDEN: "Bị ẩn" };
const ROLE_LABEL = { USER: "Thành viên", MODERATOR: "Kiểm duyệt", ADMIN: "Quản trị" };
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");
const FLIGHT_MS = 4600; // khớp tổng thời gian hoạt ảnh trong MailboxModal.css
const SPARKS = [["-34px", "2.6s"], ["30px", "2.9s"], ["-12px", "3.1s"], ["14px", "3.3s"], ["-40px", "3.5s"], ["38px", "3.7s"]];
const EMPTY = { mine: [], mod: [], adminLetters: [], adminUsers: [] };

// Mọi nội dung người dùng được render bằng text của React — không dùng dangerouslySetInnerHTML.
export default function MailboxModal({ open, onClose }) {
  const session = useSession();
  const [options, setOptions] = useState(null);
  const [view, setView] = useState("box");
  const [authMode, setAuthMode] = useState("login");
  const [flash, setFlash] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(EMPTY);
  const [composer, setComposer] = useState("");
  const [purpose, setPurpose] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [hideReason, setHideReason] = useState({});
  const [flight, setFlight] = useState(null); // { text } khi đang chạy hoạt ảnh gửi thư
  const [unfold, setUnfold] = useState(false);
  const [cred, setCred] = useState({ username: "", password: "" });

  const run = useCallback(async (action, okText) => {
    setFlash(null);
    setLoading(true);
    try {
      await action();
      if (okText) setFlash({ type: "ok", text: okText });
    } catch (err) {
      setFlash({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMine = () => api("/letters/mine").then((r) => setData((d) => ({ ...d, mine: r || [] })));
  const loadMod = () => api("/moderation/letters").then((r) => setData((d) => ({ ...d, mod: r || [] })));
  const loadAdmin = () =>
    Promise.all([api("/admin/letters"), api("/admin/users")]).then(([l, u]) =>
      setData((d) => ({ ...d, adminLetters: l || [], adminUsers: u || [] })),
    );

  const role = session?.role;
  const tabs = [["box", "Hòm thư"]];
  if (role === "MODERATOR" || role === "ADMIN") tabs.push(["mod", "Kiểm duyệt"]);
  if (role === "ADMIN") tabs.push(["admin", "Quản trị"]);
  const activeView = tabs.some(([k]) => k === view) ? view : "box";

  // Mở modal / đổi tab / đổi tài khoản: kiểm tra token và nạp dữ liệu
  useEffect(() => {
    if (!open) return;
    setFlash(null);
    fetchOptions().then(setOptions).catch(() => {});
    if (!session) return;
    run(async () => {
      try {
        await api("/auth/me");
      } catch (e) {
        if (e.status === 401) return; // api() đã bỏ phiên → quay về màn đăng nhập
      }
      await (activeView === "mod" ? loadMod() : activeView === "admin" ? loadAdmin() : loadMine());
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeView, session?.token]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  function resetComposer() {
    setComposer("");
    setPurpose("");
    setEditingId(null);
  }

  function logout() {
    setSession(null);
    setData(EMPTY);
    resetComposer();
    setConfirm(null);
    setFlash(null);
  }

  function submitAuth(e) {
    e.preventDefault();
    run(async () => {
      const r = await api(authMode === "login" ? "/auth/login" : "/auth/register", {
        method: "POST",
        auth: false,
        body: { username: cred.username.trim(), password: cred.password },
      });
      setCred({ username: "", password: "" });
      setView("box");
      setSession({ token: r.token, username: r.username, role: r.role });
    });
  }

  function saveComposer() {
    const content = composer.trim();
    if (!content) return setFlash({ type: "error", text: "Hãy viết gì đó trước đã." });
    if (!purpose) return setFlash({ type: "error", text: "Hãy chọn mục đích của thư: bạn muốn thư giúp người nhận điều gì?" });
    const id = editingId;
    run(
      async () => {
        if (id) await api("/letters/" + id, { method: "PUT", body: { content, purpose } });
        else await api("/letters", { method: "POST", body: { content, purpose } });
        resetComposer();
        await loadMine();
      },
      id ? "Đã lưu chỉnh sửa." : "Đã lưu vào hòm thư dưới dạng nháp. Bấm “Gửi” khi bạn sẵn sàng.",
    );
  }

  /** Gửi thư: panel gập thành thư → vào lồng đèn → bay lên. Chỉ chạy hoạt ảnh khi server đã nhận thư. */
  function sendWithFlight(letter) {
    run(async () => {
      await api("/letters/" + letter.id + "/send", { method: "POST" });
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setFlight({ text: letter.content });
        await new Promise((r) => setTimeout(r, FLIGHT_MS));
        setFlight(null);
        setUnfold(true);
        setTimeout(() => setUnfold(false), 600);
      }
      await loadMine();
    }, "Thư đã bay lên không trung ✨");
  }

  const ask = (text, yesLabel, onYes) => setConfirm({ text, yesLabel, onYes });

  function renderAuth() {
    const isLogin = authMode === "login";
    return (
      <div className="mb-body">
        <h3>Hòm thư Trung Thu</h3>
        <p className="mb-note">Đăng nhập để viết thư gửi lên không trung. Chưa đăng nhập vẫn chạm lồng đèn để đọc thư của người lạ.</p>
        <div className="mb-tabs">
          <button type="button" className={"mb-tab" + (isLogin ? " active" : "")} onClick={() => { setAuthMode("login"); setFlash(null); }}>Đăng nhập</button>
          <button type="button" className={"mb-tab" + (!isLogin ? " active" : "")} onClick={() => { setAuthMode("register"); setFlash(null); }}>Đăng ký</button>
        </div>
        <form className="mb-form" onSubmit={submitAuth}>
          <input type="text" placeholder="Tên đăng nhập" autoComplete="username" maxLength={30} required value={cred.username} onChange={(e) => setCred({ ...cred, username: e.target.value })} />
          <input type="password" placeholder="Mật khẩu" autoComplete={isLogin ? "current-password" : "new-password"} maxLength={72} required value={cred.password} onChange={(e) => setCred({ ...cred, password: e.target.value })} />
          <button className="mb-btn primary" type="submit" disabled={loading}>{isLogin ? "Đăng nhập" : "Tạo tài khoản"}</button>
        </form>
        <FlashBar flash={flash} />
      </div>
    );
  }

  function renderBox() {
    const purposes = options ? options.purposes : [];
    const editing = data.mine.some((l) => l.id === editingId);
    return (
      <div>
        <div className="mb-purpose-box">
          <label>{options ? options.composerQuestion : "Bạn muốn thư gửi cho người cần nó để làm gì?"}</label>
          <select className="mb-input mb-purpose" aria-label="Mục đích của thư" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option value="">{purposes.length ? "— Chọn mục đích —" : "Đang tải các lựa chọn…"}</option>
            {purposes.map((p) => <option key={p.key} value={p.key}>{p.label + " — " + p.hint}</option>)}
          </select>
        </div>
        <textarea className="mb-textarea" maxLength={MAX_LEN} rows={4} value={composer} onChange={(e) => setComposer(e.target.value)} placeholder="Viết một lời nhắn gửi lên không trung… (người nhận sẽ không biết bạn là ai)" />
        <div className="mb-row between">
          <span className="mb-counter">{composer.length}/{MAX_LEN}</span>
          <div className="mb-row">
            {editing && <button type="button" className="mb-btn" onClick={resetComposer}>Hủy sửa</button>}
            <button type="button" className="mb-btn primary" disabled={loading} onClick={saveComposer}>
              <i className={"fas fa-" + (editing ? "check" : "pen")} />{editing ? " Lưu chỉnh sửa" : " Lưu nháp"}
            </button>
          </div>
        </div>
        <h4>Thư đã viết</h4>
        <div className="mb-list">
          {data.mine.length ? data.mine.map((l) => (
            <div className="mb-item" key={l.id}>
              <div className="mb-item-head">
                <span>
                  <span className={"mb-chip " + l.status.toLowerCase()}>{STATUS_LABEL[l.status]}</span>
                  {l.purpose && <span className="mb-chip purpose">{purposes.find((p) => p.key === l.purpose)?.label || l.purpose}</span>}
                </span>
                <small>{fmtTime(l.createdAt)}</small>
              </div>
              <p className="mb-text">{l.content}</p>
              {l.status === "HIDDEN" && l.moderationNote && <p className="mb-reason">{"Lý do ẩn: " + l.moderationNote}</p>}
              <div className="mb-row">
                {l.status === "DRAFT" && (
                  <button type="button" className="mb-btn primary small" onClick={() => ask("Thư sẽ bay lên không trung và người lạ có thể đọc nó (ẩn danh). Gửi đi?", "Gửi lên không trung", () => sendWithFlight(l))}>
                    <i className="fas fa-paper-plane" /> Gửi
                  </button>
                )}
                {l.status !== "HIDDEN" && (
                  <button type="button" className="mb-btn small" onClick={() => { setEditingId(l.id); setComposer(l.content); setPurpose(l.purpose || ""); }}>
                    <i className="fas fa-pen" /> Sửa
                  </button>
                )}
                <button type="button" className="mb-btn danger small" onClick={() => ask("Xóa thư này? Không thể hoàn tác.", "Xóa", () => run(async () => { await api("/letters/" + l.id, { method: "DELETE" }); if (editingId === l.id) resetComposer(); await loadMine(); }, "Đã xóa thư."))}>
                  <i className="fas fa-trash" /> Xóa
                </button>
              </div>
            </div>
          )) : <p className="mb-note">Hòm thư trống. Hãy viết lá thư đầu tiên!</p>}
        </div>
      </div>
    );
  }

  function renderModeration() {
    if (!data.mod.length) return <p className="mb-note">Chưa có thư nào cần xem.</p>;
    return (
      <div className="mb-list">
        {data.mod.map((l) => {
          const hidden = l.status === "HIDDEN";
          return (
            <div className="mb-item" key={l.id}>
              <div className="mb-item-head">
                <span className={"mb-chip " + l.status.toLowerCase()}>{STATUS_LABEL[l.status]}</span>
                <small>{fmtTime(l.sentAt)}</small>
              </div>
              <p className="mb-text">{l.content}</p>
              {hidden && l.moderationNote && <p className="mb-reason">{"Lý do ẩn: " + l.moderationNote}</p>}
              {hidden ? (
                <button type="button" className="mb-btn small" onClick={() => run(async () => { await api("/moderation/letters/" + l.id + "/restore", { method: "PUT" }); await loadMod(); }, "Đã khôi phục thư.")}>
                  <i className="fas fa-undo" /> Khôi phục
                </button>
              ) : (
                <div className="mb-row">
                  <input type="text" className="mb-input" maxLength={200} placeholder="Lý do ẩn (bắt buộc)" value={hideReason[l.id] || ""} onChange={(e) => setHideReason({ ...hideReason, [l.id]: e.target.value })} />
                  <button type="button" className="mb-btn danger small" onClick={() => run(async () => { await api("/moderation/letters/" + l.id + "/hide", { method: "PUT", body: { reason: (hideReason[l.id] || "").trim() } }); setHideReason((h) => { const n = { ...h }; delete n[l.id]; return n; }); await loadMod(); }, "Đã ẩn thư.")}>
                    <i className="fas fa-eye-slash" /> Ẩn
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderAdmin() {
    return (
      <div>
        <h4>{"Tài khoản (" + data.adminUsers.length + ")"}</h4>
        <div className="mb-list">
          {data.adminUsers.map((u) => (
            <div className="mb-item compact" key={u.id}>
              <span><i className="fas fa-user" /> {u.username}</span>
              <select className="mb-input" disabled={u.username === session.username} value={u.role}
                onChange={(e) => run(async () => { await api("/admin/users/" + u.id + "/role", { method: "PUT", body: { role: e.target.value } }); await loadAdmin(); }, "Đã đổi role của " + u.username + ".")}>
                {Object.keys(ROLE_LABEL).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </div>
          ))}
        </div>
        <h4>{"Toàn bộ thư (" + data.adminLetters.length + ")"}</h4>
        <div className="mb-list">
          {data.adminLetters.length ? data.adminLetters.map((l) => (
            <div className="mb-item" key={l.id}>
              <div className="mb-item-head">
                <span className={"mb-chip " + l.status.toLowerCase()}>{STATUS_LABEL[l.status]}</span>
                <small>{"Người gửi: " + l.authorUsername + " · " + fmtTime(l.createdAt)}</small>
              </div>
              <p className="mb-text">{l.content}</p>
              {l.moderationNote && <p className="mb-reason">{"Lý do ẩn: " + l.moderationNote}</p>}
            </div>
          )) : <p className="mb-note">Chưa có thư nào.</p>}
        </div>
      </div>
    );
  }

  function renderApp() {
    return (
      <div className="mb-body">
        <h3>Hòm thư của tôi</h3>
        <div className="mb-user">
          <span><i className="fas fa-user" /> {session.username}</span>
          <span className="mb-chip role">{ROLE_LABEL[session.role] || session.role}</span>
          <button type="button" className="mb-link" onClick={logout}><i className="fas fa-sign-out-alt" /> Đăng xuất</button>
        </div>
        {tabs.length > 1 && (
          <div className="mb-tabs">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" className={"mb-tab" + (activeView === key ? " active" : "")} onClick={() => { setView(key); setConfirm(null); setFlash(null); }}>{label}</button>
            ))}
          </div>
        )}
        <FlashBar flash={flash} />
        {confirm && (
          <div className="mb-confirm" role="alertdialog">
            <p>{confirm.text}</p>
            <div className="mb-row">
              <button type="button" className="mb-btn primary" onClick={() => { const c = confirm; setConfirm(null); c.onYes(); }}>{confirm.yesLabel}</button>
              <button type="button" className="mb-btn" onClick={() => setConfirm(null)}>Hủy</button>
            </div>
          </div>
        )}
        {loading && <p className="mb-note">Đang xử lý…</p>}
        {activeView === "mod" ? renderModeration() : activeView === "admin" ? renderAdmin() : renderBox()}
      </div>
    );
  }

  return (
    <div className={"wish-modal mb-modal" + (open ? " active" : "")} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"wish-card mb-card" + (flight ? " folding" : "") + (unfold ? " unfold" : "")}>
        <button className="close-btn" type="button" aria-label="Đóng" onClick={onClose}><i className="fas fa-times" /></button>
        {session ? renderApp() : renderAuth()}
      </div>
      {flight && (
        <div className="mb-fly" aria-hidden="true">
          <div className="fly-env">
            <div className="fly-paper"><span>{flight.text}</span></div>
            <div className="fly-flap" />
          </div>
          <div className="fly-rise">
            <div className="fly-sway">
              <div className="fly-lantern">
                <span className="loop" /><span className="cap top" /><span className="body" /><span className="cap bottom" /><span className="tassel" />
              </div>
            </div>
          </div>
          {SPARKS.map(([x, d]) => <span key={x} className="fly-spark" style={{ "--x": x, "--d": d }} />)}
        </div>
      )}
    </div>
  );
}

function FlashBar({ flash }) {
  return flash ? <div className={"mb-flash " + flash.type} role="status">{flash.text}</div> : null;
}
