# Contributing to Confido AI

Thanks for helping build evidence-grounded hiring intelligence. New developers and experienced contributors are welcome.

## 1. Pick a focused issue

- [Good first issues](https://github.com/prakash-2409/Confido-AI/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22): small, scoped tasks suitable for newcomers.
- [Help wanted](https://github.com/prakash-2409/Confido-AI/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22help%20wanted%22): larger work that may need design discussion.
- For significant changes, open an issue first and agree on scope before writing code.

Comment with your proposed approach if you want to work on an issue. Check existing PRs and assignees to avoid duplicating work. Maintainers may ask for clarification or request a smaller patch.

## 2. Set up a fork

Fork the repository on GitHub, then clone your fork.

```bash
git clone https://github.com/YOUR_USERNAME/Confido-AI.git
cd Confido-AI
git remote add upstream https://github.com/prakash-2409/Confido-AI.git
git fetch upstream
git switch -c fix/short-description upstream/main
```

Follow the [development guide](docs/DEVELOPMENT.md). You may run just the service relevant to your change. No paid API should be required for unit tests; use synthetic fixtures or mock external integrations.

## 3. Make a small, reviewable change

- Follow existing JavaScript, TypeScript or Python conventions.
- Preserve API contracts and authorization boundaries.
- Do not add unnecessary dependencies or unrelated formatting.
- Add regression tests for behavior changes, and update documentation when interfaces change.
- AI-assisted contributions are welcome only when you understand, review and test the changes yourself. Do not submit generated bulk changes, fabricated benchmarks or confidential data.

Run the checks applicable to your change. The CI workflow is authoritative for GitHub checks; see [development guide](docs/DEVELOPMENT.md). If a baseline check fails, explain which check, how you reproduced it and whether your change affects it.

## 4. Send a pull request

```bash
git add <changed-files>
git commit -m "fix: describe the change"
git push -u origin fix/short-description
```

Open a PR against `main` and link the issue (for an agreed fix, use `Closes #123`). Include the problem, change, tests run, relevant screenshots using synthetic data and known limitations. Respond respectfully to reviews. Avoid force-pushing a shared branch.

## Review criteria

A good PR has one purpose, evidence that it works, no secrets or private candidate data, and no unnecessary changes. Product features must preserve human review and explainability; we do not accept automatic rejection or pseudoscientific candidate scoring.

See [Code of Conduct](CODE_OF_CONDUCT.md), [security policy](SECURITY.md), [architecture](docs/ARCHITECTURE.md), and [roadmap](docs/ROADMAP.md). Contributions are under the repository's [MIT license](LICENSE).
