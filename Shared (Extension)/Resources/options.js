import { mountEditor, mountModeToggle, mountListPicker } from "./editor.js";

mountModeToggle(document.getElementById("mode"));
mountListPicker(document.getElementById("list"));
mountEditor(document.getElementById("editor"));
