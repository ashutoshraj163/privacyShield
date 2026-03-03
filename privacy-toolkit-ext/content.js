/**
 * Privacy Shield — Content Script (ISOLATED World)
 * Acts as a message bridge between inject.js (MAIN world) and the background service worker.
 */

// Listen for fingerprint detection messages from inject.js
window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    const data = event.data;
    if (!data || data.type !== '__PRIVACY_SHIELD_FP__') return;

    // Forward to background service worker
    try {
        chrome.runtime.sendMessage({
            action: 'fingerprint_detected',
            vector: data.vector,
            data: data.data || null
        });
    } catch {
        // Extension context may be invalidated on navigation
    }
});

// Listen for commands from background
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'get_page_info') {
        sendResponse({
            url: window.location.href,
            title: document.title
        });
    }
    return false;
});
