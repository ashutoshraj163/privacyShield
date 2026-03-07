/**
 * Privacy Shield — Risk Scoring Engine
 * Computes a composite privacy risk score from 0 to 10.
 */

/**
 * Normalize a value to 0-1 range using logarithmic diminishing returns.
 * @param {number} val - Raw count
 * @param {number} ceiling - Expected maximum for full score
 * @returns {number} Normalized value between 0 and 1
 */
function normalize(val, ceiling) {
    if (val <= 0) return 0;
    return Math.min(Math.log2(val + 1) / Math.log2(ceiling + 1), 1);
}

/**
 * Computes a composite risk score from tab state.
 *
 * Weights:
 *   - Third-party trackers loaded:     25% → max 2.5 pts
 *   - Fingerprinting API calls:        30% → max 3.0 pts
 *   - Third-party cookies set:         15% → max 1.5 pts
 *   - WebRTC leak detected:            15% → max 1.5 pts (binary)
 *   - Third-party domain exfiltration: 15% → max 1.5 pts
 *
 * @param {Object} tabState - The per-tab state object
 * @returns {number} Risk score (0.0 – 10.0, one decimal place)
 */
function computeRisk(tabState) {
    // Count all trackers across categories
    const trackerCount = Object.values(tabState.trackers)
        .reduce((sum, arr) => sum + arr.length, 0);

    // Count all fingerprinting attempts across vectors
    const fpCount = Object.values(tabState.fingerprinting)
        .reduce((sum, v) => sum + v, 0);

    // Cookie risk
    const cookieScore = tabState.cookies.thirdParty + (tabState.cookies.longLived * 0.5);

    // WebRTC leak (binary)
    const webrtcScore = tabState.webrtc.leakDetected ? 1 : 0;

    // Third-party domain count
    const exfilCount = tabState.thirdPartyDomains instanceof Set
        ? tabState.thirdPartyDomains.size
        : (tabState.thirdPartyDomains || 0);

    // Compute weighted score
    const score =
        normalize(trackerCount, 20) * 2.5 +
        normalize(fpCount, 10) * 3.0 +
        normalize(cookieScore, 15) * 1.5 +
        webrtcScore * 1.5 +
        normalize(exfilCount, 30) * 1.5;

    return Math.round(score * 10) / 10;
}

/**
 * Returns the risk level label and color for a given score.
 * @param {number} score - Risk score 0-10
 * @returns {{ label: string, color: string, level: string }}
 */
function getRiskLevel(score) {
    if (score <= 3) {
        return { label: 'Low Risk', color: '#00e676', level: 'low' };
    } else if (score <= 6) {
        return { label: 'Medium Risk', color: '#ffd740', level: 'medium' };
    } else {
        return { label: 'High Risk', color: '#ff5252', level: 'high' };
    }
}

// Available globally when loaded via manifest background scripts
