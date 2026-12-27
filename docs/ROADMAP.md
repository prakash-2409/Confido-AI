# Confido AI roadmap

This is a prioritized direction, not a release-date commitment. Track implementation on [GitHub Issues](https://github.com/prakash-2409/Confido-AI/issues). Propose larger changes before opening a PR.

## P0 — Contributor-ready foundation

- Restore meaningful green CI for backend, frontend and ML.
- Make a clean local setup reproducible with safe environment templates and smoke tests.
- Build a consistent contributor and issue-triage workflow.
- Keep dependency and security checks actionable without hiding failures.

## P1 — Evidence and workflow reliability

- Improve resume parsing robustness using synthetic PDF/DOCX fixtures.
- Strengthen matching and evidence extraction tests, including adversarial and empty input.
- Improve error/empty states, accessibility and candidate/recruiter workflow documentation.
- Verify authorization boundaries, audit evidence provenance, and evaluate confidence/uncertainty.

## P2 — Advanced engineering and research proposals

- Design a migration path from MongoDB to PostgreSQL/pgvector backed by a data model, benchmarks and migration tests.
- Evaluate deterministic versus embedding-based matching on a public or synthetic, documented benchmark.
- Explore asynchronous workflows with idempotency, clear job states and failure recovery.
- Explore technical assessment and interview integrity features only with consent, privacy and human-review safeguards.

No automatic hiring/rejection, unsupported claims about candidate personality, or deployment of unvalidated scoring systems. We prefer operating-quality features over an expanding list of prototypes.
