#!/usr/bin/env bash
set -eu

source ../scripts/private_dirs.sh
test_dir=$(hirs_private_temp)
export HIRS_DATA_DIR="$test_dir"
unset HIRS_DB_KEY_FILE
export HIRS_DB_KEY
HIRS_DB_KEY=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
export HIRS_PORT="${HIRS_PORT:-3419}"
umask 077
export HIRS_ACCESS_KEY_FILE="$test_dir/access.key"
printf '%s\n' "$HIRS_E2E_ACCESS" > "$HIRS_ACCESS_KEY_FILE"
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
