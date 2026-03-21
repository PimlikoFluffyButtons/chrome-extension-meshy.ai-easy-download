#!/bin/bash
# builds release zip for chrome web store
set -e
cd "$(dirname "$0")/.."

# convert icons from svg
echo "converting icons..."
magick -density 300 -background none icon.svg -resize 16x16 icon16.png
magick -density 300 -background none icon.svg -resize 48x48 icon48.png
magick -density 300 -background none icon.svg -resize 128x128 icon128.png

# resize screenshot if provided
if [ -n "$1" ]; then
  echo "resizing screenshot..."
  sips -z 800 1280 "$1" --out screenshot_store.png
fi

# build zip with all extension files
echo "building zip..."
rm -f meshy-easy-download.zip
zip -r meshy-easy-download.zip \
  manifest.json \
  content.js \
  content-main.js \
  glb2stl.js \
  icon16.png \
  icon48.png \
  icon128.png \
  -x "*.DS_Store"

echo "done: meshy-easy-download.zip"
