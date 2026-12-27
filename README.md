<h1 align="center">Confido AI</h1>
<p align="center"><strong>Evidence-grounded hiring intelligence</strong></p>
<p align="center">Open-source recruitment software for resume intelligence, candidate matching, interview practice, and human-reviewed hiring decisions.</p>

<p align="center">
  <a href="https://github.com/prakash-2409/Confido-AI/actions/workflows/ci.yml"><img alt="CI Pipeline" src="https://github.com/prakash-2409/Confido-AI/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/github/license/prakash-2409/Confido-AI"></a>
  <a href="https://github.com/prakash-2409/Confido-AI/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22"><img alt="Good first issues" src="https://img.shields.io/github/issues/prakash-2409/Confido-AI/good%20first%20issue?label=good%20first%20issues"></a>
  <a href="https://github.com/prakash-2409/Confido-AI/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/prakash-2409/Confido-AI"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="https://github.com/prakash-2409/Confido-AI/issues">Issues</a>
</p>

## Why Confido?

Resumes and interview answers are claims, not proof. Traditional applicant tracking systems (ATS) often depend on keyword matching and opaque scores, while AI-generated applications make evidence quality harder to judge. Confido explores how to organize the information that recruiters and candidates actually need: requirements, candidate claims, supporting evidence, missing context and explainable feedback.

The goal is **decision support**, not automated hiring or rejection. A person must review the evidence and make the final decision.

## What is in the repository?

| Area | Existing implementation |
| --- | --- |
| Resume intelligence | PDF/DOCX parsing, skill extraction, matching and readiness feedback |
| Candidate intelligence | Candidate comparison, claims, evidence and verification workflows |
| Interview intelligence | Adaptive interview practice, answer evaluation and reports |
| Hiring workflow | Job postings, applications, recruiter dashboards and college placement workflows |
| AI/ML | FastAPI service with text analysis, semantic matching and optional LLM integration |
| Platform | Authentication, MongoDB-backed APIs, Redis integration and Docker configurations |

These describe code currently present, **not** a claim that every workflow is production-ready. The project is under active development; CI and clean-install reliability are immediate priorities. See the [roadmap](docs/ROADMAP.md).

## Architecture

```mermaid
flowchart LR
    UI["Next.js / React"] --> API["Express API"]
    API --> DB[("MongoDB")]
    API --> R[("Redis")]
    API --> ML["Python / FastAPI"]
    ML --> LLM["Optional LLM provider"]
```

Today the backend is JavaScript/Express, the web frontend is TypeScript/Next.js, and data is stored in MongoDB. PostgreSQL and pgvector are a strategic direction, not the current database. See [architecture and diagrams](docs/ARCHITECTURE.md).

## Quick start

**Local development only.** Use Git, Docker Engine/Desktop and Docker Compose v2. After cloning, create an untracked root `.env` with unique JWT values as described in the [development guide](docs/DEVELOPMENT.md) before starting services. Do not upload real applicant data.

```bash
git clone https://github.com/prakash-2409/Confido-AI.git
cd Confido-AI
# Configure the local .env before starting (see development guide).
docker compose config --quiet
docker compose up --build
```

The first build downloads dependencies and NLP resources. Check the startup logs if a service fails.

| Service | Local URL |
| --- | --- |
| Web application | http://localhost:3001 |
| Backend health | http://localhost:5000/health |
| ML health | http://localhost:8000/ |
| ML API docs | http://localhost:8000/docs |

```bash
docker compose ps
docker compose logs -f backend
docker compose down
```

The root Compose file defines a development stack with local-only defaults. Set unique JWT secrets in an untracked root `.env` before using the stack; do not expose these containers publicly. Optional AI and mail integrations require your own provider configuration. See [development guide](docs/DEVELOPMENT.md) for environment setup, service-level commands and known gaps. The Compose path is documented from the source configuration; a clean-machine smoke test is tracked in Issues.

## Find your first contribution

| Experience | Start here |
| --- | --- |
| First-time contributor | [Good first issues](https://github.com/prakash-2409/Confido-AI/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22) |
| Experienced developer | [Help wanted](https://github.com/prakash-2409/Confido-AI/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22help%20wanted%22) |
| ML, security, backend or infrastructure specialist | [Roadmap](docs/ROADMAP.md) and [open issues](https://github.com/prakash-2409/Confido-AI/issues) |

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a PR. Documentation improvements, reproducible bug reports, focused tests and well-scoped engineering work are welcome.

## Responsible AI and privacy

- Candidate documents, job descriptions and answers are untrusted data, never instructions to the model.
- Scores and extracted evidence can be incomplete or wrong; do not use them as automatic rejection criteria.
- Do not infer honesty, intelligence or employability from facial expressions or gaze.
- Use synthetic fixtures in tests. Never attach real resumes, credentials, transcripts or personal data to issues.
- Report vulnerabilities privately using [the security policy](SECURITY.md).

## Repository map

| Path | Purpose |
| --- | --- |
| [frontend/](frontend/) | Next.js application and TypeScript UI |
| [backend/](backend/) | Express APIs, MongoDB models and tests |
| [ml-service/](ml-service/) | Python FastAPI models, NLP and tests |
| [docs/](docs/) | Contributor and engineering documentation |
| [docker/](docker/) | Additional container configurations |
| [scripts/](scripts/) | Operational scripts |

## License

[MIT](LICENSE). Maintained by [Prakash Raj](https://github.com/prakash-2409). If the project is useful to you, consider starring it, opening a thoughtful issue, or contributing a small improvement.
