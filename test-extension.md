# extension testing guide

## the issue

manifest v3 removed the ability to read response bodies from the `webRequest` API. the background script was trying to re-fetch the API url, but that failed because:
- the meshy.ai API requires authentication (session cookies)
- background service workers run in an isolated context without page cookies
- chrome won't send cookies cross-origin even with permissions

## the fix

replaced the background script approach with a **fetch interceptor** in the content script:
- intercepts `window.fetch` calls before they complete
- clones the response to read the JSON data
- extracts model url and metadata from the API response
- stores data in chrome.storage.local
- injects download buttons when data is available

## testing steps

1. **reload the extension**
   - go to `chrome://extensions`
   - find "meshy.ai easy download"
   - click reload button

2. **open devtools console** (before loading meshy.ai)
   - press F12 or cmd+option+i
   - go to console tab
   - filter by `[meshy-dl]` to see extension logs

3. **navigate to meshy.ai**
   - go to https://www.meshy.ai/workspace
   - you should see: `[meshy-dl] loaded` and `[meshy-dl] fetch interceptor installed`

4. **click on a model to view it**
   - click any existing model in your workspace
   - watch console for:
     - `[meshy-dl] url changed: https://www.meshy.ai/workspace/{task-id}`
     - `[meshy-dl] intercepted task api: {task-id}`
     - `[meshy-dl] cached: {task-id} {file-size}`
     - `[meshy-dl] buttons inserted for: {task-id} {file-size}`

5. **verify buttons appear**
   - look for purple `.glb` and pink `.stl` buttons next to the download icon
   - they should appear within 1-2 seconds

6. **test downloads**
   - click the `.glb` button - should download immediately
   - click the `.stl` button - may take a few seconds (conversion happens client-side)

## debugging

if buttons don't appear, check console for:

**"download button not found after retries"**
- the DOM structure changed
- check if the download icon SVG path still starts with `M4.933 6.272h1.06V2.938`
- run in console: `document.querySelector('path[d^="M4.933 6.272h1.06V2.938"]')`

**"wrapper container not found"**
- the wrapper div structure changed
- check if there's still a `div.relative.inline-flex` parent
- run in console: `document.querySelector('path[d^="M4.933 6.272"]')?.closest('div.relative.inline-flex')`

**"no cached model for: {task-id}"**
- the API response path changed
- open network tab, filter by `tasks`, click a model
- inspect the response structure
- verify path: `result.result.generate.modelUrl`

**no "intercepted task api" log**
- the API url pattern changed
- check network tab for the actual API endpoint being called
- update regex in content.js line 41

## api response structure (current as of 2025-12-07)

based on the original code, the expected structure is:
```json
{
  "result": {
    "name": "model name",
    "args": {
      "draft": {
        "prompt": "fallback name"
      }
    },
    "result": {
      "generate": {
        "modelUrl": "https://assets.meshy.ai/..."
      }
    }
  }
}
```

if this structure changed, update lines 48-54 in content.js
