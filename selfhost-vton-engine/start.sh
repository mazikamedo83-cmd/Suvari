#!/usr/bin/env bash
set -euo pipefail

if [ -z "${VTON_SELFHOST_TOKEN:-}" ]; then
  echo "ERROR: VTON_SELFHOST_TOKEN is required (min 16 chars)."
  echo "Example: export VTON_SELFHOST_TOKEN=\"$(openssl rand -hex 32)\""
  exit 1
fi

export VTON_WEIGHTS_DIR="${VTON_WEIGHTS_DIR:-./weights}"
export VTON_OUTPUT_FORMAT="${VTON_OUTPUT_FORMAT:-WEBP}"
export VTON_MAX_IMAGE_MB="${VTON_MAX_IMAGE_MB:-5}"

echo "Starting SUVARI Self-Hosted FASHN VTON v1.5 engine on 127.0.0.1:8010 ..."
exec uvicorn app:app --host 127.0.0.1 --port 8010 --workers 1
