// Firefox exposes the promise-based WebExtensions API under browser.
const extensionGlobal = globalThis as typeof globalThis & { browser?: typeof chrome; chrome?: typeof chrome }
export const web = (extensionGlobal.browser ?? extensionGlobal.chrome) as typeof chrome
