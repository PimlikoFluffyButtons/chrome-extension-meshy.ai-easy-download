# meshy.ai easy download

chrome extension that adds download buttons to meshy.ai for quick GLB/STL exports

![screenshot](screenshot_store.png)

## features

- one-click GLB downloads directly from the model viewer
- STL export (converts GLB to STL for 3D printing)
- shows file size before downloading
- smart file naming with model name + task ID

## install

### from chrome web store
*(coming soon)*

### manual install
1. download or clone this repo
2. go to `chrome://extensions`
3. enable "developer mode"
4. click "load unpacked" and select the folder

## usage

1. open https://www.meshy.ai/workspace
2. click on any model to view it
3. download buttons appear in the toolbar
4. click `.glb` or `.stl` to download

## how it works

- content script intercepts fetch calls to meshy.ai API
- extracts model URL, name, and file size from API responses
- caches model data in chrome.storage.local
- injects download buttons into viewer toolbar
- STL conversion happens client-side using lightweight GLB parser

## privacy

this extension:
- does **not** collect any personal data
- does **not** track browsing activity
- does **not** transmit data to external servers
- stores only temporary model metadata locally (cleared on browser close)

all processing happens entirely in your browser.

## disclaimer

this is an unofficial extension and is not affiliated with Meshy Inc.
