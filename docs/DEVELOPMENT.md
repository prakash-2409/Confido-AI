# Development guide

## Prerequisites

Git, Docker with Compose v2, or Node.js/npm and Python for individual services. The existing Dockerfiles use Node 18 and Python 3.10; the CI uses Node 18 and Python 3.11. Use a compatible runtime and consult package engine requirements. Harmonizing supported runtime versions is a planned maintenance task.

## Full local stack

Run commands from the repository root (not `docker/`).

1. Create an untracked root `.env` with unique development JWT values and host-facing frontend origin, for example:

```dotenv
NODE_ENV=development
CORS_ORIGIN=http://localhost:3001
FRONTEND_URL=http://localhost:3001
JWT_ACCESS_SECRET=replace-with-a-unique-random-development-secret
JWT_REFRESH_SECRET=replace-with-a-different-random-development-secret
```

Replace both placeholders before starting. Never use these values in production.
2. Run `docker compose config --quiet` then `docker compose up --build`.
3. Open `http://localhost:3001`. Check `docker compose ps` and service logs. The root stack uses MongoDB on host port 27018, Redis 6379, backend 5000 and ML 8000.
4. To stop, use `docker compose down`. Do not add `-v` unless you intend to delete local database volumes.

For development mounts, the repository also has `docker-compose.dev.yml`. Use it with `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`; verify reload behavior for your service.

## Run one service without Docker

### Backend

```bash
cd backend
npm ci
```

Copy `.env.example` to `.env`, replace secrets, set `MONGODB_URI` to your disposable local MongoDB (the root Compose host port is 27018), configure `ML_SERVICE_URL` if needed, then run `npm run dev` or `npm test`. Redis and email/AI integration behavior depend on configuration; do not connect development to production services.

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Copy `.env.example` to `.env.local` and set the backend/ML URLs. The native development server uses port 3000. Run `npm run lint`, `npx tsc --noEmit --skipLibCheck`, and `npm run build` as relevant.

### ML service

```bash
cd ml-service
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m nltk.downloader punkt stopwords
python -m uvicorn app.main:app --reload --port 8000
```

Visit `http://localhost:8000/docs` to inspect the implemented API. Run `python -m pytest` from `ml-service/`. Optional OpenAI/Gemini integrations require private credentials; use mocks and deterministic fixtures for tests.

## Validation

| Layer | Checks |
| --- | --- |
| Backend | `npm run lint`, `npm test` |
| Frontend | `npm run lint`, `npx tsc --noEmit --skipLibCheck`, `npm run build` |
| ML | `python -m pytest` |
| Full stack | `docker compose config --quiet`, build and check service health |

The existing CI baseline was failing at backend and frontend linting when this guide was written. Automated clean-start smoke testing and CI repair are roadmap work. Report the exact error and service when opening a bug. These instructions were checked against configuration and scripts, not executed end-to-end in a clean Docker environment.

## Data and security

Use synthetic documents and test accounts; avoid real resumes and interview transcripts. Keep credentials in untracked local environment files. Never post raw environment dumps, sensitive logs, API keys or authentication tokens.
