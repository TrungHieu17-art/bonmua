// Client của backend (xem backend/). Không phụ thuộc React ngoài useSession().
import { useSyncExternalStore } from "react";

const API = (import.meta.env.VITE_API_BASE || "http://localhost:8080/api/v1").replace(/\/$/, "");
const SESSION_KEY = "tthu3d_session";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ── Session (token lưu localStorage) ─────────────────────────────────
function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    return s && s.token ? s : null;
  } catch {
    return null;
  }
}

let session = readSession(); // { token, username, role } | null
const listeners = new Set();

export function getSession() {
  return session;
}

export function setSession(s) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* localStorage bị chặn: vẫn dùng được trong phiên hiện tại */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSession() {
  return useSyncExternalStore(subscribe, getSession, getSession);
}

// ── api() ────────────────────────────────────────────────────────────
export async function api(path, { method = "GET", body, auth = true, timeout = 8000 } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth && session) headers.Authorization = "Bearer " + session.token;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError(0, "Không kết nối được máy chủ. Hãy kiểm tra backend đã chạy chưa.");
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    /* body rỗng hoặc không phải JSON */
  }
  if (!res.ok) {
    // Token hết hạn / bị từ chối → bỏ phiên để UI quay về màn đăng nhập
    if (res.status === 401 && auth && session) setSession(null);
    throw new ApiError(res.status, (json && json.message) || "Có lỗi xảy ra (" + res.status + ").");
  }
  return json ? json.data : null;
}

// ── Lựa chọn của AI + danh sách mục đích thư (cache) ─────────────────
let optionsPromise = null;
export function fetchOptions() {
  if (!optionsPromise) {
    optionsPromise = api("/companion/options", { auth: false, timeout: 5000 }).catch((err) => {
      optionsPromise = null;
      throw err;
    });
  }
  return optionsPromise;
}

// ── Thư từ "không trung" cho lồng đèn ────────────────────────────────
let skyQueue = [];

/** Lấy 1 thư kế tiếp; hết hàng đợi thì xin 10 thư mới. null nếu server tắt/trống. */
export async function drawSkyLetter() {
  if (!skyQueue.length) {
    try {
      skyQueue = (await api("/letters/sky?size=10", { timeout: 3500 })) || [];
    } catch {
      return null;
    }
  }
  return skyQueue.shift() || null;
}

// ── Giọng đọc (Azure qua backend) ────────────────────────────────────
let speechUnavailable = false; // backend chưa bật giọng → khỏi hỏi lại trong phiên này

/** MP3 của văn bản (Blob), hoặc null nếu backend chưa bật / lỗi → gọi nơi dùng giọng trình duyệt. */
export async function fetchSpeech(text) {
  if (speechUnavailable) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(API + "/companion/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: ctrl.signal,
    });
    if (res.status === 503 || res.status === 404) speechUnavailable = true;
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
