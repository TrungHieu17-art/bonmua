# Deploy tthu3d

## Local Docker với SQL Server

1. Copy `backend/.env.example` thành `.env` ở thư mục gốc.
2. Đặt ít nhất `MSSQL_SA_PASSWORD`, `JWT_SECRET` và `ADMIN_PASSWORD` trong `.env`.
3. Chạy:

```powershell
docker compose up --build
```

Compose sẽ đợi SQL Server healthy, tự tạo database `tthu3d` nếu chưa tồn tại,
sau đó mới khởi động backend.

API sẽ chạy tại `http://localhost:8080/api/v1`; kiểm tra bằng `GET /health`.
Database được lưu trong volume `tthu3d-sqlserver-data`.

## Deploy lên VPS

- Cài Docker và Docker Compose trên VPS.
- Đặt `docker-compose.yml` và file `.env` trên VPS; không commit `.env`.
- Nếu SQL Server nằm ngoài Compose, thay `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` và `DB_DRIVER` trong phần `backend`.
- Chỉ expose backend qua reverse proxy HTTPS (Nginx/Caddy), không dùng `trustServerCertificate=true` nếu SQL Server có certificate hợp lệ.
- Đặt `CORS_ORIGINS` là domain frontend production.
- Sau khi chạy, kiểm tra `https://<backend-domain>/api/v1/health`.

## Build/test thủ công

```powershell
cd backend
mvn test
mvn spring-boot:run
```

Frontend production phải được build với `VITE_API_BASE=https://<backend-domain>/api/v1`.

## Các việc cần điền từ hạ tầng

- SQL Server host/port/database/user/password.
- VPS IP, SSH user/key và domain.
- Frontend production domain.
- Production secrets/API keys.
- Chính sách backup SQL Server.

