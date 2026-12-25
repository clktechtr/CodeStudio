        /* ---------------- PROJE YARDIMCILARI ---------------- */
        const has = (files, n) => Object.prototype.hasOwnProperty.call(files, n);
        function extOf(n) { const m = /\.([^./]+)$/.exec(n || ''); return m ? m[1].toLowerCase() : ''; }
        function baseOf(p) { return p.slice(p.lastIndexOf('/') + 1); }
        function dirOf(p) { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }
        function normPath(p) {
            const out = [];
            p.split('/').forEach(s => { if (!s || s === '.') return; if (s === '..') out.pop(); else out.push(s); });
            return out.join('/');
        }
        function safeJson(obj) {
            return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        }

        // Kullanıcının yazdığı yolu temizler; geçersizse null döner. Uzantı yoksa .jsx ekler.
        function cleanPath(raw) {
            let p = String(raw || '').trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^\/+/, '').replace(/\/{2,}/g, '/').replace(/\/$/, '');
            if (!p || p.length > 120) return null;
            const segs = p.split('/');
            if (segs.some(s => !/^[\w\-.@]+$/.test(s) || /^\.+$/.test(s))) return null;
            if (!/\./.test(segs[segs.length - 1])) p += '.jsx';
            return p;
        }

        // Bir yol, mevcut bir dosya adıyla klasör/dosya çakışması yaratır mı?
        function pathConflict(files, name, except) {
            return Object.keys(files).some(k => k !== except && (k === name || k.startsWith(name + '/') || name.startsWith(k + '/')));
        }

        // HTML içindeki göreli başvuruyu (src/href) proje dosyasına çevirir.
        function resolveRef(files, from, ref) {
            if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)) return null;
            ref = ref.split('#')[0].split('?')[0];
            const base = ref.charAt(0) === '/' ? normPath(ref) : normPath(dirOf(from) + '/' + ref);
            return has(files, base) ? base : null;
        }

        // Çalıştır'a basınca ne çalışacak?
        function pickRunTarget(files, active) {
            const ext = extOf(active);
            const hasIndex = has(files, 'index.html');
            const indexUsesLocalScript = hasIndex && /<script\b[^>]*\bsrc=["'](?![a-z][a-z0-9+.-]*:|\/\/)[^"']+["']/i.test(files['index.html']);
            if (ext === 'html') return { kind: 'html', file: active };
            if (ext === 'css') return hasIndex ? { kind: 'html', file: 'index.html' } : { kind: 'css', file: active };
            if (JS_EXT.includes(ext)) {
                if (indexUsesLocalScript) return { kind: 'html', file: 'index.html' };
                for (const pre of ['', 'src/']) for (const b of ENTRY_NAMES) if (has(files, pre + b)) return { kind: 'module', entry: pre + b };
                return { kind: 'module', entry: active };
            }
            if (/^(ino|pde)$/.test(ext) && hasIndex) return { kind: 'html', file: 'index.html' };   // Arduino projesi: önizlemede bağlantı kılavuzu
            if (ext === 'py') return { kind: 'py', file: active };
            if (ext === 'json') return { kind: 'json', file: active };
            return { kind: 'none', ext };
        }

        // Önizleme sayfasını (iframe srcdoc) üretir.
        function planRun(files, active, runTests) {
            const t = pickRunTarget(files, active);
            if (!['html', 'css', 'module'].includes(t.kind)) return { kind: t.kind, ext: t.ext || extOf(active) };

            const mockTag = (typeof mockHwGet === 'function' && mockHwGet()) ? `<script>(${mockHwRuntime.toString()})();<\/script>` : '';
            const dataTag = has(files, 'cs-data.js') ? `<script>${String(files['cs-data.js']).replace(/<\/script/gi, '<\\/script')}<\/script><script>${String(files['cs-config.js'] || '').replace(/<\/script/gi, '<\\/script')}<\/script>` : '';
            const thTag = has(files, 'cs-theme.css') ? `<style>${String(files['cs-theme.css']).replace(/<\/style/gi, '<\\/style')}</style>` : '';
            const mlTag = has(files, 'cs-i18n.js') ? ['cs-i18n.js', 'cs-i18n-strings.js', 'cs-i18n-config.js'].map(n => `<script>${String(files[n] || '').replace(/<\/script/gi, '<\\/script')}<\/script>`).join('') : '';
            const rnTag = has(files, 'cs-update.js') ? `<script>${String(files['cs-update.js']).replace(/<\/script/gi, '<\\/script')}<\/script><script>${String(files['cs-update-config.js'] || '').replace(/<\/script/gi, '<\\/script')}<\/script>` : '';
            const fbTag = has(files, 'cs-feedback.js') ? `<script>${String(files['cs-feedback.js']).replace(/<\/script/gi, '<\\/script')}<\/script><script>${String(files['cs-feedback-config.js'] || '').replace(/<\/script/gi, '<\\/script')}<\/script>` : '';
            const runtime = `<script>window.__gen=${runGen};(${iframeRuntime.toString()})();<\/script>${mockTag}${dataTag}${mlTag}${fbTag}${rnTag}${thTag}`;
            const baseHead = `<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">`;
            const twCached = !!libTexts[CDN.tailwind.urls[0]];
            const tailwind = twCached ? '' : `<script src="https://cdn.tailwindcss.com"><\/script>`;
            const fa = `<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">`;
            const names = Object.keys(files);
            const warnings = [];

            const collect = () => {
                const modules = {};
                names.forEach(n => { if (MODULE_EXT.includes(extOf(n))) modules[n] = files[n]; });
                const tests = runTests ? names.filter(n => TEST_RE.test(n)) : [];
                const needsReact = Object.keys(modules).some(n => ['jsx', 'tsx'].includes(extOf(n)) ||
                    /\bReact(DOM)?\b|['"]react(-dom)?(\/[\w-]+)?['"]/.test(modules[n]));
                const libs = (needsReact ? [CDN.react, CDN.reactDom, CDN.babel] : [CDN.babel]).map(withCache);
                return { modules, tests, needsReact, libs };
            };

            if (t.kind === 'css') {
                return {
                    kind: 'web', label: t.file, consoleOnly: false, warnings,
                    html: `<!DOCTYPE html><html><head>${baseHead}${runtime}<style>${files[t.file]}</style></head>
                    <body><h1>Başlık</h1><p>Örnek paragraf metni.</p><a href="#">Örnek bağlantı</a><br><br>
                    <button>Düğme</button> <input placeholder="Girdi" /></body></html>`
                };
            }

            if (t.kind === 'html') {
                let src = files[t.file];
                const entries = [];
                src = src.replace(/<link\b[^>]*>/gi, tag => {
                    if (!/rel=["']?stylesheet/i.test(tag)) return tag;
                    const m = /href=["']([^"']+)["']/i.exec(tag);
                    if (!m) return tag;
                    const f = resolveRef(files, t.file, m[1]);
                    if (!f) {
                        if (!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(m[1])) warnings.push(t.file + ': "' + m[1] + '" stil dosyası projede yok');
                        return tag;
                    }
                    return '<style data-src="' + f + '">' + files[f].replace(/<\/style/gi, '<\\/style') + '</style>';
                });
                src = src.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs) => {
                    const m = /\bsrc=["']([^"']+)["']/i.exec(attrs);
                    if (!m) return tag;
                    const f = resolveRef(files, t.file, m[1]);
                    if (!f) {
                        if (!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(m[1])) warnings.push(t.file + ': "' + m[1] + '" betik dosyası projede yok');
                        return tag;
                    }
                    if (/type=["']module["']/i.test(attrs) || /\.(jsx|tsx|ts)$/i.test(f)) { entries.push(f); return ''; }
                    return '<script>' + files[f].replace(/<\/script/gi, '<\\/script') + '<\/script>';
                });

                let tail = '';
                if (entries.length) {
                    const c = collect();
                    tail = `<script>window.__boot(${safeJson(c.libs)}, null, ${safeJson({ bundle: { modules: c.modules, entries, tests: c.tests }, runTests })});<\/script>`;
                } else if (runTests) {
                    tail = `<script>window.addEventListener('load',function(){window.__runTests&&window.__runTests();});<\/script>`;
                }
                if (/<head[^>]*>/i.test(src)) src = src.replace(/<head[^>]*>/i, m => m + runtime);
                else if (/<html[^>]*>/i.test(src)) src = src.replace(/<html[^>]*>/i, m => m + '<head>' + runtime + '</head>');
                else src = '<!DOCTYPE html><html><head>' + baseHead + runtime + '</head><body>' + src + '</body></html>';
                const k = src.search(/<\/body\s*>/i);
                src = k >= 0 ? src.slice(0, k) + tail + src.slice(k) : src + tail;
                return { kind: 'web', label: t.file, consoleOnly: false, warnings, html: src };
            }

            // module
            const entry = t.entry;
            const code = files[entry];
            const anyTs = names.some(n => ['jsx', 'tsx', 'ts'].includes(extOf(n)));
            const rawJs = extOf(entry) === 'js' && !anyTs && !/^\s*(import|export)\b/m.test(code) && !/\brequire\s*\(/.test(code);
            if (rawJs) {
                return {
                    kind: 'web', label: entry, warnings, consoleOnly: !/\b(document|window)\b/.test(code),
                    html: `<!DOCTYPE html><html><head>${baseHead}${runtime}</head>
                        <body><script>window.__loadUser(${safeJson(code)}, ${safeJson({ runTests })});<\/script></body></html>`
                };
            }
            const c = collect();
            if (c.needsReact && twCached) c.libs.unshift(Object.assign({}, withCache(CDN.tailwind), { optional: true }));
            const payload = safeJson({ bundle: { modules: c.modules, entries: [entry], tests: c.tests }, runTests });
            return {
                kind: 'web', label: entry, warnings,
                consoleOnly: !c.needsReact && !/\bdocument\b/.test(code),
                html: `<!DOCTYPE html><html><head>${baseHead}${c.needsReact ? tailwind + fa : ''}${runtime}</head>
                    <body${c.needsReact ? ' class="bg-slate-950 text-white"' : ''}><div id="root"></div>
                    <script>window.__boot(${safeJson(c.libs)}, null, ${payload});<\/script></body></html>`
            };
        }
