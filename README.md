# ChangeBeacon 1.0.1

**Watch the web, so you don't have to.**

ChangeBeacon is a free browser extension that monitors public web pages locally. It can track page or section text, keywords, product prices, and stock status. Government jobs and exam results have category presets for tracking official notice pages. It checks while the browser and device are running and keeps configuration, snapshots, history, and settings in the browser profile.

## Start on Windows PowerShell

Use Node.js 24 LTS and npm 11. Run these commands from the extracted source directory.

```powershell
npm ci
npm run dev
```

Load `dist\chrome` unpacked and use **Reload** on the browser's Extensions page after a rebuild. Stop the watcher with Ctrl+C. To build and inspect each target:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run package
npx web-ext lint --source-dir dist/firefox
npx playwright install chromium
npm run test:browser
```

Use `npm run build -- firefox` or `npm run build -- edge` for a single target. Outputs go to `dist/<browser>` and ZIPs to `release/`. Set `$env:CHANGEBEACON_OUTPUT = "C:\path\to\release"` to change the archive destination. For the exact Firefox reviewer rebuild, run `npm ci` followed by `npm run build -- firefox` from the source root. The build pulls dependencies from npm during setup and requires no external service at runtime.

## Project structure

```text
ChangeBeacon/
  dashboard.html, popup.html    Extension page entries
  src/
    background.ts              WebExtension event handlers and commands
    picker.ts                  On-demand element picker
    core/                      Rules, fetch, extraction, scheduling, IndexedDB, transfer
    ui/                        React dashboard, popup, localization and Tailwind styles
  public/
    _locales/                  Browser listing strings
    icons/                     Original SVG and four raster icon sizes
    privacy.html, terms.html   In-extension policy pages
  scripts/                     Vite builds and archives
  tests/                       Unit, IndexedDB and browser integration tests
  docs/
    USER_GUIDE.md
    store/                     Listing copy, screenshots and promotional graphics
  dist/                        Generated target packages
  release/                     Generated distribution, source and store archives
```

The React UI sends typed requests to the background. Only the background manages scheduled network checks. Settings use `storage.local`, monitor state and history use IndexedDB, and short-lived picker drafts use `storage.session`. The scheduler, rule evaluator, event recording and alert delivery are separate modules. Future sync, cloud monitoring or notification channels can be added with explicit user consent through those boundaries.

See [installation](INSTALLATION.md), [user guide and FAQ](docs/USER_GUIDE.md), [publishing guide](PUBLISHING_GUIDE.md), [test report](TEST_REPORT.md), and [known limitations](KNOWN_LIMITATIONS.md).
