# Inventory performance observations

The benchmark ran against native PostgreSQL 16 on the development workstation. It inserted 50 synthetic hostels, 250 floors, 10,000 rooms and 30,000 beds into a transaction. It ran the deferred capacity checks, confirmed aggregate counts, warmed each query, and timed 15 samples per operation before rolling back the synthetic fixture. The measurements cover database and service execution in one local connection, excluding HTTP transfer, rendering and concurrent client load.

| Operation | Median | p95 |
| --- | ---: | ---: |
| Institute-wide analytics | 181.9 ms | 245.1 ms |
| Hostel-specific analytics | 10.3 ms | 16.3 ms |
| Floor browse, 24 rooms | 10.2 ms | 15.9 ms |
| Room search with effective-state filter | 26.2 ms | 60.9 ms |
| Bed list for a room | 18.0 ms | 32.0 ms |

Fixture insertion and deferred capacity checks took 2.34 seconds. Before the effective-state query optimization, institute-wide analytics took 1,580.8 ms at the median and the floor page took 362.4 ms. After optimization, the query planner can restrict ancestor joins to a selected page or location, and one grouped scan supplies both total counts and hostel capacity distribution.

An API integration test generated 301 rooms and 977 beds in one confirmed request. It also retried the same confirmation key and verified that the request returned the original operation. Integration tests and benchmark data were kept in a separate QA database.

Run the benchmark using the [verification instructions](inventory.md#verification-commands).
