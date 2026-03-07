/**
 * Privacy Shield — Content Script (ISOLATED World)
 * Acts as a message bridge between inject.js (MAIN world) and the background script.
 * Also injects inject.js into the page's MAIN world via a DOM script element.
 */

// ─── Inject the MAIN-world script ────────────────────────
// Firefox doesn't support content_scripts "world": "MAIN",
// so we inject inject.js via a <script> tag pointing to the
// web_accessible_resource.
(function injectMainWorldScript() {
    const script = document.createElement('script');
    script.src = browser.runtime.getURL('inject.js');
    script.onload = function () {
        this.remove(); // Clean up after injection
    };
    (document.head || document.documentElement).appendChild(script);
})();

// ─── Listen for fingerprint detection messages from inject.js ──
window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    const data = event.data;
    if (!data || data.type !== '__PRIVACY_SHIELD_FP__') return;

    // Forward to background script
    try {
        browser.runtime.sendMessage({
            action: 'fingerprint_detected',
            vector: data.vector,
            data: data.data || null
        });
    } catch {
        // Extension context may be invalidated on navigation
    }
});

// Listen for commands from background
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'get_page_info') {
        sendResponse({
            url: window.location.href,
            title: document.title
        });
    }
    return false;
});
