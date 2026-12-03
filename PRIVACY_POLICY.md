# ChangeBeacon Privacy Policy

Effective 3 December 2026 · Version 1.0.0

ChangeBeacon monitors pages you choose. The extension contains no accounts, analytics, advertising, telemetry, hosted database, or operator-controlled monitoring service. The extension stores your rules, URLs, phrases you enter, normalized excerpts, change and check logs, price history, and settings in your local browser profile. The current-page command reads the active tab's URL and title after you request it. The element picker reads the text and CSS path of the element you choose. Pending selections are stored in browser session storage until used, expired, or the browser session ends.

## Requests to the sites you choose

Saving a rule asks for an optional permission for the selected scheme and host. To check for changes, ChangeBeacon makes an HTTP GET request directly to that URL. It omits browser session credentials and the referrer, prevents redirects from being followed, and does not load the page's scripts or assets. As with other web requests, the site and network intermediaries can see details such as the request URL, IP address, and ordinary browser request headers. Use public URLs and avoid including private data in URL paths or queries. HTTP traffic can be read or modified in transit. Use HTTPS when supported.

ChangeBeacon does not read passwords, cookies, or authentication tokens. It does not collect browsing history or send your monitoring rules, history or page snapshots to the publisher, analytics providers, or other third parties. ChangeBeacon's handling of data follows the Chrome Web Store User Data Policy, including its Limited Use requirements.

## Your controls

You can pause monitoring, remove individual monitors or history records, use the browser's site access controls, or reset all extension data. Deleting a monitor removes its local history. History is pruned by the configured age and estimated size, with a maximum of 5,000 entries. Current monitor snapshots are stored separately. The browser and OS may display and retain alerts, including the title you entered, according to your notification settings. Local exports are created only on request. An exported file may include URLs, names and page excerpts. You decide where to store or share it.

## Support

Use the support contact shown on the store listing once ChangeBeacon is published. For an unpacked build, contact the person who provided the build.
