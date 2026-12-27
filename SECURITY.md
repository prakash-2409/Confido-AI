# Security policy

Confido processes potentially sensitive applicant information. Treat any uploaded resume, transcript, assessment or account information as private.

## Reporting a vulnerability

Use [GitHub's private vulnerability reporting form](https://github.com/prakash-2409/Confido-AI/security/advisories/new) if it is enabled. Otherwise contact the [repository maintainer](https://github.com/prakash-2409) privately using a contact method on their profile, or request a private reporting channel without describing the flaw publicly.

Please include affected version/commit, impact, a minimal reproduction with synthetic data, and a suggested mitigation if possible. Do not include working credentials, real candidate data, private logs or unnecessary exploit material.

Do not open a public issue containing an unpatched vulnerability. Do not test against systems or accounts you do not own or have permission to test.

## Supported versions

The project is in active development; there is no supported stable release yet. Reports against the current default branch are the highest priority. We will triage reports as maintainer availability permits and coordinate disclosure privately.

## Safe development

Use development-only credentials, do not expose local Compose services to the internet, never commit `.env` files, and use only synthetic fixtures for candidate data. Reset any credential that may have been exposed. Removing a credential from a later commit does not remove it from Git history.
