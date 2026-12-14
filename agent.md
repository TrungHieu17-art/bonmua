# agent.md — Bàn giao dự án `tthu3d` ("Trạm gửi lời nhắn") cho Codex

Tài liệu này tổng hợp toàn bộ tiến trình đã thực hiện, trạng thái hạ tầng hiện tại, bộ test + môi trường test tự động và các bước còn lại để tiếp tục phát triển / deploy.

---

## 1. Tổng quan kiến trúc & Công nghệ

- **Frontend (thư mục gốc):** React 18 + Vite 5 + Three.js r160 (JavaScript thuần, ESM).
  - Entry: `src/main.jsx` -> `src/App.jsx`
  - WebGL 3D scene: `src/three/scene.js`
  - API client & session: `src/api/client.js` (đọc `VITE_API_BASE`, mặc định `http://localhost:8080/api/v1`)
  - UI components: `src/components/*`
- **Backend (`backend/`):** Spring Boot 4.0.5 + Java 21 (`--release 21`) + Spring Data JPA + Spring Security (JWT HS256).
  - Config: `backend/src/main/resources/application.properties` (`server.servlet.context-path=/api/v1`)
  - Dockerfile: `backend/Dockerfile`
  - Drivers trong `backend/pom.xml`: `h2` (dev/test), `mssql-jdbc` (SQL Server), `postgresql` (Neon / Postgres cloud).

---

## 2. Tiến trình làm việc đã hoàn thành

1. **Rà soát môi trường & cấu hình deploy:**
   - Xác nhận máy Windows đang chạy `PostgreSQL 19` (`postgresql-x64-19`) trên **port `8080`** (lưu ý: trùng port mặc định của Spring Boot).
   - Xác nhận máy có sẵn `docker`, `sqlcmd`, `java`, `mvn`, `node` (v24), `vercel` CLI, `ngrok.exe` (`ngrok config check` hợp lệ tại `%LOCALAPPDATA%\ngrok\ngrok.yml`).
   - Chốt kiến trúc deploy hiện tại: **Neon PostgreSQL (Cloud) + Backend (`ngrok` tạm thời hoặc Render Docker 24/7) + Frontend (Vercel)**.
2. **Hỗ trợ PostgreSQL trong Backend:**
   - Đã thêm dependency `org.postgresql:postgresql` (`runtime`) vào `backend/pom.xml` (vẫn giữ `h2` và `mssql-jdbc`).
   - Toàn bộ entity (`User` -> bảng `app_user`, `Letter` -> bảng `letter`) và JPQL trong `LetterRepository` / `UserRepository` đều chuẩn JPA, không phụ thuộc dialect riêng.
3. **Cấu hình `.env` & Kết nối thành công Neon PostgreSQL:**
   - Đã tạo `.env` ở thư mục gốc (đã được `.gitignore` bỏ qua — **KHÔNG** commit `.env` hay đưa secret vào Git).
   - `.env` đã cấu hình sẵn `DB_URL` trỏ tới **Neon PostgreSQL 18.7** (`sslmode=require`, direct host không `-pooler` để tương thích HikariCP), `DB_DRIVER=org.postgresql.Driver`, `JWT_SECRET` (64 byte), `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD` ngẫu nhiên, `SEED_WISHES=true`.
   - Đã build `backend/target/backend-0.0.1-SNAPSHOT.jar` và chạy thử nối thẳng lên Neon (trên port `8081` để tránh đụng PostgreSQL local `8080`):
     - Hibernate tự tạo đủ bảng `app_user`, `letter`.
     - `AdminSeeder` tạo user `admin` (`ADMIN`).
     - `WishSeeder` tạo user hệ thống `tram_thu` (`USER`) và seed 6 lời chúc mẫu (`SENT`).
     - `GET /api/v1/health` trả `{"success":true,"message":"ok"}` và `GET /api/v1/letters/sky?size=10` trả đủ 6 thư.
4. **Cập nhật Frontend client cho `ngrok` + Node testability:**
   - Trong `src/api/client.js`:
     - Đọc `VITE_API_BASE` an toàn cả trong Vite (`import.meta.env?.VITE_API_BASE`) lẫn Node (`process.env?.VITE_API_BASE`).
     - Tự động gắn header `"ngrok-skip-browser-warning": "true"` cho `api()` và `fetchSpeech()` khi URL chứa `ngrok` (tránh trang HTML cảnh báo của ngrok free làm vỡ JSON).
     - Phía backend (`SecurityConfig.java`) đã bật `config.setAllowedHeaders(List.of("*"))` nên không bị chặn preflight CORS cho header này.
