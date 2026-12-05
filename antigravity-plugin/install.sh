#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SRC_PLUGIN="${SCRIPT_DIR}/agy-hpc-copilot"
PLUGIN_DIR="${HOME}/.gemini/config/plugins/agy-hpc-copilot"
UNINSTALL=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --uninstall)
      UNINSTALL=1
      shift
      ;;
    --plugin-dir)
      if [ "$#" -lt 2 ]; then
        echo "[ERROR] --plugin-dir requires a path" >&2
        exit 1
      fi
      PLUGIN_DIR="$2"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--plugin-dir <dir>] [--uninstall]"
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [ "$UNINSTALL" -eq 1 ]; then
  if [ -d "$PLUGIN_DIR" ]; then
    rm -rf "$PLUGIN_DIR"
    echo "[OK] Removed Antigravity plugin: $PLUGIN_DIR"
  else
    echo "[SKIP] Plugin not installed: $PLUGIN_DIR"
  fi
  exit 0
fi

if [ ! -f "${SRC_PLUGIN}/plugin.json" ]; then
  echo "[ERROR] Plugin source not found: ${SRC_PLUGIN}" >&2
  exit 1
fi

if command -v node >/dev/null 2>&1; then
  echo "[INFO] Detected Node.js: $(node --version)"
else
  echo "[WARN] Node.js (>=18.18) was not found on PATH. Antigravity Sidecar requires Node.js." >&2
fi

mkdir -p "$(dirname "$PLUGIN_DIR")"
rm -rf "$PLUGIN_DIR"
cp -R "$SRC_PLUGIN" "$PLUGIN_DIR"

SKILL_DEST="${PLUGIN_DIR}/skills/hpc-web-copilot"
mkdir -p "$SKILL_DEST"
for asset in scripts profiles references LICENSE; do
  if [ -e "${REPO_ROOT}/${asset}" ]; then
    rm -rf "${SKILL_DEST:?}/${asset}"
    cp -R "${REPO_ROOT}/${asset}" "${SKILL_DEST}/${asset}"
  fi
done
rm -rf "${SKILL_DEST}/scripts/__pycache__"

echo "[OK] Installed agy-hpc-copilot -> ${PLUGIN_DIR}"
echo "[NEXT] Restart Antigravity (or reload plugins) and open the 'HPC Copilot' Aux Pane."
