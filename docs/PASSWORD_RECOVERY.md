# Password recovery

## Current implementation

The approved sign-in screen links to `/#help`. There are no `/forgot-password` or `/reset-password` routes, recovery API, reset-token model, or email provider adapter in this repository. The Milestone 11B dispatcher has no external adapters registered. This audit did not send email or expose credentials.

## Status

**NOT IMPLEMENTED.** A recovery form without a working, authorized delivery and single-use reset service would falsely imply that a password reset can happen. The existing login layout remains unchanged. The linked help section is the available current path; administrators should use the established account-provisioning process.

## Release dependency

Implement a hashed, expiring, one-use token and atomic password/session update together with an authorized recovery delivery provider, generic responses, abuse controls, and integration tests before enabling self-service recovery. Never display or log tokens.
