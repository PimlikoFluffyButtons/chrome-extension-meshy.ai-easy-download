#!/bin/bash
cd "$(dirname "$0")/.."
rm -f meshy-easy-download.zip
zip -r meshy-easy-download.zip manifest.json background.js content.js glb2stl.js icon16.png icon48.png icon128.png -x "*.DS_Store"
echo "created meshy-easy-download.zip"
