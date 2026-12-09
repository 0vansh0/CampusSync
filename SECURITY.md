# Security policy

CampusSync is a prototype and must not be used with real student or institutional records. No production deployment or institutional security acceptance is claimed.

## Reporting a suspected vulnerability

Do not open a public issue containing exploit details, credentials, private data, or a reproduction against a live system. The repository currently has no verified security contact or private vulnerability-reporting channel configured. Before publishing the repository, its owner should configure GitHub private vulnerability reporting or provide a monitored security contact. Until then, do not publish sensitive reports in public channels.

## Safe testing

- Test only a locally owned or explicitly authorized isolated QA environment.
- Use the dedicated QA commands and exact-database identity guard.
- Never run destructive tests against the `campussync` development database or an institutional system.
- Do not include actual credentials, account tokens, student records, private images, or unredacted logs in issues or pull requests.
- External email, SMS, and WhatsApp delivery must remain disabled unless an authorized sandbox is configured.

## Secrets and response

If a credential is suspected to have entered Git history or an artifact, treat it as compromised: revoke/rotate it with the issuing service, identify affected environments, then assess history and artifact remediation. Removing a file in a later commit does not invalidate a leaked credential. Do not publish the credential in an issue or audit report.
