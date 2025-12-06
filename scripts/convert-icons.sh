#!/bin/bash
# convert svg to png icons
magick -density 300 -background none icon.svg -resize 16x16 icon16.png
magick -density 300 -background none icon.svg -resize 48x48 icon48.png
magick -density 300 -background none icon.svg -resize 128x128 icon128.png
echo "done"
