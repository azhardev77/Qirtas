# Qirtas — Agent Operating Rules

1. **Plan first:** List concrete steps before executing any non-trivial change.
2. **One task per branch:** Keep work scoped to a single feature, fix, or phase per branch.
3. **No invented APIs:** Always read installed package types, schemas, or official docs before writing integration code. Pin exact dependency versions.
4. **No unapproved dependencies:** Do not add runtime or dev packages without explicit approval.
5. **No secrets in git:** Never commit `.env.local`, API keys, service-role keys, or tokens. Keep `.env.example` limited to variable names.
6. **Stop when ambiguous:** If requirements, schema behavior, or security boundaries are unclear, stop and ask instead of guessing.
7. **Tests with code:** Ship unit and/or E2E tests alongside every feature and run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` before concluding.
