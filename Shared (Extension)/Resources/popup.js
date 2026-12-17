import { getPresets, onPresetsChanged, getMode, onModeChanged, MODES } from "./widths.js";
import { mountEditor, mountModeToggle } from "./editor.js";

const presets = document.getElementById("presets");
const editor = document.getElementById("editor");
const editToggle = document.getElementById("edit-toggle");
const nowLabel = document.getElementById("now");
const status = document.getElementById("status");
const modeContainer = document.getElementById("mode");

let tab = null;
let currentWidth = null;
let busy = false;
let editorMounted = false;
let mode = MODES.WIDTH_ONLY;
let presetList = [];

function renderPresets(list) {
    presetList = list;
    const sorted = [...list].sort((a, b) => a.width - b.width);
    presets.replaceChildren(...sorted.map(({ width, height, label }) => {
        const showHeight = mode === MODES.BOTH && height !== null;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.width = width;
        const widthText = document.createElement("span");
        widthText.className = "preset-width";
        widthText.textContent = showHeight ? `${width} × ${height}` : width;
        button.append(widthText);
        if (label) {
            const labelText = document.createElement("span");
            labelText.className = "preset-label";
            labelText.textContent = label;
            button.title = showHeight ? `${label} (${width}×${height}px)` : `${label} (${width}px)`;
            button.append(labelText);
        }
        button.disabled = busy;
        button.addEventListener("click", () => resizeTo(width, showHeight ? height : null));
        return button;
    }));
    highlight();
}

// Green outline on the preset matching the current width (±1px for zoom rounding);
// if none matches, yellow outline on the closest preset below the current width.
// This is always width-based: height has no effect on the outline.
function highlight() {
    const buttons = [...presets.querySelectorAll("button")];
    for (const button of buttons) button.classList.remove("current", "below");
    if (currentWidth === null) return;

    const match = buttons.find((button) => Math.abs(Number(button.dataset.width) - currentWidth) <= 1);
    if (match) {
        match.classList.add("current");
        return;
    }

    let below = null;
    for (const button of buttons) {
        const width = Number(button.dataset.width);
        if (width < currentWidth && (!below || width > Number(below.dataset.width))) below = button;
    }
    below?.classList.add("below");
}

function setBusy(value) {
    busy = value;
    for (const button of presets.querySelectorAll("button")) button.disabled = value;
}

function showNow(width) {
    currentWidth = width;
    nowLabel.textContent = width === null ? "Now: –" : `Now: ${width}px`;
    highlight();
}

function showStatus(text, isError = false) {
    status.textContent = text;
    status.classList.toggle("error", isError);
}

let measuring = false;
let measured = false;

async function refreshNow() {
    if (!tab || measuring) return;
    measuring = true;
    try {
        const result = await browser.runtime.sendMessage({ type: "measure", tabId: tab.id });
        // Only touch the DOM when the width changed.
        if (!measured || result !== currentWidth) showNow(result);
        measured = true;
    } finally {
        measuring = false;
    }
}

// Keep "Now" live if the window is resized while the popup stays open. The
// popup can't observe the page's viewport directly, so poll the background.
setInterval(() => {
    if (!busy && !document.hidden) refreshNow();
}, 250);

// The background acknowledges as soon as the resize is queued, then finishes
// on its own; failures show up as a toolbar badge and in the next popup.
// Waiting for the ack (rather than closing immediately) makes sure the
// message isn't lost when the popup goes away. `height` is null when the
// preset has none, or when the mode is width-only.
async function resizeTo(width, height) {
    if (busy || !tab) return;
    setBusy(true);
    try {
        await browser.runtime.sendMessage({
            type: "resize",
            width,
            height,
            tabId: tab.id,
            windowId: tab.windowId,
        });
        window.close();
    } catch (error) {
        showStatus(error?.message ?? String(error), true);
        setBusy(false);
    }
}

// Show (and clear) the error from the last resize, if it failed after the popup closed.
async function showLastError() {
    const error = await browser.runtime.sendMessage({ type: "takeLastError" });
    if (error) showStatus(error, true);
}

editToggle.addEventListener("click", () => {
    const editing = editor.hidden;
    editor.hidden = !editing;
    presets.hidden = editing;
    editToggle.textContent = editing ? "Done" : "Edit";
    if (editing && !editorMounted) {
        mountEditor(editor);
        editorMounted = true;
    }
});

mountModeToggle(modeContainer);
onPresetsChanged(renderPresets);
onModeChanged((newMode) => {
    mode = newMode;
    renderPresets(presetList);
});

// Find the tab this popup belongs to. `currentWindow` isn't reliable here:
// clicking the toolbar button of an unfocused window opens the popup on that
// window, but Safari still reports the focused window as current. So the
// background gives every tab its own popup URL (`popup.html?tab=<id>`), and
// the toolbar button in each window opens the one for that window's tab.
// Falls back to `currentWindow` for tabs the background hasn't tagged yet.
async function findTab() {
    const param = new URLSearchParams(location.search).get("tab");
    const tabId = param === null ? NaN : Number(param);
    if (Number.isInteger(tabId)) {
        try {
            return await browser.tabs.get(tabId);
        } catch {
            // Tab is gone; fall through.
        }
    }
    const [fallback] = await browser.tabs.query({ active: true, currentWindow: true });
    return fallback;
}

tab = await findTab();
[mode, presetList] = await Promise.all([getMode(), getPresets()]);
renderPresets(presetList);
await Promise.all([refreshNow(), showLastError()]);
