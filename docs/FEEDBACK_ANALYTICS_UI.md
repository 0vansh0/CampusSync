# Feedback analytics UI

The existing feedback service and admin summary UI are reused. The UI supports phase and hostel scope, response/eligible-stay/rate metrics, category averages, and NPS. The backend uses completed stays as the response-rate denominator and suppresses small samples (minimum five responses). A paginated comments panel was added; backend comments retrieval applies the same suppression check. Comment text is rendered as text, not HTML, and records do not expose respondent identity in the view.

CSV/XLSX/PDF feedback export integration was not verified and is not added here. No synthetic feedback was created. Database-backed calculation, filters, privacy threshold, and authorization need integration testing; these are **IMPLEMENTED BUT NOT VERIFIED**.
