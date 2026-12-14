import { useCallback, useEffect, useRef, useState } from "react";
import { api, fetchOptions, fetchSpeech } from "../api/client.js";
import "./CompanionPanel.css";

// Hộp thoại của AI "Ông già Noel". Menu/tâm trạng lấy từ GET /companion/options.
// Nội dung thư và lời AI là văn bản của người khác → luôn render dạng text React.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
// Giọng "vỗ về, nhẹ nhàng"
const SOFT_RATE = 0.82; // chậm hơn bình thường (1.0)
const SOFT_PITCH = 1.0;
const SENTENCE_PAUSE_MS = 450;

/** Bỏ emoji/ký tự lạ làm giọng đọc vấp. */
const cleanText = (t) => t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\uFE0F]/gu, "").replace(/\s+/g, " ").trim();
const splitSentences = (t) => {
  const c = cleanText(t);
  return (c.match(/[^.!?…\n]+[.!?…]*/g) || [c]).map((s) => s.trim()).filter(Boolean);
};

/** Ưu tiên giọng tiếng Việt nữ, "Natural/Online" (vd. Microsoft HoaiMy Online (Natural)). */
function pickVoice() {
  if (!canSpeak) return undefined;
  const vi = window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("vi"));
  const score = (v) =>
    (/natural|online/i.test(v.name) ? 4 : 0) + (/hoai\s?my|female|nữ/i.test(v.name) ? 3 : 0) - (/nam\s?minh|male\b/i.test(v.name) ? 2 : 0);
  return [...vi].sort((x, y) => score(y) - score(x))[0];
}
const FALLBACK = { name: "Ông già Noel", menu: [], moods: [] };

