# 12D.1B source manifest

This snapshot records the source tree used for the 12D.1B Windows quality gates. HEAD alone does not identify it: the checkout contains uncommitted work from earlier milestones. See the `git status --porcelain=v1` inventory below. Secrets and ignored files are not listed or copied into reports.

```text
HEAD: f259c5a
Node: v24.17.0
npm: 12.2.1
Docker Engine: 29.9.3
package-lock.json SHA-256: D49BEFD4354381674ACAA3366D621C1CEDC7E19C6D3E0D209771E85A0BD00093
apps/api/Dockerfile SHA-256: 78F90F1B8E0F5CD5AB5FAD4EE8557EC1C2D9DEDDD6311DA26E9F57EA616C7724
apps/web/Dockerfile SHA-256: 1138A22FFAF8F643D9AD15419AFD639249F38DA08F869095A33D5DAB406FB198
docker-compose.staging.yml SHA-256: 3DB425329A214B1841B41EEA505BDC4BE5210944A7AEE58796B2F4F8CF8F6BE1
docker-compose.production.yml SHA-256: 6BFCAE4B0C4A39557E77F00763EB36B01BB5B23AE127EB78A21123A57AD4B0EE
Latest migration directory: 20261211120000_background_worker_heartbeat
```

Prisma migration directory manifest captured for the same source snapshot:

```text
20261201000000_foundation
20261201010000_inventory
20261201011000_capacity_guard
20261201012000_inventory_state_queries
20261201020000_immersions
20261201021000_immersion_operability
20261201030000_student_booking
20261201031000_booking_history
20261201032000_student_overlap_guard
20261201033000_booking_rule_acknowledgement
20261201143710_roommate_groups
20261201150000_group_relational_guards
20261202100000_multi_phase_foundation
20261202110000_arrival_admission_foundation
20261202120000_checkout_housekeeping
20261202130000_support_tickets
20261203010000_allow_multiphase_parent_immersion
20261203020000_admin_profile_phone
20261204010000_individual_roommate_coordination
20261207120000_communication_delivery_foundation
20261207120000_hostel_category_eligibility
20261207130000_backfill_notification_delivery
20261207140000_waitlist_room_change_and_swap
20261207150000_waitlist_offer_phase_scoping
20261207160000_gate_key_custody_idempotency
20261207170000_private_support_attachments
20261207180000_roommate_preferences_connections_feedback
20261208100000_realtime_outbox
20261208110000_realtime_outbox_aggregate
20261211120000_background_worker_heartbeat
```

The complete status inventory follows. It includes earlier uncommitted work; it is not a 12D.1B-only change list.

