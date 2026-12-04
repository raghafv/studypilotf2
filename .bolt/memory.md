# Project memory

## Product intent & audience

- **StudyPilot** — actually a **browser new-tab extension** (Chrome + Firefox download packages built), not a plain web app. Repo `raghafv/studypilotf2`.
- Core features so far: quick links panel, focus/homework tools ("Rapid Question Mode" timer, "Nuclear Mode" distraction blocking), interactive motivational quote footer.
- User is a beginner/non-technical developer; works via Bolt's GitHub integration, not CLI.

## Brand personality & voice

- User gets confused easily; explain in short, reassuring, step-by-step terms — e.g., summarize "what happened / didn't happen" plainly after interruptions.

## Visual design & UX direction

- Frosted-glass panel aesthetic for the Links overlay (top-left), tiles with real site favicons; default links: GitHub, YouTube, Google, Wikipedia.
- Interactions: add links via "+ Add Link" form; remove via right-click or hover "x"; quote footer is interactive — hover reveals author, click opens popup with Favorite (heart), Skip, Share (clipboard + "Copied!" note), and Settings.
- Links saved locally on device. No other design tokens (colors/typography) confirmed yet.

## Decisions, constraints & rationale

- Free plan usage limits have repeatedly cut sessions mid-turn, silently losing file writes; Queue Item #7 had to be rebuilt from scratch after verifying files were actually missing. Lesson: verify file contents after interruptions before reporting success.
- Bolt auto-syncs to GitHub `main`; user takes no manual Git actions. Verify via "Open on GitHub".
- Local Git CLI unavailable.
- Work is tracked as numbered "Queue Items" (through #7, completed).

## Open questions & assumptions

- Assumed: repo `main` is canonical deployment target; extension store publishing plans unknown.
- Unconfirmed: full product roadmap beyond Queue Item #7, target users, design system details, whether "StudyPilot" branding is final.