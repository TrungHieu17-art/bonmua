import { useCallback, useEffect, useRef, useState } from "react";
import { createScene } from "./three/scene.js";
import { drawSkyLetter } from "./api/client.js";
import IntroScreen from "./components/IntroScreen.jsx";
import TopBar from "./components/TopBar.jsx";
import ClickHint from "./components/ClickHint.jsx";
import Brand from "./components/Brand.jsx";
import WishModal from "./components/WishModal.jsx";
import MailboxModal from "./components/MailboxModal.jsx";
import CompanionPanel from "./components/CompanionPanel.jsx";
import "./styles/App.css";

// Dự phòng khi backend tắt hoặc không còn thư. Đây là nội dung tĩnh nên được phép chứa HTML.
const WISHES = [
  "Chúc bạn xinh gái, học giỏi và sớm trở thành phiên bản mà mình theo đuổi",
  "Hãy sống trọn vẹn mọi khoảnh khắc trong đời vì bạn xứng đáng với hạnh phúc mà mình theo đuổi",
  "Sự tiêu cực vô hình là điều không ai tránh khỏi, <strong>Because everyone's mood kept getting worse</strong> có phải bạn nên đi ngủ sớm hơn :))",
  "Mong bạn qua những phôi pha<br>Tìm trong gió cũ bài ca yên bình",
  "Sau một ngày đẫy việc<br>Chúc em tôi giấc lành!<br>Anh vô cùng sung sướng<br>Nếu em mơ thấy anh.",
  "Mong cuộc đời nhẹ nhàng với bạn, và mong bạn dịu dàng hơn với cuộc đời",
];

export default function App() {
  const containerRef = useRef(null);
  const sceneApiRef = useRef(null);

  const [introDone, setIntroDone] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [wishData, setWishData] = useState(null);
  const [wishOpen, setWishOpen] = useState(false);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);

  useEffect(() => {
    const api = createScene(containerRef.current, {
      onLetterOpen: async () => {
        const letter = await drawSkyLetter();
        const data = letter
          ? { title: "Một lời nhắn gửi đến bạn", text: letter.content, tag: "Từ một người lạ, gửi đến bạn đêm Giáng sinh" }
          : (() => {
              const i = Math.floor(Math.random() * WISHES.length);
              return { title: `Lời chúc thứ ${i + 1}`, text: WISHES[i], html: true, tag: "Từ trạm gửi lời nhắn" };
            })();
        setWishData(data);
        requestAnimationFrame(() => setWishOpen(true));
      },
      onMailboxOpen: () => setMailboxOpen(true),
      onCompanionOpen: () => {
        setCompanionOpen(true);
        api.companionSetTalking(true);
        api.companionFocusCamera();
      },
      onIntroFlightDone: () => setHintVisible(true),
      onAudioChange: (playing) => setAudioPlaying(playing),
    });
    sceneApiRef.current = api;
    return () => api.dispose();
  }, []);

  function handleStart() {
    setIntroDone(true);
    sceneApiRef.current?.startExperience();
  }

  function handleCloseWish() {
    sceneApiRef.current?.closeWish();
    setWishOpen(false);
    setTimeout(() => setWishData(null), 450);
  }

  const closeCompanion = useCallback(() => {
    setCompanionOpen(false);
    sceneApiRef.current?.companionRelease();
  }, []);
  const openMailbox = useCallback(() => setMailboxOpen(true), []);
  const closeMailbox = useCallback(() => setMailboxOpen(false), []);
  const handleLetterSent = useCallback(() => {
    setMailboxOpen(false);
    sceneApiRef.current?.launchLetter();
  }, []);

  return (
    <div className="app-root">
      <div className="webgl-container" ref={containerRef} />
      <div className="frost" />
      <Brand visible={introDone} />
      <div className="credits">Model 3D: “Surprised Santa” — Matt Connors (Sketchfab) · “Stag” — Quaternius</div>

      <TopBar
        audioPlaying={audioPlaying}
        onToggleAudio={() => sceneApiRef.current?.toggleAudio()}
        onResetCamera={() => sceneApiRef.current?.resetCamera()}
        onOpenMailbox={openMailbox}
      />
      <ClickHint visible={hintVisible && introDone} />
      <IntroScreen visible={!introDone} onStart={handleStart} />
      <WishModal data={wishData} open={wishOpen} onClose={handleCloseWish} />
      <MailboxModal open={mailboxOpen} onClose={closeMailbox} onLetterSent={handleLetterSent} />
      <CompanionPanel open={companionOpen} onClose={closeCompanion} onOpenMailbox={openMailbox} />
    </div>
  );
}
