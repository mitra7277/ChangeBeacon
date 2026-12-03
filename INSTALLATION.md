# Install ChangeBeacon locally

Download the ZIP for your browser and extract it to a folder you intend to keep. The ZIP itself is for submission. Load the extracted folder for development.

## Chrome or Microsoft Edge

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable **Developer mode** and choose **Load unpacked**.
3. Select the folder that directly contains `manifest.json`. Use `dist/chrome` or `dist/edge` if you built the source.
4. Pin ChangeBeacon from the toolbar extensions menu if you want one-click access.

## Firefox desktop

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on** and select the extracted `manifest.json`. Use `dist/firefox/manifest.json` if you built the source.
3. Open ChangeBeacon from the Extensions menu. A temporary install ends when Firefox closes. A persistent standard install requires Mozilla signing.

## Windows PowerShell developer workflow

```powershell
Expand-Archive .\ChangeBeacon-source.zip .\ChangeBeacon
Set-Location .\ChangeBeacon
npm ci
npm run dev
```

Load the appropriate output via the browser. After editing, reload the extension and refresh open extension tabs. For checks, production builds and ZIP packages:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run package
Get-ChildItem .\release
```
