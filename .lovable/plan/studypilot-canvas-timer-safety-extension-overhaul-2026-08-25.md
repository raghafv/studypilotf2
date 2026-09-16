# StudyPilot: Canvas, timer safety, extension overhaul

This covers everything in your list, grouped so the risky/big pieces are separate from the quick fixes.

## 1. Canvas (new tab)

A new **Canvas** page in the sidebar — an infinite whiteboard for saving good questions.

- Paste anything: Ctrl+V an image from clipboard, paste/drop text, drop image files.
- Every item is a free-floating object: drag, resize from corners, rotate by handle, delete, bring to front.
- Sticky notes (coloured), text blocks, and images.
- Infinite pan (space-drag or middle-drag) and zoom (scroll / +- buttons / fit-to-content).
- **Categories**: each canvas belongs to a category (Subject → Chapter style, freely named). Left sidebar shows a structured tree: categories → canvases → the items inside each canvas, clickable to jump/zoom to that item.
- **Flashcard mode**: any image or note can be flipped. Click "add answer" on the back, then later click the card to reveal the hint/solution. Cards show a small flip badge.
- **Autosave**: debounced save to the backend on every change, plus instant local cache so nothing is lost on refresh.
- **Export to PDF**: choose page size (A4, Letter, 16:9 slide, or custom width/height in mm) and export either the whole canvas or the current view.

Storage: two new tables (`canvases`, `canvas_items`) with user-scoped RLS; pasted images go to a private Storage bucket so large screenshots don't bloat the database.

## 2. Timer correctness and safety

- **Instant save**: the count-up Save button now clears the timer and disables itself immediately, with the write happening in the background and guarded against duplicate submissions. No more 10x totals from spam clicking.
- **Remove study time**: on the dashboard, a "Correct today's time" control — pick subject and an amount to subtract (or delete a specific logged session from a list of today's sessions). Handles the "left the timer on all night" accident.
- **Negative-time mode**: the distraction setting becomes a three-way choice — *Off* / *Pause timer* / *Subtract time*. In subtract mode, time spent on a distracting site is logged as negative time against the running subject.
- **Pause when the tab closes**: the app pauses the running timer on `pagehide`/tab close instead of leaving it running.
- **Pause when the browser closes**: the extension records a heartbeat; on browser startup any timer that was running with no heartbeat is rewound to the last heartbeat instead of counting the whole overnight gap.

## 3. Extension fixes

- Opening the popup no longer opens the StudyPilot website. It only opens a tab when you explicitly click a link or an action that needs the app.
- **Detection fixed**: "connected" now requires a live handshake from the extension on the current page load (with a short timeout), not a week-old localStorage flag. No extension → the install card shows.
- The long explanation paragraph and the "Pause my timer on distracting sites" toggle are replaced by a single **Settings** button: edit your distracting-site list (add/remove) plus the Off/Pause/Subtract mode.
- **Real browser notifications**: the extension asks for notification permission on first run and fires OS-level `chrome.notifications` from the service worker, so you see them on any page — not just on StudyPilot.

## 4. Small items

- Remove the Scratchpad from the dashboard.
- Landing page renders in dark mode regardless of the saved app theme.

## 5. Daily parent email

- In Settings: a **Guardian email** field (plus an on/off switch and the send time).
- Once a day a scheduled job builds a plain, comprehensive day summary — total study time, per-subject breakdown, net time, distraction penalties, sessions logged, tasks completed — and emails it to that address.
- Simplest reliable route: an HTML email (rendered from a React Email template) rather than a PDF attachment, since attachments aren't supported by the mail layer. The same summary is downloadable as a PDF from the app.
- Requires enabling app email + verifying a sending domain; I'll walk you through that step when we get there.

## Technical notes

- Canvas rendering: a transformed DOM layer (CSS `transform: translate/scale`) rather than a `<canvas>` element, so text stays selectable and images stay crisp at any zoom. PDF export uses `html2canvas` + `jspdf` against the transformed layer at high pixel ratio.
- Extension detection uses a request/response handshake (`app → ping`, `ext → pong`) with a 1.5s timeout.
- The daily email uses a `pg_cron` job hitting a public API route that verifies a shared secret, then sends per user via the app email helper.

## Suggested order

1. Small items + extension fixes + timer correctness (fast, high relief)
2. Canvas
3. Daily parent email (needs the domain step from you)

Tell me if you want a different order or want anything dropped.
