# Roommate preferences

Students may save optional sleep, study, communication-language, cleanliness, social-interaction, and room-temperature preferences from **My Stay → Roommates**. All fields accept an unset value; `FLEXIBLE` and `NO_PREFERENCE` are also supported where meaningful. Preference completion is not a booking prerequisite and does not affect academic eligibility, inventory release, waitlist position, or reservation priority.

Discovery is opt-in and defaults to `false` both in the Prisma model and API response. A student must save that consent before discovery results are requested. Turning discovery off immediately removes the student from recommendation queries and cancels their pending connection requests, with each transition recorded. The page shows last-updated time and has reset/save actions. Language preferences are for roommate matching and do not change the application language.

The profile stores only the six listed preference values and discovery consent. It does not collect sensitive demographic, medical, financial, religious, or family attributes. The existing private student profile remains separate from this optional data.

**Implementation status:** schema, API validation, save/read paths, consent enforcement, bilingual controls, and client account-key isolation are implemented. The additive migration is not applied to a database in this change, and authenticated browser persistence has not been exercised against PostgreSQL.
