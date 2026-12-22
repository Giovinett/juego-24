#!/usr/bin/env bash
# Genera los PNG del ícono desde assets/icon.svg (necesita rsvg-convert).
set -euo pipefail
cd "$(dirname "$0")/.."
rsvg-convert -w 180 -h 180 assets/icon.svg -o docs/icons/apple-touch-icon.png
rsvg-convert -w 192 -h 192 assets/icon.svg -o docs/icons/icon-192.png
rsvg-convert -w 512 -h 512 assets/icon.svg -o docs/icons/icon-512.png
ls -l docs/icons
