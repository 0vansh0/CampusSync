# QA Synthetic Fixtures

The existing seed architecture was reused, with QA identity checks added before database access. The seed produced 1,000 synthetic students, 2 administrators, 5 staff, 3 explicitly synthetic hostels, 600 rooms and 1,500 beds. Hostels are represented as synthetic Men inventory for CV Raman and APJ Abdul Kalam and synthetic Women inventory labelled `Asima Girls Hostel · Synthetic QA inventory`. These names do not assert that demo room numbers, facilities, capacities, floors, key assets, or readiness are institutionally verified.

The existing immersion seeder publishes a synthetic December 2026 event with two phases and the 28-hour turnover interval. It uses existing configured eligibility and inventory release services. Its log reported 1,330 active allocations per phase on the first run and 1,421 on a later run after integration tests, so deterministic allocation counts are not yet demonstrated.

The base seed creates 5 floors per each of its 3 base synthetic hostels and 40 rooms per floor with variable room capacity (2 or 3), for 600 base rooms and 1,500 base beds as shown in the seed output. Existing synthetic maintenance restrictions are retained. Readiness records are selectively created by the immersion seeder. A later census after tests included test-generated additions: 6 hostels (2 Unspecified, 1 Women, 2 Men, and 1 `MEN` variant), 926 rooms, 2,633 beds, 1,003 students, and 6 demo phases. A full fixture for protected inventory, shared keys, all staff job families, and every student category/phase combination is not present and remains an implementation gap.

That post-test census also showed 24 booking rows, one `HOLD`, 12 invitations, 12 passes, and zero physical admissions. These are synthetic QA artifacts; this is no longer a pristine seed snapshot. Do not use these counts as product-facing statistics.

No actual student personal data was copied into the QA database. QA contact delivery is isolated; external providers are disabled.
