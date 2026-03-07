/**
 * Privacy Shield — Background Script (Firefox)
 * Handles network interception, tab state management, risk scoring, and message routing.
 * Note: lookupTracker, computeRisk, getRiskLevel are loaded globally via manifest scripts array.
 */

// ─── Per-Tab State ────────────────────────────────────────
const tabData = {};

function createTabState(url) {
    return {
        url: url || '',
        trackers: {
            analytics: [],
            advertising: [],
            social: [],
            fingerprinting: [],
            other: []
        },
        cookies: {
            firstParty: 0,
            thirdParty: 0,
            longLived: 0
        },
        fingerprinting: {
            canvas: 0,
            audio: 0,
            webgl: 0,
            battery: 0,
            webrtc: 0
        },
        webrtc: {
            leakDetected: false,
            leakedIPs: []
        },
        thirdPartyDomains: new Set(),
        riskScore: 0,
        timestamp: Date.now()
    };
}

function getHostname(url) {
    try {
        return new URL(url).hostname;
    } catch {
        return '';
    }
}

function getBaseDomain(hostname) {
    const parts = hostname.split('.');
    if (parts.length <= 2) return hostname;
    return parts.slice(-2).join('.');
}

// ─── Network Request Interception ─────────────────────────
browser.webRequest.onBeforeRequest.addListener(
    (details) => {
        const { tabId, url } = details;
        // Firefox uses originUrl instead of initiator
        const initiator = details.originUrl || details.documentUrl || '';
        if (tabId < 0) return; // Ignore non-tab requests

        if (!tabData[tabId]) {
            tabData[tabId] = createTabState(initiator);
        }

        const state = tabData[tabId];
        const requestHost = getHostname(url);
        const initiatorHost = initiator ? getHostname(initiator) : '';

        // Check if third-party
        const requestBase = getBaseDomain(requestHost);
        const initiatorBase = getBaseDomain(initiatorHost);
        const isThirdParty = initiatorBase && requestBase !== initiatorBase;

        if (isThirdParty) {
            state.thirdPartyDomains.add(requestBase);
        }

        // Classify against tracker database
        const match = lookupTracker(requestHost);
        if (match) {
            const cat = match.category;
            if (state.trackers[cat] && !state.trackers[cat].includes(match.domain)) {
                state.trackers[cat].push(match.domain);
            }
            // Recompute risk
            state.riskScore = computeRisk(state);
            updateBadge(tabId, state.riskScore);
        }
    },
    { urls: ["<all_urls>"] }
);

// ─── Cookie Monitoring via Headers ────────────────────────
browser.webRequest.onHeadersReceived.addListener(
    (details) => {
        const { tabId, responseHeaders, url } = details;
        // Firefox uses originUrl instead of initiator
        const initiator = details.originUrl || details.documentUrl || '';
        if (tabId < 0 || !responseHeaders) return;
        if (!tabData[tabId]) tabData[tabId] = createTabState('');

        const state = tabData[tabId];
        const responseHost = getHostname(url);
        const pageHost = initiator ? getHostname(initiator) : '';
        const isThirdParty = pageHost && getBaseDomain(responseHost) !== getBaseDomain(pageHost);

        for (const header of responseHeaders) {
            if (header.name.toLowerCase() === 'set-cookie') {
                if (isThirdParty) {
                    state.cookies.thirdParty++;
                } else {
                    state.cookies.firstParty++;
                }

                // Check for long-lived cookies (> 30 days)
                const val = header.value || '';
                const maxAgeMatch = val.match(/max-age=(\d+)/i);
                const expiresMatch = val.match(/expires=([^;]+)/i);

                if (maxAgeMatch && parseInt(maxAgeMatch[1]) > 2592000) {
                    state.cookies.longLived++;
                } else if (expiresMatch) {
                    try {
                        const expiry = new Date(expiresMatch[1]);
                        const thirtyDays = Date.now() + 2592000000;
                        if (expiry.getTime() > thirtyDays) {
                            state.cookies.longLived++;
                        }
                    } catch { /* ignore parse errors */ }
                }

                state.riskScore = computeRisk(state);
                updateBadge(tabId, state.riskScore);
            }
        }
    },
    { urls: ["<all_urls>"] },
    ["responseHeaders"]
);

// ─── Navigation — Reset Tab State ─────────────────────────
browser.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId === 0) { // Main frame only
        tabData[details.tabId] = createTabState(details.url);
        updateBadge(details.tabId, 0);
    }
});

// Clean up on tab close
browser.tabs.onRemoved.addListener((tabId) => {
    delete tabData[tabId];
});

// ─── Badge Updates ────────────────────────────────────────
function updateBadge(tabId, score) {
    const { color, level } = getRiskLevel(score);
    const text = score > 0 ? score.toFixed(1) : '';

    browser.action.setBadgeText({ text, tabId });
    browser.action.setBadgeBackgroundColor({ color, tabId });
}

// ─── Message Router ───────────────────────────────────────
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    // Handle fingerprinting detections from content script
    if (msg.action === 'fingerprint_detected') {
        const tabId = sender.tab?.id;
        if (tabId == null || tabId < 0) return;

        if (!tabData[tabId]) {
            tabData[tabId] = createTabState(sender.tab.url || '');
        }

        const state = tabData[tabId];
        const vector = msg.vector;

        if (vector === 'webrtc' && msg.data?.ip) {
            state.webrtc.leakDetected = true;
            if (!state.webrtc.leakedIPs.includes(msg.data.ip)) {
                state.webrtc.leakedIPs.push(msg.data.ip);
            }
            state.fingerprinting.webrtc++;
        } else if (state.fingerprinting.hasOwnProperty(vector)) {
            state.fingerprinting[vector]++;
        }

        state.riskScore = computeRisk(state);
        updateBadge(tabId, state.riskScore);
        return;
    }

    // Handle popup requesting tab data
    if (msg.action === 'get_tab_data') {
        const tabId = msg.tabId;
        const state = tabData[tabId];

        if (!state) {
            sendResponse({ empty: true, riskScore: 0 });
            return;
        }

        // Serialize (Set → Array for JSON transport)
        const serialized = {
            ...state,
            thirdPartyDomains: state.thirdPartyDomains instanceof Set
                ? Array.from(state.thirdPartyDomains)
                : state.thirdPartyDomains
        };

        sendResponse(serialized);
        return;
    }

    // Handle settings queries
    if (msg.action === 'get_settings') {
        browser.storage.local.get('settings').then((result) => {
            sendResponse(result.settings || getDefaultSettings());
        });
        return true; // Async
    }

    if (msg.action === 'save_settings') {
        browser.storage.local.set({ settings: msg.settings }).then(() => {
            sendResponse({ success: true });
        });
        return true; // Async
    }
});

// ─── Default Settings ─────────────────────────────────────
function getDefaultSettings() {
    return {
        hardening: {
            canvas: true,
            audio: true,
            webgl: true,
            navigator: true,
            webrtc: true
        },
        scanner: {
            enabled: true,
            badgeEnabled: true
        }
    };
}

// Initialize settings on install
browser.runtime.onInstalled.addListener(() => {
    browser.storage.local.get('settings').then((result) => {
        if (!result.settings) {
            browser.storage.local.set({ settings: getDefaultSettings() });
        }
    });

    // Generate new session seed and store in local storage with a session prefix
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    browser.storage.local.set({ _sessionSeed: seed });
});
