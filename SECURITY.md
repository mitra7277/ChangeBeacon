# Security

## Design

- Validate public HTTP(S) URLs and reject user information, local suffixes, single-label hosts, IPv6 literals and common private or reserved IPv4 ranges. The browser does not expose a DNS preflight or IP pinning API to this extension, so public-looking hostnames can resolve to private addresses. Browser network policies may add protections. Do not grant access to unfamiliar domains or redirected links.
- Request a scheme-and-host permission after the user starts the save or access action. The browser's match pattern applies across paths and ports on that scheme and host.
- Use credential-omitting, no-referrer requests with manual redirects, a 12-second timeout and a 2 MiB body limit. Parse HTML in memory, discard script and hidden nodes, and render observed content as React text.
- Bundle executable JavaScript. Extension pages enforce a Manifest V3 content security policy. The picker is injected only on demand, renders in an isolated shadow tree, and checks its session token and original page URL before sending a draft.
- Validate import structure, limits, types, URLs and selectors. Escape CSV formula prefixes. Exported snapshots are plaintext and should be handled accordingly.
- Commit history and the latest snapshot in one IndexedDB transaction. A notification is attempted after that commit, so a browser crash can omit an OS alert while leaving the event in Activity.

## Reporting

Send the affected version, browser, reproduction steps and impact privately to the support contact on the published store listing or to the distributor of your unpacked copy. Remove secrets and private URLs from reports.
