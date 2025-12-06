#!/bin/bash
# resizes screenshot to chrome web store dimensions (1280x800)
# usage: ./scripts/resize-screenshot.sh /path/to/screenshot.png

if [ -z "$1" ]; then
  echo "usage: $0 <screenshot-path>"
  exit 1
fi

cd "$(dirname "$0")/.."
sips -z 800 1280 "$1" --out screenshot_store.png
echo "saved screenshot_store.png (1280x800)"
