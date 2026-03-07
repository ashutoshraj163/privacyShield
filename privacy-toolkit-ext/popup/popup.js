/**
 * Privacy Shield — Popup Dashboard Logic
 * Fetches analysis data from the background service worker and renders the dashboard.
 */

(function () {
    'use strict';

    // ─── DOM References ─────────────────────────────────────
    const DOM = {
        gaugeScore: document.getElementById('gaugeScore'),
        gaugeFill: document.getElementById('gaugeFill'),
        gaugeContainer: document.getElementById('gaugeContainer'),
        riskLabel: document.getElementById('riskLabel'),
        siteUrl: document.getElementById('siteUrl'),
        gradStop1: document.getElementById('gradStop1'),
        gradStop2: document.getElementById('gradStop2'),

        trackerCount: document.getElementById('trackerCount'),
        analyticsCount: document.getElementById('analyticsCount'),
        advertisingCount: document.getElementById('advertisingCount'),
        socialCount: document.getElementById('socialCount'),
        fpServiceCount: document.getElementById('fpServiceCount'),

        fpCount: document.getElementById('fpCount'),
        canvasCount: document.getElementById('canvasCount'),
        audioCount: document.getElementById('audioCount'),
        webglCount: document.getElementById('webglCount'),

        cookieTotal: document.getElementById('cookieTotal'),
        firstPartyCookies: document.getElementById('firstPartyCookies'),
        thirdPartyCookies: document.getElementById('thirdPartyCookies'),
        longLivedCookies: document.getElementById('longLivedCookies'),

        webrtcStatus: document.getElementById('webrtcStatus'),
        webrtcSafe: document.getElementById('webrtcSafe'),
        leakedIPs: document.getElementById('leakedIPs'),
        webrtcCard: document.getElementById('webrtcCard'),

        exportBtn: document.getElementById('exportBtn'),
    };

    // Toggle references
    const toggleIds = ['canvas', 'audio', 'webgl', 'navigator', 'webrtc'];
    const toggles = {};
    toggleIds.forEach(id => {
        toggles[id] = document.getElementById(`toggle-${id}`);
    });

    // ─── Gauge Rendering ───────────────────────────────────
    const GAUGE_CIRCUMFERENCE = 311; // 75% of 2πr where r=66

    function setGauge(score) {
        const pct = Math.min(score / 10, 1);
        const dashLength = pct * GAUGE_CIRCUMFERENCE;
        DOM.gaugeFill.setAttribute('stroke-dasharray', `${dashLength} 415`);
        DOM.gaugeScore.textContent = score.toFixed(1);

        // Color based on risk level
        let color1, color2, levelClass, label, glowClass;
        if (score <= 3) {
            color1 = '#00e676'; color2 = '#69f0ae';
            levelClass = 'risk-low';
            label = 'LOW RISK';
            glowClass = 'gauge-glow-low';
        } else if (score <= 6) {
            color1 = '#ffd740'; color2 = '#ffab00';
            levelClass = 'risk-medium';
            label = 'MEDIUM RISK';
            glowClass = 'gauge-glow-medium';
        } else {
            color1 = '#ff5252'; color2 = '#ff1744';
            levelClass = 'risk-high';
            label = 'HIGH RISK';
            glowClass = 'gauge-glow-high';
        }

        DOM.gradStop1.setAttribute('stop-color', color1);
        DOM.gradStop2.setAttribute('stop-color', color2);
        DOM.gaugeScore.className = `gauge-score ${levelClass}`;
        DOM.riskLabel.className = `risk-label ${levelClass}`;
        DOM.riskLabel.textContent = label;
        DOM.gaugeContainer.className = `gauge-container ${glowClass}`;
    }

    // ─── Data Rendering ────────────────────────────────────
    function renderData(data) {
        if (!data || data.empty) {
            setGauge(0);
            DOM.riskLabel.textContent = 'NO DATA';
            DOM.riskLabel.className = 'risk-label';
            return;
        }

        // Risk score
        setGauge(data.riskScore || 0);

        // Site URL
        try {
            const url = new URL(data.url);
            DOM.siteUrl.textContent = url.hostname;
        } catch {
            DOM.siteUrl.textContent = data.url || '—';
        }

        // Trackers
        const trackers = data.trackers || {};
        const analyticsLen = (trackers.analytics || []).length;
        const advertisingLen = (trackers.advertising || []).length;
        const socialLen = (trackers.social || []).length;
        const fpServiceLen = (trackers.fingerprinting || []).length;
        const totalTrackers = analyticsLen + advertisingLen + socialLen + fpServiceLen;

        DOM.trackerCount.textContent = totalTrackers;
        DOM.analyticsCount.textContent = analyticsLen;
        DOM.advertisingCount.textContent = advertisingLen;
        DOM.socialCount.textContent = socialLen;
        DOM.fpServiceCount.textContent = fpServiceLen;

        // Fingerprinting
        const fp = data.fingerprinting || {};
        const canvasVal = fp.canvas || 0;
        const audioVal = fp.audio || 0;
        const webglVal = fp.webgl || 0;
        const totalFP = canvasVal + audioVal + webglVal + (fp.battery || 0) + (fp.webrtc || 0);

        DOM.fpCount.textContent = totalFP;
        DOM.canvasCount.textContent = canvasVal;
        DOM.audioCount.textContent = audioVal;
        DOM.webglCount.textContent = webglVal;

        // Cookies
        const cookies = data.cookies || {};
        const fp1 = cookies.firstParty || 0;
        const tp = cookies.thirdParty || 0;
        const ll = cookies.longLived || 0;
        DOM.cookieTotal.textContent = fp1 + tp;
        DOM.firstPartyCookies.textContent = fp1;
        DOM.thirdPartyCookies.textContent = tp;
        DOM.longLivedCookies.textContent = ll;

        // WebRTC
        const webrtc = data.webrtc || {};
        if (webrtc.leakDetected) {
            DOM.webrtcStatus.textContent = '⚠ LEAK';
            DOM.webrtcStatus.className = 'stat-count webrtc-status leak';
            DOM.webrtcSafe.style.display = 'none';
            DOM.leakedIPs.style.display = 'flex';
            DOM.leakedIPs.innerHTML = '';

            (webrtc.leakedIPs || []).forEach(ip => {
                const el = document.createElement('div');
                el.className = 'leaked-ip';
                el.textContent = ip;
                DOM.leakedIPs.appendChild(el);
            });

            // Update card border
            DOM.webrtcCard.style.borderColor = 'rgba(255, 82, 82, 0.2)';
        } else {
            DOM.webrtcStatus.textContent = 'Safe';
            DOM.webrtcStatus.className = 'stat-count webrtc-status safe';
            DOM.webrtcSafe.style.display = 'flex';
            DOM.leakedIPs.style.display = 'none';
        }
    }

    // ─── Fetch Data from Background ────────────────────────
    function fetchData() {
        browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
            if (!tabs || !tabs[0]) return;

            const tabId = tabs[0].id;

            browser.runtime.sendMessage(
                { action: 'get_tab_data', tabId }
            ).then((response) => {
                renderData(response);
            });
        });
    }

    // ─── Settings Management ───────────────────────────────
    function loadSettings() {
        browser.runtime.sendMessage({ action: 'get_settings' }).then((settings) => {
            if (!settings || !settings.hardening) return;
            toggleIds.forEach(id => {
                if (toggles[id]) {
                    toggles[id].checked = settings.hardening[id] !== false;
                }
            });
        });
    }

    function saveSettings() {
        const hardening = {};
        toggleIds.forEach(id => {
            hardening[id] = toggles[id] ? toggles[id].checked : true;
        });

        browser.runtime.sendMessage({
            action: 'save_settings',
            settings: {
                hardening,
                scanner: { enabled: true, badgeEnabled: true }
            }
        });
    }

    // Bind toggle events
    toggleIds.forEach(id => {
        if (toggles[id]) {
            toggles[id].addEventListener('change', saveSettings);
        }
    });

    // ─── Export Report ─────────────────────────────────────
    DOM.exportBtn.addEventListener('click', () => {
        browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
            if (!tabs || !tabs[0]) return;

            browser.runtime.sendMessage(
                { action: 'get_tab_data', tabId: tabs[0].id }
            ).then((data) => {
                if (!data) return;

                const report = {
                    tool: 'Privacy Shield v1.0',
                    exported: new Date().toISOString(),
                    url: data.url,
                    riskScore: data.riskScore,
                    trackers: data.trackers,
                    fingerprinting: data.fingerprinting,
                    cookies: data.cookies,
                    webrtc: data.webrtc,
                    thirdPartyDomains: data.thirdPartyDomains
                };

                const blob = new Blob(
                    [JSON.stringify(report, null, 2)],
                    { type: 'application/json' }
                );
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `privacy-shield-report-${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(url);

                // Visual feedback
                DOM.exportBtn.style.borderColor = 'rgba(0, 230, 118, 0.3)';
                DOM.exportBtn.style.color = 'var(--accent-green)';

                // Save original children safely (no innerHTML)
                const origChildren = Array.from(DOM.exportBtn.childNodes).map(n => n.cloneNode(true));

                // Build success icon via DOM API
                const svgNS = 'http://www.w3.org/2000/svg';
                const svg = document.createElementNS(svgNS, 'svg');
                svg.setAttribute('width', '16');
                svg.setAttribute('height', '16');
                svg.setAttribute('viewBox', '0 0 24 24');
                svg.setAttribute('fill', 'none');
                svg.setAttribute('stroke', 'currentColor');
                svg.setAttribute('stroke-width', '2');
                const polyline = document.createElementNS(svgNS, 'polyline');
                polyline.setAttribute('points', '20 6 9 17 4 12');
                svg.appendChild(polyline);

                DOM.exportBtn.replaceChildren(svg, document.createTextNode(' Report Exported!'));

                setTimeout(() => {
                    DOM.exportBtn.replaceChildren(...origChildren);
                    DOM.exportBtn.style.borderColor = '';
                    DOM.exportBtn.style.color = '';
                }, 2000);
            });
        });
    });

    // ─── Initialize ────────────────────────────────────────
    fetchData();
    loadSettings();

    // Auto-refresh every 2 seconds while popup is open
    setInterval(fetchData, 2000);

})();
