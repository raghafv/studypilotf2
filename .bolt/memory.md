# Project memory

## Product intent & audience

- Project appears to be **StudyPilot** (GitHub repo: `raghafv/studypilotf2`), a study/learning tool — exact features not yet confirmed.
- User seems to be a beginner/non-technical developer relying on Bolt's GitHub integration rather than CLI (local command-line route was blocked in a prior turn).

## Brand personality & voice

- Explain Git/GitHub concepts in simple, reassuring terms; user gets confused easily ("im confused") and benefits from short, step-by-step explanations.

## Visual design & UX direction

- No visual or UX details observed yet.

## Decisions, constraints & rationale

- Deployment/sync flow: Bolt auto-syncs to GitHub `main`; no manual pushes needed.
- Local Git CLI is unavailable; verify changes via Bolt's GitHub connection ("Open on GitHub") instead of terminal commands.

## Open questions & assumptions

- Assumed: repo is the canonical deployment target; branch `main`.
- Unconfirmed: actual product scope, tech details beyond Vite + React, target users, design preferences.