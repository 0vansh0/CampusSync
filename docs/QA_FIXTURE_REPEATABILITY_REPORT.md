# QA Fixture Repeatability Report

## Result

The final two-run auth repeatability command passed on 2026-12-10 after the seed timeout and real-name corrections. Both test runs used fixture version `12c1-v1`, population 8, new unique disposable PostgreSQL databases/roles/Compose projects, and the same source revision. Each applied 29 migrations, reused the Prisma client matching the current schema fingerprint, generated the same baseline model census, ran authentication integration tests (9/9 each), captured a post-test census and verified run-owned container/volume cleanup.

The final `repeatability-2026-12-10T09-14-41-000Z.json` evidence states `identicalBaselineCensus: true`. Run IDs: `88d4b232f193`, `f6d9d73b48d7`. Both run records are under `.qa-runs/` (ignored, local evidence). An earlier pair (`0d5f5c53b8bf`, `a33b6bbafdb7`) also passed before the fixture name correction.

## Cross-run independence

The run IDs, database names, non-superuser roles, database credentials, Compose project names, and secrets differed. Each run began from the same fixture counts and no committed artifacts from run 1 were present in run 2. Each environment was removed after capturing results. There is no cleanup performed against the persistent manual QA database.

## Earlier attempts and qualification

Earlier attempts in this task exposed two conditions before the successful repeat: Docker Desktop was initially unavailable, then the existing Prisma client was stale relative to the source schema and generation was blocked by a running Windows API DLL lock. The affected disposable database was removed after each failure. We stopped only the API watcher/child that owned local port 3001, regenerated the current client, then restarted the API. The QA runner now uses a schema fingerprint marker to reuse a client generated from the unchanged schema and still regenerates when the source schema fingerprint changes or the client is absent.

Additional actual execution: final combined run `8a79d36e1f22` passed auth 9/9, inventory 9/9, immersion 13/13 and PostgreSQL realtime outbox 1/1 in one disposable database; baseline/post-test census and cleanup were verified. The authenticated browser smoke passed 1/1 and its complete pre/post census was identical. The full axe browser suite ran 10 tests: 6 passed and 4 failed on pre-existing accessibility findings; its disposable cleanup was verified. These tests are evidence of test-run isolation, not of full product accessibility or all operational flows.
