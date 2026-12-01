#!/usr/bin/env bash
# fhss-synced-file

set -euo pipefail
exec >/tmp/post-setup.full.log 2>&1

wait_for_tcp() {
  local host="$1"
  local port="$2"
  local label="$3"
  local timeout_seconds="${4:-10}"

  echo "waiting for ${label} for up to ${timeout_seconds}s"
  for _ in $(seq 1 "${timeout_seconds}"); do
    if bash -lc "</dev/tcp/${host}/${port}" >/dev/null 2>&1; then
      echo "${label} is ready"
      return 0
    fi
    sleep 1
  done

  echo "timed out waiting for ${label}"
  return 1
}

start_proxy() {
  local listen_port="$1"
  local target_host="$2"
  local target_port="$3"
  local log_file="$4"

  pkill -f "socat .*TCP-LISTEN:${listen_port}," || true

  setsid sh -c \
    "exec socat -d -d -lf '${log_file}' TCP4-LISTEN:${listen_port},bind=0.0.0.0,fork,reuseaddr TCP4:${target_host}:${target_port}" \
    >/dev/null 2>&1 < /dev/null &
}

wait_for_tcp db 5432 "db"
wait_for_tcp file 23646 "seaweedfs"
wait_for_tcp email 8025 "mailpit"

start_proxy 5432 db 5432 /tmp/db-proxy.log
start_proxy 23646 file 23646 /tmp/file-proxy.log
start_proxy 8025 email 8025 /tmp/email-proxy.log

echo "After startup:"
ss -lnt | grep -E '5432|23646|8025' || true
ps -ef | grep socat | grep -v grep || true 
