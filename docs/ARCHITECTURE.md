# Architecture

## Current implementation

- Next.js 14 App Router and React/TypeScript frontend in `frontend/`.
- JavaScript Express API in `backend/`, with controllers, services, middleware, MongoDB models and Jest/Supertest tests.
- Python/FastAPI NLP and AI endpoints in `ml-service/`, with scikit-learn, NLTK and pytest.
- MongoDB is the current persistence layer. Redis is configured for caching/rate-limit infrastructure. Docker Compose connects local services.
- Authentication and authorization, resume processing, job/application workflows, interview intelligence, claims/evidence and verification are represented in the codebase. Their end-to-end reliability must be validated.

See [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md) for historical sprint context. For exact API and behavior, read the implementation and tests rather than assuming all diagrams are shipped.

## Design constraints

Candidate content is untrusted input. Keep model instructions separate, validate structured outputs, record evidence and uncertainty, and retain human review. Scores are decision-support signals, not ground truth. Avoid over-collecting data; sensitive artifacts must have appropriate access, retention and redaction controls.

## Direction, not implemented guarantees

PostgreSQL with pgvector, stronger job processing, auditable AI workflows, assessment integrity research and scalable deployment are strategic candidates. A migration or architectural split requires a proposal, migration and rollback plan, and acceptance tests.

## Original product and workflow diagrams

These illustrate the product vision and should not be read as a deployment or feature-completion guarantee.

### Problem landscape

<img width="2048" height="1390" alt="01-problem-landscape" src="https://github.com/user-attachments/assets/7f9e6d8c-0c0a-427f-ad19-b956c54b8324" />

### Recruitment lifecycle

<img width="2047" height="1110" alt="02-recruitment-lifecycle" src="https://github.com/user-attachments/assets/8027f292-8d0a-445b-b2e4-af0f5452bcbe" />

### Evidence-grounded workflow

<img width="2047" height="1194" alt="04-evidence-grounded-workflow" src="https://github.com/user-attachments/assets/0057a9a8-bfaf-4de4-aae5-a26fd984d3ad" />

### Traditional ATS blind spots

<img width="2048" height="1119" alt="03-traditional-ats-blindspots" src="https://github.com/user-attachments/assets/1574e4df-c64f-468f-8da1-0d96216d2c68" />

### Semantic matching

<img width="2048" height="1300" alt="05-semantic-matching-pipeline" src="https://github.com/user-attachments/assets/8d62a704-d938-4759-a68c-48f67f09f945" />

### Security and prompt injection

<img width="2048" height="1300" alt="06-security-prompt-injection" src="https://github.com/user-attachments/assets/df775b45-ee80-450c-9007-4ad569044b4a" />

### Human review and governance

<img width="2048" height="1209" alt="07-human-in-the-loop-governance" src="https://github.com/user-attachments/assets/19828560-ab10-47f9-814d-0b953e00af08" />

### Evolution roadmap

<img width="2048" height="1300" alt="08-evolution-roadmap" src="https://github.com/user-attachments/assets/eac3456c-52cf-47ee-a1e9-3e4ec7efb753" />