```text

 M .gitignore
 M README.md
 M apps/api/prisma/qa-run-fixtures.ts
 M apps/api/prisma/schema.prisma
 M apps/api/src/app.ts
 M apps/api/src/config/env.ts
 M apps/api/src/modules/auth.ts
 M apps/api/src/modules/workspace.ts
 M apps/api/src/server.ts
 M apps/web/src/components/ui/button.tsx
 M apps/web/src/features/auth/landing.tsx
 M apps/web/src/features/auth/public.tsx
 M apps/web/src/features/immersion/student-accommodation.tsx
 M apps/web/src/layouts/workspace.tsx
 M apps/web/src/main.tsx
 M apps/web/src/routes/app.tsx
 M apps/web/src/styles.css
 M docs/ACCESSIBILITY_REMEDIATION_REPORT.md
 M docs/CROSS_ACCOUNT_SECURITY_TESTS.md
 M docs/DATABASE_PERFORMANCE_AUDIT.md
 M docs/DEPENDENCY_SECURITY_AUDIT.md
 M docs/FAILURE_RECOVERY_TEST_REPORT.md
 M docs/FINAL_LOAD_TEST_RECONCILIATION.md
 M docs/LOAD_TEST_ENVIRONMENT.md
 M docs/LOAD_TEST_REPORT.md
 M docs/OFFLINE_PASS_LIFECYCLE_TEST_REPORT.md
 M docs/OFFLINE_PASS_REVOCATION_TESTS.md
 M docs/PERFORMANCE_BASELINE.md
 M docs/PERFORMANCE_OPTIMIZATION_RESULTS.md
 M docs/PRISMA_WINDOWS_BUILD_FIX.md
 M docs/PRODUCTION_CAPACITY_RECOMMENDATIONS.md
 M docs/REALTIME_BROWSER_TEST_REPORT.md
 M docs/REALTIME_PROPAGATION_LATENCY.md
 M docs/RELEASE_BLOCKERS.md
 M docs/SERVICE_WORKER_SECURITY_AUDIT.md
 M docs/SOAK_TEST_REPORT.md
 M docs/SOCKET_SCALABILITY_REPORT.md
 M docs/SPIKE_TEST_REPORT.md
 M docs/STRESS_TEST_REPORT.md
 M docs/WEB_PUSH_DELIVERY_TEST_REPORT.md
 M docs/asset-permission-register.md
 M eslint.config.mjs
 M package.json
 M playwright.config.ts
 M scripts/qa-run.mjs
 M tests/a11y/realtime-booking.spec.ts
?? .dockerignore
?? .env.production.example
?? .env.staging.example
?? apps/api/Dockerfile
?? apps/api/prisma/container-init/
?? apps/api/prisma/migrations/20261211120000_background_worker_heartbeat/
?? apps/api/src/middleware/request-profiler.ts
?? apps/api/src/worker.ts
?? apps/web/Dockerfile
?? apps/web/nginx/
?? apps/web/src/components/ui/RouteErrorBoundary.tsx
?? docker-compose.production.yml
?? docker-compose.staging.yml
?? docs/12D_1B_WORKTREE_MANIFEST.md
?? docs/API_BENCHMARK_METHODOLOGY.md
?? docs/API_PERFORMANCE_REGRESSION_TESTS.md
?? docs/API_REQUEST_PROFILING_REPORT.md
?? docs/BOOKING_MUTATION_LOAD_REPORT.md
?? docs/CONNECTION_POOL_ANALYSIS.md
?? docs/CONTAINER_BUILD_REPORT.md
?? docs/CONTAINER_DEPLOYMENT_GUIDE.md
?? docs/CONTAINER_SECURITY_AUDIT.md
?? docs/CONTAINER_SMOKE_TEST_REPORT.md
?? docs/DATABASE_QUERY_EXECUTION_PLANS.md
?? docs/DATABASE_ROLE_VERIFICATION.md
?? docs/ENVIRONMENT_CONFIGURATION.md
?? docs/FINAL_APPLICATION_REAUDIT.md
?? docs/FINAL_RELEASE_BLOCKER_REGISTER.md
?? docs/FRONTEND_ARCHITECTURE_REFACTOR.md
?? docs/FRONTEND_COMPONENT_INVENTORY.md
?? docs/FRONTEND_DESIGN_SYSTEM.md
?? docs/FRONTEND_RELEASE_GAPS.md
?? docs/INFRASTRUCTURE_TELEMETRY_REPORT.md
?? docs/INITIAL_RELEASE_SCOPE.md
?? docs/INSTITUTIONAL_ASSET_PERMISSIONS.md
?? docs/LIGHTHOUSE_PERFORMANCE_REPORT.md
?? docs/LOCALIZATION_COVERAGE_REPORT.md
?? docs/MILESTONE_12C_5B_AUDIT.md
?? docs/MILESTONE_12C_6B_AUDIT.md
?? docs/MILESTONE_12C_6_AUDIT.md
?? docs/MILESTONE_12C_7_AUDIT.md
?? docs/MILESTONE_12C_8_AUDIT.md
?? docs/MILESTONE_12D_1B_AUDIT.md
?? docs/MILESTONE_12D_1_AUDIT.md
?? docs/MOBILE_USABILITY_REPORT.md
?? docs/PRODUCTION_ARCHITECTURE.md
?? docs/SECURITY_CLOSURE_MATRIX.md
?? docs/SERVICE_WORKER_CONTROL_DIAGNOSTICS.md
?? docs/STAGING_READINESS_DECISION.md
?? docs/STAGING_VALIDATION_PLAN.md
?? docs/TRANSACTION_INTEGRITY_CLOSURE_MATRIX.md
?? docs/WORKER_ARCHITECTURE.md
?? docs/WORKER_HEALTH_AND_RECOVERY.md
?? docs/WORKER_LEASE_RECOVERY_TESTS.md
?? scripts/container-migrate.sh
?? tests/a11y/offline-pass-lifecycle.spec.ts
?? tests/a11y/student-mobile-navigation.spec.ts
?? tests/performance/qa-mixed-load.mjs
?? tests/performance/qa-read-benchmark.mjs
```
