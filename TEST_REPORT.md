# ChangeBeacon 1.0.0 verification

## 1.0.1 update

TypeScript, ESLint, 11 unit and storage tests, and three Chrome browser scenarios passed. These verified the change-only comparison, expandable full snapshots, opt-in filtering on an existing monitor, and the existing monitoring and restart workflows. The Chrome package manifest matches 1.0.0 except for the version.

Testing uses local, controlled HTML fixtures and production build artifacts. The main fixture serves public-page equivalents under test hostnames. Automated browser tests use real extension API calls, background fetches, alarms, IndexedDB state and React rendering.

## Test commands

```powershell
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npx web-ext lint --source-dir dist/firefox
npm audit --omit=dev
```

Unattended browser tests copy the build into a temporary test folder and grant manifest access only to the fixture domains. The submitted packages retain optional host permissions. For the native Linux permission-prompt run, set `CB_NATIVE_PERMISSIONS=1`, provide a working X display and set `CB_XDOTOOL` to the X input utility. That run uses the unmodified Chrome build. Set `CB_BROWSER_TARGET=edge` and `CB_CHROMIUM_PATH` to test with an unpacked Edge binary. Set `CB_SCREENSHOTS=1` to capture the store images from the running extension.

## Static and unit checks

- ESLint, TypeScript and all three Vite production targets.
- Ten automated tests covering URL handling, inert and malformed HTML, normalization and empty-section changes, keyword transitions, price parsing and target thresholds, stock classification, no-credential fetch options, redirects, size and network errors, retry bounds, import schema, CSV handling and IndexedDB retention and deduplication.
- npm audit reported zero advisories for runtime and development dependencies after the release tooling was updated.
- Firefox add-on lint reported zero errors and two warnings in ReactDOM's general-purpose HTML setter. ChangeBeacon app code renders excerpts and labels through React text and contains no calls to that setter.

## Browser results

| Browser | Result | Verification |
| --- | --- | --- |
| Chrome for Testing 159.0.8154.6 | 2 integration scenarios passed | Unmodified build and native permission approval, denial and revocation. |
| Microsoft Edge 142.0.3595.94 | 2 integration scenarios passed | Edge build with test-only access to fixture hosts. |
| Firefox 140.0 | Packaged smoke test passed | Temporary installation, dashboard, saved rule, scoped permission, real request, baseline/history and alarm registration. |

The Chromium scenarios verified manual and alarm-driven checks, adding/editing/duplicating/deleting rules, pause and resume, filtering, page/section/keyword/price/stock observations, four browser notification registrations, unchanged checks without duplicate alerts, timeouts, inaccessible origins, real picker Escape and save, baseline and change logs, highlighted comparison, UI rules export and import deduplication, dark mode, Hindi, service-worker stop/restart and browser restart recovery.

An additional smoke test on the final Chrome ZIP verified CSV export, full backup, clearing history, complete reset, permission revocation, and merge restore of the saved baseline. The final Firefox ZIP passed its packaged smoke again. A fresh install from the source archive produced the same Firefox build files byte for byte.

For the separate Firefox smoke, start geckodriver on loopback, build and package Firefox, then run `npm run test:firefox`. Set `CB_FIREFOX_PATH` for a nondefault browser binary, `CB_FIREFOX_ZIP` for a nondefault archive location, or `CB_GECKODRIVER_URL` for a nondefault local driver port. The test uses Firefox's system automation context only to grant access to its own loopback fixture. The native Firefox permission prompt, complete Firefox feature matrix and Firefox restart recovery were outside this smoke test.

## Release scope

The store packages are unsigned. Native notification banner appearance, notification click-through at the OS level, Windows and macOS smoke tests, and Firefox for Android remain outside automated verification. Browser store review and signing are separate steps.
