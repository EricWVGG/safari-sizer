// Resizes a Safari window so its *viewport* (window.innerWidth, and optionally
// window.innerHeight) matches a target size. The popup sends
// { type: "resize", width, height, tabId, windowId }, gets an immediate
// acknowledgement, and closes; the resize then runs here. `height` is null
// when only the width should change.

const TOLERANCE = 1;       // zoomed inner size is rounded, so ±1px counts as a match
const MAX_PASSES = 3;      // initial resize + up to two corrections
const SETTLE_TIMEOUT = 600;
const POLL_INTERVAL = 50;

// Per-axis descriptors: `dim` is the windows.update()/windows.get() key,
// `measureKey` is the corresponding measure() result key.
const WIDTH_AXIS = { dim: "width", measureKey: "inner" };
const HEIGHT_AXIS = { dim: "height", measureKey: "innerH" };

// --- delta cache -----------------------------------------------------------
// The background page is non-persistent, so prefer storage.session; fall back
// to memory if it isn't available in this Safari version. Stored as
// { width, height } (chrome size per axis); a legacy bare number (from before
// height support) is read as a width-only delta.

const memoryCache = new Map();
const session = browser.storage.session;

async function getCachedDelta(windowId) {
    const key = `delta:${windowId}`;
    const raw = session ? (await session.get(key))[key] : memoryCache.get(key);
    if (raw === undefined) return {};
    return typeof raw === "number" ? { width: raw } : raw;
}

async function setCachedDelta(windowId, delta) {
    const key = `delta:${windowId}`;
    if (session) await session.set({ [key]: delta });
    else memoryCache.set(key, delta);
}

browser.windows.onRemoved?.addListener((windowId) => {
    const key = `delta:${windowId}`;
    if (session) session.remove(key);
    else memoryCache.delete(key);
});

// --- per-tab popup ---------------------------------------------------------
// In the popup, tabs.query({ currentWindow: true }) returns the *focused*
// window's tab, even when the popup was opened from another window's toolbar.
// So give each tab its own popup URL naming the tab; the toolbar button in
// each window opens the popup for that window's active tab.

function tagTab(tabId) {
    if (tabId === undefined || tabId < 0) return;
    browser.action.setPopup({ tabId, popup: `popup.html?tab=${tabId}` }).catch(() => {});
}

async function tagAllTabs() {
    try {
        for (const { id } of await browser.tabs.query({})) tagTab(id);
    } catch (error) {
        console.error("Failed to tag tabs", error);
    }
}

browser.tabs.onCreated.addListener((tab) => tagTab(tab.id));
browser.tabs.onActivated.addListener(({ tabId }) => tagTab(tabId));
// Re-tag on navigation in case the browser resets tab-specific action settings.
browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status) tagTab(tabId);
});
browser.tabs.onReplaced?.addListener((addedTabId) => tagTab(addedTabId));
browser.runtime.onStartup?.addListener(tagAllTabs);
browser.runtime.onInstalled?.addListener(tagAllTabs);
tagAllTabs();

// --- measuring -------------------------------------------------------------

