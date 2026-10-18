# StudyPilot roadmap

## In progress
- [ ] Strict typed-paragraph confirmation before weakening blocks, site limits, or daily reset; every typo restarts input and shows a focus reminder
- [x] Public experience — permanent dark presentation and authentication embedded only on the home page
- [x] Extension rebuild — direct StudyPilot account sign-in, reliable synced data/actions, and packaged install flow
- [x] Extension Nuclear Mode — timed blocking for the chosen distraction list with a one-time irreversible-session warning
- [x] Extension daily site limits — per-site minute/hour budgets, one alert per visit, and blocking when a limit is reached
- [x] Extension settings — toggles for distraction handling, notifications, and daily limits; timed Nuclear Mode starts without an off switch
- [x] Extension sign-in — password eye, Google, and browser hand-off page (`/connect-extension`)
- [x] Password reset emails unblocked (hourly email limit raised)
- [x] Fix intermittent `removeChild` crash on first load (theme bootstrap script moved into managed head scripts)
- [x] Move "Fix today's study time" (TimeCorrection) from the Dashboard to the Track Time page
- [ ] Canvas — infinite whiteboard notepad
  - [x] Boards + categories, items table, private image storage
  - [x] Paste images/text (Ctrl+V), sticky notes, drag / resize / rotate
  - [x] Infinite pan + zoom
  - [x] Left sidebar structured view of all items
  - [x] Flashcard mode (hidden hint/solution behind an item)
  - [x] Export board to PDF at a chosen page size
  - [ ] Polish pass: multi-select, undo/redo

- [x] Extension strict limits — instant block at zero, locked limits/reset time/toggle until reset, incognito warning
- [x] Canvas page fix (fixed layer escaped to body, wheel zoom reattached)
- [x] Website settings page mirroring every extension setting (two-way sync)
- [x] Floating countdown (h/m/s, draggable, collapses to a dot, blue→red)
- [x] Nuclear Mode retains its saved site list for the full session; browser extension removal cannot be prevented by an extension
- [x] Add exams from riteshprasad.in list to Competitions

## Extension feature queue
- [x] Firefox-compatible extension package and browser-specific download/install guidance
- [x] Keep original plain extension logo (16/48/128)
- [x] Instagram cleanser: hide Reels + Explore nav, blank home feed, redirect /reels & /explore
- [x] YouTube study mode: block /shorts, hide home feed recommendations + comments
- [x] Toolbar icon badge with live remaining minutes
- [x] Right-click context menu: add to blocklist / set 15m limit
- [x] Target exam countdown card in popup
- [x] Pomodoro presets (25/5, 50/10)
- [x] Emergency friction pass (1/day, typed oath) on blocked page
- [x] Subtle chimes on session start/finish/1-min warning
- [x] Zip = one StudyPilot-Focus folder with everything inside


## Study superpowers (v5.1)
- [x] Doubt Snipper: right-click selected text → AI explanation, memory hook, quiz, save to Canvas "Doubts" board
- [x] Intent Shield on YouTube: ask study topic, hide unrelated videos
- [x] Exam focus new tab: countdown, study ring, top 3 tasks

## Problem fixes (Oct 2026)
- [x] Mozilla upload ZIP (manifest at top, data permissions)
- [x] Firefox detection + install guidance
- [x] Instagram cleaner keeps Stories
- [x] Typed pledge + 2-min cooldown to remove sites/limits
- [x] New tab redesign

## Queue (Oct 13)
- [x] New tab: live focus timer, click sounds, animated bento
- [x] Settings hard-lock during Nuclear / focus sessions
- [x] LICENSE + compacted Chromium build
- [x] Home page playable extension demo + browser detection
