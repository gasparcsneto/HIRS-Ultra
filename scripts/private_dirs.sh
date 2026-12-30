#!/usr/bin/env bash

hirs_check_private_dir() {
  "${HIRS_PYTHON:-python3}" - "$1" <<'PY'
from pathlib import Path
import stat
import sys

path = Path(sys.argv[1])
mode = path.lstat().st_mode if path.is_absolute() else 0
if not stat.S_ISDIR(mode) or mode & 0o077:
    raise SystemExit("A pasta do laboratório deve ser absoluta, privada e regular.")
PY
}

hirs_private_dir() (
  umask 077
  [[ "$1" == /* ]] || exit 2
  mkdir -p -- "$1"
  hirs_check_private_dir "$1"
)

hirs_private_temp() (
  umask 077
  template=${1:-"${TMPDIR:-/tmp}/hirs.XXXXXXXX"}
  [[ "$template" == /* ]] || exit 2
  directory=$(mktemp -d "$template") || exit
  if ! hirs_check_private_dir "$directory"; then
    rmdir -- "$directory"
    exit 2
  fi
  printf '%s\n' "$directory"
)
