# Container deployment guide (12D.1)

These are preparation commands for a private synthetic staging environment, not approval to expose the application. Do not run them until a reviewer authorizes the run, local resource headroom is adequate, and all secret files and localhost certificate are independently generated. Do not point either environment at `campussync` or `campussync_qa`.

1. Copy `.env.staging.example` to ignored `.env.staging`, then replace `STAGING_RUN_ID` with a fresh unique safe identifier for each isolated run. Project, private network and named volume names include this identifier.
2. Create the referenced `.secrets/<run-id>-*` files with unique synthetic staging credentials. Construct app and migrator PostgreSQL URLs for database host `db`, database `campussync_staging`, and their respective roles. Percent-encode URL password characters. Generate a localhost-only TLS certificate for `localhost` / `127.0.0.1`.
3. Validate without starting services:

   ```powershell
   docker compose --env-file .env.staging -f docker-compose.staging.yml config --quiet
   ```

4. After explicit controlled-staging authorization and resource review, build and start:

   ```powershell
   docker compose --env-file .env.staging -f docker-compose.staging.yml up --wait --build -d
   docker compose --env-file .env.staging -f docker-compose.staging.yml ps
   ```

5. Stop while preserving run-owned volumes:

   ```powershell
   docker compose --env-file .env.staging -f docker-compose.staging.yml down
   ```

Never add `-v` to `down` and never use reset/volume-prune commands. Use a separately authorized run-owned cleanup procedure only after recording evidence and verifying resource names. The Compose project and volume names are explicit to prevent sharing the dev or persistent QA environment. Do not activate `docker-compose.production.yml`; it is an unapproved template.
