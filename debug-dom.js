// run this in the browser console on meshy.ai model viewer page
// to verify the DOM structure for button injection

console.log('=== meshy.ai dom structure debugger ===\n');

// check for download button SVG
const downloadPath = document.querySelector('path[d^="M4.933 6.272h1.06V2.938"]');
if (downloadPath) {
  console.log('✓ download icon SVG found');
  console.log('  path:', downloadPath);

  const btn = downloadPath.closest('button');
  if (btn) {
    console.log('✓ download button found');
    console.log('  button:', btn);

    const wrapper = btn.closest('div.relative.inline-flex');
    if (wrapper) {
      console.log('✓ wrapper div.relative.inline-flex found');
      console.log('  wrapper:', wrapper);
      console.log('  parent:', wrapper.parentNode);
      console.log('\n✓✓✓ all DOM elements found! button injection should work.');
    } else {
      console.log('✗ wrapper div.relative.inline-flex NOT found');
      console.log('\nwalking up the DOM tree from button:');
      let current = btn.parentNode;
      let depth = 0;
      while (current && depth < 10) {
        console.log(`  ${depth}: ${current.tagName}.${current.className}`);
        current = current.parentNode;
        depth++;
      }
    }
  } else {
    console.log('✗ download button NOT found (no button parent for SVG path)');
  }
} else {
  console.log('✗ download icon SVG NOT found');
  console.log('\nsearching for similar paths:');
  const allPaths = document.querySelectorAll('path[d*="M4.933"]');
  if (allPaths.length > 0) {
    allPaths.forEach((p, i) => {
      console.log(`  ${i}: d="${p.getAttribute('d')}"`);
    });
  } else {
    console.log('  no paths starting with M4.933 found');
  }
}

// check for task id in url
console.log('\n=== url info ===');
const taskIdMatch = window.location.pathname.match(/\/workspace\/([a-f0-9-]+)$/);
if (taskIdMatch) {
  console.log('✓ task id in url:', taskIdMatch[1]);
} else {
  console.log('✗ no task id in url');
  console.log('  current url:', window.location.href);
}

// check for existing extension buttons
console.log('\n=== extension buttons ===');
const existingBtns = document.querySelectorAll('.meshy-dl-btn');
if (existingBtns.length > 0) {
  console.log('✓ found extension buttons:', existingBtns.length);
  existingBtns.forEach((btn, i) => {
    console.log(`  ${i}: taskId=${btn.dataset.taskId} format=${btn.dataset.format}`);
  });
} else {
  console.log('✗ no extension buttons found');
}

// check chrome.storage
console.log('\n=== checking storage ===');
chrome.storage.local.get('models', (result) => {
  const models = result.models || {};
  const count = Object.keys(models).length;
  console.log(`cached models: ${count}`);
  if (count > 0) {
    Object.entries(models).forEach(([taskId, model]) => {
      console.log(`  ${taskId}: ${model.name} (${model.size})`);
      console.log(`    url: ${model.url}`);
    });
  }
});
