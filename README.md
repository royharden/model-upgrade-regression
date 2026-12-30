# Model upgrade regression gate

Release engineers need to know whether a faster retrieval setting drops a policy answer or discloses restricted evidence. This offline gate compares the same labelled requests on both sides and exits nonzero when the candidate misses even one. It extends the MIT-licensed recorded-response comparator in this repository. All bundled inputs are synthetic.

## Try it

Use Node 24.22.1 and npm 11. From a clean checkout run the following in a shell supporting &&.

```sh
npm ci --ignore-scripts --no-audit && npm run gate
```

[Open the offline demo](results/demo.html) locally or run these commands separately. The second command deliberately fails.

```sh
npm run gate -- index
npm run gate -- truncated
```

The [workflow](.github/workflows/regression.yml) runs the same gate on pull requests and main pushes. Manual dispatch accepts either setting. Keep the gate step mandatory, without error suppression. Protect the workflow, labels and baseline with independent review. Hosted execution and branch protection are unverified.

## Recorded local run

2026-12-30 · Windows, Node 24.22.1 · gate source Git blob `1f9a3bc95b72bc1b0ff3d8055f1500dc4117fc9c`. Each invocation runs a fresh full scan followed by the candidate on eight fixed cases. Counts show correct responses.

| Candidate | Answers /4 | Denials /2 | Unsupported /2 | Total /8 | Mean ms per query, scan → candidate | Eligible documents scored | Exit |
|---|---|---|---|---|---|---|---|
| [Index](results/index.json) | 4 → 4 | 2 → 2 | 2 → 2 | 8 → 8 | 0.02440 → 0.00615 | 19 → 4 | 0 |
| [Truncated](results/truncated.json) | 4 → 1 | 2 → 2 | 2 → 2 | 8 → 5 | 0.03608 → 0.00421 | 19 → 1 | 1 |

The truncated index contains only the first document. It lost h2, m1 and m2, a 75 percentage point drop on answerable questions and 37.5 points overall. Restricting the index reduced work and still blocked release. No new denial or unsupported failures occurred.

Each report includes per-request wall time, billed USD or null, failures and paired deltas. Local timings include lookup and scoring, exclude index construction and process startup, and use one observation per side. Order, warmup and host load confound speed comparisons. No inference or billing occurred. USD deltas are unavailable. Document counts measure work, not currency. Replay sums supplied charges only when complete on each side. The numeric billing test uses simulated amounts.

## How the decision works

[Cases](fixtures/policy-cases.json) → role-filtered retrieval or recorded observations → exact document and evidence checks → [paired comparator](src/core/regressdiff/compare.ts) → [policy](src/core/regressdiff/policy.ts) → [release report](cli/policy-gate.ts).

The scanner and inverted index rank permitted documents by matched lowercase whitespace terms, breaking ties by ID. Labels stay outside retrieval. The comparator checks one observation per side with zero regressions allowed. The release gate also blocks pre-existing candidate misses. An unauthorized evidence ID fails even with the right top hit. Null labels require no hit and empty returned evidence. Exit 0 means all labels passed, 1 blocks on quality or access, 2 means invalid or unresolved input. Treat any other process failure as a failed build.

## Extend and recover

Add 1–100 unique cases to a copy of the fixture. Each document needs an ID, permitted roles and terms. Each question needs an ID, role, query, slice (answer, denial or unsupported) and expected document ID or null. Keep the corpus and access rules independent of the candidate. Audit the role assignments before freezing a suite.

```sh
npm run gate -- index fixtures/policy-cases.json
npm run gate -- replay cases.json pair.json
```

For replay, export both settings against the identical frozen suite. This is a complete example for a one-case suite with a denial named d1.

```json
{
  "baseline": {"setting":"v1","rows":[{"id":"d1","hit":null,"evidence":[],"ms":12,"usd":null}]},
  "candidate": {"setting":"v2","rows":[{"id":"d1","hit":null,"evidence":[],"ms":10,"usd":null}]}
}
```

Each side must contain each case ID once. Include the hit in the returned evidence IDs. The gate trusts the operator to verify capture provenance, map actual refusals to null and include all exposed evidence. It cannot authenticate the collection process, validate free text or detect omitted disclosures. Use opaque synthetic identifiers. Keep raw prompts and secrets out of logs. Reports only emit identifiers, judgments and measurements.

On exit 1 inspect newFailures and failures, restore the last passing setting and rerun the identical suite. On exit 2 inspect input paths, coverage, IDs, slices, permissions and numeric fields. Restore the reviewed lockfile and rerun npm ci after dependency drift. No service, database or API key is needed.

Run `npm run lint`, `npm run build` and `npm test -- --maxWorkers=2`. The existing `npm run compare` demo deliberately blocks on recorded model changes. It retains its own [review semantics](docs/POLICY.md) and synthetic prices. See [check contracts](docs/CHECKS.md), [limitations](docs/LIMITATIONS.md), [additional evaluation](results/README.md) and [deployment checks](docs/DEFERRED-VALIDATION.md).

<!-- benchmark-results:start -->
The separate mutation benchmark has no recorded release measurement here.
<!-- benchmark-results:end -->
