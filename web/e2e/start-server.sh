#!/usr/bin/env bash
set -eu

test_dir=$(mktemp -d)
export HIRS_DATA_DIR="$test_dir"
unset HIRS_DB_KEY_FILE
export HIRS_DB_KEY
HIRS_DB_KEY=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
export HIRS_PORT=3419
unset HIRS_ORIGIN HIRS_WEB_DIR

cd ..
./target/debug/hirs-server &
server_pid=$!
cleanup() {
  kill "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
  rm -rf -- "$test_dir"
}
trap 'exit 0' TERM INT
trap cleanup EXIT
wait "$server_pid"
