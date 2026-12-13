# CI Failure Path Report — Milestone 12E.1B

## Observed hosted failure path

Two historical GitHub-hosted runs failed and surfaced a failing status in the public Actions UI:

- [48338540912](https://github.com/0vansh0/CampusSync/actions/runs/48338540912), legacy `CI` workflow at `af83e56…`, stopped at `Run npm run qa:status`, exit 1.
- [48722687772](https://github.com/0vansh0/CampusSync/actions/runs/48722687772), legacy `CI` workflow at `f259c5a…`, stopped at `Run npm run qa:status`, exit 1.

The public annotations and failed status show that an unsuccessful step led to a failed job rather than a green run. Detailed logs require GitHub sign-in, so the precise root cause and earlier step statuses cannot be established here. Neither run reached the later typecheck/lint/test/build steps; the pages show no artifacts.

## Current Source CI failure handling

The current local `ci.yml` uses sequential GitHub Actions steps and no `continue-on-error`; a nonzero command should therefore make the `quality` job fail and prevent subsequent steps from running. This behavior is configuration inspection only. The source workflow has no hosted execution, and no deliberately failing test/build was injected.

## Deliberate failure test decision

NOT RUN. Safe hosted failure testing would require an isolated temporary branch or controlled PR and GitHub write access. No authenticated GitHub access is available; the current branch already has a large dirty worktree; and the task forbids pushing or creating a PR without authorization. No failure was introduced into `main`.

## Diagnostic availability

GitHub publicly exposes the failing step annotation, status, abbreviated commit, run URL/ID, and duration. The same pages show “Sign in to view logs”; complete step logs and runner image details are unavailable here. The current source workflow uploads no diagnostics or artifacts, so it does not create a separate private-data artifact surface. GitHub-hosted run log retention/settings could not be inspected.