5. **Tạo Test Suite & Môi trường Test Tự động:**
   - `.env.test`: môi trường test cách ly hoàn toàn khỏi Neon & `.env` thật.
   - `tests/client.test.mjs`: unit/integration tests cho `src/api/client.js` chạy bằng `node --test` (mock `fetch` và `localStorage`, không cần cài thêm dependency ngoài).
   - `scripts/run-tests.ps1` + scripts `"test"` / `"test:all"` trong `package.json`: chạy đồng bộ Frontend tests + `vite build` + Backend `AllTestsSuite` (H2 in-memory).
6. **Xác minh test tự động & Khởi chạy Backend + `ngrok`:**
   - Đã chạy `npm run test:all` pass toàn bộ (Frontend `6/6`, `vite build` thành công, Backend `AllTestsSuite` `185/185`).
   - Đã khởi chạy backend daemon ở port `8081` (nối Neon) + `ngrok http 8081` tại `https://shadow-browsing-ecard.ngrok-free.dev` (healthcheck qua ngrok trả `ok`).
   - Đã build sẵn `dist/` với `VITE_API_BASE=https://shadow-browsing-ecard.ngrok-free.dev/api/v1` và mở `CORS_ORIGINS=https://*.vercel.app` trong `.env`.
   - Đã xác thực Vercel bằng tài khoản `trunghieu17-art` và tạo production deployment thành công từ artifact `dist/`.

### 2.1. Trạng thái deploy mới nhất (2026-12-15)

- Frontend production: `https://dist-blue-three-55.vercel.app`
- Vercel deployment đã ở trạng thái `READY`; HTML root trả HTTP 200 và asset JS production tải được HTTP 200.
- Project Vercel được CLI liên kết/tạo là `trunghieu17-arts-projects/dist`.
- `.vercelignore` hiện loại `.env`, `.env.*`, `backend/`, `.claude/`, `scripts/`, `tests/`, `node_modules/`, `dist/` và các file triển khai nội bộ. Lưu ý: deploy trực tiếp `dist/` đã hoàn tất; nếu chuyển sang deploy từ source thì cần giữ cơ chế build Vite và truyền `VITE_API_BASE` ở build time.
- Kiểm tra sau deploy ban đầu phát hiện backend/ngrok đã tắt; đã khởi động lại backend tại `8081` và `ngrok http 8081` trong phiên hiện tại.
- Health hiện tại: `GET https://shadow-browsing-ecard.ngrok-free.dev/api/v1/health` trả HTTP 200 với `success=true`, `message=ok`.
- CORS preflight từ `https://dist-blue-three-55.vercel.app` trả đúng `Access-Control-Allow-Origin`, methods và header `ngrok-skip-browser-warning`.
- Lưu ý vận hành: backend/ngrok đang chạy từ phiên local hiện tại, không phải dịch vụ 24/7. Nếu phiên máy/terminal dừng, frontend Vercel sẽ mất API; bước dài hạn vẫn là deploy backend lên Render/Railway/VPS.

### 2.2. Thiết kế CSDL tối giản

- Đã tạo bản thiết kế PostgreSQL tại `backend/database/bonmua.sql`.
- Schema gồm hai bảng `app_user` và `letter`, có khóa ngoại `letter.author_id -> app_user.id`, kiểm tra role/status/purpose và các index cơ bản.
- ID dùng `varchar(36)` để tương thích với entity Java hiện tại đang lưu UUID dạng chuỗi.
- File SQL chưa được chạy tự động trên Neon. Cần backup và kiểm tra dữ liệu hiện có trước khi chạy; sau khi schema chính thức được áp dụng mới đổi `JPA_DDL_AUTO` từ `update` sang `validate`.
- Đã xóa `backend/.env.example` vì đây là mẫu cấu hình SQL Server cũ, dễ gây nhầm với cấu hình PostgreSQL/Neon hiện tại. File `.env` ở thư mục gốc vẫn được giữ nguyên và không đưa vào Git.

---

## 3. Môi trường test & Lệnh chạy test tự động

Mọi kiểm thử đều chạy cách ly hoàn toàn, **không** đụng tới Neon DB hay gọi Anthropic/Azure thật:

