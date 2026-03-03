/**
 * Privacy Shield — Tracker Domain Database
 * Curated list of known tracking, advertising, analytics, and fingerprinting domains.
 * Lookup uses suffix matching for subdomain coverage.
 */

const TRACKER_DB = {
    // ─── Analytics ─────────────────────────────────────────
    "google-analytics.com": "analytics",
    "googletagmanager.com": "analytics",
    "analytics.google.com": "analytics",
    "hotjar.com": "analytics",
    "mixpanel.com": "analytics",
    "segment.io": "analytics",
    "segment.com": "analytics",
    "amplitude.com": "analytics",
    "heap.io": "analytics",
    "heapanalytics.com": "analytics",
    "plausible.io": "analytics",
    "matomo.cloud": "analytics",
    "newrelic.com": "analytics",
    "nr-data.net": "analytics",
    "fullstory.com": "analytics",
    "mouseflow.com": "analytics",
    "clarity.ms": "analytics",
    "crazyegg.com": "analytics",
    "kissmetrics.com": "analytics",
    "optimizely.com": "analytics",
    "chartbeat.com": "analytics",
    "parsely.com": "analytics",
    "quantserve.com": "analytics",
    "scorecardresearch.com": "analytics",
    "omtrdc.net": "analytics",
    "demdex.net": "analytics",
    "adobedtm.com": "analytics",
    "tags.tiqcdn.com": "analytics",
    "ensighten.com": "analytics",
    "cdn.mxpnl.com": "analytics",
    "sentry.io": "analytics",
    "bugsnag.com": "analytics",
    "logrocket.io": "analytics",
    "logrocket.com": "analytics",

    // ─── Advertising ───────────────────────────────────────
    "doubleclick.net": "advertising",
    "googlesyndication.com": "advertising",
    "googleadservices.com": "advertising",
    "google-ads.com": "advertising",
    "googleads.g.doubleclick.net": "advertising",
    "facebook.net": "advertising",
    "amazon-adsystem.com": "advertising",
    "criteo.com": "advertising",
    "criteo.net": "advertising",
    "outbrain.com": "advertising",
    "taboola.com": "advertising",
    "adsrvr.org": "advertising",
    "adnxs.com": "advertising",
    "rubiconproject.com": "advertising",
    "pubmatic.com": "advertising",
    "openx.net": "advertising",
    "casalemedia.com": "advertising",
    "indexexchange.com": "advertising",
    "bidswitch.net": "advertising",
    "sharethrough.com": "advertising",
    "33across.com": "advertising",
    "media.net": "advertising",
    "advertising.com": "advertising",
    "turn.com": "advertising",
    "contextweb.com": "advertising",
    "yieldmo.com": "advertising",
    "sovrn.com": "advertising",
    "lijit.com": "advertising",
    "moatads.com": "advertising",
    "serving-sys.com": "advertising",
    "sizmek.com": "advertising",
    "flashtalking.com": "advertising",
    "teads.tv": "advertising",
    "smartadserver.com": "advertising",
    "adform.net": "advertising",

    // ─── Social / Tracking Pixels ──────────────────────────
    "connect.facebook.net": "social",
    "facebook.com": "social",
    "fbcdn.net": "social",
    "platform.twitter.com": "social",
    "t.co": "social",
    "platform.linkedin.com": "social",
    "snap.licdn.com": "social",
    "linkedin.com": "social",
    "tiktok.com": "social",
    "analytics.tiktok.com": "social",
    "pinterest.com": "social",
    "pinimg.com": "social",
    "reddit.com": "social",
    "redditstatic.com": "social",
    "snap.com": "social",
    "sc-static.net": "social",

    // ─── Fingerprinting Services ───────────────────────────
    "fingerprintjs.com": "fingerprinting",
    "cdn.fingerprint.com": "fingerprinting",
    "fpjs.io": "fingerprinting",
    "fpjs.pro": "fingerprinting",
    "fingerprintjs.pro": "fingerprinting",
    "deviceidentity.com": "fingerprinting",
    "iovation.com": "fingerprinting",
    "threatmetrix.com": "fingerprinting",
    "maxmind.com": "fingerprinting",
    "sift.com": "fingerprinting",

    // ─── Data Brokers & Misc Tracking ──────────────────────
    "bluekai.com": "advertising",
    "exelator.com": "advertising",
    "liveramp.com": "advertising",
    "acxiom.com": "advertising",
    "oracle.com/cx": "advertising",
    "agkn.com": "advertising",
    "rlcdn.com": "advertising",
    "pippio.com": "advertising",
    "krxd.net": "analytics",
    "bounceexchange.com": "analytics",
    "marketo.net": "analytics",
    "marketo.com": "analytics",
    "hubspot.com": "analytics",
    "hs-analytics.net": "analytics",
    "hs-scripts.com": "analytics",
    "pardot.com": "analytics",
    "go.pardot.com": "analytics",
    "intercom.io": "analytics",
    "intercomcdn.com": "analytics",
    "drift.com": "analytics",
    "zdassets.com": "analytics",
    "zendesk.com": "analytics",
};

/**
 * Lookup a hostname in the tracker database.
 * Uses suffix matching to handle subdomains.
 * @param {string} hostname - The hostname to look up (e.g. "www.google-analytics.com")
 * @returns {{ domain: string, category: string } | null}
 */
function lookupTracker(hostname) {
    // Direct match first
    if (TRACKER_DB[hostname]) {
        return { domain: hostname, category: TRACKER_DB[hostname] };
    }

    // Walk up the domain hierarchy for suffix matching
    const parts = hostname.split('.');
    for (let i = 1; i < parts.length - 1; i++) {
        const suffix = parts.slice(i).join('.');
        if (TRACKER_DB[suffix]) {
            return { domain: suffix, category: TRACKER_DB[suffix] };
        }
    }

    return null;
}

// Export for use in background.js (ES module)
export { TRACKER_DB, lookupTracker };
