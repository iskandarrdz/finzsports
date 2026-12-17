#!/usr/bin/env bash
#
# Keeps finzsports.my on the newest commit of main: the server asks GitHub every minute and rebuilds
# the FINZ containers when there is something new. GitHub never has to connect to the server.
#
# Turn it on (once, as root on the server; run it again after changing this file):
#   curl -fsSL https://raw.githubusercontent.com/iskandarrdz/finzsports/main/deploy/self-update.sh | bash -s install
#
#   tail -f /var/log/finz-self-update.log          what it did
#   finz-self-update                               update now
#   systemctl disable --now finz-self-update.timer turn it off
#
set -euo pipefail

APP_DIR=/srv/apps/iskandar
BRANCH=main
PROGRAM=/usr/local/sbin/finz-self-update
UNITS=/etc/systemd/system
STATE=/var/lib/finz-self-update   # "deployed" = last commit that went live, "failed" = last one that did not
LOCK=/run/lock/finz-self-update.lock
RETRY_MINUTES=30                  # wait this long before building a failed commit again
export GIT_TERMINAL_PROMPT=0

log() { echo "$(date '+%F %T') $*"; }

# Run git as the folder's owner, so file ownership does not change
git_as_owner() { sudo -H -u "$(stat -c %U "$APP_DIR")" git -C "$APP_DIR" "$@"; }

update() {
  mkdir -p "$STATE"
  exec 9>"$LOCK"
  flock -w 900 9 || { log "Another update is still running."; exit 1; } # one update at a time

  timeout 60 sudo -H -u "$(stat -c %U "$APP_DIR")" git -C "$APP_DIR" fetch --quiet origin "$BRANCH" 9>&- \
    || { log "Could not reach GitHub."; exit 1; }
  local commit
  commit=$(git_as_owner rev-parse "origin/$BRANCH")

  if [ "$(cat "$STATE/deployed" 2>/dev/null || true)" = "$commit" ]; then
    [ "${1:-}" = quiet ] || log "Already up to date (${commit:0:7})."
    return 0
  fi
  # The timer does not rebuild a broken commit every minute; running the program by hand always tries
  if [ "${1:-}" = quiet ] && [ "$(cat "$STATE/failed" 2>/dev/null || true)" = "$commit" ] \
    && [ -n "$(find "$STATE/failed" -mmin "-$RETRY_MINUTES")" ]; then
    return 0
  fi

  log "Updating to ${commit:0:7}: $(git_as_owner log -1 --format=%s "$commit")"
  # If the build fails, the containers that are already running are left as they are
  if git_as_owner reset --quiet --hard "$commit" \
    && (cd "$APP_DIR" && docker compose up -d --build --wait --wait-timeout 180) 9>&-; then
    echo "$commit" > "$STATE/deployed"
    rm -f "$STATE/failed"
    docker image prune -f --filter label=com.docker.compose.project=iskandar >/dev/null 9>&- || true
    log "Live: ${commit:0:7}"
  else
    echo "$commit" > "$STATE/failed"
    log "FAILED: ${commit:0:7}. The reason is above."
    exit 1
  fi
}

install_timer() {
  # Installed as a copy, so a bad commit cannot break the updater itself
  local new
  new=$(mktemp)
  git_as_owner fetch --quiet origin "$BRANCH"
  git_as_owner show "origin/$BRANCH:deploy/self-update.sh" > "$new"
  bash -n "$new"
  install -m 755 "$new" "$PROGRAM"
  rm -f "$new"

  cat > "$UNITS/finz-self-update.service" <<UNIT
[Unit]
Description=Update FINZ Sports when main has a new commit
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
ExecStart=$PROGRAM quiet
TimeoutStartSec=45min
StandardOutput=append:/var/log/finz-self-update.log
StandardError=append:/var/log/finz-self-update.log
UNIT

  cat > "$UNITS/finz-self-update.timer" <<UNIT
[Unit]
Description=Check for a new FINZ Sports version every minute

[Timer]
OnBootSec=2min
OnUnitInactiveSec=1min
AccuracySec=10s

[Install]
WantedBy=timers.target
UNIT

  systemctl daemon-reload
  "$PROGRAM" # bring the site up to date now; stops here if that fails
  systemctl enable --now finz-self-update.timer
  log "Self-update is ON. Every push to $BRANCH goes live within a few minutes."
}

# Everything is in functions and stdin is closed, so this also works piped into bash
main() {
  [ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
  case "${1:-}" in
    install) install_timer ;;
    ""|quiet) update "${1:-}" ;;
    *) echo "Usage: $0 [install]"; exit 2 ;;
  esac
}

main "$@" </dev/null
exit
