# Dark public pages and extension rebuild

## What will change
- Make every public-facing screen render dark from the first paint, with no white flash.
- Keep sign-in, sign-up, Google sign-in, and password recovery entry on the bottom of the home page.
- Remove `/auth` and send signed-out app visitors directly to the home page’s “Welcome back” section.
- Rebuild the browser extension as a self-contained StudyPilot client that asks users to sign in with their StudyPilot account and no longer relies on an open website tab for normal use.
- Add a timed Nuclear Mode with duration controls, a clear final warning, the user’s distraction list, immediate blocking, an active countdown, and automatic release when time expires.
- Keep regular Pause/Subtract focus behavior separate from Nuclear Mode.
- Repackage the extension as one clean folder inside the download ZIP and verify install, login, navigation, settings, and blocking states.

## Important limitation
Chrome and Brave always let the device owner disable, remove, or force-close an extension. StudyPilot can make Nuclear Mode non-cancellable inside its own interface and block configured websites while the extension is enabled, but it cannot override the browser’s extension controls.

## Technical details
- Use the existing Lovable Cloud account and row-level access rules from the extension, storing only the user session in protected extension storage.
- Use Manifest V3 dynamic blocking rules and alarms so Nuclear Mode survives popup closure and browser-worker suspension.
- Replace stale website hostnames with the current published StudyPilot address and retain localhost/preview support for development.
- Remove the current local stopwatch fallback so study time cannot diverge from the account.
- Update route metadata and all internal sign-in links after removing the standalone auth page.
- Validate the website at desktop and mobile widths, then load the unpacked extension and exercise its popup and blocking page.