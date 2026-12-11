# Load-Test Fixture Setup (Preparation Only)

Automated QA runs accept a configurable synthetic population using the shared seed architecture:

```powershell
npm run qa:run -- --suite auth --students 1000
```

The accepted population is 8–5,000. The run uses the same synthetic institute, academic programs, both immersion phases, male/female accommodation examples, staff, administrators, inventory, protected reserve, maintenance restrictions, readiness and shared-key fixture builder. The `auth` suite is shown because this milestone validates fixture preparation and lifecycle only. It is not a load test.

Every population is created in a new disposable database with run-owned credentials, volume, IDs, logs and cleanup. External delivery is off. Do not point a load tool at `campussync_qa` or the main `campussync` database. No load command, population performance claim, concurrency result or production capacity estimate is established by this fixture preparation.

The 8-student profile was executed for the repeatability and integration evidence. Larger population sizes are configurable but were not executed in this milestone. Inventory count is currently determined by the common base seed; the population option scales student count and is not evidence of proportional inventory sufficiency for booking-heavy load tests.
