        /* ---------------- ÖNİZLEME İÇİ ÇALIŞMA ZAMANI ----------------
           Bu fonksiyon iframe içine metin olarak gömülür (toString).
           Konsol köprüsü + mini test çatısı + kullanıcı kodu yükleyici. */
        function iframeRuntime() {
            var post = function (type, data) {
                try { parent.postMessage(Object.assign({ type: type, gen: window.__gen }, data), '*'); } catch (e) {}
            };
            // ÖĞE SEÇME: ana pencere "PICK_MODE" gönderince dokunulan öğe tanımlanıp geri bildirilir
            (function () {
                var on = false, box = null, cur = null;
                function mk() {
                    if (box && box.parentNode) return box;
                    box = document.createElement('div');
                    box.id = '__pickbox';
                    box.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #ec4899;border-radius:6px;box-shadow:0 0 0 9999px rgba(236,72,153,.10);display:none';
                    (document.body || document.documentElement).appendChild(box);
                    return box;
                }
                function place(el) {
                    var b = mk(), r = el.getBoundingClientRect();
                    b.style.left = (r.left - 3) + 'px'; b.style.top = (r.top - 3) + 'px';
                    b.style.width = r.width + 'px'; b.style.height = r.height + 'px'; b.style.display = 'block';
                }
                function hide() { if (box) box.style.display = 'none'; }
                function gbox(cv, hit) { if (!hit) { hide(); return; } var b = mk(), r = cv.getBoundingClientRect(), G = window.__csGame, sx = r.width / G.W, sy = r.height / G.H; b.style.left = (r.left + hit.l * sx - 3) + 'px'; b.style.top = (r.top + hit.t * sy - 3) + 'px'; b.style.width = Math.max(8, hit.w * sx) + 'px'; b.style.height = Math.max(8, hit.h * sy) + 'px'; b.style.display = 'block'; }
                function cls(el) {
                    var c = el.className;
                    if (c && c.baseVal !== undefined) c = c.baseVal;
                    return typeof c === 'string' ? c.trim().replace(/\s+/g, ' ').slice(0, 140) : '';
                }
                function path(el) {
                    var parts = [], n = el, i = 0;
                    while (n && n.nodeType === 1 && n.id !== 'root' && n !== document.body && i < 5) {
                        var t = n.tagName.toLowerCase();
                        if (n.id) t += '#' + n.id; else { var c = cls(n).split(' ')[0]; if (c) t += '.' + c; }
                        parts.unshift(t); n = n.parentElement; i++;
                    }
                    return parts.join(' > ');
                }
                function describe(el) {
                    var txt = String(el.innerText || el.value || el.alt || el.placeholder || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
                    var r = el.getBoundingClientRect();
                    return { tag: el.tagName.toLowerCase(), type: String(el.type || '').slice(0, 20), text: txt, cls: cls(el), id: String(el.id || '').slice(0, 40),
                        html: String(el.outerHTML || '').replace(/\s+/g, ' ').slice(0, 320), path: path(el), w: Math.round(r.width), h: Math.round(r.height) };
                }
                function stop(e) { if (!on) return; e.stopPropagation(); }
                ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'submit'].forEach(function (n) { window.addEventListener(n, stop, true); });
                window.addEventListener('click', function (e) {
                    if (!on) return;
                    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
                    var el = e.target;
                    if (!el || el.nodeType !== 1 || el === box) return;
                    if (el.tagName === 'CANVAS' && window.__csGame && window.__csGame.pick) {
                        try {
                            var G = window.__csGame, cr = el.getBoundingClientRect(), gx = (e.clientX - cr.left) * G.W / cr.width, gy = (e.clientY - cr.top) * G.H / cr.height, hit = G.pick(gx, gy);
                            cur = null; on = false; document.documentElement.style.cursor = ''; gbox(el, hit);
                            post('ELEMENT_PICKED', { info: { tag: 'canvas', game: hit || null, gx: Math.round(gx), gy: Math.round(gy), scene: String(G.sceneName ? G.sceneName() : ''), text: '', cls: '', id: '', html: '<canvas>', path: 'canvas', w: Math.round(cr.width), h: Math.round(cr.height) } });
                            return;
                        } catch (x) {}
                    }
                    cur = el; place(el); on = false;
                    document.documentElement.style.cursor = '';
                    post('ELEMENT_PICKED', { info: describe(el) });
                }, true);
                window.addEventListener('mouseover', function (e) { if (on && e.target && e.target.nodeType === 1 && e.target !== box) { if (e.target.tagName === 'CANVAS' && window.__csGame) { box && (box.style.display = 'none'); } else place(e.target); } }, true);
                window.addEventListener('mousemove', function (e) { if (!on || !e.target || e.target.tagName !== 'CANVAS' || !window.__csGame || !window.__csGame.pick) return; try { var G = window.__csGame, cr = e.target.getBoundingClientRect(); gbox(e.target, G.pick((e.clientX - cr.left) * G.W / cr.width, (e.clientY - cr.top) * G.H / cr.height)); } catch (x) {} }, true);
                window.addEventListener('scroll', function () { if (cur && document.contains(cur)) place(cur); }, true);
                setInterval(function () { if (cur) { if (document.contains(cur)) place(cur); else { cur = null; hide(); } } }, 400);
                window.addEventListener('message', function (e) {
                    if (e.source !== parent || !e.data) return;
                    if (e.data.type === 'PICK_MODE') {
                        on = !!e.data.on;
                        document.documentElement.style.cursor = on ? 'crosshair' : '';
                        if (!on && !cur) hide();
                    } else if (e.data.type === 'PICK_CLEAR') { on = false; cur = null; hide(); document.documentElement.style.cursor = ''; }
                });
            })();
            function fmt(a) {
                if (typeof a === 'string') return a;
                if (a instanceof Error) return a.stack || a.message;
                try { return JSON.stringify(a); } catch (e) { return String(a); }
            }
            ['log', 'info', 'warn', 'error'].forEach(function (k) {
                var old = console[k];
                console[k] = function () {
                    var args = [].slice.call(arguments);
                    post(k === 'error' ? 'CONSOLE_ERROR' : 'CONSOLE_LOG',
                        { data: (k === 'warn' ? 'UYARI: ' : '') + args.map(fmt).join(' ') });
                    old.apply(console, args);
                };
            });
            // v105: Ağ sekmesi için fetch / XMLHttpRequest isteklerini (adres sorgusu gizlenerek) üst pencereye bildir
            (function () {
                function clean(u) { try { var x = new URL(u, location.href); return x.origin + x.pathname + (x.search ? '?…' : ''); } catch (e) { return String(u).slice(0, 120); } }
                var of = window.fetch;
                if (of) window.fetch = function (inp, init) {
                    var t0 = Date.now(), m = (init && init.method) || (inp && inp.method) || 'GET', u = typeof inp === 'string' ? inp : ((inp && inp.url) || String(inp));
                    var mm = String(m).toUpperCase(), uu = clean(u);
                    return of.apply(this, arguments).then(function (r) { post('NET', { m: mm, u: uu, s: r.status, ms: Date.now() - t0 }); return r; }, function (e) { post('NET', { m: mm, u: uu, s: 0, ms: Date.now() - t0, err: String((e && e.message) || e).slice(0, 80) }); throw e; });
                };
                try {
                    var XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
                    XMLHttpRequest.prototype.open = function (m, u) { this.__n = { m: String(m).toUpperCase(), u: clean(u) }; return XO.apply(this, arguments); };
                    XMLHttpRequest.prototype.send = function () { var x = this, t0 = Date.now(); x.addEventListener('loadend', function () { if (x.__n) post('NET', { m: x.__n.m, u: x.__n.u, s: x.status, ms: Date.now() - t0 }); }); return XS.apply(this, arguments); };
                } catch (e) {}
            })();
            function showError(msg) {
                window.__fatal = true;
                post('FATAL_ERROR', { data: String(msg) });
                try {
                    var b = document.getElementById('__err');
                    if (!b) {
                        b = document.createElement('pre');
                        b.id = '__err';
                        b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:45%;overflow:auto;margin:0;padding:10px 12px;background:#7f1d1d;color:#fecaca;font:12px/1.4 monospace;white-space:pre-wrap;z-index:2147483647';
                        b.onclick = function () { b.remove(); };
                        (document.body || document.documentElement).appendChild(b);
                    }
                    b.textContent = '\u26A0 ' + msg + '\n(kapatmak için dokun)';
                } catch (e) {}
            }
            window.addEventListener('error', function (e) {
                var m = (e.message || 'Hata') + (e.lineno ? ' (satır ' + e.lineno + ')' : '');
                post('CONSOLE_ERROR', { data: m });
                post('ERROR_INFO', { info: { message: String(e.message || 'Hata').slice(0, 300), file: String(e.filename || '').split('/').pop().slice(0, 80), line: e.lineno || 0, col: e.colno || 0, stack: String((e.error && e.error.stack) || '').slice(0, 500), kind: 'error' } });
                showError(m);
            });
            window.addEventListener('unhandledrejection', function (e) {
                var m = 'Yakalanmamış Promise hatası: ' + fmt(e.reason);
                post('CONSOLE_ERROR', { data: m });
                post('ERROR_INFO', { info: { message: String(fmt(e.reason)).slice(0, 300), file: '', line: 0, col: 0, stack: String((e.reason && e.reason.stack) || '').slice(0, 500), kind: 'promise' } });
                showError(m);
            });

            var tests = [], prefix = '';
            window.suite = window.describe = function (name, fn) {
                var p = prefix; prefix = p + name + ' › ';
                try { fn(); } finally { prefix = p; }
            };
            window.test = window.it = function (title, fn) { tests.push({ title: prefix + title, fn: fn }); };
            window.tick = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 30); }); };
            window.click = function (el) {
                if (!el) throw new Error('Tıklanacak eleman bulunamadı');
                el.click();
                return window.tick();
            };
            window.waitFor = function (cond, timeout) {
                timeout = timeout || 3000;
                var start = Date.now();
                return new Promise(function (res, rej) {
                    (function loop() {
                        var ok = false;
                        try { ok = cond(); } catch (e) {}
                        if (ok) return res(true);
                        if (Date.now() - start > timeout) return rej(new Error('waitFor zaman aşımı'));
                        setTimeout(loop, 30);
                    })();
                });
            };
            window.expect = function (actual) {
                function build(neg) {
                    function check(pass, msg) { if (neg ? pass : !pass) throw new Error((neg ? '[not] ' : '') + msg); }
                    function eq(a, b) { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return a === b; } }
                    return {
                        toBe: function (e) { check(actual === e, "Beklenen '" + fmt(e) + "' ama gelen '" + fmt(actual) + "'"); },
                        toEqual: function (e) { check(eq(actual, e), 'Beklenen ' + fmt(e) + ' ama gelen ' + fmt(actual)); },
                        toContain: function (e) { check(actual != null && actual.indexOf(e) !== -1, fmt(actual) + ' içinde ' + fmt(e) + ' bulunamadı'); },
                        toHaveLength: function (n) { check(actual != null && actual.length === n, 'Beklenen uzunluk ' + n + ' ama gelen ' + (actual && actual.length)); },
                        toBeGreaterThan: function (n) { check(actual > n, fmt(actual) + ' > ' + fmt(n) + ' olmalıydı'); },
                        toBeLessThan: function (n) { check(actual < n, fmt(actual) + ' < ' + fmt(n) + ' olmalıydı'); },
                        toBeNull: function () { check(actual === null, 'null beklenirdi, gelen ' + fmt(actual)); },
                        toBeDefined: function () { check(actual !== undefined, 'Değer tanımsız (undefined)'); },
                        toBeTruthy: function () { check(!!actual, 'Doğru (truthy) değer beklenirdi, gelen ' + fmt(actual)); },
                        toBeFalsy: function () { check(!actual, 'Yanlış (falsy) değer beklenirdi, gelen ' + fmt(actual)); }
                    };
                }
                var m = build(false);
                m.not = build(true);
                return m;
            };

            window.__runTests = async function () {
                var t0 = Date.now(), results = [];
                try {
                    await window.waitFor(function () {
                        var r = document.getElementById('root');
                        return !r || r.childNodes.length > 0;
                    }, 4000);
                } catch (e) {}
                for (var i = 0; i < tests.length; i++) {
                    try { await tests[i].fn(); results.push({ title: tests[i].title, status: 'PASSED' }); }
                    catch (err) { results.push({ title: tests[i].title, status: 'FAILED', error: (err && err.message) || String(err) }); }
                }
                post('TEST_RESULTS', { results: results, duration: Date.now() - t0 });
            };

            // Çok dosyalı proje: import/require destekleyen mini paketleyici (CommonJS'e çevirip çalıştırır).
            window.__runBundle = function (b, opts) {
                var cache = {}, rendered = false;
                var EXTS = ['', '.jsx', '.tsx', '.js', '.ts', '.json', '.css'];
                function has(k) { return Object.prototype.hasOwnProperty.call(b.modules, k); }
                function dirname(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
                function normalize(p) {
                    var out = [];
                    p.split('/').forEach(function (s) {
                        if (!s || s === '.') return;
                        if (s === '..') out.pop(); else out.push(s);
                    });
                    return out.join('/');
                }
                function resolve(from, req) {
                    var base = req.charAt(0) === '/' ? normalize(req) : normalize(dirname(from) + '/' + req);
                    var i;
                    for (i = 0; i < EXTS.length; i++) if (has(base + EXTS[i])) return base + EXTS[i];
                    for (i = 1; i < EXTS.length; i++) if (has(base + '/index' + EXTS[i])) return base + '/index' + EXTS[i];
                    return null;
                }
                function transform(path, src) {
                    if (!window.Babel) throw new Error('Babel yüklenemedi (internet bağlantısını kontrol et)');
                    var ext = path.split('.').pop().toLowerCase();
                    var react = ['react', { runtime: 'classic' }];
                    var presets = ext === 'ts' ? [['typescript', { allExtensions: true }]]
                        : ext === 'tsx' ? [['typescript', { allExtensions: true, isTSX: true }], react]
                        : [react];
                    return Babel.transform(src, { presets: presets, plugins: ['transform-modules-commonjs'], filename: path, sourceType: 'module' }).code;
                }
                function req(from, name) {
                    if (name === 'react') return window.React;
                    if (name === 'react-dom' || name === 'react-dom/client') return window.ReactDOM;
                    var c = name.charAt(0);
                    if (c !== '.' && c !== '/') {
                        throw new Error("'" + name + "' paketi bulunamadı (" + from + "). Önizlemede şimdilik yalnızca react ve react-dom desteklenir.");
                    }
                    var p = resolve(from, name);
                    if (!p) throw new Error("'" + name + "' dosyası projede yok (" + from + " içinden içe aktarıldı).");
                    return load(p);
                }
                function load(p) {
                    if (cache[p]) return cache[p].exports;
                    var src = b.modules[p], mod = cache[p] = { exports: {} };
                    if (/\.css$/i.test(p)) {
                        var st = document.createElement('style');
                        st.setAttribute('data-src', p);
                        st.textContent = src;
                        document.head.appendChild(st);
                        return mod.exports;
                    }
                    if (/\.json$/i.test(p)) { mod.exports = JSON.parse(src); return mod.exports; }
                    var code = transform(p, src);
                    var fn = new Function('require', 'module', 'exports', code + '\n//# sourceURL=' + p);
                    fn(function (n) { return req(p, n); }, mod, mod.exports);
                    return mod.exports;
                }
                // Giriş dosyası kendisi render etmezse, default export'u #root içine bas.
                if (window.ReactDOM && window.ReactDOM.createRoot && !window.ReactDOM.__cs) {
                    var oc = window.ReactDOM.createRoot;
                    window.ReactDOM.createRoot = function () { rendered = true; return oc.apply(this, arguments); };
                    window.ReactDOM.__cs = true;
                }
                try {
                    var first = null;
                    (b.entries || []).forEach(function (e, i) { var ex = load(e); if (i === 0) first = ex; });
                    var root = document.getElementById('root');
                    if (!rendered && root && window.React && window.ReactDOM && first) {
                        var C = first.default || first.App;
                        if (C) window.ReactDOM.createRoot(root).render(window.React.createElement(C));
                    }
                    (b.tests || []).forEach(function (t) { load(t); });
                } catch (e) {
                    var m = (e && e.message) || String(e);
                    console.error(m);
                    showError(m);
                }
                if (!(opts && opts.runTests)) setTimeout(function () {
                    var r = document.getElementById('root');
                    if (r && !r.firstChild && !window.__fatal) post('BLANK_SCREEN', {});
                }, 2500);
                if (opts && opts.runTests) window.__runTests();
            };

            window.__loadUser = function (code, opts) {
                opts = opts || {};
                if (opts.bundle) return window.__runBundle(opts.bundle, opts);
                try {
                    var out = code;
                    if (opts.babel) {
                        if (!window.Babel) throw new Error('Babel yüklenemedi (internet bağlantısını kontrol et)');
                        out = Babel.transform(code, { presets: opts.presets, filename: opts.filename }).code;
                    }
                    var s = document.createElement('script');
                    s.textContent = out;
                    document.body.appendChild(s);
                } catch (e) { console.error(e.message || e); showError(e.message || String(e)); }
                if (opts.runTests) window.__runTests();
            };

            // Kütüphaneleri sırayla, her biri için yedek adreslerle yükler; durumu ekranda gösterir.
            window.__boot = function (libs, code, opts) {
                var st = document.createElement('div');
                st.style.cssText = 'position:fixed;top:8px;left:8px;right:8px;padding:8px 10px;border-radius:8px;background:#0f172a;color:#7dd3fc;border:1px solid #1e3a5f;font:12px/1.4 sans-serif;z-index:2147483646;text-align:center';
                document.body.appendChild(st);
                function loadOne(url, ms) {
                    return new Promise(function (res, rej) {
                        var s = document.createElement('script'), done = false;
                        var t = setTimeout(function () { if (!done) { done = true; s.remove(); rej(new Error('timeout')); } }, ms);
                        s.onload = function () { if (!done) { done = true; clearTimeout(t); res(); } };
                        s.onerror = function () { if (!done) { done = true; clearTimeout(t); rej(new Error('error')); } };
                        s.src = url;
                        document.head.appendChild(s);
                    });
                }
                function loadFromParent(key, ms, lib) {
                    return new Promise(function (res, rej) {
                        if (window.parent === window) return rej(new Error('no parent'));
                        var t = setTimeout(function () { window.removeEventListener('message', h); rej(new Error('timeout')); }, ms);
                        function h(e) {
                            var d = e.data;
                            if (e.source !== window.parent || !d || d.type !== 'LIB' || d.key !== key) return;
                            clearTimeout(t);
                            window.removeEventListener('message', h);
                            try {
                                var s = document.createElement('script');
                                s.textContent = d.text;
                                document.head.appendChild(s);
                                if (lib.check && !window[lib.check]) return rej(new Error('check'));
                                res();
                            } catch (err) { rej(err); }
                        }
                        window.addEventListener('message', h);
                        parent.postMessage({ type: 'LIB_REQUEST', key: key }, '*');
                    });
                }
                function loadAny(lib) {
                    var i = 0, tried = [];
                    return (function next() {
                        if (i >= lib.urls.length) {
                            return Promise.reject(new Error(lib.name + ' yüklenemedi. Denenen kaynaklar: ' + tried.join(', ') + '. İnternet bağlantını kontrol et ya da CDN erişimini engelleyen bir ayar (reklam/içerik engelleyici, güvenlik politikası) olabilir.'));
                        }
                        var u = lib.urls[i++], host = u.indexOf('cache:') === 0 ? 'önbellek' : u.split('/')[2];
                        tried.push(host);
                        st.textContent = lib.name + ' yükleniyor (' + host + '). Yavaş bağlantıda ilk seferde 10-30 sn sürebilir...';
                        return (u.indexOf('cache:') === 0 ? loadFromParent(u.slice(6), 10000, lib) : loadOne(u, lib.timeout || 60000)).catch(function () { return next(); });
                    })();
                }
                var p = Promise.resolve();
                libs.forEach(function (l) { p = p.then(function () { return loadAny(l).catch(function (e) { if (!l.optional) throw e; }); }); });
                p.then(function () { st.remove(); window.__loadUser(code, opts); })
                 .catch(function (e) { st.remove(); console.error(e.message); showError(e.message); });
            };
        }

        const CDN = {
            react:    { name: 'React',            urls: ['https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.development.js', 'https://unpkg.com/react@18.3.1/umd/react.development.js'], check: 'React' },
            reactDom: { name: 'ReactDOM',         urls: ['https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.development.js', 'https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js'], check: 'ReactDOM' },
            babel:    { name: 'Babel (derleyici)', urls: ['https://cdn.jsdelivr.net/npm/@babel/standalone@7.29.10/babel.min.js', 'https://unpkg.com/@babel/standalone@7.29.10/babel.min.js'], timeout: 90000, check: 'Babel' },
            tailwind: { name: 'Tailwind', urls: ['https://cdn.tailwindcss.com'], check: 'tailwind' }
        };
        // Önbellekte varsa "cache:" adresini öne koyar (iframe metni ana sayfadan ister); olmazsa CDN ile devam eder.
        function withCache(lib) {
            return libTexts[lib.urls[0]] ? Object.assign({}, lib, { urls: ['cache:' + lib.urls[0]].concat(lib.urls) }) : lib;
        }
