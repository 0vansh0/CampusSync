# Structured logging guide

The API and worker write one JSON object per event to stdout/stderr. Fields include ISO timestamp, level, environment, service, static event name, request ID when in a request context, and selected bounded operational fields. Configure `LOG_LEVEL=info|warn|error`; default is `info`. Worker events include `workerInstanceId`.

HTTP completion records include method, route template (never the raw URL), status and server duration. `x-campus-request-id` accepts a bounded safe character set; otherwise the API generates a UUID and returns it as `x-campus-request-id`. AsyncLocalStorage propagates that ID to logs emitted during the request.

Uncaught request errors log only an error class/category and status. A sanitizer redacts values whose field names refer to credentials, tokens, cookies, passwords, QR/pass data, prompts/messages, contact information, student records, attachments, or request bodies; strings are bounded and line breaks/control characters are flattened. The logger is intentionally called with operational fields only; do not pass request objects, errors' messages/stacks, SQL, bind values, or tool/chat content.

These stdout logs are operational diagnostics, not tamper-proof audit records. Existing application audit records remain separate. The current staging and production Compose templates configure Docker's `local` logging driver with rotation (`10m` max size; five files for API/worker/web and three for database/migration). Those settings passed Compose config rendering only; runtime rotation was not exercised. Outside those templates, retention is controlled by the runtime/container host. No remote log sink is configured.
