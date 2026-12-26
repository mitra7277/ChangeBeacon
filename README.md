# ChangeBeacon

Browser extension that tracks text, price and availability changes on public pages and keeps a local history.

[Chrome Web Store](https://chromewebstore.google.com/detail/changebeacon/iklgjfcndaikoneofbhickihkpgcdham) · [Test cases](tests/core.test.ts)

![ChangeBeacon interface](docs/store/01-dashboard.png)

For a product page, the useful event might be a price crossing a threshold. For an exam notice, it might be the first appearance of a keyword. ChangeBeacon gives each monitor a rule so that an unrelated page edit does not have to trigger an alert.

## How it works

- Choose an entire page or select an element in the browser.
- Schedule checks with browser alarms and stagger requests to the same site.
- Compare normalized observations, record changes in IndexedDB and surface matching events through notifications.

```mermaid
flowchart TD
    UI[React dashboard] --> B[Background worker]
    A[Browser alarm] --> B
    B --> F[Fetch public HTML]
    F --> R[Extract and evaluate rule]
    R --> H[(IndexedDB history)]
    R --> N[Notifications]
```

## Run locally

Use Node.js 22.23 or later in the 22.x line and npm. From the repository root run

```sh
npm ci
npm run build
```

Open `chrome://extensions`, enable Developer mode and load `dist/chrome` as an unpacked extension. The build also produces Edge and Firefox directories.

## Verify the result

```sh
npm test
npm run typecheck
```

Try adding a keyword monitor on a public static page. Record a baseline, check again without changing the page and inspect the history. Look for a change event only after the monitored text changes.

## Code guide

Start with [the scheduler](src/core/scheduler.ts), then follow [extraction](src/core/extract.ts) and [persistence](src/core/store.ts). See [installation](INSTALLATION.md), [user guide](docs/USER_GUIDE.md), [limitations](KNOWN_LIMITATIONS.md) and [publishing](PUBLISHING_GUIDE.md).

## Scope

Checks depend on the browser and device running. Content loaded exclusively by page scripts may be absent from the fetched HTML.

[Earlier build and maintenance notes](https://github.com/mitra7277/ChangeBeacon/blob/909229b8de771d033baca3c28c24a13718ae089d/README.md)
