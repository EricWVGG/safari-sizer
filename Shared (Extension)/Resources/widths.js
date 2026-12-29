// Preset viewport widths (and optional heights) with descriptions: defaults,
// persistence, and validation. Stored per-device in storage.local (no syncing
// between devices).

// Built-in preset lists. "Popular devices" is the default active list.
// Tailwind and Bootstrap heights are derived from the width: xs and sm ×2.22,
// md ×1.33, lg/xl/2xl ×0.5625 (16:9), rounded; "modern smartphones" is 920.
export const PRESET_LISTS = [
    {
        id: "popular",
        name: "Popular devices",
        presets: [
            { width: 390, height: 844, label: "iPhone 17e" },
            { width: 669, height: 951, label: "iPhone Duo (portrait)" },
            { width: 744, height: 1133, label: "iPad Mini" },
            { width: 951, height: 669, label: "iPhone Duo (wide)" },
            { width: 1200, height: 647, label: "Macbook Air" },
            { width: 1440, height: 797, label: "Macbook Pro 14\"" },
            { width: 1600, height: 932, label: "Macbook Pro 16\"" },
        ],
    },
    {
        id: "tailwind",
        name: "Tailwind",
        presets: [
            { width: 360, height: 799, label: "xs: low-end smartphones" },
            { width: 414, height: 920, label: "modern smartphones" },
            { width: 640, height: 1421, label: "sm: phablets" },
            { width: 768, height: 1021, label: "md: tablets (portrait)" },
            { width: 1024, height: 576, label: "lg: tablets (landscape) / small laptops" },
            { width: 1280, height: 720, label: "xl: desktops / standard laptops" },
            { width: 1536, height: 864, label: "2xl: large desktops" },
        ],
    },
    {
        id: "bootstrap",
        name: "Bootstrap",
        presets: [
            { width: 360, height: 799, label: "xs: low-end smartphones" },
            { width: 414, height: 920, label: "modern smartphones" },
            { width: 576, height: 1279, label: "sm: phablets" },
            { width: 768, height: 1021, label: "md: tablets (portrait)" },
            { width: 992, height: 558, label: "lg: tablets (landscape) / small laptops" },
            { width: 1200, height: 675, label: "xl: desktops / standard laptops" },
            { width: 1400, height: 788, label: "2xl: large desktops" },
        ],
    },
];
export const DEFAULT_LIST = "popular";
export const MIN_WIDTH = 200;
export const MAX_WIDTH = 10000;
export const MIN_HEIGHT = 200;
export const MAX_HEIGHT = 10000;
export const MAX_LABEL_LENGTH = 40;

const LIST_KEY = "list";

const sanitizeList = (value) => (PRESET_LISTS.some(({ id }) => id === value) ? value : DEFAULT_LIST);

// Each list is stored under its own key. "Popular devices" keeps the original
// "widths" key, so edits made before lists existed carry over.
const presetsKey = (listId) => (listId === DEFAULT_LIST ? "widths" : `widths:${listId}`);
const PRESET_KEYS = new Set(PRESET_LISTS.map(({ id }) => presetsKey(id)));

const defaults = (listId) =>
    PRESET_LISTS.find(({ id }) => id === listId).presets.map((preset) => ({ ...preset }));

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

// --- active list -------------------------------------------------------
// Which preset list the popup shows and the editor edits.

export async function getList() {
    const stored = await browser.storage.local.get(LIST_KEY);
    return sanitizeList(stored[LIST_KEY]);
}

export async function setList(listId) {
    const value = sanitizeList(listId);
    await browser.storage.local.set({ [LIST_KEY]: value });
    return value;
}

// Calls back with the new list id whenever the active list changes.
export function onListChanged(callback) {
    const listener = (changes, area) => {
        if (area !== "local" || !(LIST_KEY in changes)) return;
        callback(sanitizeList(changes[LIST_KEY].newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
}

// --- presets of a list -------------------------------------------------
// These default to the active list.

export async function getPresets(listId) {
    const id = listId === undefined ? await getList() : sanitizeList(listId);
    const key = presetsKey(id);
    const stored = await browser.storage.local.get(key);
    return stored[key] === undefined ? defaults(id) : sanitize(stored[key]);
}

export async function setPresets(values, listId) {
    const id = listId === undefined ? await getList() : sanitizeList(listId);
    const presets = sanitize(values);
    await browser.storage.local.set({ [presetsKey(id)]: presets });
    return presets;
}

// Restores one list (the active one by default) to its factory presets.
export async function resetPresets(listId) {
    const id = listId === undefined ? await getList() : sanitizeList(listId);
    await browser.storage.local.remove(presetsKey(id));
    return defaults(id);
}

// Calls back with the active list's presets (and its id) whenever they change,
// either because that list was edited or because another list became active.
export function onPresetsChanged(callback) {
    const listener = async (changes, area) => {
        if (area !== "local") return;
        const keys = Object.keys(changes);
        if (!keys.includes(LIST_KEY) && !keys.some((key) => PRESET_KEYS.has(key))) return;
        const listId = await getList();
        const key = presetsKey(listId);
        if (!(LIST_KEY in changes) && !(key in changes)) return; // another list changed
        const presets = key in changes
            ? (changes[key].newValue === undefined ? defaults(listId) : sanitize(changes[key].newValue))
            : await getPresets(listId);
        callback(presets, listId);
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

// Calls back with the new setting whenever it changes.
export function onMeasureChanged(callback) {
    const listener = (changes, area) => {
        if (area !== "local" || !(MEASURE_KEY in changes)) return;
        callback(sanitizeMeasure(changes[MEASURE_KEY].newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
}
