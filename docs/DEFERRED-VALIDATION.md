# Verification boundaries

For offline validation use the [operating guide](../README.md). The synthetic CLI exercises no network or persistence. Handler tests inject a fake transport and owner-scoped store. They cannot establish deployed access controls.

Before enabling live operation, use a disposable environment to verify the [deployment checklist](../BOLT-HANDOFF.md). Inspect the migration baseline first. Apply migrations only to a separately approved target. Run tests/database/ledger.integration.sql with isolated users, check owner isolation and concurrent reservations, and verify recovery after interruption. Test the browser with two accounts, sign-out and cache clearing. Check Deno imports and authentication at the deployed boundary.

Require exact HTTPS provider host allowlists, manual redirect rejection, trusted DNS and network egress restrictions. Review client configuration and server-only secrets independently. Verify model IDs, prices, usage bounds, approvals, spending caps and audit retention before any live request. No live operation is authorized by these instructions.
