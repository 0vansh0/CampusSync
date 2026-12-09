# Contributing to CampusSync

CampusSync is an independent student-developed prototype, not an officially authorized institutional platform. Contributions should preserve its synthetic-data boundary and must not imply IIT Patna endorsement.

## Before opening a change

1. Review `SECURITY.md`, the relevant architecture and workflow docs, and current release blockers.
2. Keep changes focused; do not add business behavior outside an approved issue or request.
3. Never commit credentials, personal records, database dumps, private uploads, authentication state, or unapproved institutional assets.
4. Use the isolated QA database for database-backed tests. Never point a test suite at the main development or any institutional database.
5. Keep changes to Prisma schema paired with reviewed migrations and tests.

## Local checks

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

For database or authenticated browser checks, initialize the isolated QA environment using [the local development guide](docs/LOCAL_DEVELOPMENT.md), then run the relevant `qa:*` commands. Report tests that could not be run; do not describe them as passed.

## Pull request expectations

- Explain the behavior and affected modules.
- Include actual test commands and outcomes.
- Call out migration, privacy, security, accessibility, or operational impacts.
- Do not include screenshots that expose private or synthetic account data without review.
- Do not add a new license or third-party asset without ownership and permission review.

There is no contribution license grant or code of conduct in this repository yet. No open-source license has been selected.
