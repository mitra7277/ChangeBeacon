# ChangeBeacon Privacy Policy

**Publisher:** MT Nexora  
**Applies to:** ChangeBeacon v1.0.1  
**Effective:** 3 December 2026

## What ChangeBeacon does

ChangeBeacon checks selected public web pages and reports changes in text, keywords, prices, and availability. Monitoring runs in your browser while it is open. MT Nexora operates no account, cloud monitoring, synchronization, analytics, telemetry, or advertising service for the extension.

## What stays in your browser

ChangeBeacon stores monitor names, target URLs, selectors, keyword and filtering rules, check intervals, preferences, normalized page snapshots, and check and change history, including price observations, in your local browser profile. Chrome extension storage keeps preferences and temporary picker state. IndexedDB keeps monitor records and history.

When you ask to monitor the current page, ChangeBeacon reads its URL and title. If you use the visual picker, the extension reads the selected element’s text and selector to populate the monitor form. Temporary selections are held in browser session storage. ChangeBeacon does not collect general browsing history or read browser cookies, stored passwords, or authentication tokens.

## Requests to monitored websites

ChangeBeacon requests browser permission for the website scheme and host you choose. It checks the target URL using a direct HTTP or HTTPS GET request without browser session credentials or a referrer. It does not follow redirects, fetch embedded page resources, or execute the downloaded page’s scripts. Websites and network intermediaries can receive ordinary request metadata, such as the target URL, your IP address, and request headers. The destination website handles its request data under its own policies. Choose public URLs and avoid placing private information, credentials, or tokens in URLs or monitoring rules.

MT Nexora does not receive your monitoring rules, page snapshots, check history, or settings. ChangeBeacon does not sell user data or use it for advertising. Its use of user data is limited to the extension’s monitoring purpose and follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Retention, deletion, and exports

History is pruned according to your configured age and size limits, with a maximum of 5,000 retained entries. The current monitor snapshot is stored separately. You can pause monitoring, revoke site access in Chrome, delete individual entries or monitors, clear all history, or use **Reset all data** to remove locally stored extension data. Deleting a monitor also removes its local history.

If notifications are enabled, Chrome and your operating system may display and retain alerts, including monitor names and change summaries, under your notification settings. Exports and backups are generated at your request and may include URLs, monitor names, and page excerpts. Exported copies remain wherever you save or share them, even after you delete extension data.

## Contact

For questions about this policy, contact MT Nexora through the [ChangeBeacon support page](https://github.com/mitra7277/ChangeBeacon/issues). The issue tracker is public. Please leave monitored URLs, exported files, page snapshots, and other sensitive information out of public posts.
