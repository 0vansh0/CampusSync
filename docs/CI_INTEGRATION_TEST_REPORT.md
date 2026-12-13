# CI integration test report — 12E.1A

## Actual execution

No GitHub Actions integration job ran. There is no run ID, synthetic database census, test count, exit code, or cleanup log for this milestone. Existing milestone QA evidence remains historical and is not attributed to CI.

## Prepared integration workflow

The replacement workflow invokes the repository's isolated runner sequentially:

```sh
npm run qa:run -- --suite integration --students 8
npm run qa:run -- --suite operations --students 8
```

The runner owns the database, matching restricted role, volume, Compose project and deterministic fixtures and verifies identity/census/cleanup. The workflow sets external delivery off. It no longer initializes or exports `.env.qa` and does not use persistent QA commands.

The existing suite selection does not yet demonstrate all requested AUTHZ-01 cases. Cross-institute, restricted-admin, private attachment/report, full assignment revocation, protected-inventory/category and unauthorized subscription matrices remain missing or incomplete. A separate manual recovery workflow now has an independent synthetic PostgreSQL service and guard test, but it has not run.

The only new local execution was `python -m unittest tests/test_db_protection_guards.py`: **8 tests passed**, covering protected/invalid database names, disposable/restore namespaces, and backup-store source-tree rejection. It is a local Python guard suite, not a backup, encryption, restore, or PostgreSQL reconciliation test.

## Status

Prepared only. CONTAINER-01, AUTHZ-01, DEP-01 and DR-01 remain open. Run-owned cleanup is an expected behavior of the runner, not cleanup evidence from this unexecuted workflow.
