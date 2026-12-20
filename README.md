# 🎬 CineGo Smart Cinema — Monorepo Architecture

A web-based movie ticket booking and cinema management system for an academic MVP.
The system features a modern React SPA frontend and a robust FastAPI + PostgreSQL (Supabase) backend supporting customer booking, atomic seat holds, seat recommendations, concession orders, simulated payments, signed QR tickets, staff check-in, and administrator management.

```text
SE_T6/
├── frontend/    # React 18 + TypeScript + Tailwind + TanStack Query + Zustand
├── backend/     # FastAPI + PostgreSQL (Supabase) REST & WebSocket API
└── docs/        # System documentation (API contract, database ERD, progress)
```

---

## 🚀 Quick Start

### 1. Frontend (React + Vite)

The frontend calls the real backend API (`VITE_API_URL`, default `http://localhost:8000/api/v1`), including the live seat-map WebSocket. Setting `VITE_USE_MOCK=true` only affects the catalog calls (sample movies, no public vouchers); booking, tickets, staff and admin pages always need the backend.

```bash
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.
- Full details, screens and demo accounts: [`frontend/README.md`](frontend/README.md)

---

### 2. Backend (FastAPI + Supabase)

#### Requirements & Setup
- Python 3.11+
- A Supabase PostgreSQL database

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Configure `DATABASE_URL`, `JWT_SECRET`, and `QR_SIGNING_SECRET` in `backend/.env`. Optional: `TMDB_API_READ_ACCESS_TOKEN` for the movie import, and the `SMTP_*` variables plus `FRONTEND_RESET_URL` for password-reset emails (without SMTP, non-production environments return a `demo_token` instead). Use the Supabase **direct** or **session pooler** PostgreSQL URL (not the transaction pooler for persistent connections); URL-encode special characters in credentials. Do not commit `.env`.

#### Database Initialization
1. Open [`backend/db/schema.sql`](backend/db/schema.sql) and execute it in your Supabase SQL Editor.
2. On a database created before them, apply the migrations in [`backend/db/migrations/`](backend/db/migrations) in order.
3. Create the first administrator from your shell:
```powershell
python -m app.create_admin --email admin@example.com --name "CineGo Admin"
```
*(The script prompts securely for the admin password).*

4. Optional demo data (cinemas, halls, showtimes, food, vouchers and demo accounts — see [`frontend/README.md`](frontend/README.md)):
```powershell
python -m app.seed_demo                       # add --reset to rebuild, --until YYYY-MM-DD to extend showtimes
python -m app.tmdb_import --pages 1           # import movies from TMDB
```

#### Running the Backend API
```powershell
uvicorn app.main:app --reload
```
- Interactive OpenAPI documentation: **[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)**
- Health check endpoints: `/health/live` and `/health/ready`

---

## ☁️ Deployment (Render)

Deploy as a Render Web Service using the Blueprint [`render.yaml`](render.yaml) or manually with:
- **Root Directory**: `backend`
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Environment Variables**: Configure variables matching `backend/.env.example` in Render dashboard (`DATABASE_URL`, `JWT_SECRET`, `QR_SIGNING_SECRET`, `CORS_ORIGINS`).

---

## 📚 Documentation & Specifications

- **API Contract & Workflows**: [`docs/API.md`](docs/API.md) and [`backend/README.md`](backend/README.md)
- **Database ERD & Schema**: [`docs/DATABASE.md`](docs/DATABASE.md) and [`backend/db/schema.sql`](backend/db/schema.sql)
- **Project progress (Vietnamese)**: [`docs/PROGRESS.md`](docs/PROGRESS.md)
- **OpenAPI Schema**: Auto-generated live at `/docs`

---

## 🔒 Security & Operational Notes

- **Authentication & Sessions**: Short-lived JWTs with server-side revocation on logout. Passwords hashed with Argon2id with login lockout protection.
- **Seat Concurrency**: Atomic seat holds expire after 5 minutes, serialized with PostgreSQL row-level locks and partial unique indexes.
- **Payments & Orders**: Purely simulated payments; no real card credentials stored. Total calculation handled securely on the server.
- **Signed QR Tickets**: High-entropy signed tokens for ticket verification, atomically preventing gate reuse.
- **WebSockets**: Process-local WebSocket broadcaster for live seat updates.
- **Testing**: Backend: `python -m pytest` from the repository root. Frontend: `npm test` (Vitest) and `npm run build` (type check + production build) in `frontend/`.
