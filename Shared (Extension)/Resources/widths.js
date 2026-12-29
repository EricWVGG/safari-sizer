// Preset viewport widths (and optional heights) with descriptions: defaults,
// persistence, and validation. Stored per-device in storage.local (no syncing
// between devices).

export const DEFAULT_PRESETS = [
    { width: 390, height: 844, label: "iPhone 17e" },
    { width: 669, height: 951, label: "iPhone Duo (portrait)" },
    { width: 744, height: 1133, label: "iPad Mini" },
    { width: 951, height: 669, label: "iPhone Duo (wide)" },
    { width: 1200, height: 647, label: "Macbook Air" },
    { width: 1440, height: 797, label: "Macbook Pro 14\"" },
    { width: 1600, height: 932, label: "Macbook Pro 16\"" },
];
export const MIN_WIDTH = 200;
export const MAX_WIDTH = 10000;
export const MIN_HEIGHT = 200;
export const MAX_HEIGHT = 10000;
export const MAX_LABEL_LENGTH = 40;

const KEY = "widths";

const defaults = () => DEFAULT_PRESETS.map((preset) => ({ ...preset }));

function sanitizeHeight(value) {
    if (value === undefined || value === null || value === "") return null;
    const text = String(value).trim();
    if (!/^\d+$/.test(text)) return null;
    const height = Number(text);
    return height < MIN_HEIGHT || height > MAX_HEIGHT ? null : height;
}

// Coerce arbitrary input into a clean list of { width, height, label }: integer
// widths in range, an optional integer height in range (or null), trimmed
// labels, deduped by width (first wins), sorted by width. Bare numbers are
// accepted and get an empty label and no height.
export function sanitize(values) {
    const result = new Map();
    for (const value of Array.isArray(values) ? values : []) {
        const isObject = typeof value === "object" && value !== null;
        const text = String(isObject ? value.width : value).trim();
        if (!/^\d+$/.test(text)) continue;
        const width = Number(text);
        if (width < MIN_WIDTH || width > MAX_WIDTH || result.has(width)) continue;
        const label = isObject ? String(value.label ?? "").trim().slice(0, MAX_LABEL_LENGTH) : "";
        const height = isObject ? sanitizeHeight(value.height) : null;
        result.set(width, { width, height, label });
    }
    return [...result.values()].sort((a, b) => a.width - b.width);
}

export async function getPresets() {
    const stored = await browser.storage.local.get(KEY);
    return stored[KEY] === undefined ? defaults() : sanitize(stored[KEY]);
}

export async function setPresets(values) {
    const presets = sanitize(values);
    await browser.storage.local.set({ [KEY]: presets });
    return presets;
}

export async function resetPresets() {
    await browser.storage.local.remove(KEY);
    return defaults();
}

// Calls back with the new list whenever the stored presets change.
export function onPresetsChanged(callback) {
    const listener = (changes, area) => {
        if (area !== "local" || !(KEY in changes)) return;
        const { newValue } = changes[KEY];
        callback(newValue === undefined ? defaults() : sanitize(newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
}

// --- width/height mode -------------------------------------------------
// Whether preset buttons adjust only the width, or the width and height.

export const MODES = { WIDTH_ONLY: "width", BOTH: "both" };

const MODE_KEY = "mode";

const sanitizeMode = (value) => (value === MODES.BOTH ? MODES.BOTH : MODES.WIDTH_ONLY);

export async function getMode() {
    const stored = await browser.storage.local.get(MODE_KEY);
    return sanitizeMode(stored[MODE_KEY]);
}

export async function setMode(mode) {
    const value = sanitizeMode(mode);
    await browser.storage.local.set({ [MODE_KEY]: value });
    return value;
}

// Calls back with the new mode whenever it changes.
export function onModeChanged(callback) {
    const listener = (changes, area) => {
        if (area !== "local" || !(MODE_KEY in changes)) return;
        callback(sanitizeMode(changes[MODE_KEY].newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
}

// --- measure-by setting ------------------------------------------------
// Which neighbouring preset the popup outlines in yellow when the current
// width matches none: the closest narrower one ("min-width", the default)
// or the closest wider one ("max-width").

export const MEASURES = { MIN: "min-width", MAX: "max-width" };

const MEASURE_KEY = "measure";

const sanitizeMeasure = (value) => (value === MEASURES.MAX ? MEASURES.MAX : MEASURES.MIN);

export async function getMeasure() {
    const stored = await browser.storage.local.get(MEASURE_KEY);
    return sanitizeMeasure(stored[MEASURE_KEY]);
}

export async function setMeasure(measure) {
    const value = sanitizeMeasure(measure);
    await browser.storage.local.set({ [MEASURE_KEY]: value });
    return value;
}

export async function resetMeasure() {
    await browser.storage.local.remove(MEASURE_KEY);
    return MEASURES.MIN;
}

// Calls back with the new setting whenever it changes.
export function onMeasureChanged(callback) {
    const listener = (changes, area) => {
        if (area !== "local" || !(MEASURE_KEY in changes)) return;
        callback(sanitizeMeasure(changes[MEASURE_KEY].newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
}
