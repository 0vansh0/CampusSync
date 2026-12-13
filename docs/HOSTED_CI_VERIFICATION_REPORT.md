# Hosted CI Verification Report — Milestone 12E.1B

## Determination

The 12E.1A source-only workflow has **not** been executed on GitHub. The local `.github/workflows/ci.yml` is modified and uncommitted; the configured remote `main` remains at `f259c5a15e43e825905cb096b03111136446806e`, so it still contains the earlier workflow named `CI`. Public Actions history does show two older hosted failures. Those are not verification of the current source workflow.

## Public Actions history observed

| Run | Link / ID | Commit | Trigger and job | Visible result |
|---|---|---|---|---|
| `feat: initial CampusSync institutional accommodation platform` | [Run 48338540912](https://github.com/0vansh0/CampusSync/actions/runs/48338540912) | `af83e56ec5579fbf250515ddb2d268f0f2c5d119` (UI showed `af83e56`) | Push to `main`; old `CI` workflow, `verify`, `ubuntu-latest`; about 3m 53s | Failed. Public annotation identifies `Run npm run qa:status` exit 1. |
| `Complete Milestone 12C.5 offline and accessibility work` | [Run 48722687772](https://github.com/0vansh0/CampusSync/actions/runs/48722687772) | `f259c5a15e43e825905cb096b03111136446806e` (UI showed `f259c5a`) | Push to `main`; old `CI` workflow, `verify`, `ubuntu-latest`; about 1m | Failed. Public annotation identifies `Run npm run qa:status` exit 1. |

The workflow snapshot shown on both runs used mutable `actions/checkout@v4` and `actions/setup-node@v4`, Node 22.12.0, initialized `.env.qa`, started the QA service, then failed at `qa:status`. The page reports no artifacts. It also shows an annotation that both actions targeted Node.js 20 while the runner forced them onto Node.js 24. The GitHub UI requires sign-in to inspect full logs; exact underlying `qa:status` errors, actual runner image revision, and the detailed exit status of preceding steps could not be independently read. Both visible failures occurred before typecheck, lint, tests, production build, or browser tests were reached.

## Current source-only workflow

Local `.github/workflows/ci.yml` defines `Source CI / quality`, triggered by push to and pull request targeting `main`, plus manual dispatch. It pins checkout and setup-node by full SHA, Node 24.22.3, npm 12.2.1, `contents: read`, and runs `npm ci`, Prisma generation, root typecheck, root lint, root unit tests, and root production build. These are static/local findings only; that workflow file has not been pushed and no GitHub run exists for it.

## Run not triggered in this audit

No authenticated GitHub CLI session or connected repository write capability was available. Public Actions pages display “Sign in to view logs”; `gh` is not installed. No push, pull request, branch, merge, settings change, or workflow dispatch was performed. The current local `workflow_dispatch` definition does not provide a way to authenticate through the available read-only public page.

No hosted runner specification, npm install status, Prisma generation status, root check result, artifact, or workflow run ID for current Source CI is available. Do not interpret local checks or historical failed runs as a passing hosted run.
