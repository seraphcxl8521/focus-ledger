#!/usr/bin/env bash
# Start, inspect or stop the local static server used to verify focus-ledger.
# Usage: serve.sh start|stop|status
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
PORT="${PORT:-4173}"
RUN_DIR="$ROOT/verification/run"
PID_FILE="$RUN_DIR/serve.pid"
LOG_FILE="$RUN_DIR/serve.log"
URL="http://127.0.0.1:$PORT/"

alive() { [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; }

start() {
  mkdir -p "$RUN_DIR"
  if alive; then
    echo "already running (pid $(cat "$PID_FILE")) on $URL"
    return 0
  fi
  if lsof -ti "tcp:$PORT" >/dev/null 2>&1; then
    echo "port $PORT is owned by another process: $(lsof -ti "tcp:$PORT" | tr '\n' ' ')" >&2
    echo "stop it or set PORT=<free port>" >&2
    exit 1
  fi
  python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT" >"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"

  local want tmp
  want="$(shasum -a 256 "$ROOT/index.html" | cut -d' ' -f1)"
  tmp="$(mktemp)"
  for _ in $(seq 1 40); do
    # Download once per attempt: piping straight into `grep -q` would SIGPIPE
    # curl, and pipefail would turn a successful match into a failure.
    if curl -fsS "$URL" -o "$tmp" 2>/dev/null && grep -q 'id="card-pomodoro"' "$tmp"; then
      local got
      got="$(shasum -a 256 "$tmp" | cut -d' ' -f1)"
      if [ "$got" = "$want" ]; then
        rm -f "$tmp"
        echo "ready on $URL (pid $(cat "$PID_FILE"))"
        return 0
      fi
      echo "served index.html does not match the working tree" >&2
    fi
    sleep 0.25
  done
  rm -f "$tmp"
  echo "server did not become ready; see $LOG_FILE" >&2
  stop
  exit 1
}

stop() {
  if alive; then
    local pid
    pid="$(cat "$PID_FILE")"
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
    echo "stopped pid $pid"
  else
    echo "not running"
  fi
  rm -f "$PID_FILE"
}

status() {
  local rc=0
  if alive; then
    echo "pid: $(cat "$PID_FILE") (alive)"
  else
    echo "pid: none"
    rc=1
  fi
  local code
  code="$(curl -fsS -o /dev/null -w '%{http_code}' "$URL" 2>/dev/null || echo 000)"
  echo "http: $code"
  [ "$code" = "200" ] || rc=1
  if [ -f "$ROOT/index.html" ]; then
    local want got
    want="$(shasum -a 256 "$ROOT/index.html" | cut -d' ' -f1)"
    got="$(curl -fsS "$URL" 2>/dev/null | shasum -a 256 | cut -d' ' -f1 || echo unavailable)"
    if [ "$got" = "$want" ]; then
      echo "served file: matches working tree"
    else
      echo "served file: MISMATCH (restart the server)"
      rc=1
    fi
  fi
  return $rc
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  status) status ;;
  *) echo "usage: $0 start|stop|status" >&2; exit 2 ;;
esac
