#!/bin/bash
#
# worktree-preview.sh - serve this checkout's site/ on its own local port and
# open it in Orca's embedded browser. Orca runs it from orca.yaml when it
# creates or removes a worktree; it can also be run by hand.
#
# Usage:
#   scripts/worktree-preview.sh up [dir]      start (or keep) the preview of this checkout
#                                             (or of checkout dir) and open it in an Orca tab
#   scripts/worktree-preview.sh restart [dir] restart it with the current server
#   scripts/worktree-preview.sh down [dir]    stop it
#   scripts/worktree-preview.sh status [dir]  port, launch agent and HTTP probe
#
# The server is scripts/serve.py (page paths survive a reload), installed to
# ~/Library/Application Support/reefbase/serve.py so every checkout's preview
# runs the newest copy, even checkouts made before it existed.
#
# Each checkout gets a port in 8740-8799, kept in .dev/preview-port, and a
# launch agent (KeepAlive) so the server survives closed terminals and logins.
#
# Environment:
#   PREVIEW_BROWSER=0    never open an Orca browser tab
#
# Written for the stock macOS bash 3.2.
#
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "${2:-$HERE}" && pwd)"
SERVER="$HOME/Library/Application Support/reefbase/serve.py"
PORT_FILE="$ROOT/.dev/preview-port"
PORT_MIN=8740
PORT_MAX=8799
DOMAIN="gui/$(id -u)"
SLUG="$(basename "$ROOT" | tr -c 'A-Za-z0-9-\n' '-')"
LABEL="com.inventmarine.reefbase.preview.$SLUG"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$ROOT/.dev/preview.log"

die() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

http_code() { curl -s -o /dev/null -m 3 -w '%{http_code}' "$1" 2>/dev/null; }
port_busy() { nc -z 127.0.0.1 "$1" 2>/dev/null; }
loaded() { launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; }

pick_port() {
    # The recorded port, or the first free one after a start point derived from
    # the checkout path, so a worktree tends to get the same port every time.
    if [ -f "$PORT_FILE" ]; then
        PORT="$(cat "$PORT_FILE")"
        return 0
    fi
    local span=$((PORT_MAX - PORT_MIN + 1)) start i p
    start=$(( $(printf '%s' "$ROOT" | cksum | cut -d' ' -f1) % span ))
    for i in $(seq 0 $((span - 1))); do
        p=$((PORT_MIN + (start + i) % span))
        if ! port_busy "$p" && ! grep -qs "<string>$p</string>" "$HOME"/Library/LaunchAgents/com.inventmarine.reefbase.preview.*.plist; then
            PORT="$p"
            mkdir -p "$ROOT/.dev"
            echo "$PORT" > "$PORT_FILE"
            return 0
        fi
    done
    die "no free preview port in $PORT_MIN-$PORT_MAX"
}

write_plist() {
    local python
    python="$(command -v python3)" || die "python3 not found"
    mkdir -p "$ROOT/.dev" "$(dirname "$PLIST")"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$python</string><string>$SERVER</string>
    <string>--port</string><string>$PORT</string>
    <string>--bind</string><string>127.0.0.1</string>
    <string>--dir</string><string>$ROOT/site</string>
  </array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
EOF
}

open_browser() {
    # A tab in Orca's embedded browser for this worktree, unless one already
    # shows the preview. Only inside Orca (its terminals export ORCA_*).
    local url="$1" selector="path:$ROOT"
    [ "${PREVIEW_BROWSER:-1}" = 0 ] && return 0
    [ -n "${ORCA_WORKTREE_ID:-}${ORCA_TAB_ID:-}${ORCA_AGENT_SESSION_ID:-}" ] || return 0
    command -v orca >/dev/null 2>&1 || return 0
    if orca tab list --worktree "$selector" --json 2>/dev/null | grep -qF "127.0.0.1:$PORT"; then
        echo "Orca browser tab for $url already open"
    elif orca tab create --url "$url" --worktree "$selector" --json >/dev/null 2>&1; then
        echo "opened $url in Orca's browser"
    else
        echo "could not open an Orca browser tab (orca tab create failed)" >&2
    fi
}

install_server() {
    mkdir -p "$(dirname "$SERVER")"
    [ -f "$HERE/scripts/serve.py" ] && cp "$HERE/scripts/serve.py" "$SERVER"
    [ -f "$SERVER" ] || die "no scripts/serve.py to install"
}

cmd_up() {
    [ -d "$ROOT/site" ] || die "no site/ directory in $ROOT"
    install_server
    pick_port
    if [ "${RESTART:-0}" = 1 ] || ! loaded || [ "$(http_code "http://127.0.0.1:$PORT/")" != 200 ] ||
        ! grep -qF "$SERVER" "$PLIST" 2>/dev/null; then
        if loaded; then
            launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null
            local n=0; while loaded && [ "$n" -lt 20 ]; do sleep 0.5; n=$((n + 1)); done
        fi
        write_plist
        launchctl bootstrap "$DOMAIN" "$PLIST" || die "launchctl bootstrap failed"
        local waited=0
        until [ "$(http_code "http://127.0.0.1:$PORT/")" = 200 ]; do
            [ "$waited" -ge 20 ] && { tail -20 "$LOG" 2>/dev/null; die "preview not answering on port $PORT"; }
            sleep 1
            waited=$((waited + 1))
        done
    fi
    echo "ReefBase preview for $(basename "$ROOT"): http://127.0.0.1:$PORT/"
    open_browser "http://127.0.0.1:$PORT/"
}

cmd_down() {
    loaded && launchctl bootout "$DOMAIN/$LABEL"
    rm -f "$PLIST"
    echo "stopped the preview for $(basename "$ROOT")"
}

cmd_status() {
    [ -f "$PORT_FILE" ] || { echo "no preview port recorded"; return 0; }
    PORT="$(cat "$PORT_FILE")"
    if loaded; then echo "launch agent $LABEL loaded"; else echo "launch agent $LABEL not loaded"; fi
    echo "http://127.0.0.1:$PORT/ -> $(http_code "http://127.0.0.1:$PORT/")"
}

case "${1:-up}" in
    up)     cmd_up ;;
    restart) RESTART=1 cmd_up ;;
    down)   cmd_down ;;
    status) cmd_status ;;
    *)      die "usage: $0 [up|restart|down|status] [checkout-dir]" ;;
esac
