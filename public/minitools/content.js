// MiniTools ✨ — Content Script
// Runs on web pages - can detect selected text and communicate with popup

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getSelectedText') {
    sendResponse({ text: window.getSelection().toString() });
  }
  if (request.action === 'getPageInfo') {
    sendResponse({ url: window.location.href, title: document.title });
  }
});

// Detect clipboard paste events on the page for clipboard history
document.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text');
  if (text && text.trim()) {
    chrome.storage.local.get(['clipHistory'], (result) => {
      const history = result.clipHistory || [];
      history.unshift(text);
      if (history.length > 20) history.pop();
      chrome.storage.local.set({ clipHistory: history });
    });
  }
});
