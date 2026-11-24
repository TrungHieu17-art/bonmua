import { useCallback, useEffect, useRef, useState } from "react";
import { createScene } from "./three/scene.js";
import { drawSkyLetter } from "./api/client.js";
import IntroScreen from "./components/IntroScreen.jsx";
import TopBar from "./components/TopBar.jsx";
import ClickHint from "./components/ClickHint.jsx";
import WishModal from "./components/WishModal.jsx";
import MailboxModal from "./components/MailboxModal.jsx";
import CompanionPanel from "./components/CompanionPanel.jsx";
import "./styles/App.css";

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
      onWishOpen: async (payload) => {
        // Thử lấy thư thật của người lạ; lỗi/trống → dùng lời chúc dựng sẵn
        const letter = await drawSkyLetter();
        const data = letter
          ? { ...payload, title: "Thư từ không trung", text: letter.content, tag: "Một người lạ gửi lên không trung", plain: true }
          : payload;
        setWishData(data);
        requestAnimationFrame(() => setWishOpen(true));
      },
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

  return (
    <div className="app-root">
      <div className="webgl-container" ref={containerRef} />

      <TopBar
        audioPlaying={audioPlaying}
        onToggleAudio={() => sceneApiRef.current?.toggleAudio()}
        onResetCamera={() => sceneApiRef.current?.resetCamera()}
        onOpenMailbox={openMailbox}
      />
      <ClickHint visible={hintVisible && introDone} />
      <IntroScreen visible={!introDone} onStart={handleStart} />
      <WishModal data={wishData} open={wishOpen} onClose={handleCloseWish} />
      <MailboxModal open={mailboxOpen} onClose={closeMailbox} />
      <CompanionPanel open={companionOpen} onClose={closeCompanion} onOpenMailbox={openMailbox} />
    </div>
  );
}
