/**
 * Privacy Shield — MAIN World Injection Script
 * Runs in the page's own JavaScript context to override native APIs.
 * Provides fingerprint randomization and tracking API neutralization.
 */
(function () {
    'use strict';

    // ─── Session Seed (deterministic per session, random across sessions) ───
    const seedArray = new Uint32Array(4);
    crypto.getRandomValues(seedArray);
    const SESSION_SEED = seedArray[0];

    // Simple seeded PRNG (xorshift32)
    let rngState = SESSION_SEED || 1;
    function xorshift32() {
        rngState ^= rngState << 13;
        rngState ^= rngState >> 17;
        rngState ^= rngState << 5;
        return (rngState >>> 0) / 4294967296;
    }

    // Noise generators
    function pixelNoise() {
        return Math.floor(xorshift32() * 5) - 2; // -2 to +2
    }

    function audioNoise() {
        return (xorshift32() - 0.5) * 0.0002; // ±0.0001
    }

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    // Notify the content script of a fingerprinting attempt
    function notifyFingerprint(vector, data) {
        try {
            window.postMessage({
                type: '__PRIVACY_SHIELD_FP__',
                vector: vector,
                data: data || null
            }, '*');
        } catch { /* silently ignore */ }
    }

    // ═══════════════════════════════════════════════════════════
    //  CANVAS FINGERPRINT DEFENDER
    // ═══════════════════════════════════════════════════════════

    // Override getImageData
    const originalGetImageData = CanvasRenderingContext2D.prototype.getImageData;
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'getImageData', {
        value: function (...args) {
            const imageData = originalGetImageData.apply(this, args);
            const data = imageData.data;

            // Apply subtle noise to non-transparent pixels
            for (let i = 0; i < data.length; i += 4) {
                if (data[i] || data[i + 1] || data[i + 2]) {
                    data[i] = clamp(data[i] + pixelNoise(), 0, 255);
                    data[i + 1] = clamp(data[i + 1] + pixelNoise(), 0, 255);
                    data[i + 2] = clamp(data[i + 2] + pixelNoise(), 0, 255);
                }
            }

            notifyFingerprint('canvas');
            return imageData;
        },
        writable: false,
        configurable: false
    });

    // Override toDataURL
    const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
        value: function (...args) {
            // Inject noise by reading and rewriting pixel data
            const ctx = this.getContext('2d');
            if (ctx) {
                try {
                    const imageData = originalGetImageData.call(ctx, 0, 0, this.width, this.height);
                    const data = imageData.data;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i] || data[i + 1] || data[i + 2]) {
                            data[i] = clamp(data[i] + pixelNoise(), 0, 255);
                            data[i + 1] = clamp(data[i + 1] + pixelNoise(), 0, 255);
                            data[i + 2] = clamp(data[i + 2] + pixelNoise(), 0, 255);
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                } catch { /* cross-origin canvas, skip */ }
            }
            notifyFingerprint('canvas');
            return originalToDataURL.apply(this, args);
        },
        writable: false,
        configurable: false
    });

    // Override toBlob
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        value: function (callback, ...args) {
            const ctx = this.getContext('2d');
            if (ctx) {
                try {
                    const imageData = originalGetImageData.call(ctx, 0, 0, this.width, this.height);
                    const data = imageData.data;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i] || data[i + 1] || data[i + 2]) {
                            data[i] = clamp(data[i] + pixelNoise(), 0, 255);
                            data[i + 1] = clamp(data[i + 1] + pixelNoise(), 0, 255);
                            data[i + 2] = clamp(data[i + 2] + pixelNoise(), 0, 255);
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                } catch { /* cross-origin canvas, skip */ }
            }
            notifyFingerprint('canvas');
            return originalToBlob.call(this, callback, ...args);
        },
        writable: false,
        configurable: false
    });

    // ═══════════════════════════════════════════════════════════
    //  AUDIO FINGERPRINT DEFENDER
    // ═══════════════════════════════════════════════════════════

    const originalGetChannelData = AudioBuffer.prototype.getChannelData;
    Object.defineProperty(AudioBuffer.prototype, 'getChannelData', {
        value: function (channel) {
            const data = originalGetChannelData.call(this, channel);
            notifyFingerprint('audio');

            // Return a proxy that injects noise on read access
            return new Proxy(data, {
                get(target, prop, receiver) {
                    if (typeof prop === 'string' && !isNaN(prop)) {
                        return target[prop] + audioNoise();
                    }
                    // For methods like slice(), copyWithin(), etc.
                    const value = Reflect.get(target, prop, receiver);
                    if (typeof value === 'function') {
                        return value.bind(target);
                    }
                    return value;
                }
            });
        },
        writable: false,
        configurable: false
    });

    // ═══════════════════════════════════════════════════════════
    //  WEBGL FINGERPRINT DEFENDER
    // ═══════════════════════════════════════════════════════════

    const GPU_POOL = [
        { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel Iris Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 580 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)' },
        { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, Apple M1, OpenGL 4.1)' },
        { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, Apple M2, OpenGL 4.1)' },
    ];

    const selectedGPU = GPU_POOL[SESSION_SEED % GPU_POOL.length];

    // Override for WebGLRenderingContext
    function patchWebGLGetParameter(proto) {
        const original = proto.getParameter;
        Object.defineProperty(proto, 'getParameter', {
            value: function (param) {
                try {
                    const ext = this.getExtension('WEBGL_debug_renderer_info');
                    if (ext) {
                        if (param === ext.UNMASKED_VENDOR_WEBGL) {
                            notifyFingerprint('webgl');
                            return selectedGPU.vendor;
                        }
                        if (param === ext.UNMASKED_RENDERER_WEBGL) {
                            notifyFingerprint('webgl');
                            return selectedGPU.renderer;
                        }
                    }
                } catch { /* context may not support the extension */ }

                // Mask certain hardware-revealing params
                if (param === 0x0D33) { // MAX_TEXTURE_SIZE
                    return 8192 + (SESSION_SEED % 8192);
                }
                if (param === 0x8869) { // MAX_VERTEX_ATTRIBS
                    return 16;
                }

                return original.call(this, param);
            },
            writable: false,
            configurable: false
        });
    }

    if (typeof WebGLRenderingContext !== 'undefined') {
        patchWebGLGetParameter(WebGLRenderingContext.prototype);
    }
    if (typeof WebGL2RenderingContext !== 'undefined') {
        patchWebGLGetParameter(WebGL2RenderingContext.prototype);
    }

    // ═══════════════════════════════════════════════════════════
    //  NAVIGATOR PROPERTY ROTATION
    // ═══════════════════════════════════════════════════════════

    const UA_POOL = [
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36', platform: 'Win32', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36', platform: 'Win32', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', platform: 'Win32', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36', platform: 'MacIntel', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36', platform: 'MacIntel', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', platform: 'MacIntel', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36', platform: 'Linux x86_64', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36', platform: 'Linux x86_64', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', platform: 'Linux x86_64', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36', platform: 'Win32', languages: ['en-US', 'en', 'es'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15', platform: 'MacIntel', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0', platform: 'Win32', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:122.0) Gecko/20100101 Firefox/122.0', platform: 'Linux x86_64', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:122.0) Gecko/20100101 Firefox/122.0', platform: 'MacIntel', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0', platform: 'Win32', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 Edg/122.0.0.0', platform: 'MacIntel', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 OPR/108.0.0.0', platform: 'Win32', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 OPR/108.0.0.0', platform: 'Linux x86_64', languages: ['en-US'] },
        { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36', platform: 'Win32', languages: ['en-US', 'en'] },
        { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36', platform: 'MacIntel', languages: ['en-US', 'en'] },
    ];

    const selectedUA = UA_POOL[SESSION_SEED % UA_POOL.length];
    const spoofedConcurrency = [2, 4, 6, 8, 12, 16][SESSION_SEED % 6];
    const spoofedMemory = [2, 4, 8][SESSION_SEED % 3];

    try {
        Object.defineProperty(navigator, 'userAgent', { get: () => selectedUA.ua });
    } catch { /* some environments lock this */ }

    try {
        Object.defineProperty(navigator, 'platform', { get: () => selectedUA.platform });
    } catch { }

    try {
        Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => spoofedConcurrency });
    } catch { }

    try {
        Object.defineProperty(navigator, 'deviceMemory', { get: () => spoofedMemory });
    } catch { }

    try {
        Object.defineProperty(navigator, 'languages', { get: () => Object.freeze([...selectedUA.languages]) });
    } catch { }

    try {
        Object.defineProperty(navigator, 'language', { get: () => selectedUA.languages[0] });
    } catch { }

    // ═══════════════════════════════════════════════════════════
    //  WEBRTC LEAK PREVENTION
    // ═══════════════════════════════════════════════════════════

    if (typeof RTCPeerConnection !== 'undefined') {
        const OriginalRTC = RTCPeerConnection;

        window.RTCPeerConnection = function (...args) {
            const pc = new OriginalRTC(...args);

            // Monitor ICE candidates for IP leaks
            pc.addEventListener('icecandidate', (e) => {
                if (e.candidate && e.candidate.candidate) {
                    const ipv4Regex = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/;
                    const ipv6Regex = /([0-9a-f]{1,4}(:[0-9a-f]{1,4}){7})/i;
                    const candidateStr = e.candidate.candidate;

                    const ipv4Match = candidateStr.match(ipv4Regex);
                    const ipv6Match = candidateStr.match(ipv6Regex);

                    const leakedIP = ipv4Match ? ipv4Match[1] : (ipv6Match ? ipv6Match[1] : null);

                    if (leakedIP) {
                        // Check if it's a private/local IP
                        const isPrivate = /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.|::1|fe80:)/i.test(leakedIP);
                        notifyFingerprint('webrtc', { ip: leakedIP, isPrivate });
                    }
                }
            });

            return pc;
        };

        // Preserve prototype and constructor references
        window.RTCPeerConnection.prototype = OriginalRTC.prototype;
        Object.defineProperty(window.RTCPeerConnection, 'name', { value: 'RTCPeerConnection' });
    }

    // ═══════════════════════════════════════════════════════════
    //  TRACKING API NEUTERING
    // ═══════════════════════════════════════════════════════════

    // Neuter navigator.sendBeacon (silent data exfiltration)
    const originalSendBeacon = navigator.sendBeacon;
    Object.defineProperty(navigator, 'sendBeacon', {
        value: function (url, data) {
            notifyFingerprint('beacon', { url });
            // Still send the beacon (to not break functionality)
            // but log it for the scanner
            return originalSendBeacon.call(navigator, url, data);
        },
        writable: false,
        configurable: false
    });

    // Spoof navigator.getBattery
    if (navigator.getBattery) {
        Object.defineProperty(navigator, 'getBattery', {
            value: function () {
                notifyFingerprint('battery');
                return Promise.resolve({
                    charging: true,
                    chargingTime: 0,
                    dischargingTime: Infinity,
                    level: 1.0,
                    addEventListener: () => { },
                    removeEventListener: () => { },
                    dispatchEvent: () => false
                });
            },
            writable: false,
            configurable: false
        });
    }

    // ═══════════════════════════════════════════════════════════
    //  AUTOMATION DETECTION MASKING
    // ═══════════════════════════════════════════════════════════

    // Hide webdriver property
    try {
        Object.defineProperty(navigator, 'webdriver', {
            get: () => false,
            configurable: true
        });
    } catch { }

    // Remove Chrome automation indicators
    try {
        if (window.chrome) {
            delete window.chrome.csi;
            delete window.chrome.loadTimes;
        }
    } catch { }

})();