// Returns { inner, innerH } for the tab, or null if the page can't be scripted.
// window.outerWidth/outerHeight aren't used: they don't match the frame size
// that windows.update()/get() work in (it leaves out the window border).
async function measure(tabId) {
    try {
        const [result] = await browser.scripting.executeScript({
            target: { tabId },
            func: () => ({ inner: window.innerWidth, innerH: window.innerHeight }),
        });
        return result?.result ?? null;
    } catch {
        return null;
    }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// windows.update() can resolve before the page re-lays out, so poll until
// every requested axis moves away from its previous value (or give up after a timeout).
async function measureAfterResize(tabId, previous, axes) {
    const deadline = Date.now() + SETTLE_TIMEOUT;
    const unsettled = (sample) => axes.some(({ measureKey }) => sample[measureKey] === previous[measureKey]);
    let m = await measure(tabId);
    while (m && unsettled(m) && Date.now() < deadline) {
        await sleep(POLL_INTERVAL);
        m = await measure(tabId);
    }
    return m;
}

// --- resizing --------------------------------------------------------------

async function resize({ width: targetWidth, height: targetHeight, tabId, windowId }) {
    const win = await browser.windows.get(windowId);
    if (win.state === "fullscreen") {
        return { ok: false, error: "Exit full screen to resize" };
    }

    const axes = targetHeight != null ? [WIDTH_AXIS, HEIGHT_AXIS] : [WIDTH_AXIS];
    const targets = { width: targetWidth, height: targetHeight };
    const matches = (sample) => axes.every(({ dim, measureKey }) => Math.abs(sample[measureKey] - targets[dim]) <= TOLERANCE);
    const actualOf = (sample) => ({ width: sample.inner, height: sample.innerH });

    let m = await measure(tabId);
    if (m && matches(m)) {
        return { ok: true, actual: actualOf(m), approximate: false };
    }

    // Can't script this page: resize using the last known chrome size (or 0) per axis.
    if (!m) {
        const cached = await getCachedDelta(windowId);
        const update = {};
        for (const { dim } of axes) update[dim] = targets[dim] + (cached[dim] ?? 0);
        await browser.windows.update(windowId, update);
        return { ok: true, actual: null, approximate: true };
    }

    // Chrome size in the same units windows.update() uses, per axis.
    const delta = { ...(await getCachedDelta(windowId)) };
    for (const { dim, measureKey } of axes) delta[dim] = win[dim] - m[measureKey];
    await setCachedDelta(windowId, delta);

    let prev = {};
    let requested = {};
    for (const { dim } of axes) {
        prev[dim] = win[dim];
        requested[dim] = targets[dim] + delta[dim];
    }

    for (let pass = 1; pass <= MAX_PASSES; pass++) {
        await browser.windows.update(windowId, requested);
        const actualWin = await browser.windows.get(windowId);
        const actual = {};
        for (const { dim } of axes) actual[dim] = actualWin[dim];
        const next = await measureAfterResize(tabId, m, axes);
        if (!next) break;

        let allSettled = true;
        const nextRequested = {};
        for (const { dim, measureKey } of axes) {
            // Safari clamped the window (screen edge or minimum size): more passes won't help.
            // Only conclude that when the window didn't move at all; the reported size can
            // differ slightly from the requested one even when it isn't clamped.
            const clamped = actual[dim] !== requested[dim] && actual[dim] === prev[dim];
            const diff = targets[dim] - next[measureKey];

            // Screen points per CSS px on this axis, learned from this pass; differs
            // from 1 under page zoom.
            const dInner = next[measureKey] - m[measureKey];
            const dOuter = actual[dim] - prev[dim];
            const scale = dInner !== 0 && dOuter !== 0 && dOuter / dInner > 0 ? dOuter / dInner : 1;

            if (Math.abs(diff) <= TOLERANCE || clamped) {
                nextRequested[dim] = actual[dim];
            } else {
                allSettled = false;
                nextRequested[dim] = actual[dim] + Math.round(diff * scale);
            }
        }

        m = next;
        prev = actual;
        requested = nextRequested;
        if (allSettled) break;
    }

    // Remember the real chrome size for pages we can't script later.
    const finalDelta = { ...(await getCachedDelta(windowId)) };
    for (const { dim, measureKey } of axes) {
        if (m[measureKey] > 0) finalDelta[dim] = prev[dim] - m[measureKey];
    }
    await setCachedDelta(windowId, finalDelta);

    if (matches(m)) {
        return { ok: true, actual: actualOf(m), approximate: false };
    }
    return {
        ok: false,
        actual: actualOf(m),
        approximate: false,
        error: axes.length > 1
            ? `Got ${m.inner}×${m.innerH}px – limited by screen or minimum window size`
            : `Got ${m.inner}px – limited by screen or minimum window size`,
    };
}

// Serialize resizes so rapid clicks don't interleave correction passes.
let queue = Promise.resolve();

function enqueue(job) {
    const run = queue.then(job, job);
    queue = run.catch(() => {});
    return run;
}

// --- reporting -------------------------------------------------------------
// The popup closes as soon as a resize is queued, so failures are surfaced as
// a "!" badge (error in the tooltip) and shown the next time the popup opens.

let lastError = null;
const defaultTitle = browser.i18n.getMessage("extension_name");

async function report(result) {
    lastError = result.ok ? null : result.error ?? "Resize failed";
    await browser.action.setBadgeText({ text: lastError ? "!" : "" });
    await browser.action.setTitle({ title: lastError ?? defaultTitle });
}

browser.runtime.onMessage.addListener((request) => {
    if (request?.type === "resize") {
        enqueue(() => resize(request))
            .catch((error) => ({ ok: false, error: error?.message ?? String(error) }))
            .then(report)
            .catch((error) => console.error("Failed to report resize result", error));
        // Acknowledge immediately so the popup can close.
        return Promise.resolve({ queued: true });
    }
    if (request?.type === "takeLastError") {
        const error = lastError;
        lastError = null;
        return Promise.all([
            browser.action.setBadgeText({ text: "" }),
            browser.action.setTitle({ title: defaultTitle }),
        ]).then(() => error, () => error);
    }
    if (request?.type === "measure") {
        return measure(request.tabId).then((m) => (m ? { width: m.inner, height: m.innerH } : null));
    }
});
