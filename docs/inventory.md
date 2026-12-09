# Milestone 2 inventory

CampusSync is an unofficial prototype. Demo floor labels, room numbering, capacities, restrictions and layouts are synthetic.

## Upgrade an existing development database

From the repository root, stop the API if it is running. On Windows the running API can lock Prisma's generated client binary.

```sh
npm install
npm run db:migrate
npm run db:generate
npm run db:seed
npm run dev
```

The seed step is optional for an existing database. It requires development mode and the demo opt-in in `.env`. The migration backfills codes and labels without replacing existing identifiers or deleting rows. It uses PostgreSQL's trusted `pg_trgm` extension, so the migration role needs database-level permission to create it. Review existing case-insensitive duplicates before upgrading a database that contains hand-entered inventory.

Sign in as the development administrator `admin01@campussync.example` using the local `.env` value of `DEMO_PASSWORD`. Open **Hostel inventory**. The existing staff and student demo accounts remain available.

## Data model and rules

- Hostel owns unblocked floors and optional blocks. Block floors retain both hostel and block references. Composite foreign keys prevent a floor from referencing another hostel's block. Room and bed identifiers are case-insensitive within their parent location, including after archival.
- The saved room capacity counts every non-retired bed. Blocked and maintenance beds still exist physically. The API changes capacity and bed records in one transaction. Deferred database constraints check room capacity at commit. The bed label remains reserved after retirement.
- Archive operations retain identifiers and dependent rows. Releasing a parent restriction does not change individual records. The effective-state view applies active restrictions across the hierarchy. Retired and archived states take precedence, followed by blocked, maintenance and operational.
- InventoryProtection can hold a current protected reference to a bed. Administrators must acknowledge restrictions that affect protected beds. Protected beds cannot be retired. No booking records or demo occupancy are created.
- Maintenance stores a timestamped schedule, reason, target and cancellation. Overlap is rejected for uncancelled periods on the same target. Independently scheduled restrictions on different hierarchy levels can overlap.
- InventoryOperation records committed generation and import requests. Keys are unique per actor and operation kind. Reusing a key with the identical request returns the original result. Using the key for different input returns a conflict.
- Inventory writes take a PostgreSQL transaction advisory lock so that capacity, maintenance checks and bulk revalidation have a consistent sequence. Reads and previews do not take that write lock. Insert batches are bounded.
- Inventory analytics report physical state. Physical bed totals exclude retired records and include retained beds under archived parents. Archived inventory includes effectively archived descendants and retired records. Hostel-wise distribution reports physical and operational beds. Category distribution counts hostels by eligibility category.

## Generator and importer

The generator accepts at most 50 floor specifications, 500 rooms and 8,000 new beds in one operation. Select optional existing blocks and configure the floor level and label, prefix, suffix, starting value, digit padding, room count and repeating capacity pattern. Each room can have up to 32 physical beds. Shared custom bed labels are assigned in order for that floor's rooms.

The importer accepts UTF-8 CSV or one XLSX worksheet, up to 1 MiB, 500 data rows and 40 columns. Formula cells and unsupported workbook contents are rejected. Template columns can be mapped to renamed source columns. `floor_level` and `bed_labels` are optional. Separate custom bed labels with `|`.

Download the [CSV sample](templates/campussync-inventory.csv) or the [Excel sample](templates/campussync-inventory.xlsx).

- **Create only** treats any existing room as a conflict.
- **Skip** retains existing rooms and creates new ones.
- **Update** explicitly updates room type and status where the existing capacity matches. New records are created from new rows. Existing capacity, bed labels, and hostel metadata are managed in the inventory forms.
- All modes require validation and confirmation. Any invalid row prevents the operation. A changed preview must be fetched again. Successful imports appear in history, and the preview's errors can be downloaded as a CSV.

Live progress while a confirmation runs is held in the API process. Committed results and idempotency are stored in PostgreSQL. A multi-instance deployment can share live progress through a job store. The prototype serializes inventory writes and limits expensive requests per source address.

## Verification commands

```sh
npm test
npm run test:integration
npm run typecheck
npm run build
```

For inventory integration and performance checks, provision a separate database with a name ending in `_qa` or `_test`. Override `DATABASE_URL` in the shell, apply migrations, and seed it with the demonstration accounts. The integration suite retains its own uniquely named synthetic records. The benchmark creates 50 hostels, 10,000 rooms and 30,000 beds in a transaction and rolls its fixture back after measurement.

```sh
npm run test:inventory
npm run bench:inventory
```

See the [inventory API reference](inventory-api.md) for endpoint details and the [performance report](inventory-performance.md) for measurements.
