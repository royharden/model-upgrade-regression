# Phase B handoff

Project: bolt-model-upgrade-regression. Work: `model-upgrade-phase-b-001`. Worktree: `C:\Worktrees\Bolt.New\model-upgrade-regression\gdl11-activation-001`, branch `gdl11-activation-001`.

Owner: 0174_Grok_Grok47_SF2_DL_GDL52, builder `paired-grok-20261106-gdl52-11`. Reviewer: GRV12. Integrator: 0097_Grok_Grok47_SF2_INT_GINT. Parent activation `model-upgrade-activation-001` is accepted at `7187bede596059f8cc071ee9708d4dd29714d70e`.

This commit adds canonical startup and exact-session autosave. The carried behavior check is `npm test -- tests/core/regressdiff/schema.test.ts`.

Remaining limits: do not push, do not open bolt-daily-research-agent, and do not run eval, compare, a dev server, Deno, Supabase, or a browser. Twenty npm audit findings, the Vite chunk-size warning, and the historical home-directory lockfile write stay outside this slice. Hands, Seats, PracticeHub, and SeniorSocial stay with Sol.
