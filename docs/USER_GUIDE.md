# User guide and FAQ

## Add your first monitor

Open ChangeBeacon and choose **Monitor current page** or **Add new monitor**. Give the rule a name, paste a public URL, select a mode and interval, and save. Approve the browser's prompt for that website. The first successful result sets a baseline. Choose **Check now** from the monitor's actions to establish it immediately.

- **Full-page text** catches added, removed and changed text.
- **Page section** watches text at one CSS selector. On the target page, use **Pick a page element** in the toolbar popup. Hover to highlight an element, click it and confirm **Use this element**. Press Escape to cancel. Keyboard users can focus an element and select it with Enter. If the page builds that text with JavaScript, the background check may be unable to read it.
- **Keywords** alerts when any monitored phrase appears or disappears. Add one phrase per line. Setting a selector narrows the scope.
- **Product price** reads one price at the selected element. Enter an optional target in the displayed currency. History shows the first, previous distinct and current price, percentage change and observations over time.
- **Stock availability** classifies the monitored text using your available and unavailable phrases. Set a selector to exclude messages about other products.
- **Government jobs** and **Exam results** start with full-page text monitoring to catch dates and notice edits. For presence alerts, switch to Keywords and adjust the prefilled terms to the language of the source.

## Inspect updates

Use **Activity** for recent alerts. Use the monitor's **View history** for all retained checks. Pick a change record to see the previous and current text side by side. The status column shows the latest error, and history shows the last successful check.

## Manage your data

Open **Settings** for theme, language, check defaults, alert preferences and retention. Download monitor rules for migration, a full backup to include history and settings, or a CSV for analysis. Importing a backup merges it with existing rules. To replace existing data, export a copy, reset, and restore. Grant site access again for any imported monitors that start paused.

## FAQ

**Will it check with my browser closed?** No. Keep the browser and device running.

**Why does the picker work but the check fails?** The picker sees the open page. Scheduled checks read only the public HTML response. Select a stable element present in the source and use the final, public URL.

**Can I catch every opening or result update?** A check sees a point-in-time snapshot. Confirm important deadlines and results on the official site.

**How do I stop or remove website access?** Pause the monitor or revoke its permission in the browser's extension controls. Use **Reset all data** to remove current rules, history, settings and granted website access.

**Why did an alert appear only inside ChangeBeacon?** Check the extension's alert preferences, browser notification permission, and OS notification or focus settings.

Enable **Ignore ads and rotating promotions** in a monitor to skip clearly marked ad and promotion blocks. A fresh baseline is taken after changing this setting. Ads without recognizable markup can still appear in comparisons. Keep the 30-minute default for routine monitoring.
