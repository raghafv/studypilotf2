# Project memory

## Product intent & audience

- **StudyPilot** — a **browser new-tab extension** (Chrome + Firefox packages built), not a plain web app. Repo `raghafv/studypilotf2`.
- Core features so far: quick links panel, focus/homework tools ("Rapid Question Mode" timer, "Nuclear Mode" distraction blocking), interactive motivational quote footer, wallpaper/photo system.
- User is a beginner/non-technical developer; works via Bolt's GitHub integration, not CLI.

## Brand personality & voice

- User gets confused easily; explain in short, reassuring, step-by-step terms — e.g., summarize "what happened / didn't happen" plainly after interruptions.
- When resuming after interruption: check what already landed in files first; only finish remaining steps; never redo completed work.

## Visual design & UX direction

- Frosted-glass panel aesthetic throughout (links overlay, popovers, photo menu); tiles use real site favicons; default links: GitHub, YouTube, Google, Wikipedia.
- Wallpaper feature: bottom-left place-name pill is a button opening a dark glass photo menu (small pointer tail, 24px blur, hairline border, rounded corners, specified transparency). Shows photo location, photographer link that opens the place's Wikipedia page in a new tab with an external-link icon, and a divider.
- Photo menu actions: Favorite (heart, persisted to device storage), Skip to new photo (crossfade to next wallpaper, menu updates), Settings (opens settings window). Shares outside-click and Escape closers with other popovers.
- Quote footer: hover reveals author, click opens popup with Favorite, Skip, Share (clipboard + "Copied!" note), Settings.
- Links saved locally on device; add via "+ Add Link" form; remove via right-click or hover "x".
- Style rules confirmed: no blue, no emojis in this UI.

## Decisions, constraints & rationale

- **Preview server bug fixed**: images/fonts are now served as raw binary (not text) to prevent corrupted wallpapers; only the HTML shell is text-patched to inject the preview bridge. Keep this pattern for any new asset types.
- Free plan limits have cut sessions mid-turn, silently losing file writes; a past Queue Item had to be rebuilt. Lesson: verify file contents after interruptions before reporting success.
- Bolt auto-syncs to GitHub `main`; user takes no manual Git actions. Verify via "Open on GitHub". Local Git CLI unavailable.
- Work is tracked as numbered "Queue Items" (through #7 completed; the photo pill/menu task is a later item, also completed and verified).

## Open questions & assumptions

- Assumed: repo `main` is canonical deployment target; extension store publishing plans unknown.
- Unconfirmed: full product roadmap beyond the wallpaper/photo work, target users, broader design tokens (colors/typography beyond glass styling), whether "StudyPilot" branding is final.