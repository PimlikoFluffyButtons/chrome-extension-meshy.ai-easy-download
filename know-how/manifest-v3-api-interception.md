# manifest v3 api interception

## the problem

chrome manifest v3 **removed** the ability to read response bodies from the `webRequest` API. this broke the original approach where:
- background script listened to `chrome.webRequest.onCompleted`
- tried to re-fetch the API url to get the response body
- but the re-fetch failed because it didn't have the page's authentication cookies

## why re-fetching doesn't work

the meshy.ai API requires authentication via session cookies. when the background service worker tries to fetch the same url:
- it runs in an isolated context (separate from the page)
- doesn't have access to the page's cookies
- gets a 401 or empty response

## the solution: fetch interceptor

instead of using background script + webRequest, we intercept fetch calls directly in the content script:

```javascript
const originalFetch = window.fetch;

window.fetch = async function(...args) {
  const response = await originalFetch.apply(this, args);
  const url = typeof args[0] === 'string' ? args[0] : args[0]?.url;

  if (url && url.match(/api\.meshy\.ai\/web\/v2\/tasks\/([a-f0-9-]+)$/)) {
    const clone = response.clone();
    clone.json().then(data => {
      // process API response
    });
  }

  return response;
};
```

### key points:
- runs in the page context (has access to cookies)
- must use `response.clone()` to read the body (responses can only be read once)
- must return the original response to avoid breaking the page
- must be injected at `document_start` to catch all fetch calls

## alternative: XHR interceptor

if the site uses XMLHttpRequest instead of fetch:

```javascript
const originalOpen = XMLHttpRequest.prototype.open;
const originalSend = XMLHttpRequest.prototype.send;

XMLHttpRequest.prototype.open = function(method, url) {
  this._url = url;
  return originalOpen.apply(this, arguments);
};

XMLHttpRequest.prototype.send = function() {
  this.addEventListener('load', function() {
    if (this._url.match(/api\.meshy\.ai\/web\/v2\/tasks\//)) {
      const data = JSON.parse(this.responseText);
      // process API response
    }
  });
  return originalSend.apply(this, arguments);
};
```

## manifest requirements

```json
{
  "content_scripts": [{
    "matches": ["https://www.meshy.ai/*"],
    "js": ["content.js"],
    "run_at": "document_start"  // critical!
  }]
}
```

## background script still useful for:
- declarative net request rules
- cross-tab messaging
- persistent state (but be careful - service workers can restart)
- background tasks (alarms, notifications)

## don't use background script for:
- reading API response bodies (impossible in MV3)
- re-fetching authenticated requests (cookies not shared)
- anything that requires page context