export default function CompanionPanel({ open, onClose, onOpenMailbox }) {
  const [options, setOptions] = useState(null);
  const [log, setLog] = useState([]); // [{ who: "npc" | "me", text }]
  const [letters, setLetters] = useState([]);
  const [readingIndex, setReadingIndex] = useState(-1);
  const [step, setStep] = useState("menu"); // menu | mood | thinking | askRead | reading | done | nothing | offline
  const [typing, setTyping] = useState("");

  const stepRef = useRef("menu");
  const lettersRef = useRef([]);
  const lastRef = useRef(null); // { payload, label }
  const speechToken = useRef(0);
  const audioRef = useRef(null); // đang phát MP3 của Azure
  const optionsRef = useRef(null);
  const logEl = useRef(null);

  const go = (s) => {
    stepRef.current = s;
    setStep(s);
  };
  const say = (text) => setLog((l) => [...l, { who: "npc", text }]);
  const me = (text) => setLog((l) => [...l, { who: "me", text }]);
  const name = options?.name || "Ông già Noel";

  const stopSpeaking = useCallback(() => {
    speechToken.current++;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (canSpeak) window.speechSynthesis.cancel();
  }, []);

  // Giọng trình duyệt (dự phòng khi backend chưa bật Azure hoặc lỗi).
  // Cài đặt "vỗ về": giọng nữ Natural (HoaiMy) nếu có, đọc chậm, từng câu một và nghỉ giữa các câu.
  function speakBrowser(text, token) {
    const voice = pickVoice();
    const sentences = splitSentences(text);
    return (async () => {
      for (const s of sentences) {
        if (token !== speechToken.current) return false;
        await speakOne(s, voice, token);
        if (token !== speechToken.current) return false;
        await sleep(SENTENCE_PAUSE_MS);
      }
      return token === speechToken.current;
    })();
  }

  function speakOne(text, voice, token) {
    return new Promise((resolve) => {
      if (!canSpeak) return resolve();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "vi-VN";
      utter.rate = SOFT_RATE;
      utter.pitch = SOFT_PITCH;
      if (voice) utter.voice = voice;
      let finished = false;
      let watchdog;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        resolve();
      };
      // Một số trình duyệt không bắn sự kiện kết thúc: đừng để hội thoại treo mãi
      watchdog = setTimeout(done, 4000 + text.length * 150);
      utter.onend = done;
      utter.onerror = done;
      if (token === speechToken.current) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      } else done();
    });
  }

  function playBlob(blob, token) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      let finished = false;
      let watchdog;
      const done = (ok) => {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        URL.revokeObjectURL(url);
        if (audioRef.current === audio) audioRef.current = null;
        resolve(ok && token === speechToken.current);
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      // phòng khi không có sự kiện kết thúc (tab ẩn, chặn autoplay...)
      watchdog = setTimeout(() => done(true), 120000);
      audio.play().catch(() => done(false));
    });
  }

  /** Đọc to một đoạn: ưu tiên MP3 Azure (pending = lời gọi fetchSpeech đã bắt đầu sớm), lỗi thì dùng giọng trình duyệt. */
  async function speak(text, pending) {
    const token = ++speechToken.current;
    const blob = await (pending ?? fetchSpeech(text));
    if (token !== speechToken.current) return false; // đã dừng trong lúc tải
    if (blob) {
      const ok = await playBlob(blob, token);
      if (ok || token !== speechToken.current) return ok;
    }
    return speakBrowser(text, token);
  }

  // Mở panel → khởi tạo hội thoại; đóng → dừng đọc
  useEffect(() => {
    if (!open) {
      stopSpeaking();
      return;
    }
    let cancelled = false;
    setLog([]);
    setLetters([]);
    lettersRef.current = [];
    setReadingIndex(-1);
    setTyping("");
    lastRef.current = null;
    fetchOptions()
      .then((o) => {
        if (cancelled) return;
        optionsRef.current = o;
        setOptions(o);
        go("menu");
        say(o.greeting);
      })
      .catch((err) => {
        if (cancelled) return;
        const o = optionsRef.current || FALLBACK;
        optionsRef.current = o;
        setOptions(o);
        go("offline");
        say("Ông già Noel đang ngủ gật, chưa nghe được bạn (" + err.message + ")");
      });
    return () => {
      cancelled = true;
    };
  }, [open, stopSpeaking]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (logEl.current) logEl.current.scrollTop = logEl.current.scrollHeight;
  }, [log]);

  useEffect(() => {
    if (canSpeak) window.speechSynthesis.getVoices(); // giọng đọc nạp bất đồng bộ
  }, []);

  function close() {
    stopSpeaking();
    onClose();
  }

  function goMood() {
    stopSpeaking();
    setLetters([]);
    lettersRef.current = [];
    setReadingIndex(-1);
    setTyping("");
    go("mood");
    say(optionsRef.current.moodQuestion);
  }

  function onMenu(id) {
    if (id === "read_letters") goMood();
  }

  async function askLetters(payload, label) {
    me(label);
    go("thinking");
    lastRef.current = { payload, label };
    say(name + " đang lắng nghe bạn…");
    try {
      const [reply] = await Promise.all([api("/companion/read-letters", { method: "POST", body: payload, timeout: 12000 }), sleep(700)]);
      const ls = reply.letters || [];
      setLetters(ls);
      lettersRef.current = ls;
      say(reply.intro);
      if (!ls.length) {
        say("Nhưng bầu trời đêm nay còn vắng thư quá. Hay là bạn viết bức thư đầu tiên gửi lên đó nhé?");
        go("nothing");
      } else {
        say(reply.matched ? "Đây là vài lời nhắn dành cho bạn 💌" : "Chưa có thư nào đúng tâm trạng này, nhưng mình có vài lời nhắn khác dành cho bạn 💌");
        say("Bạn có muốn mình đọc lên không?");
        go("askRead");
      }
    } catch (err) {
      say(err.status === 429 ? err.message : "Ôi, mình nghe không rõ (" + err.message + ")");
      go("offline");
    }
  }

  function sendTyped() {
    const text = typing.trim();
    if (!text) return;
    setTyping("");
    askLetters({ mood: text }, text);
  }

  async function readAloud() {
    me("Đọc lên cho mình nghe");
    go("reading");
    const list = lettersRef.current;
    const firstBlob = await fetchSpeech(list[0].content);
    if (stepRef.current !== "reading") return;
    if (!firstBlob && !canSpeak) {
      say("Trình duyệt này chưa hỗ trợ đọc thành tiếng, mình để thư ở đây cho bạn tự đọc nhé.");
      go("done");
      setReadingIndex(-1);
      return;
    }
    if (!firstBlob) {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length && !voices.some((v) => v.lang && v.lang.toLowerCase().startsWith("vi"))) {
        say("(Máy bạn chưa có giọng đọc tiếng Việt nên giọng có thể hơi lạ.)");
      }
    }
    let pending = Promise.resolve(firstBlob);
    for (let i = 0; i < list.length; i++) {
      setReadingIndex(i);
      const current = pending;
      pending = i + 1 < list.length ? fetchSpeech(list[i + 1].content) : null; // tải trước thư kế tiếp
      const finished = await speak(list[i].content, current);
      if (!finished || stepRef.current !== "reading") return; // người dùng dừng / đóng
      await sleep(500);
    }
    setReadingIndex(-1);
    go("done");
    say("Hết rồi. Mong những lời nhắn ấy làm bạn thấy nhẹ lòng hơn. Bạn thấy sao?");
  }

  function stopReading() {
    stopSpeaking();
    setReadingIndex(-1);
    go("done");
    say("Mình dừng ở đây nhé. Bạn muốn làm gì tiếp?");
  }

  function selfRead() {
    me("Mình tự đọc");
    go("done");
    setReadingIndex(-1);
    say("Được thôi, bạn cứ đọc thong thả nhé. Cần gì cứ gọi mình.");
  }

  function moreLetters() {
    if (lastRef.current) askLetters(lastRef.current.payload, "Nghe thêm thư khác nhé");
    else goMood();
  }

  function retry() {
    if (lastRef.current) askLetters(lastRef.current.payload, lastRef.current.label);
    else {
      // chưa có options → tải lại
      go("thinking");
      fetchOptions()
        .then((o) => {
          optionsRef.current = o;
          setOptions(o);
          go("menu");
          say(o.greeting);
        })
        .catch((err) => {
          say("Vẫn chưa kết nối được (" + err.message + ")");
          go("offline");
        });
    }
  }

  const btn = (label, onClick, kind) => (
    <button key={typeof label === "string" ? label : kind + onClick.name} type="button" className={"mb-btn" + (kind ? " " + kind : "")} onClick={onClick}>
      {label}
    </button>
  );

  function actions() {
    const o = options || FALLBACK;
    switch (step) {
      case "menu":
        return [...o.menu.map((m) => btn(m.label, () => onMenu(m.id), "primary")), btn("Để lúc khác nhé", close)];
      case "mood":
        return [
          ...o.moods.map((m) => btn(m.label, () => askLetters({ purpose: m.purpose }, m.label))),
          <div className="cc-typed" key="typed">
            <input type="text" className="mb-input" maxLength={200} value={typing} placeholder="Hoặc kể cho mình nghe…"
              onChange={(e) => setTyping(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sendTyped(); } }} />
            <button type="button" className="mb-btn primary" aria-label="Gửi" onClick={sendTyped}><i className="fas fa-paper-plane" /></button>
          </div>,
        ];
      case "thinking":
        return [<span className="cc-dots" key="dots">…</span>];
      case "askRead":
        return [btn(<><i className="fas fa-volume-up" /> Đọc lên cho mình nghe</>, readAloud, "primary"), btn("Mình tự đọc", selfRead)];
      case "reading":
        return [btn(<><i className="fas fa-stop" /> Dừng đọc</>, stopReading)];
      case "done":
        return [btn("Nghe thêm thư khác", moreLetters, "primary"), btn("Đổi tâm trạng", goMood), btn("Cảm ơn bạn", close)];
      case "nothing":
        return [btn("Mở hòm thư để viết", () => { close(); onOpenMailbox(); }, "primary"), btn("Đóng", close)];
      case "offline":
        return [btn("Thử lại", retry, "primary"), btn("Đóng", close)];
      default:
        return [];
    }
  }

  return (
    <div className={"cc-panel" + (open ? " active" : "")} aria-hidden={!open} inert={open ? undefined : ""}>
      <div className="cc-head">
        <span className="cc-name"><i className="fas fa-moon" /> {name}</span>
        <button className="close-btn cc-close" type="button" aria-label="Đóng" onClick={close}><i className="fas fa-times" /></button>
      </div>
      <div className="cc-body">
        <div className="cc-log" ref={logEl}>
          {log.slice(-4).map((m, i) => <div key={log.length - 4 + i} className={"cc-bubble " + m.who}>{m.text}</div>)}
        </div>
        {letters.length > 0 && (step === "reading" || step === "done") && (
          <div className="cc-letters">
            {letters.map((l, i) => (
              <div key={l.id ?? i} className={"cc-letter" + (i === readingIndex ? " reading" : "")}>
                <span className="cc-letter-icon"><i className="fas fa-envelope-open-text" /></span>
                <p>{l.content}</p>
              </div>
            ))}
          </div>
        )}
        <div className="cc-actions">{actions()}</div>
      </div>
    </div>
  );
}
