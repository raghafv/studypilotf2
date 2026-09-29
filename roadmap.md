# StudyPilot roadmap

## In progress
- [x] Public experience — permanent dark presentation and authentication embedded only on the home page
- [x] Extension rebuild — direct StudyPilot account sign-in, reliable synced data/actions, and packaged install flow
- [x] Extension Nuclear Mode — timed blocking for the chosen distraction list with a one-time irreversible-session warning
- [x] Extension daily site limits — per-site minute/hour budgets, one alert per visit, and blocking when a limit is reached
- [x] Extension settings — toggles for distraction handling, notifications, daily limits, and Nuclear Mode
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
- [x] Tamper resistance: extensions page closed during locks, removal reported + landing page
- [x] Add exams from riteshprasad.in list to Competitions

## Extension feature queue (in progress)
- [x] Keep original plain extension logo (16/48/128)
- [ ] Instagram cleanser: hide Reels + Explore nav, blank home feed, redirect /reels & /explore
- [ ] YouTube study mode: block /shorts, hide home feed recommendations + comments
- [ ] Toolbar icon badge with live remaining minutes
- [ ] Right-click context menu: add to blocklist / set 15m limit
- [x] Target exam countdown card in popup
- [x] Pomodoro presets (25/5, 50/10)
- [ ] Emergency friction pass (1/day, typed oath) on blocked page
- [ ] Subtle chimes on session start/finish/1-min warning
- [ ] Flat zip (no nested folder) for download

## Backlog
- [ ] Daily guardian email digest (PDF/summary mailed to a parent address)

