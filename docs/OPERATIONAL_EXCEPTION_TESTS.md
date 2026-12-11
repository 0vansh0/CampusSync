# Operational Exception Tests — Milestone 12B

| Scenario | Actual evidence this run | Status |
|---|---|---|
| Valid/invalid authentication and role rejection | Auth integration 9/9; student/admin/staff base roles | PARTIAL |
| Invalid CSV/XLSX academic data and valid imports | Inventory/immersion integration exercise file validation/import; 9/9 and 13/13 suites pass | PARTIAL |
| Booking window and eligibility | API integration cases pass; not complete per supplied institutional programme matrix | PARTIAL |
| Incompatible hostel/bed and category pool | API integration checks include category/pool separation; no full Asima URL/hold/roommate/waitlist/change/swap matrix in this run | PARTIAL |
| Final-bed concurrent hold/booking | Integration tests assert conflict and claim consistency; not four-browser scenario | PARTIAL |
| Expired/revoked/superseded pass | No full issued-pass QR verification sequence this run | NOT RUN |
| Wrong hostel/phase, early arrival, room not ready, unauthorized counter | Not executed through staff interface/API in this run | NOT RUN |
| Physical admission and duplicate admission | No admissions in QA; no workflow executed | NOT RUN |
| Key issuance/shared key/lost/damaged/transfer/return | No custody rows; no workflow executed | NOT RUN |
| Late departure / occupied room protection | Not executed | NOT RUN |
| Failed inspection/corrective work/readiness | Not executed | NOT RUN |
| Network loss after committed physical operation | Not executed | NOT RUN |
| Private attachment authorization | Not executed | NOT RUN |
| Roommate/waitlist/change/swap/emergency allocation races | Not executed end-to-end | NOT RUN |
| Notification delivery/escalation | External delivery disabled; no SLA/event simulation | NOT RUN |

Never interpret “not run” as a pass. No real users were contacted.
