<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

Nuclear Mode snapshots the distraction hosts at session start and enforces them with Chrome declarativeNetRequest; serialize rule updates so account sync cannot race or shrink active locks.
Serialize timer accrual, active-tab switches, and limit ticks through one queue so concurrent service-worker events cannot overwrite usage.
Chrome extensions cannot prevent their own removal; never claim that blocking the extensions page can protect installation.
Package the browser extension ZIP as a single top-level folder (StudyPilot-Focus/) containing manifest.json and every file, rebuilt after every extension change; users load that folder in Chrome.
Generate Chrome and Firefox extension downloads from the shared extension source with a packaging script, applying only browser-specific manifest and runtime compatibility changes so the two builds stay aligned.
Extension account pairing must use a short-lived, single-use code through page messages; never send raw session tokens through the page.
In development, Vite serves the real extension files at the root preview with a local browser-API shim; production website routes remain unchanged so extension iteration stays isolated.
