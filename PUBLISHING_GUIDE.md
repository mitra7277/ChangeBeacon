# Publishing ChangeBeacon

The working name requires owner review. A public search found an existing open-source hosted changelog product using **ChangeBeacon** and a change-management organization using **Change Beacon**. Search each store directly and check relevant trademark registries and markets before committing to the brand. [Changelog project](https://git.nullsoft.is/ash/changebeacon) · [Change Beacon organization](https://sg.linkedin.com/company/change-beacon)

## Single purpose

Monitor public websites selected by the user for changes, record those changes locally, and alert the user through the browser.

## Permissions justification

| Permission | Purpose |
| --- | --- |
| `alarms` | Wake the background scheduler to run due monitors and prune expired history. |
| `notifications` | Show OS/browser alerts for selected monitor events and open local details when clicked. |
| `storage` | Keep settings locally and hold short-lived picker drafts in session memory. |
| `activeTab` | Read the current tab URL and title when invoked from the toolbar and target the visual picker. |
| `scripting` | Inject the bundled picker into a tab only when the user starts it. |
| Optional `http://*/*` and `https://*/*` patterns | Declare the range of public websites users can choose. The runtime requests the selected scheme and host when a rule is saved or enabled. |

The privacy form should describe direct credential-free GET requests to user-selected sites and locally stored monitor data. The extension has no remote executable code, analytics or data sync. The Firefox manifest declares no personal data collection by the publisher. Confirm declarations against the current portal forms and the public policy before submitting.

## Submission checklist

- Verify the product name and Firefox extension ID ownership before the first submission. Once published, keep the chosen Firefox ID stable for upgrades.
- Use an owner-controlled account. Confirm registration terms and any applicable fee before committing.
- Publish `PRIVACY_POLICY.md` at a stable public HTTPS URL under the owner's control, and add a real store support contact. Use a no-cost host where appropriate. The bundled privacy page remains available offline.
- Use the copy and graphics in `docs/store`. The promo tiles are 440×280 and 1400×560. The extension captures are 1280×800.
- Submit the correct browser ZIP with a root-level manifest. Review the browser results in `TEST_REPORT.md` and recheck the store rules before submission. Test notifications on a desktop with notifications enabled.
- Check the generated archive against `SHA256SUMS.txt`. Keep the release notes and source archive for reviewers.
- Submit only after owner approval. No store account, submission, listing or fees were created during this build.

## Chrome Web Store

Upload `ChangeBeacon-chrome.zip` in the Developer Dashboard. Fill the single-purpose statement, permission rationale, remote-code and data-use fields. Attach a small promo tile, screenshots and the privacy URL. Use the English and Hindi listing copy as appropriate. [Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Image requirements](https://developer.chrome.com/docs/webstore/images)

## Microsoft Edge Add-ons

Upload `ChangeBeacon-edge.zip` in Partner Center. Complete the Privacy and Store listings pages, supply a square logo and localized descriptions, and add screenshots and promotional tiles. Provide the published privacy URL. [Publishing instructions](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) · [Developer policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies)

## Firefox Add-ons

Upload `ChangeBeacon-firefox.zip` as a desktop add-on in AMO. Upload `ChangeBeacon-source.zip` in the source review step because the project bundles TypeScript and React. Point reviewers to the exact Firefox build command in the README. Check the data declarations and request signing through AMO. Use the desktop listing because Firefox for Android has not been qualified. [Submission](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/) · [Add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/) · [Build source review](https://extensionworkshop.com/documentation/publish/source-code-submission/) · [Data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)