- **Chạy toàn bộ hệ thống test tự động (Frontend + Build + Backend 185 tests):**
  ```powershell
  npm run test:all
  ```
  Hoặc chạy từng phần qua `scripts/run-tests.ps1`:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-tests.ps1 -Suite frontend
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-tests.ps1 -Suite build
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-tests.ps1 -Suite backend
  ```
- **Chạy riêng Frontend tests:**
  ```powershell
  npm test
  ```
- **Chạy riêng Backend tests (`backend/`):**
  - `mvn test` — toàn bộ 185 test (`UnitTestSuite` + `IntegrationTestSuite`)
  - `mvn test -Dtest=UnitTestSuite` — test thuần Mockito, không Spring/DB
  - `mvn test -Dtest=IntegrationTestSuite` — Spring + H2 in-memory (`backend/src/test/resources/application-test.properties`), test qua `SecurityConfig` + `JwtAuthFilter` thật
  - `mvn test -Dtest=AllTestsSuite` — toàn bộ qua JUnit `@Suite`

---

## 4. Quy trình chạy & Deploy tiếp (ngắn hạn `ngrok` & dài hạn `Render`)

### Chạy Backend local nối Neon + mở qua `ngrok`
Vì `PostgreSQL 19` trên máy đang chiếm cổng `8080`, chạy backend ở cổng `8081` (hoặc đổi port Postgres local về `5432` trong `C:\Program Files\PostgreSQL\19\data\postgresql.conf`):
```powershell
Get-Content .env | ForEach-Object {
  if ($_ -match '^\s*([^#=]+?)=(.*)$') {
    [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), 'Process')
  }
}
$env:SERVER_PORT = "8081"
java -jar backend\target\backend-0.0.1-SNAPSHOT.jar
```
Terminal khác mở tunnel:
```powershell
ngrok http 8081
```
Sau khi có URL ngrok `https://<ngrok-domain>`:
1. Đăng nhập Vercel (`vercel login`), deploy frontend với `VITE_API_BASE=https://<ngrok-domain>/api/v1`.
2. Cập nhật `CORS_ORIGINS=https://<app>.vercel.app` trong `.env` và restart backend.

### Chuyển lên 24/7 (Render/Railway + Vercel)
1. Push code lên GitHub (bắt buộc gồm `backend/pom.xml` đã có driver PostgreSQL và `src/api/client.js`).
2. Tạo Web Service (Docker) trên Render/Railway trỏ vào `backend/Dockerfile`, nạp biến môi trường từ `.env`.
3. Đổi `VITE_API_BASE` trên Vercel sang URL Render (`https://<service>.onrender.com/api/v1`) và redeploy frontend.
4. Khuyến nghị bảo mật: bấm **Reset password** trên Neon sau khi bàn giao/deploy xong và cập nhật lại `DB_PASSWORD` ở `.env` / Render.

---

## 5. Quy tắc bắt buộc khi Codex sửa code

- **XSS & Nội dung người dùng:** Mọi nội dung thư người dùng và câu trả lời AI phải render dạng plain text của React; tuyệt đối **không** dùng `dangerouslySetInnerHTML` (chỉ ngoại lệ 6 hằng số `WISHES` fallback tĩnh trong `src/App.jsx`).
- **Bảo mật & Quyền hạn:**
  - Mọi rule phân quyền route nằm tập trung trong `backend/src/main/java/com/tthu3d/config/SecurityConfig.java` (first-match-wins). `JwtAuthFilter` cố ý không gắn `@Component`.
  - `Letter.authorId` là dữ liệu nội bộ — không bao giờ trả ra ở `SkyLetterResponse` hay `ModerationLetterResponse`.
- **Không lộ secret:** Không ghi mật khẩu Neon, `JWT_SECRET`, `ADMIN_PASSWORD`, `ANTHROPIC_API_KEY`, `AZURE_SPEECH_KEY` vào bất kỳ file nào được Git theo dõi (chỉ để trong `.env` local hoặc dashboard PaaS/Vercel).
- **Kiểm tra sau mọi thay đổi:** Luôn chạy `npm run test:all` (hoặc tối thiểu suite liên quan + `npm run build` / `mvn test`) trước khi kết thúc task.
- **Cập nhật `agent.md` sau mỗi lần code:** Sau mỗi lần chỉnh sửa code hoặc cấu hình, bắt buộc cập nhật lại tiến trình, trạng thái và thay đổi mới nhất vào `agent.md` trước khi kết thúc lượt (không ghi secret vào file).
