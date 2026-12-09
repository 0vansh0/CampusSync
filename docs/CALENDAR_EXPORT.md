# Student stay calendar export

Confirmed stay details expose a downloadable `.ics` file from the Arrival and Departure section. It includes:

- Accommodation check-in opening time (`startsAt`).
- Current reserved arrival appointment, when present.
- Checkout deadline (`endsAt`).

Times are serialized as UTC `DTSTART`/`DTEND` values derived from authoritative API timestamps. Event UIDs are stable per booking/event kind. Text fields escape backslash, line breaks, commas and semicolons. The file contains no student email, phone, QR credential, password or invitation token. It is a calendar reminder only; it does not authorize check-in or guarantee current reservation validity.

Unit tests verify timestamp formatting, escaping and invalid-date rejection. Import into Google Calendar, Apple Calendar and Outlook was not tested in this environment.
