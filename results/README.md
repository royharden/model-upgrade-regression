# Evaluation records

[Policy retrieval](../README.md) has recorded synthetic runs in [index.json](index.json) and [truncated.json](truncated.json). Run the CLI from the repository root to produce fresh JSON on stdout.

The separate mutation benchmark uses the recorded model suite. Run `npm run eval` for development, review support, exclusions and errors, then freeze the configuration before using `npm run eval -- --heldout`. Each started held-out attempt consumes its configuration key, including failed attempts. Preserve reservations and the append-only log across retries. Local filesystem guards cannot prove independent evaluation. These runs rewrite the generated blocks in both README files.

<!-- benchmark-results:start -->
No separate mutation benchmark results recorded.
<!-- benchmark-results:end -->
