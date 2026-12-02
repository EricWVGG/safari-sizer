// Shared preset editor, mounted by both the popup and the options page.
// A row commits when focus leaves it (or on Enter), not per keystroke, so
// sanitizing and re-sorting never happen mid-typing and tabbing between a
// row's fields doesn't save a half-entered preset.

import {
    getPresets, setPresets, resetPresets, onPresetsChanged, sanitize,
    MIN_WIDTH, MAX_WIDTH, MAX_LABEL_LENGTH,
    MODES, getMode, setMode, onModeChanged,
} from "./widths.js";

export function mountEditor(container) {
    let current = [];
    let pending = null; // external change that arrived while an input had focus
    let saving = Promise.resolve();

    const root = document.createElement("div");
    root.className = "editor";
    container.replaceChildren(root);

    const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const hasFocus = () => root.contains(document.activeElement) && document.activeElement.tagName === "INPUT";

    // Current contents of every row, including the trailing "add" row.
    const readRows = () => [...root.querySelectorAll(".row")].map((row) => ({
        width: row.querySelector(".width").value.trim(),
        height: row.querySelector(".height").value.trim(),
        label: row.querySelector(".label").value.trim(),
    }));

    // Whether the DOM already shows exactly `presets` followed by an empty add row.
    function domShows(presets) {
        const shown = presets.map(({ width, height, label }) => ({
            width: String(width),
            height: height === null ? "" : String(height),
            label,
        }));
        return sameList(readRows(), [...shown, { width: "", height: "", label: "" }]);
    }

    function makeRow({ width, height, label }, isAdd) {
        const row = document.createElement(isAdd ? "div" : "li");
        row.className = isAdd ? "row add-row" : "row";

        const widthInput = document.createElement("input");
        widthInput.type = "text";
        widthInput.inputMode = "numeric";
        widthInput.className = "width";
        widthInput.placeholder = `${MIN_WIDTH}–${MAX_WIDTH}`;
        widthInput.value = width;
        widthInput.setAttribute("aria-label", isAdd ? "New preset width" : `Width for ${label || width}`);

        const heightInput = document.createElement("input");
        heightInput.type = "text";
        heightInput.inputMode = "numeric";
        heightInput.className = "height";
        heightInput.placeholder = "Height";
        heightInput.value = height === null ? "" : height;
        heightInput.setAttribute("aria-label", isAdd ? "New preset height" : `Height for ${label || width}`);

        const labelInput = document.createElement("input");
        labelInput.type = "text";
        labelInput.className = "label";
        labelInput.placeholder = "Description";
        labelInput.maxLength = MAX_LABEL_LENGTH;
        labelInput.value = label;
        labelInput.setAttribute("aria-label", isAdd ? "New preset description" : `Description for ${width}`);

        for (const input of [widthInput, heightInput, labelInput]) {
            input.addEventListener("keydown", (event) => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    commit({ refocusAdd: isAdd });
                } else if (event.key === "Escape") {
                    event.preventDefault();
                    render(current);
                }
            });
        }
        row.addEventListener("focusout", (event) => {
            if (!row.contains(event.relatedTarget)) commit();
        });

        const button = document.createElement("button");
        button.type = "button";
        if (isAdd) {
            button.textContent = "Add";
            button.addEventListener("click", () => commit({ refocusAdd: true }));
        } else {
            button.className = "remove";
            button.textContent = "−";
            button.title = `Remove ${width}`;
            button.addEventListener("click", () => {
                if (!root.contains(row)) return; // list was re-rendered under the click
                row.remove();
                commit();
            });
        }

        row.append(widthInput, heightInput, labelInput, button);
        return row;
    }

    function render(presets) {
        current = presets;
        pending = null;

        const list = document.createElement("ul");
        list.append(...presets.map((preset) => makeRow(preset, false)));

        const reset = document.createElement("button");
        reset.type = "button";
        reset.className = "reset";
        reset.textContent = "Reset to defaults";
        reset.addEventListener("click", async () => render(await resetPresets()));

        root.replaceChildren(list, makeRow({ width: "", height: "", label: "" }, true), reset);
    }

    // Gather every row (including the "add" row), sanitize, and save.
    // Saves are chained so overlapping commits apply in order.
    function commit({ refocusAdd = false } = {}) {
        saving = saving.then(async () => {
            if (domShows(current)) return; // nothing edited
            const presets = sanitize(readRows());
            // Only rebuild the DOM if sanitizing changed what's shown (re-sort,
            // dedupe, invalid entry, or a newly added row); this keeps focus put.
            const needsRender = !domShows(presets);
            current = presets; // set before saving so our own change event is ignored
            await setPresets(presets);
            if (needsRender) render(presets);
            if (refocusAdd) root.querySelector(".add-row .width")?.focus();
        });
        return saving;
    }

    // Apply changes made elsewhere (other editor instance), but never yank
    // the list out from under an input that has focus.
    onPresetsChanged((presets) => {
        if (sameList(presets, current)) return;
        if (hasFocus()) pending = presets;
        else render(presets);
    });
    root.addEventListener("focusout", () => {
        setTimeout(() => {
            if (pending && !hasFocus()) render(pending);
        });
    });

    // The height column is hidden in width-only mode, but edited values stay
    // in the DOM (and storage), so switching modes never loses them.
    const applyMode = (mode) => root.classList.toggle("width-only", mode !== MODES.BOTH);
    onModeChanged(applyMode);
    getMode().then(applyMode);

    getPresets().then(render);
}

// Segmented "Width only" / "Width and height" toggle, shared by the popup and
// the options page. Reflects (and writes) the global mode live.
export function mountModeToggle(container) {
    const root = document.createElement("div");
    root.className = "mode-toggle";
    container.replaceChildren(root);

    const name = `mode-${Math.random().toString(36).slice(2)}`;
    const options = [
        { value: MODES.WIDTH_ONLY, text: "Width only" },
        { value: MODES.BOTH, text: "Width and height" },
    ];

    const inputs = options.map(({ value, text }) => {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "radio";
        input.name = name;
        input.value = value;
        input.addEventListener("change", () => {
            if (input.checked) setMode(value);
        });
        label.append(input, document.createTextNode(text));
        root.append(label);
        return input;
    });

    const applyMode = (mode) => {
        for (const input of inputs) input.checked = input.value === mode;
    };
    onModeChanged(applyMode);
    getMode().then(applyMode);
}
