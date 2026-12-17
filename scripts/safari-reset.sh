#!/bin/bash
#
# Leaves exactly one Sizer for Safari extension in Safari on this Mac.
#
#   scripts/safari-reset.sh                   # keep the newest Debug/Release build in DerivedData
#   scripts/safari-reset.sh debug             # keep the Debug build
#   scripts/safari-reset.sh release           # keep the Release build
#   scripts/safari-reset.sh path/to/App.app   # keep this build
#
# macOS registers every copy of the app that Xcode builds (Debug, Release, the copy made while archiving,
# builds from other DerivedData folders or under the app's old name), and Safari lists each one's extension,
# even after the file is gone. This unregisters every copy LaunchServices knows about (matched by bundle
# identifier), then registers the one build to keep. It changes only registrations, never files.
#
# The "safari-sizer (macOS)" scheme runs this automatically as a Run pre-action (after building, before
# launching), logging to $TMPDIR/safari-sizer-reset.log. Quit and reopen Safari afterwards if it still
# lists an old copy.

set -u

APP_ID="com.whiskyvangoghgo.safari-sizer"
EXTENSION_ID="com.whiskyvangoghgo.safari-sizer.Extension"
APP_NAME="Sizer for Safari.app"
EXTENSION_NAME="safari-sizer Extension.appex"
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

# The build to keep.
case "${1:-}" in
    *.app | *.app/) keep="${1%/}" ;;
    debug | Debug) configurations=(Debug) ;;
    release | Release) configurations=(Release) ;;
    "") configurations=(Debug Release) ;;
    *)
        echo "Usage: $0 [debug | release | path/to/App.app]" >&2
        exit 2
        ;;
esac

if [ -z "${keep:-}" ]; then
    # The most recently built candidate in this project's DerivedData folders.
    keep=$(
        for configuration in "${configurations[@]}"; do
            for app in "$HOME"/Library/Developer/Xcode/DerivedData/safari-sizer-*/Build/Products/"$configuration/$APP_NAME"; do
                [ -d "$app" ] && printf '%s\t%s\n' "$(stat -f %m "$app")" "$app"
            done
        done | sort -rn | head -n 1 | cut -f 2-
    )
fi

if [ -z "$keep" ] || [ ! -d "$keep" ]; then
    echo "No build of $APP_NAME found${keep:+ at $keep}. Build the safari-sizer (macOS) scheme in Xcode, then run this again." >&2
    exit 1
fi
keep=$(cd "$keep" && pwd -P)

# Every registered copy of the app, wherever it is (or used to be). Each record in the dump is a block
# separated by a line of dashes; take the path of every block whose identifier is the app's. macOS's own
# placeholders (in `Daemon Containers`) aren't builds and have no Safari extension, so leave them alone.
registered=$(
    "$LSREGISTER" -dump 2>/dev/null | awk -v id="$APP_ID" '
        function flush() { if (identifier == id && path ~ /\.app$/) print path; path = ""; identifier = "" }
        /^-+$/ { flush(); next }
        /^path:/ { sub(/^path:[ \t]+/, ""); sub(/ \(0x[0-9a-f]+\)$/, ""); path = $0 }
        /^identifier:/ { sub(/^identifier:[ \t]+/, ""); identifier = $0 }
        END { flush() }
    ' | grep -v '/Library/Daemon Containers/' | sort -u
)

while IFS= read -r path; do
    [ -z "$path" ] && continue
    [ "$path" = "$keep" ] && continue
    "$LSREGISTER" -u "$path" >/dev/null 2>&1
    echo "Unregistered $path"
done <<< "$registered"

# Extensions PluginKit still holds from builds that are gone or no longer registered.
pluginkit -mAvvv -i "$EXTENSION_ID" 2>/dev/null | sed -n 's/^[[:space:]]*Path = //p' | while IFS= read -r path; do
    if [ "$path" != "$keep/Contents/PlugIns/$EXTENSION_NAME" ]; then
        pluginkit -r "$path" >/dev/null 2>&1
        echo "Removed extension $path"
    fi
done

"$LSREGISTER" -f "$keep"
# LaunchServices hands the extension to PluginKit in its own time; add it directly so it's there now.
pluginkit -a "$keep/Contents/PlugIns/$EXTENSION_NAME" >/dev/null 2>&1
echo
echo "Registered $keep"

echo
echo "Safari extensions registered:"
pluginkit -mAvvv -i "$EXTENSION_ID" 2>/dev/null | sed -n 's/^[[:space:]]*Path = /  /p'
