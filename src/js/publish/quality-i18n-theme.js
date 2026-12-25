        /* ---------------- YENİ DEPO: token açamıyorsa tarayıcıda elle aç (v73) ---------------- */
        function ghTokKind(tok) { tok = String(tok || ''); return /^github_pat_/.test(tok) ? 'ince' : /^ghp_/.test(tok) ? 'klasik' : /^(gho_|ghu_)/.test(tok) ? 'giris' : 'diger'; }
        function ghOpenUrl(u) { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; document.body.appendChild(a); a.click(); a.remove(); }
        function ghNewManualShow(why) {
            const b = $('ghNewManual'); if (!b) return; b.classList.remove('hidden');
            const w = $('ghNewManualWhy'); if (w && why) w.textContent = why;
        }
        async function ghNewHint() {
            try { const t = await loadGhToken(); if (t && ghTokKind(t) === 'ince') ghNewManualShow('Bu bir "ince ayarlı" (github_pat_) token. GitHub kuralı gereği bu tür token\'lar yeni depo AÇAMAZ. En kolay yol: depoyu GitHub\'da 2 dokunuşla kendin aç, sonra buraya dön.'); } catch (e) {}
        }
        function ghNewWeb() {
            const name = $('ghNewName').value.trim();
            if (!/^[A-Za-z0-9._-]{1,90}$/.test(name) || /^\.+$/.test(name) || /\.git$/i.test(name)) return wzMsg('ghNewMsg', 'err', 'Depo adı yalnızca harf, rakam, tire, nokta ve alt çizgi içerebilir (boşluk ve Türkçe harf yok).');
            const vis = $('ghNewVis').value === 'public' ? 'public' : 'private';
            ghOpenUrl('https://github.com/new?name=' + encodeURIComponent(name) + '&visibility=' + vis + '&description=' + encodeURIComponent('CodeStudio ile oluşturuldu'));
            wzMsg('ghNewMsg', 'info', 'GitHub açıldı. Orada yalnızca "Create repository" düğmesine bas, sonra buraya dönüp ② "Açtım, depoyu kullan" de.');
        }
        async function ghNewAfterWeb() {
            const token = await loadGhToken(); if (!token) return wzMsg('ghNewMsg', 'err', 'Önce yukarıdan GitHub\'a bağlan.');
            const name = $('ghNewName').value.trim();
            if (!/^[A-Za-z0-9._-]{1,90}$/.test(name)) return wzMsg('ghNewMsg', 'err', 'Önce depo adını yaz.');
            const btn = $('ghNewDoneBtn'); btn.disabled = true; wzMsg('ghNewMsg', 'info', 'Depo aranıyor...');
            try {
                const me = await ghApi(token, 'GET', '/user'), repo = me.login + '/' + name; let info;
                try { info = await ghApi(token, 'GET', '/repos/' + repo); }
                catch (e) {
                    if (e.status === 404) { wzMsg('ghNewMsg', 'err', '"' + repo + '" bulunamadı. Ya GitHub\'da henüz açılmadı ya da token bu depoyu göremiyor (ince ayarlı token\'da "Only select repositories" seçiliyse yeni depoyu token ayarına ekle ya da "All repositories" yap: github.com/settings/personal-access-tokens).'); return; }
                    throw e;
                }
                if (info.permissions && info.permissions.push === false) { wzMsg('ghNewMsg', 'err', 'Depoyu görüyorum ama yazma iznin yok. Token ayarında bu depo için "Contents: Read and write" izni ver.'); return; }
                let empty = false;
                try { await ghApi(token, 'GET', '/repos/' + repo + '/contents'); } catch (e) { if (e.status === 404 && (/empty/i.test(e.raw || '') || info.size === 0)) empty = true; }
                if (empty) {
                    const b64 = btoa(unescape(encodeURIComponent('# ' + name + '\n\nCodeStudio ile oluşturuldu.\n')));
                    try { await ghApi(token, 'PUT', '/repos/' + repo + '/contents/README.md', { message: 'İlk kayıt', content: b64 }); }
                    catch (e) { wzMsg('ghNewMsg', 'err', 'Boş depoya ilk dosya yazılamadı (' + (e.status || '?') + '). Token ayarında "Contents: Read and write" izni ver.'); return; }
                } else if (!(await wzCheckExisting(token, repo))) return;
                $('ghRepo').value = repo; $('ghPublic').checked = !info.private; $('ghCreate').checked = true;
                wzAccept(repo); saveGhSettings();
                const b = $('ghNewManual'); if (b) b.classList.add('hidden');
                wzMsg('ghNewMsg', 'ok', '✓ Depo hazır: ' + repo + (info.private ? ' · gizli' : ' · herkese açık') + (empty ? ' (ilk dosya eklendi)' : ''));
            } catch (e) { wzMsg('ghNewMsg', 'err', e.message || String(e)); }
            finally { btn.disabled = false; }
        }

        /* ---------------- KALİTE TARAMASI (v74): erişilebilirlik · performans · güvenlik (statik, çevrimdışı) ---------------- */
        const QA_CATS = { a11y: 'Erişilebilirlik', perf: 'Performans', sec: 'Güvenlik' };
        function qaLine(txt, idx) { let n = 1; for (let i = 0; i < idx && i < txt.length; i++) if (txt.charCodeAt(i) === 10) n++; return n; }
        function qaScan(files, bins) {
            const out = [], skip = /(?:^|\/)(?:node_modules|dist|vendor|\.git)\/|(?:^|\/)cs-theme\.css$|(?:^|\/)(?:cs-game\.js|game\/assets\.js|game\/sounds\.js)$|\.min\.(?:js|css)$|(?:^|\/)(?:cs-data|cs-config|cs-feedback|cs-feedback-config|cs-update|cs-update-config|cs-i18n|cs-i18n-strings|cs-i18n-config|sw)\.js$|package-lock\.json$/;
            const add = (cat, lvl, file, line, msg) => out.push({ cat, lvl, file, line, msg });
            Object.keys(files || {}).forEach(n => {
                const ext = (n.split('.').pop() || '').toLowerCase();
                if (skip.test(n) || !/^(html?|jsx|tsx|js|mjs|css)$/.test(ext)) return;
                const t = String(files[n] == null ? '' : files[n]); if (!t || t.length > 600000) return;
                const markup = /^(html?|jsx|tsx)$/.test(ext), code = /^(html?|jsx|tsx|js|mjs)$/.test(ext);
                const first = (re, cat, lvl, msg, cap) => { re.lastIndex = 0; let m, k = 0; while ((m = re.exec(t)) && k < (cap || 3)) { add(cat, lvl, n, qaLine(t, m.index), msg); k++; if (m[0].length === 0) re.lastIndex++; } };
                if (markup) {
                    first(/<img\b(?![^>]*\balt\s*=)[^>]*>/gi, 'a11y', 'warn', 'Resimde alt metni yok (ekran okuyucu ne olduğunu bilemez). Anlamlıysa kısa açıklama, süs ise alt="" ekle.');
                    if (/\.html?$/i.test(n) && /<html\b(?![^>]*\blang\s*=)/i.test(t)) add('a11y', 'warn', n, 1, '<html> etiketinde dil yok: lang="tr" ekle (ekran okuyucu doğru telaffuz eder).');
                    if (!has(files, 'cs-game.js')) first(/<meta\b[^>]*name=["']viewport["'][^>]*(?:user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*1(?:\.0)?\b)[^>]*>/gi, 'a11y', 'warn', 'Yakınlaştırma kapatılmış (user-scalable=no / maximum-scale=1): görme zorluğu olanlar büyütemez.', 1);
                    first(/<button\b(?![^>]*\baria-label)(?![^>]*\btitle=)[^>]*>\s*<\/button>/gi, 'a11y', 'warn', 'Boş düğme: içinde yazı yok, aria-label da yok.');
                    first(/<button\b(?![^>]*\baria-label)(?![^>]*\btitle=)[^>]*>\s*<(svg|i)\b[^>]*>(?:(?!<\/\1>)[\s\S]){0,600}<\/\1>\s*<\/button>/gi, 'a11y', 'warn', 'Yalnız simge olan düğmede aria-label yok (ekran okuyucu "düğme" der, ne yaptığını söylemez).');
                    first(/<div\b(?![^>]*\b(?:role|tabindex)\s*=)[^>]*\bonClick\s*=|<div\b(?![^>]*\b(?:role|tabindex)\s*=)[^>]*\bonclick\s*=/g, 'a11y', 'warn', 'Tıklanan <div> klavye ve ekran okuyucuyla kullanılamaz: <button> kullan ya da role="button" tabindex="0" ekle.');
                    if (!/<label\b/i.test(t)) { const inp = t.match(/<input\b(?![^>]*\btype\s*=\s*["']?(?:hidden|submit|button|reset|image|checkbox|radio)\b)(?![^>]*\b(?:aria-label|aria-labelledby|title)\s*=)[^>]*>/gi); if (inp && inp.length) add('a11y', 'warn', n, qaLine(t, t.search(/<input\b(?![^>]*\btype\s*=\s*["']?(?:hidden|submit|button|reset|image|checkbox|radio)\b)(?![^>]*\b(?:aria-label|aria-labelledby|title)\s*=)/i)), inp.length + ' yazı alanında etiket yok: <label> ya da aria-label ekle (yalnız placeholder yetmez).'); }
                }
                if (/^(html?|css)$/.test(ext)) first(/outline\s*:\s*(?:none|0)\b(?![^}]*(?:box-shadow|border))/gi, 'a11y', 'warn', 'Odak çerçevesi kapatılmış (outline:none): klavye kullanıcıları nerede olduğunu göremez; yerine görünür bir odak stili ver.', 1);
                if (/^html?$/.test(ext)) {
                    const head = (/<head\b[\s\S]*?<\/head>/i.exec(t) || [''])[0];
                    const re = /<script\b(?![^>]*\b(?:defer|async)\b)(?![^>]*type\s*=\s*["']module["'])[^>]*\bsrc\s*=\s*["']https?:\/\/(?!cdn\.tailwindcss\.com)[^"']+["'][^>]*>/gi; let m, k = 0;
                    while ((m = re.exec(head)) && k < 3) { add('perf', 'warn', n, qaLine(t, t.indexOf(m[0])), 'Sayfayı bekleten harici betik: <script ... defer> ekle (sayfa daha hızlı açılır).'); k++; }
                    if (t.length > 250000) add('perf', 'warn', n, 1, 'Dosya çok büyük (' + Math.round(t.length / 1024) + ' KB): telefonda geç açılır; betik ve stilleri ayrı dosyalara bölmeyi düşün.');
                }
                if (code) {
                    first(/\b(?:src|href|action)\s*=\s*["']http:\/\/(?!localhost|127\.0\.0\.1|www\.w3\.org)[^"']+/gi, 'sec', 'warn', 'Güvenli olmayan http:// adresi: https kullan (tarayıcı karışık içeriği engeller, veri açıktan gider).');
                    first(/\bfetch\(\s*["'`]http:\/\/(?!localhost|127\.0\.0\.1)/g, 'sec', 'warn', 'fetch ile güvenli olmayan http:// adresine istek: https kullan.');
                    { const re = /\.innerHTML\s*\+?=\s*([^;\n]+)|dangerouslySetInnerHTML/g; let m, k = 0; while ((m = re.exec(t)) && k < 3) { const rhs = m[1]; if (rhs !== undefined && /^\s*(["'`])[^"'`$\\]*\1\s*,?\s*$/.test(rhs)) continue; add('sec', 'warn', n, qaLine(t, m.index), 'Dinamik içerik innerHTML ile yazılıyor: kullanıcıdan gelen metin varsa script çalıştırılabilir (XSS). textContent kullan.'); k++; } }
                    first(/\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(/g, 'sec', 'warn', 'eval / new Function / document.write kullanılıyor: kötü niyetli kod çalıştırma riski; gerek yoksa kaldır.', 2);
                    first(/localStorage\.setItem\(\s*["'][^"']*(?:pass|sifre|şifre|parola|token|secret)[^"']*["']/gi, 'sec', 'warn', 'Şifre ya da token localStorage\'da açık metin saklanıyor: tarayıcıda herkes okuyabilir. Şifreyi hiç saklama; oturum için giriş sistemi kullan.');
                }
            });
            Object.keys(bins || {}).forEach(n => { const kb = Math.round(String(bins[n]).length * 0.75 / 1024); if (/\.(png|jpe?g|gif|webp|bmp)$/i.test(n) && kb > 500) add('perf', 'warn', n, 0, 'Görsel büyük (' + (kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB') + '): mobil veride yavaş açılır. WebP/JPEG yapıp 300 KB altına indir (aşağıdaki "Büyük görselleri küçült" düğmesi bunu kendisi yapar).'); });
            return out;
        }
        function qaItems(qa) {
            const items = [];
            ['a11y', 'perf', 'sec'].forEach(c => {
                const f = qa.filter(x => x.cat === c);
                if (!f.length) { items.push({ lvl: 'ok', t: QA_CATS[c] + ': otomatik kontroller temiz' }); return; }
                f.slice(0, 4).forEach(x => items.push({ lvl: 'warn', t: QA_CATS[c] + ' · ' + x.file + (x.line ? ':' + x.line : '') + ' — ' + x.msg }));
                if (f.length > 4) items.push({ lvl: 'warn', t: QA_CATS[c] + ': ' + (f.length - 4) + ' uyarı daha var (hepsini AI düzeltsin düğmesiyle gönderebilirsin)' });
            });
            return items;
        }
        function prepQaFix() {
            const qa = qaScan(project.files, project.bins);
            if (!qa.length) return toast('Düzeltilecek uyarı yok');
            const list = qa.slice(0, 25).map(x => '- ' + x.file + (x.line ? ':' + x.line : '') + ' [' + QA_CATS[x.cat] + '] ' + x.msg).join('\n');
            prepClose(); switchTab('ai');
            aiSend('Yayın öncesi taramada şu erişilebilirlik / performans / güvenlik uyarıları çıktı. Dosyaları oku, her birini düzelt; görünümü ve özellikleri bozma. Görsel boyutu gibi dosyayla çözülemeyenleri atla ve bana söyle. Düzelttiğin dosyaları tam içerikle ver:\n' + list);
        }

        /* ---------------- GERİ BİLDİRİM VE ÇÖKME RAPORU (v75) ----------------
           Yayınlanan uygulamaya küçük bir "geri bildirim" düğmesi ve otomatik hata (çökme) raporu ekler (cs-feedback.js).
           Raporlar: bu cihaz (deneme) · Supabase tablosu (yalnız ekleme) · web adresi (örn. Google Apps Script → Sheet). */
        function csFeedbackLib(root) {
            if (root.CSFeedback) return;
            var doc = root.document || null;
            var LS = null;
            try { var kk = '__csfb_t'; root.localStorage.setItem(kk, '1'); root.localStorage.removeItem(kk); LS = root.localStorage; } catch (e) { LS = null; }
            var mem = {};
            function sget(k) { try { return LS ? LS.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } }
            function sset(k, v) { try { if (LS) LS.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } }
            function rj(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
            var cfg = { mode: 'local', url: '', anonKey: '', table: 'geri_bildirim', app: 'app', ver: '1', crash: true, button: true };
            var QK = 'csfb:queue', LK = 'csfb:local';
            var sentCrash = {}, nCrash = 0, nFb = 0, started = false, btn = null, dlg = null, lastFocus = null;
            var href = ''; try { href = String(root.location && root.location.href || ''); } catch (e) {}
            var preview = /^(about:|blob:)/.test(href) || href === '';
            function redact(s, mail) {
                s = String(s == null ? '' : s)
                    .replace(/github_pat_[A-Za-z0-9_]{10,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bsk-[A-Za-z0-9_-]{16,}|\bAIza[0-9A-Za-z_-]{20,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{3,}/g, '[gizli]');
                if (mail) s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-posta]');
                return s;
            }
            function clip(s, n, mail) { return redact(s, mail).slice(0, n); }
            function pageUrl() { try { return String(root.location.origin || '') + String(root.location.pathname || ''); } catch (e) { return ''; } }
            function build(kind, msg, email, extra) {
                var ua = ''; try { ua = String(root.navigator.userAgent || '').slice(0, 120); } catch (e) {}
                return { kind: String(kind).slice(0, 20), message: clip(msg, kind === 'crash' ? 1800 : 1000, kind === 'crash'), email: clip(email, 120), app: String(cfg.app).slice(0, 40), ver: String(cfg.ver).slice(0, 20), page: pageUrl().slice(0, 200), ua: ua, extra: extra && typeof extra === 'object' ? extra : {} };
            }
            function okUrl(u) { return /^https:\/\/[^\s]+$/i.test(String(u || '')); }
            function tablePath() { return String(cfg.table).replace(/[^a-z0-9_]/gi, ''); }
            async function post(it) {
                if (preview || cfg.mode === 'local') {
                    var a = rj(sget(LK), []); if (!Array.isArray(a)) a = []; it.at = new Date().toISOString(); a.push(it); sset(LK, JSON.stringify(a.slice(-50)));
                    return { sent: true, local: true, preview: preview };
                }
                if (cfg.mode === 'supabase') {
                    if (!okUrl(cfg.url) || !cfg.anonKey) throw new Error('ayar eksik');
                    var r = await root.fetch(String(cfg.url).replace(/\/+$/, '') + '/rest/v1/' + tablePath(), { method: 'POST', headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ kind: it.kind, message: it.message, email: it.email, app: it.app, ver: it.ver, page: it.page, ua: it.ua, extra: it.extra }) });
                    if (!r.ok) { var er = new Error('http ' + r.status); er.status = r.status; throw er; }
                    return { sent: true };
                }
                if (cfg.mode === 'webhook') {
                    if (!okUrl(cfg.url)) throw new Error('ayar eksik');
                    it.at = new Date().toISOString();
                    await root.fetch(cfg.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(it) });
                    return { sent: true, unverified: true };
                }
                throw new Error('mod yok');
            }
            function queue(it) { var q = rj(sget(QK), []); if (!Array.isArray(q)) q = []; q.push(it); sset(QK, JSON.stringify(q.slice(-20))); }
            async function deliver(it) {
                try { return await post(it); }
                catch (e) { if (e && e.status && e.status >= 400 && e.status < 500 && e.status !== 429) return { sent: false, queued: false, error: 'Sunucu kabul etmedi (' + e.status + ').' }; queue(it); return { sent: false, queued: true, error: 'İnternet yok gibi görünüyor; rapor sonra gönderilecek.' }; }
            }
            async function flush() {
                var q = rj(sget(QK), []); if (!Array.isArray(q) || !q.length) return 0;
                sset(QK, '[]'); var n = 0, rest = [];
                for (var i = 0; i < q.length; i++) { try { await post(q[i]); n++; } catch (e) { rest.push(q[i]); } }
                if (rest.length) sset(QK, JSON.stringify(rest.slice(-20)));
                return n;
            }
            function report(err, where) {
                if (!cfg.crash && where !== 'manual') return;
                var msg = '', st = '';
                if (err && typeof err === 'object') { msg = String(err.message || err.name || err); st = String(err.stack || ''); } else msg = String(err);
                if (/ResizeObserver loop/i.test(msg)) return;
                var key = msg.slice(0, 120) + '|' + st.split('\n').slice(0, 2).join('|').slice(0, 120);
                if (sentCrash[key] || nCrash >= 5) return;
                sentCrash[key] = 1; nCrash++;
                deliver(build('crash', msg + (st ? '\n' + st : ''), '', { where: where || 'error' }));
            }
            function send(kind, msg, email) {
                msg = String(msg == null ? '' : msg).trim();
                if (msg.length < 3) return Promise.resolve({ sent: false, error: 'Birkaç kelime yaz.' });
                if (nFb >= 3 && kind !== 'test') return Promise.resolve({ sent: false, error: 'Çok fazla gönderdin; biraz sonra tekrar dene.' });
                nFb++;
                return deliver(build(kind || 'fikir', msg, email, {}));
            }
            function el(tag, st, txt) { var e = doc.createElement(tag); if (st) e.style.cssText = st; if (txt != null) e.textContent = txt; return e; }
            function close() { if (dlg) { dlg.remove(); dlg = null; } if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } }
            function open() {
                if (!doc || dlg) return;
                lastFocus = doc.activeElement;
                dlg = el('div', 'position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;padding:8px;font:14px/1.4 system-ui,sans-serif');
                var box = el('div', 'background:#fff;color:#111;border-radius:14px;max-width:420px;width:100%;max-height:92vh;overflow:auto;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.4)');
                box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Geri bildirim');
                box.appendChild(el('div', 'font-weight:700;font-size:16px;margin-bottom:8px', 'Geri bildirim gönder'));
                var kinds = [['fikir', 'Fikir'], ['sorun', 'Sorun'], ['begeni', 'Beğeni']], sel = 'fikir', fs = el('fieldset', 'border:0;margin:0 0 8px;padding:0;display:flex;gap:6px;flex-wrap:wrap');
                var lg = el('legend', 'font-size:13px;padding:0;margin-bottom:4px', 'Konu'); fs.appendChild(lg);
                kinds.forEach(function (k) { var l = el('label', 'display:flex;align-items:center;gap:4px;border:1px solid #888;border-radius:999px;padding:6px 12px;min-height:36px'), r = doc.createElement('input'); r.type = 'radio'; r.name = 'csfb-kind'; r.value = k[0]; if (k[0] === sel) r.checked = true; r.onchange = function () { sel = k[0]; }; l.appendChild(r); l.appendChild(doc.createTextNode(k[1])); fs.appendChild(l); });
                box.appendChild(fs);
                var l1 = el('label', 'display:block;font-size:13px;margin-bottom:2px', 'Mesajın'); l1.setAttribute('for', 'csfb-msg'); box.appendChild(l1);
                var ta = el('textarea', 'width:100%;min-height:90px;border:1px solid #666;border-radius:8px;padding:8px;font:inherit;color:#111;background:#fff;box-sizing:border-box'); ta.id = 'csfb-msg'; ta.maxLength = 1000; box.appendChild(ta);
                var l2 = el('label', 'display:block;font-size:13px;margin:8px 0 2px', 'E-posta (isteğe bağlı; yanıt istersen)'); l2.setAttribute('for', 'csfb-mail'); box.appendChild(l2);
                var em = el('input', 'width:100%;border:1px solid #666;border-radius:8px;padding:8px;font:inherit;color:#111;background:#fff;box-sizing:border-box'); em.id = 'csfb-mail'; em.type = 'email'; em.autocomplete = 'email'; box.appendChild(em);
                box.appendChild(el('div', 'font-size:12px;color:#444;margin-top:6px', 'Yalnızca yazdıkların gönderilir. Konuşman, konumun ya da başka bilgin gönderilmez.' + (preview ? ' (Önizleme: gerçekte gönderilmez.)' : '')));
                var st = el('div', 'min-height:18px;margin-top:6px;font-size:13px'); st.setAttribute('role', 'status'); st.setAttribute('aria-live', 'polite'); box.appendChild(st);
                var row = el('div', 'display:flex;gap:8px;margin-top:8px;justify-content:flex-end');
                var cb = el('button', 'min-height:40px;padding:0 14px;border-radius:8px;border:1px solid #666;background:#fff;color:#111;font:inherit', 'Vazgeç'); cb.type = 'button'; cb.onclick = close;
                var sb = el('button', 'min-height:40px;padding:0 14px;border-radius:8px;border:0;background:#0b5cad;color:#fff;font:inherit;font-weight:600', 'Gönder'); sb.type = 'button';
                sb.onclick = async function () {
                    sb.disabled = true; st.style.color = '#111'; st.textContent = 'Gönderiliyor…';
                    var r = await send(sel, ta.value, em.value);
                    if (r.sent) { st.style.color = '#0a6b2d'; st.textContent = 'Teşekkürler! Mesajın iletildi.'; setTimeout(close, 1400); }
                    else { st.style.color = r.queued ? '#8a5a00' : '#a11'; st.textContent = r.error || 'Gönderilemedi.'; sb.disabled = false; if (r.queued) setTimeout(close, 2200); }
                };
                row.appendChild(cb); row.appendChild(sb); box.appendChild(row); dlg.appendChild(box); doc.body.appendChild(dlg);
                dlg.addEventListener('keydown', function (e) {
                    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
                    if (e.key === 'Tab') { var f = box.querySelectorAll('input,textarea,button:not([disabled])'); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (e.shiftKey && doc.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && doc.activeElement === z) { e.preventDefault(); a.focus(); } }
                });
                dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
                ta.focus();
            }
            function mkBtn() {
                if (!doc || btn || !cfg.button || !doc.body) return;
                btn = el('button', 'position:fixed;left:12px;bottom:12px;z-index:2147483000;width:44px;height:44px;border-radius:50%;border:2px solid #fff;background:#0b5cad;color:#fff;font-size:20px;line-height:1;box-shadow:0 2px 10px rgba(0,0,0,.4);cursor:pointer', '💬');
                btn.type = 'button'; btn.id = 'csfb-btn'; btn.setAttribute('aria-label', 'Geri bildirim gönder'); btn.title = 'Geri bildirim'; btn.onclick = open; doc.body.appendChild(btn);
            }
            function start() {
                if (started) { if (cfg.button) mkBtn(); else if (btn) { btn.remove(); btn = null; } return; }
                started = true;
                if (root.addEventListener) {
                    root.addEventListener('error', function (e) { if (e && e.error) report(e.error, 'error'); else if (e && e.message) report(new Error(e.message), 'error'); });
                    root.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; report(r instanceof Error ? r : new Error('Söz (promise) hatası: ' + (r && r.message || r)), 'promise'); });
                    root.addEventListener('online', function () { flush(); });
                }
                if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { mkBtn(); }); else mkBtn(); }
                setTimeout(function () { flush(); }, 1500);
            }
            var api = root.CSFeedback = {
                configure: function (c) {
                    c = c || {};
                    var m = c.mode === 'supabase' || c.mode === 'webhook' ? c.mode : 'local';
                    if (m === 'supabase') {
                        var k = String(c.anonKey || '');
                        if (/^sb_secret_/.test(k)) throw new Error('Bu anahtar GİZLİ: uygulamaya KONMAZ.');
                        try { var p = JSON.parse(root.atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); if (p.role === 'service_role') throw new Error('Bu anahtar GİZLİ (service_role): uygulamaya KONMAZ.'); } catch (e) { if (/GİZLİ/.test(e.message)) throw e; }
                        if (!okUrl(c.url) || k.length < 20) throw new Error('Supabase adresi ya da anahtarı eksik.');
                    }
                    if (m === 'webhook' && !okUrl(c.url)) throw new Error('Adres https:// ile başlamalı.');
                    cfg = { mode: m, url: c.url || '', anonKey: c.anonKey || '', table: c.table || 'geri_bildirim', app: c.app || 'app', ver: c.ver || '1', crash: c.crash !== false, button: c.button !== false };
                    start(); return api.status();
                },
                open: open, close: close, send: send, report: function (e) { report(e, 'manual'); }, flush: flush,
                status: function () { var q = rj(sget(QK), []); return { mode: cfg.mode, crash: cfg.crash, button: cfg.button, queued: Array.isArray(q) ? q.length : 0, preview: preview }; },
                local: function () { var a = rj(sget(LK), []); return Array.isArray(a) ? a : []; },
                version: 1
            };
        }
        const UF_BANNER = '// CodeStudio geri bildirim + çökme raporu (cs-feedback.js). Kullanım: CSFeedback.open() düğmeyi açar; CSFeedback.report(hata) elle rapor yollar. Ayarlar cs-feedback-config.js içinde.\n';
        function ufLibSource() { return UF_BANNER + '(' + csFeedbackLib.toString() + ')(typeof window !== "undefined" ? window : globalThis);\n'; }
        function ufAppId() { return String(project.name || 'app').toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 40) || 'app'; }
        function ufConfigSource(d) {
            const o = { mode: d.mode, app: ufAppId(), ver: d.ver, crash: d.crash, button: d.button };
            if (d.mode === 'supabase') { o.url = d.url; o.anonKey = d.anonKey; o.table = 'geri_bildirim'; }
            if (d.mode === 'webhook') o.url = d.url;
            return '// cs-feedback-config.js: geri bildirim ayarları. Gizli (service_role) anahtar buraya KONMAZ.\nCSFeedback.configure(' + JSON.stringify(o, null, 2) + ');\n';
        }
        function ufSql() {
            return '-- CodeStudio geri bildirim tablosu. Supabase > SQL Editor içine yapıştırıp "Run" de.\n-- Uygulamadakiler YALNIZ ekleyebilir; okuyamaz/silemez. Raporları sen Table Editor\'de görürsün.\n' +
                'create table if not exists public.geri_bildirim (\n  id uuid primary key default gen_random_uuid(),\n  kind text not null check (char_length(kind) <= 20),\n  message text not null check (char_length(message) between 1 and 2000),\n  email text check (char_length(email) <= 120),\n  app text check (char_length(app) <= 40),\n  ver text check (char_length(ver) <= 20),\n  page text check (char_length(page) <= 200),\n  ua text check (char_length(ua) <= 120),\n  extra jsonb default \'{}\'::jsonb,\n  created_at timestamptz not null default now()\n);\n' +
                'alter table public.geri_bildirim enable row level security;\ndrop policy if exists "geri_bildirim_ekle" on public.geri_bildirim;\ncreate policy "geri_bildirim_ekle" on public.geri_bildirim for insert to anon, authenticated with check (true);\n';
        }
        function ufScript() {
            return '// Google E-Tablo > Uzantılar > Apps Script içine yapıştır, Dağıt > Web uygulaması (Erişim: Herkes) de, çıkan adresi CodeStudio\'ya yapıştır.\nfunction doPost(e) {\n  var d = JSON.parse(e.postData.contents);\n  SpreadsheetApp.getActiveSpreadsheet().getSheets()[0].appendRow([d.at, d.kind, d.message, d.email, d.app, d.ver, d.page, d.ua]);\n  return ContentService.createTextOutput("ok");\n}\n';
        }
        function ufTagsInto(html) {
            if (/cs-feedback\.js/.test(html)) return html;
            const tags = '<script src="cs-feedback.js"><\/script>\n<script src="cs-feedback-config.js"><\/script>\n';
            if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, tags + '</body>');
            return html + '\n' + tags;
        }
        function ufEnsureImports() {
            if (!has(project.files, 'cs-feedback.js')) return false;
            let ch = false;
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/cs-feedback\.js/.test(h) && !/src=["'][^"']*main\.(jsx|tsx)/.test(h)) { putFile('index.html', ufTagsInto(h)); ch = true; } }
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName && !/cs-feedback/.test(fileText(mainName))) {
                ['cs-feedback.js', 'cs-feedback-config.js'].forEach(n => { if (has(project.files, n) && !has(project.files, 'src/' + n)) putFile('src/' + n, fileText(n)); });
                putFile(mainName, "import './cs-feedback.js';\nimport './cs-feedback-config.js';\n" + fileText(mainName)); ch = true;
            }
            return ch;
        }
        function ufUsageDoc() {
            const d = project.fbk; if (!d || !has(project.files, 'cs-feedback.js')) return '';
            return 'GERİ BİLDİRİM / ÇÖKME RAPORU (bu projede hazır): sol altta geri bildirim düğmesi ve otomatik hata raporu zaten var; yeniden yazma. Kendi menünde "Geri bildirim" butonu istenirse onClick={() => CSFeedback.open()} kullan. Yakaladığın hatayı sessizce yutma: catch içinde CSFeedback.report(err) çağır. cs-feedback.js ve cs-feedback-config.js dosyalarını DEĞİŞTİRME.\n\n';
        }
        /* --- panel --- */
        function ufMode() { return document.getElementById('ufModeSb').checked ? 'supabase' : document.getElementById('ufModeWh').checked ? 'webhook' : 'local'; }
        function ufMsg(t, bad) { const m = document.getElementById('ufMsg'); m.textContent = t || ''; m.className = 'min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); }
        function ufOpen() {
            glShow('ufPanel', true);
            const d = project.fbk || {}, dv = project.data && project.data.mode === 'supabase' ? project.data : null;
            document.getElementById('ufModeLocal').checked = !d.mode || d.mode === 'local'; document.getElementById('ufModeSb').checked = d.mode === 'supabase'; document.getElementById('ufModeWh').checked = d.mode === 'webhook';
            document.getElementById('ufBtn').checked = d.button !== false; document.getElementById('ufCrash').checked = d.crash !== false;
            document.getElementById('ufUrl').value = d.mode === 'supabase' ? (d.url || '') : (dv ? dv.url : '');
            document.getElementById('ufKey').value = d.mode === 'supabase' ? (d.anonKey || '') : (dv ? dv.anonKey : '');
            document.getElementById('ufHook').value = d.mode === 'webhook' ? (d.url || '') : '';
            ufRender(); ufMsg('');
        }
        function ufClose() { glShow('ufPanel', false); }
        function ufRender() {
            const m = ufMode();
            document.getElementById('ufSbBox').classList.toggle('hidden', m !== 'supabase');
            document.getElementById('ufWhBox').classList.toggle('hidden', m !== 'webhook');
            document.getElementById('ufSql').textContent = ufSql(); document.getElementById('ufScript').textContent = ufScript();
            document.getElementById('ufRemove').classList.toggle('hidden', !project.fbk);
            document.getElementById('ufState').textContent = project.fbk ? 'Projede ekli: ' + ({ local: 'bu cihazda saklanır (deneme)', supabase: 'Supabase tablosuna gider', webhook: 'web adresine gider' }[project.fbk.mode] || '') : 'Henüz eklenmedi.';
        }
        function ufRead() {
            const mode = ufMode(), d = { mode, button: document.getElementById('ufBtn').checked, crash: document.getElementById('ufCrash').checked, ver: new Date().toISOString().slice(0, 10) };
            if (mode === 'supabase') {
                const u = document.getElementById('ufUrl').value.trim(), k = document.getElementById('ufKey').value.trim();
                const pu = dvUrlProblem(u), pk = dvKeyProblem(k); if (pu || pk) return { err: pu || pk };
                d.url = u.replace(/\/+$/, ''); d.anonKey = k;
            } else if (mode === 'webhook') {
                const u = document.getElementById('ufHook').value.trim();
                if (!/^https:\/\/[^\s]+$/i.test(u)) return { err: 'Adres https:// ile başlamalı (Apps Script web uygulaması adresi).' };
                d.url = u;
            }
            return { d };
        }
        async function ufCopy(id, what) { ufMsg((await copyText(document.getElementById(id).textContent)) ? what + ' kopyalandı.' : 'Kopyalanamadı', false); }
        async function ufTest() {
            const r = ufRead(); if (r.err) return ufMsg(r.err, true);
            if (r.d.mode === 'local') return ufMsg('Bu cihazda saklama modunda test gerekmez; uygulamada düğmeyi dene.', false);
            ufMsg('Test raporu gönderiliyor…', false);
            const fake = { fetch: (a, b) => window.fetch(a, b), atob: s => atob(s), location: { href: 'https://codestudio.test/' }, navigator: { userAgent: 'CodeStudio-test' }, addEventListener() {}, localStorage: null };
            try {
                csFeedbackLib(fake);
                fake.CSFeedback.configure({ mode: r.d.mode, url: r.d.url, anonKey: r.d.anonKey, table: 'geri_bildirim', app: ufAppId(), ver: r.d.ver, button: false, crash: false });
                const res = await fake.CSFeedback.send('test', 'CodeStudio test raporu', '');
                if (res.sent) ufMsg(res.unverified ? '✓ Gönderildi. Bu tür adreslerde cevap okunamaz; Sheet\'e satır düştüyse çalışıyor demektir.' : '✓ Test raporu tabloya yazıldı.', false);
                else ufMsg('✗ ' + (res.error || 'Gönderilemedi') + (r.d.mode === 'supabase' ? ' SQL\'i çalıştırdın mı?' : ''), true);
            } catch (e) { ufMsg('✗ ' + (e.message || 'Hata'), true); }
        }
        function ufApply() {
            const r = ufRead(); if (r.err) return ufMsg(r.err, true);
            putFile('cs-feedback.js', ufLibSource()); putFile('cs-feedback-config.js', ufConfigSource(r.d));
            if (r.d.mode === 'supabase') putFile('veri/geri-bildirim.sql', ufSql()); else if (has(project.files, 'veri/geri-bildirim.sql')) delete project.files['veri/geri-bildirim.sql'];
            ['src/cs-feedback.js', 'src/cs-feedback-config.js'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            project.fbk = r.d; ufEnsureImports();
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            aiQ('geribildirim', 'eklendi_' + r.d.mode, true, { crash: r.d.crash ? 1 : 0 });
            ufRender(); ufMsg('✓ Projeye eklendi. Uygulamanın sol altında 💬 düğmesi çıkar; hatalar otomatik raporlanır.', false);
        }
        function ufRemove() {
            ['cs-feedback.js', 'cs-feedback-config.js', 'veri/geri-bildirim.sql', 'src/cs-feedback.js', 'src/cs-feedback-config.js'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            if (has(project.files, 'index.html')) putFile('index.html', String(fileText('index.html')).replace(/<script src="cs-feedback(?:-config)?\.js"><\/script>\n?/g, ''));
            ['src/main.jsx', 'src/main.tsx'].forEach(n => { if (has(project.files, n)) putFile(n, String(fileText(n)).replace(/import '\.\/cs-feedback(?:-config)?\.js';\n/g, '')); });
            project.fbk = null; renderFiles(); scheduleSave(); ufRender(); ufMsg('Kaldırıldı.', false);
        }
        function rnUsageDoc() { return project.rel && has(project.files, 'cs-update.js') ? 'SÜRÜM/GÜNCELLEME: cs-update.js, cs-update-config.js ve version.json hazır; bunları DEĞİŞTİRME (sürüm notlarını kullanıcı CodeStudio panelinden yazar).\n\n' : ''; }
        function ufSanitize(o) {
            if (!o || typeof o !== 'object') return null;
            const mode = o.mode === 'supabase' ? 'supabase' : o.mode === 'webhook' ? 'webhook' : 'local';
            const out = { mode, button: o.button !== false, crash: o.crash !== false, ver: String(o.ver || '1').slice(0, 20) };
            if (mode === 'supabase') { if (dvUrlProblem(o.url) || dvKeyProblem(o.anonKey)) return null; out.url = String(o.url).trim().replace(/\/+$/, ''); out.anonKey = String(o.anonKey).trim(); }
            if (mode === 'webhook') { if (!/^https:\/\/[^\s]+$/i.test(String(o.url || ''))) return null; out.url = String(o.url).trim(); }
            return out;
        }

        /* ---------------- SÜRÜM NOTLARI VE GÜNCELLEME DUYURUSU (v76) ----------------
           Yayınlanan uygulamaya: (1) güncellemeden sonra bir kez "Yenilikler" penceresi, (2) yeni sürüm yayınlanınca
           "Yeni sürüm var · Yenile" uyarısı ekler (cs-update.js + version.json). CHANGELOG.md de güncellenir. */
        function csUpdateLib(root) {
            if (root.CSUpdate) return;
            var doc = root.document || null, LS = null;
            try { var kk = '__csu_t'; root.localStorage.setItem(kk, '1'); root.localStorage.removeItem(kk); LS = root.localStorage; } catch (e) { LS = null; }
            var mem = {};
            function sget(k) { try { return LS ? LS.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } }
            function sset(k, v) { try { if (LS) LS.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } }
            var href = ''; try { href = String(root.location && root.location.href || ''); } catch (e) {}
            var live = /^https?:/i.test(href);
            var cfg = { version: '1', notes: [], whatsNew: true, check: true, versionUrl: 'version.json', everyMs: 300000 };
            var started = false, timer = null, dlg = null, bar = null, lastFocus = null, dismissed = {};
            function el(tag, st, txt) { var e = doc.createElement(tag); if (st) e.style.cssText = st; if (txt != null) e.textContent = txt; return e; }
            function closeDlg() { if (dlg) { dlg.remove(); dlg = null; } if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } }
            function showNotes() {
                if (!doc || !doc.body || dlg || !cfg.notes.length) return;
                lastFocus = doc.activeElement;
                dlg = el('div', 'position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;font:14px/1.4 system-ui,sans-serif');
                var box = el('div', 'background:#fff;color:#111;border-radius:14px;max-width:380px;width:100%;max-height:90vh;overflow:auto;padding:16px;box-shadow:0 8px 30px rgba(0,0,0,.4)');
                box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'csu-h');
                var h = el('div', 'font-weight:700;font-size:17px;margin-bottom:8px', 'Yenilikler · ' + cfg.version); h.id = 'csu-h'; box.appendChild(h);
                var ul = el('ul', 'margin:0 0 12px;padding-left:20px'); cfg.notes.forEach(function (n) { ul.appendChild(el('li', 'margin:4px 0', n)); }); box.appendChild(ul);
                var b = el('button', 'min-height:44px;width:100%;border-radius:8px;border:0;background:#0b5cad;color:#fff;font:inherit;font-weight:600', 'Tamam'); b.type = 'button'; b.onclick = closeDlg; box.appendChild(b);
                dlg.appendChild(box); doc.body.appendChild(dlg);
                dlg.addEventListener('keydown', function (e) { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Escape') closeDlg(); else b.focus(); } });
                dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDlg(); });
                b.focus();
            }
            function showBar(v) {
                if (!doc || !doc.body || bar || dismissed[v]) return;
                bar = el('div', 'position:fixed;left:8px;right:8px;top:8px;z-index:2147483003;background:#0b3d6e;color:#fff;border-radius:10px;padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:14px/1.3 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4)');
                bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
                bar.appendChild(el('span', 'flex:1;min-width:140px', 'Yeni sürüm var (' + v + ').'));
                var y = el('button', 'min-height:40px;padding:0 14px;border-radius:8px;border:0;background:#fff;color:#0b3d6e;font:inherit;font-weight:700', 'Yenile'); y.type = 'button'; y.onclick = function () { try { root.location.reload(); } catch (e) {} };
                var n = el('button', 'min-height:40px;padding:0 12px;border-radius:8px;border:1px solid #fff;background:transparent;color:#fff;font:inherit', 'Sonra'); n.type = 'button'; n.onclick = function () { dismissed[v] = 1; if (bar) { bar.remove(); bar = null; } };
                bar.appendChild(y); bar.appendChild(n); doc.body.appendChild(bar);
            }
            async function check() {
                if (!cfg.check || !live) return { skipped: true };
                try {
                    var u = String(cfg.versionUrl) + (String(cfg.versionUrl).indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();
                    var r = await root.fetch(u, { cache: 'no-store' }); if (!r.ok) return { ok: false };
                    var j = await r.json(), v = j && typeof j.version === 'string' ? j.version.slice(0, 30) : '';
                    if (v && v !== cfg.version) { showBar(v); return { ok: true, newer: v }; }
                    return { ok: true, newer: '' };
                } catch (e) { return { ok: false }; }
            }
            function start() {
                if (started) return; started = true;
                var go = function () {
                    if (cfg.whatsNew) {
                        var seen = sget('csupd:seen');
                        if (seen === null) sset('csupd:seen', cfg.version);
                        else if (seen !== cfg.version) { sset('csupd:seen', cfg.version); showNotes(); }
                    }
                    if (cfg.check && live) {
                        setTimeout(check, 2500); timer = setInterval(check, Math.max(60000, cfg.everyMs | 0));
                        if (doc) doc.addEventListener('visibilitychange', function () { if (!doc.hidden) check(); });
                    }
                };
                if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
            }
            root.CSUpdate = {
                configure: function (c) {
                    c = c || {};
                    var notes = (Array.isArray(c.notes) ? c.notes : []).map(function (x) { return String(x).replace(/[<>]/g, '').slice(0, 140); }).filter(Boolean).slice(0, 8);
                    cfg = { version: String(c.version || '1').slice(0, 30), notes: notes, whatsNew: c.whatsNew !== false, check: c.check !== false, versionUrl: c.versionUrl || 'version.json', everyMs: c.everyMs || 300000 };
                    start(); return CSUpdate.status();
                },
                check: check, showNotes: showNotes,
                status: function () { return { version: cfg.version, notes: cfg.notes.length, live: live, seen: sget('csupd:seen') }; },
                version: 1
            };
        }
        const RN_BANNER = '// CodeStudio sürüm notları + güncelleme uyarısı (cs-update.js). Ayarlar cs-update-config.js içinde; version.json yayında sürümü bildirir.\n';
        function rnLibSource() { return RN_BANNER + '(' + csUpdateLib.toString() + ')(typeof window !== "undefined" ? window : globalThis);\n'; }
        const RN_SKIP = /^(cs-update(-config)?\.js|src\/cs-update(-config)?\.js|version\.json|CHANGELOG\.md|node_modules\/|dist\/|\.git\/)/;
        function rnHash() {
            let h = 5381, n = 0;
            Object.keys(project.files || {}).sort().forEach(p => {
                if (RN_SKIP.test(p)) return; const t = String(project.files[p] == null ? '' : project.files[p]); n++;
                const s = p + '\u0001' + t.length + '\u0001' + t; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
            });
            return (h >>> 0).toString(36) + '.' + n;
        }
        function rnNextVersion(v) {
            const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim()); if (m) return m[1] + '.' + m[2] + '.' + (+m[3] + 1);
            const m2 = /^v?(\d+)$/.exec(String(v || '').trim()); if (m2) return 'v' + (+m2[1] + 1);
            return '1.0.0';
        }
        function rnVerProblem(v) { v = String(v || '').trim(); return /^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/.test(v) ? '' : 'Sürüm adı harf/rakam/nokta içermeli (örn: 1.0.1).'; }
        function rnNotes(txt) { return String(txt || '').split('\n').map(x => x.replace(/^[\s\-*•]+/, '').replace(/[<>]/g, '').trim().slice(0, 140)).filter(Boolean).slice(0, 8); }
        function rnConfigSource(d) { return '// cs-update-config.js: sürüm ve duyuru ayarları.\nCSUpdate.configure(' + JSON.stringify({ version: d.version, notes: d.notes, whatsNew: d.whatsNew, check: d.check }, null, 2) + ');\n'; }
        function rnChangelog(old, d) {
            const head = '# Sürüm notları\n\n', entry = '## ' + d.version + ' · ' + d.date + '\n' + d.notes.map(n => '- ' + n).join('\n') + '\n\n';
            let body = String(old || '').replace(/^# Sürüm notları\s*\n+/, '');
            body = body.replace(new RegExp('## ' + d.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' · [^\\n]*\\n(?:- [^\\n]*\\n)*\\n?'), '');
            return head + entry + body;
        }
        function rnTagsInto(html) {
            if (/cs-update\.js/.test(html)) return html;
            const tags = '<script src="cs-update.js"><\/script>\n<script src="cs-update-config.js"><\/script>\n';
            if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, tags + '</body>');
            return html + '\n' + tags;
        }
        function rnEnsureImports() {
            if (!has(project.files, 'cs-update.js')) return false;
            let ch = false;
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/cs-update\.js/.test(h) && !/src=["'][^"']*main\.(jsx|tsx)/.test(h)) { putFile('index.html', rnTagsInto(h)); ch = true; } }
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName && !/cs-update/.test(fileText(mainName))) {
                ['cs-update.js', 'cs-update-config.js'].forEach(n => { if (has(project.files, n) && !has(project.files, 'src/' + n)) putFile('src/' + n, fileText(n)); });
                putFile(mainName, "import './cs-update.js';\nimport './cs-update-config.js';\n" + fileText(mainName)); ch = true;
            }
            return ch;
        }
        function rnSanitize(o) {
            if (!o || typeof o !== 'object' || rnVerProblem(o.version)) return null;
            return { version: String(o.version).trim(), notes: Array.isArray(o.notes) ? o.notes.map(x => String(x).replace(/[<>]/g, '').slice(0, 140)).filter(Boolean).slice(0, 8) : [], whatsNew: o.whatsNew !== false, check: o.check !== false, date: /^\d{4}-\d\d-\d\d$/.test(o.date || '') ? o.date : '', hash: /^[a-z0-9.]{1,20}$/.test(o.hash || '') ? o.hash : '' };
        }
        function rnStale() { return !!(project.rel && has(project.files, 'cs-update.js') && project.rel.hash !== rnHash()); }
        /* --- panel --- */
        function rnMsg(t, bad) { const m = $('rnMsg'); m.textContent = t || ''; m.className = 'min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); }
        function rnOpen() {
            glShow('rnPanel', true); const r = project.rel;
            $('rnVer').value = r ? rnNextVersion(r.version) : '1.0.0'; $('rnNotes').value = '';
            $('rnWhats').checked = r ? r.whatsNew : true; $('rnCheck').checked = r ? r.check : true;
            rnRender(); rnMsg('');
        }
        function rnClose() { glShow('rnPanel', false); }
        function rnRender() {
            const r = project.rel;
            $('rnState').textContent = r ? 'Son sürüm: ' + r.version + (r.date ? ' (' + r.date + ')' : '') + (rnStale() ? ' · bu sürümden sonra projede değişiklik var' : ' · güncel') : 'Henüz eklenmedi.';
            $('rnRemove').classList.toggle('hidden', !r);
        }
        async function rnAi() {
            if (!aiHasKeyNow()) return rnMsg('Önce AI anahtarı ekle (AI sekmesi).', true);
            const old = project.rel && project.rel.files || null, names = Object.keys(project.files).filter(p => !RN_SKIP.test(p) && !/^cs-(data|config|feedback|feedback-config)\.js$/.test(p) && /\.(html?|jsx?|tsx?|css|md|json)$/i.test(p));
            const parts = names.slice(0, 8).map(p => '--- ' + p + ' ---\n' + String(project.files[p]).slice(0, 2500)).join('\n');
            const btn = $('rnAiBtn'); btn.disabled = true; rnMsg('AI notları yazıyor…', false);
            try {
                const prompt = 'Bu uygulamanın yeni sürümü için kullanıcıya gösterilecek 3-5 kısa "Yenilikler" maddesi yaz. SADECE JSON ver: {"notes":["...","..."]}\nKurallar: Türkçe, her madde en çok 90 karakter, teknik terim yok, kullanıcının göreceği şeyleri anlat; emin olmadığın bir özelliği UYDURMA; yalnızca kodda gördüklerine dayan.' + (project.rel ? '\nÖnceki sürüm notları: ' + project.rel.notes.join(' | ') : '') + '\n\nKOD:\n' + parts;
                const r = await Promise.race([aiComplete({ purpose: 'surum_notu', system: 'Sen sürüm notu yazan bir yardımcısın. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.4 }), new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 60000))]);
                const j = brJson(r && r.text); if (!j || !Array.isArray(j.notes) || !j.notes.length) { aiQ('surum_notu', 'json_bozuk', false, { rid: r && r.rid }); throw new Error('AI yanıtı anlaşılamadı'); }
                aiQ('surum_notu', 'ok', true, { rid: r.rid });
                $('rnNotes').value = rnNotes(j.notes.map(String).join('\n')).join('\n'); rnMsg('Taslak yazıldı; kontrol edip düzelt.', false);
            } catch (e) { rnMsg('AI notu yazamadı: ' + e.message, true); }
            btn.disabled = false;
        }
        function rnApply() {
            const v = $('rnVer').value.trim(), pv = rnVerProblem(v); if (pv) return rnMsg(pv, true);
            const notes = rnNotes($('rnNotes').value); if (!notes.length) return rnMsg('En az bir yenilik maddesi yaz (her satıra bir madde).', true);
            const d = { version: v, notes, whatsNew: $('rnWhats').checked, check: $('rnCheck').checked, date: new Date().toISOString().slice(0, 10) };
            putFile('cs-update.js', rnLibSource()); putFile('cs-update-config.js', rnConfigSource(d));
            putFile('version.json', JSON.stringify({ version: v, date: d.date, notes }, null, 2) + '\n');
            putFile('CHANGELOG.md', rnChangelog(has(project.files, 'CHANGELOG.md') ? fileText('CHANGELOG.md') : '', d));
            ['src/cs-update.js', 'src/cs-update-config.js'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            rnEnsureImports(); d.hash = rnHash(); project.rel = d;
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            aiQ('surum', 'eklendi', true, { n: notes.length });
            rnRender(); rnMsg('✓ Sürüm ' + v + ' hazır. Şimdi yayınla; eski sürümü açan kullanıcılar "Yeni sürüm var" uyarısı görür.', false);
        }
        function rnRemove() {
            ['cs-update.js', 'cs-update-config.js', 'version.json', 'src/cs-update.js', 'src/cs-update-config.js'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            if (has(project.files, 'index.html')) putFile('index.html', String(fileText('index.html')).replace(/<script src="cs-update(?:-config)?\.js"><\/script>\n?/g, ''));
            ['src/main.jsx', 'src/main.tsx'].forEach(n => { if (has(project.files, n)) putFile(n, String(fileText(n)).replace(/import '\.\/cs-update(?:-config)?\.js';\n/g, '')); });
            project.rel = null; renderFiles(); scheduleSave(); rnRender(); rnMsg('Kaldırıldı (CHANGELOG.md kalır).', false);
        }

        /* ---------------- ÇOK DİLLİLİK (v77) ----------------
           Uygulamaya dil seçici + metin sözlüğü katmanı ekler (cs-i18n.js, cs-i18n-strings.js, cs-i18n-config.js).
           Uygulama metinleri CSI18n.t("anahtar") ya da data-i18n="anahtar" ile okur; eksik çeviriler panelde görünür, AI tamamlayabilir. */
        function csI18nLib(root) {
            if (root.CSI18n) return;
            var doc = root.document || null, LS = null;
            try { var kk = '__csi_t'; root.localStorage.setItem(kk, '1'); root.localStorage.removeItem(kk); LS = root.localStorage; } catch (e) { LS = null; }
            var mem = {};
            function sget(k) { try { return LS ? LS.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } }
            function sset(k, v) { try { if (LS) LS.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } }
            var cfg = { langs: ['tr'], def: 'tr', switcher: true, names: {} }, S = {}, cur = 'tr', subs = [], started = false, obs = null, sw = null, busy = false, RTL = { ar: 1, he: 1, fa: 1, ur: 1 };
            function dict(l) { return S[l] || (S[l] = {}); }
            function interp(s, v) { return String(s).replace(/\{([A-Za-z0-9_]+)\}/g, function (m, k) { return v && v[k] != null ? String(v[k]) : m; }); }
            function t(key, vars) {
                var s = (S[cur] && S[cur][key]); if (s == null) s = S[cfg.def] && S[cfg.def][key];
                return s == null ? String(key) : interp(s, vars);
            }
            function applyDom() {
                if (!doc || !doc.documentElement || busy) return; busy = true;
                try {
                    if (obs) obs.disconnect();
                    doc.documentElement.lang = cur; doc.documentElement.dir = RTL[cur] ? 'rtl' : 'ltr';
                    var a = doc.querySelectorAll('[data-i18n]'), i, e, k, v;
                    for (i = 0; i < a.length; i++) { e = a[i]; v = t(e.getAttribute('data-i18n')); if (e.textContent !== v) e.textContent = v; }
                    var b = doc.querySelectorAll('[data-i18n-attr]');
                    for (i = 0; i < b.length; i++) { e = b[i]; String(e.getAttribute('data-i18n-attr')).split(';').forEach(function (p) { var x = p.split(':'); if (x.length === 2 && /^[a-z-]+$/i.test(x[0].trim()) && !/^on/i.test(x[0].trim())) { var nv = t(x[1].trim()); if (e.getAttribute(x[0].trim()) !== nv) e.setAttribute(x[0].trim(), nv); } }); }
                    if (sw && sw.value !== cur) sw.value = cur;
                } finally { busy = false; watch(); }
            }
            var tm = null;
            function later() { if (tm) return; tm = setTimeout(function () { tm = null; applyDom(); }, 30); }
            function watch() {
                if (!doc || !doc.body || !root.MutationObserver) return;
                if (!obs) obs = new root.MutationObserver(function (m) { for (var i = 0; i < m.length; i++) { if (m[i].type === 'childList' && m[i].addedNodes.length) { later(); return; } } });
                obs.observe(doc.body, { childList: true, subtree: true });
            }
            function emit() { subs.slice().forEach(function (f) { try { f(cur); } catch (e) {} }); }
            function pick() {
                var s = sget('csi18n:lang'); if (s && cfg.langs.indexOf(s) >= 0) return s;
                var nl = ''; try { nl = String(root.navigator.language || '').toLowerCase().split('-')[0]; } catch (e) {}
                return cfg.langs.indexOf(nl) >= 0 ? nl : cfg.def;
            }
            function mkSwitcher() {
                if (!doc || !doc.body || sw || !cfg.switcher || cfg.langs.length < 2) return;
                sw = doc.createElement('select'); sw.id = 'csi18n-sw'; sw.setAttribute('aria-label', 'Dil / Language');
                sw.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483000;min-height:40px;max-width:46vw;border-radius:8px;border:2px solid #fff;background:#0b5cad;color:#fff;font:14px system-ui,sans-serif;padding:0 8px;box-shadow:0 2px 10px rgba(0,0,0,.4)';
                cfg.langs.forEach(function (l) { var o = doc.createElement('option'); o.value = l; o.textContent = cfg.names[l] || l; o.style.color = '#111'; o.style.background = '#fff'; sw.appendChild(o); });
                sw.value = cur; sw.onchange = function () { api.setLang(sw.value); }; doc.body.appendChild(sw);
            }
            function start() {
                if (started) { mkSwitcher(); applyDom(); return; } started = true;
                var go = function () { mkSwitcher(); applyDom(); };
                if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
            }
            var api = root.CSI18n = {
                add: function (o) {
                    if (!o || typeof o !== 'object') return;
                    Object.keys(o).forEach(function (l) { if (!/^[a-z]{2,3}$/.test(l) || !o[l] || typeof o[l] !== 'object') return; var d = dict(l); Object.keys(o[l]).forEach(function (k) { if (typeof o[l][k] === 'string') d[k] = o[l][k]; }); });
                    if (started) { applyDom(); emit(); }
                },
                configure: function (c) {
                    c = c || {};
                    var ls = (Array.isArray(c.langs) ? c.langs : ['tr']).filter(function (x) { return /^[a-z]{2,3}$/.test(x); });
                    if (!ls.length) ls = ['tr'];
                    var d = /^[a-z]{2,3}$/.test(c.def || '') && ls.indexOf(c.def) >= 0 ? c.def : ls[0];
                    cfg = { langs: ls, def: d, switcher: c.switcher !== false, names: c.names && typeof c.names === 'object' ? c.names : {} };
                    cur = pick(); start(); return api.status();
                },
                t: t, lang: function () { return cur; }, langs: function () { return cfg.langs.slice(); },
                setLang: function (l) { if (cfg.langs.indexOf(l) < 0) return false; cur = l; sset('csi18n:lang', l); applyDom(); emit(); return true; },
                onChange: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (x) { return x !== fn; }); }; },
                fmtNumber: function (n, o) { try { return new root.Intl.NumberFormat(cur, o).format(n); } catch (e) { return String(n); } },
                fmtDate: function (d, o) { try { return new root.Intl.DateTimeFormat(cur, o || { dateStyle: 'medium' }).format(d instanceof Date ? d : new Date(d)); } catch (e) { return String(d); } },
                dict: function (l) { return Object.assign({}, S[l] || {}); },
                status: function () { return { lang: cur, langs: cfg.langs.slice(), def: cfg.def, keys: Object.keys(S[cfg.def] || {}).length }; },
                version: 1
            };
        }
        const ML_LANGS = { tr: 'Türkçe', en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano', pt: 'Português', ru: 'Русский', nl: 'Nederlands', ar: 'العربية' };
        const ML_FILES = ['cs-i18n.js', 'cs-i18n-strings.js', 'cs-i18n-config.js'];
        const ML_BANNER = '// CodeStudio çok dillilik (cs-i18n.js). Kullanım: CSI18n.t("anahtar", {ad: "Ali"}) · HTML: <span data-i18n="anahtar"></span> · <input data-i18n-attr="placeholder:anahtar"> · dil değişince CSI18n.onChange(fn)\n';
        function mlLibSource() { return ML_BANNER + '(' + csI18nLib.toString() + ')(typeof window !== "undefined" ? window : globalThis);\n'; }
        function mlConfigSource(d) { const names = {}; d.langs.forEach(l => names[l] = ML_LANGS[l] || l); return '// cs-i18n-config.js: diller. Metinler cs-i18n-strings.js içindedir.\nCSI18n.configure(' + JSON.stringify({ langs: d.langs, def: d.def, switcher: d.switcher, names }, null, 2) + ');\n'; }
        function mlStringsSource(o) { return '// cs-i18n-strings.js: uygulama metinleri. BİÇİMİ KORU: tek bir JSON nesnesi, CSI18n.add(...) içinde. {ad} gibi yer tutucuları çevirirken aynen bırak.\nCSI18n.add(' + JSON.stringify(o, null, 1) + ');\n'; }
        function mlReadStrings() {
            if (!has(project.files, 'cs-i18n-strings.js')) return { obj: {} };
            const m = /CSI18n\.add\((\{[\s\S]*\})\);?\s*$/.exec(String(fileText('cs-i18n-strings.js')).trim());
            if (!m) return { err: 'cs-i18n-strings.js biçimi bozulmuş (CSI18n.add({...}); olmalı).' };
            try { const o = JSON.parse(m[1]); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; return { obj: o }; } catch (e) { return { err: 'cs-i18n-strings.js geçerli JSON değil; virgül ve tırnakları kontrol et ya da AI\'ya düzelttir.' }; }
        }
        function mlPh(s) { return (String(s).match(/\{[A-Za-z0-9_]+\}/g) || []).sort().join(','); }
        function mlMissing() {
            const d = project.i18n; if (!d) return null; const r = mlReadStrings(); if (r.err) return { err: r.err };
            const base = r.obj[d.def] || {}, out = { keys: Object.keys(base).length, langs: {} };
            d.langs.forEach(l => { if (l === d.def) return; const cur = r.obj[l] || {}; out.langs[l] = { missing: Object.keys(base).filter(k => typeof cur[k] !== 'string' || !cur[k].trim()), badPh: Object.keys(base).filter(k => typeof cur[k] === 'string' && mlPh(cur[k]) !== mlPh(base[k])) }; });
            return out;
        }
        function mlTagsInto(html) {
            if (/cs-i18n\.js/.test(html)) return html;
            const tags = ML_FILES.map(n => '<script src="' + n + '"><\/script>').join('\n') + '\n';
            if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tags + '</head>');
            if (/<body[^>]*>/i.test(html)) return html.replace(/<body[^>]*>/i, m => m + '\n' + tags);
            return tags + html;
        }
        function mlEnsureImports() {
            if (!has(project.files, 'cs-i18n.js')) return false;
            let ch = false;
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/cs-i18n\.js/.test(h) && !/src=["'][^"']*main\.(jsx|tsx)/.test(h)) { putFile('index.html', mlTagsInto(h)); ch = true; } }
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName && !/cs-i18n/.test(fileText(mainName))) {
                ML_FILES.forEach(n => { if (has(project.files, n)) putFile('src/' + n, fileText(n)); });
                putFile(mainName, ML_FILES.map(n => "import './" + n + "';\n").join('') + fileText(mainName)); ch = true;
            }
            if (mainName) ML_FILES.forEach(n => { if (has(project.files, n) && has(project.files, 'src/' + n) && fileText('src/' + n) !== fileText(n)) putFile('src/' + n, fileText(n)); });
            return ch;
        }
        function mlSanitize(o) {
            if (!o || typeof o !== 'object' || !Array.isArray(o.langs)) return null;
            const langs = o.langs.filter((l, i, a) => ML_LANGS[l] && a.indexOf(l) === i).slice(0, 10); if (!langs.length) return null;
            return { langs, def: langs.indexOf(o.def) >= 0 ? o.def : langs[0], switcher: o.switcher !== false };
        }
        function mlUsageDoc() {
            const d = project.i18n; if (!d || !has(project.files, 'cs-i18n.js')) return '';
            return 'ÇOK DİLLİLİK (bu projede hazır): diller ' + d.langs.join(', ') + ', varsayılan ' + d.def + '. Ekranda görünen HER metni sabit yazma: JS/JSX\'te CSI18n.t("anahtar", {değişken}) , HTML\'de <span data-i18n="anahtar"></span> ve <input data-i18n-attr="placeholder:anahtar"> kullan. Metinler cs-i18n-strings.js içindedir; BİÇİMİ KORU (tek JSON nesnesi, CSI18n.add({...});), yeni her anahtarı TÜM dillere ekle, {ad} yer tutucularını çeviride aynen bırak. React\'te dil değişince yeniden çizim için: const [, yenile] = React.useState(0); React.useEffect(() => CSI18n.onChange(() => yenile(n => n + 1)), []); Tarih/sayı için CSI18n.fmtDate / fmtNumber. cs-i18n.js ve cs-i18n-config.js dosyalarını DEĞİŞTİRME.\n\n';
        }
        /* --- panel --- */
        function mlMsg(t, bad) { const m = $('mlMsg'); m.textContent = t || ''; m.className = 'min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); }
        function mlLangsUi() { return Object.keys(ML_LANGS).filter(l => $('mlL_' + l).checked); }
        function mlBuildList() {
            const box = $('mlLangs'); if (box.children.length) return;
            Object.keys(ML_LANGS).forEach(l => { const lab = document.createElement('label'); lab.className = 'flex items-center gap-2 text-gray-100 min-h-[32px]'; const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'mlL_' + l; c.onchange = mlRender; lab.appendChild(c); lab.appendChild(document.createTextNode(ML_LANGS[l] + ' (' + l + ')')); box.appendChild(lab); });
        }
        function mlOpen() {
            mlBuildList(); glShow('mlPanel', true); const d = project.i18n;
            Object.keys(ML_LANGS).forEach(l => { $('mlL_' + l).checked = d ? d.langs.indexOf(l) >= 0 : (l === 'tr' || l === 'en'); });
            $('mlSw').checked = d ? d.switcher : true; mlRender(d ? d.def : 'tr'); mlMsg('');
        }
        function mlClose() { glShow('mlPanel', false); }
        function mlRender(prefDef) {
            const ls = mlLangsUi(), sel = $('mlDef'), keep = typeof prefDef === 'string' ? prefDef : sel.value;
            sel.textContent = ''; ls.forEach(l => { const o = document.createElement('option'); o.value = l; o.textContent = ML_LANGS[l]; sel.appendChild(o); }); if (ls.indexOf(keep) >= 0) sel.value = keep;
            const d = project.i18n, mm = mlMissing(), box = $('mlState'); box.textContent = '';
            const add = (c, t) => { const x = document.createElement('div'); x.className = c; x.textContent = t; box.appendChild(x); };
            if (!d) add('text-sky-200', 'Henüz eklenmedi.');
            else if (mm && mm.err) add('text-red-300', '⚠ ' + mm.err);
            else if (mm) {
                add('text-sky-200', 'Projede ekli: ' + d.langs.map(l => ML_LANGS[l]).join(', ') + ' · ' + mm.keys + ' metin (' + ML_LANGS[d.def] + ')');
                if (!mm.keys) add('text-amber-200', 'Henüz metin yok: "AI uygulamayı çok dilli yapsın" ile uygulamanın yazıları sözlüğe taşınır.');
                Object.keys(mm.langs).forEach(l => { const x = mm.langs[l]; add(x.missing.length || x.badPh.length ? 'text-amber-200' : 'text-emerald-300', (x.missing.length || x.badPh.length ? '⚠ ' : '✓ ') + ML_LANGS[l] + ': ' + (x.missing.length ? x.missing.length + ' çeviri eksik' : 'tam') + (x.badPh.length ? ' · ' + x.badPh.length + ' yer tutucu uyuşmuyor' : '')); });
            }
            $('mlRemove').classList.toggle('hidden', !d); $('mlTr').disabled = !d; $('mlAsk').disabled = !d;
        }
        function mlApply() {
            const langs = mlLangsUi(); if (!langs.length) return mlMsg('En az bir dil seç.', true);
            const d = { langs, def: langs.indexOf($('mlDef').value) >= 0 ? $('mlDef').value : langs[0], switcher: $('mlSw').checked };
            const r = mlReadStrings(); if (r.err) return mlMsg(r.err, true);
            const o = r.obj; langs.forEach(l => { if (!o[l] || typeof o[l] !== 'object') o[l] = {}; });
            putFile('cs-i18n.js', mlLibSource()); putFile('cs-i18n-strings.js', mlStringsSource(o)); putFile('cs-i18n-config.js', mlConfigSource(d));
            project.i18n = d; mlEnsureImports();
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            aiQ('dil', 'eklendi', true, { n: langs.length }); mlRender(d.def);
            mlMsg('✓ Eklendi. Şimdi "AI uygulamayı çok dilli yapsın" ile uygulamadaki yazılar sözlüğe taşınsın.', false);
        }
        function mlRemove() {
            ML_FILES.concat(ML_FILES.map(n => 'src/' + n)).forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            if (has(project.files, 'index.html')) putFile('index.html', String(fileText('index.html')).replace(/<script src="cs-i18n(?:-strings|-config)?\.js"><\/script>\n?/g, ''));
            ['src/main.jsx', 'src/main.tsx'].forEach(n => { if (has(project.files, n)) putFile(n, String(fileText(n)).replace(/import '\.\/cs-i18n(?:-strings|-config)?\.js';\n/g, '')); });
            project.i18n = null; renderFiles(); scheduleSave(); mlRender(); mlMsg('Kaldırıldı. (Koddaki CSI18n çağrıları kalır; AI ile temizletebilirsin.)', false);
        }
        function mlAsk() {
            const d = project.i18n; if (!d) return mlMsg('Önce "Projeye ekle" de.', true);
            mlClose(); switchTab('ai');
            aiSend('Bu uygulamayı çok dilli yap (' + d.langs.map(l => ML_LANGS[l]).join(', ') + '; varsayılan ' + ML_LANGS[d.def] + '). Ekranda görünen tüm sabit yazıları (başlık, buton, etiket, placeholder, uyarı/hata mesajı, boş durum) CSI18n.t("anahtar") ya da data-i18n ile değiştir ve metinleri cs-i18n-strings.js içine TÜM dillerde ekle. Kısa, anlamlı anahtarlar kullan (örn. "gorev.ekle"). Mevcut görünümü ve özellikleri bozma; kullanıcının girdiği verileri çevirmeye çalışma.');
        }
        async function mlTranslate() {
            const d = project.i18n; if (!d) return mlMsg('Önce "Projeye ekle" de.', true);
            if (!aiHasKeyNow()) return mlMsg('Önce AI anahtarı ekle (AI sekmesi).', true);
            const r = mlReadStrings(); if (r.err) return mlMsg(r.err, true);
            const base = r.obj[d.def] || {}, btn = $('mlTr'); let done = 0, skipped = 0, todo = 0;
            btn.disabled = true;
            try {
                for (const l of d.langs) {
                    if (l === d.def) continue; const cur = r.obj[l] || (r.obj[l] = {});
                    const miss = Object.keys(base).filter(k => typeof cur[k] !== 'string' || !cur[k].trim() || mlPh(cur[k]) !== mlPh(base[k])); todo += miss.length;
                    for (let i = 0; i < miss.length; i += 60) {
                        const part = miss.slice(i, i + 60), src = {}; part.forEach(k => src[k] = base[k]);
                        mlMsg(ML_LANGS[l] + ' çevriliyor… (' + Math.min(i + 60, miss.length) + '/' + miss.length + ')', false);
                        const prompt = 'Aşağıdaki uygulama arayüz metinlerini ' + ML_LANGS[d.def] + ' dilinden ' + ML_LANGS[l] + ' diline çevir. SADECE aynı anahtarlarla tek bir JSON nesnesi ver. Kurallar: {ad} gibi süslü parantezli yer tutucuları AYNEN bırak; HTML etiketi ekleme; kısa ve doğal arayüz dili kullan; anlamı değiştirme.\n' + JSON.stringify(src);
                        const res = await Promise.race([aiComplete({ purpose: 'ceviri', system: 'Sen profesyonel bir arayüz çevirmenisin. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.2 }), new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 90000))]);
                        const j = brJson(res && res.text); if (!j || typeof j !== 'object' || Array.isArray(j)) { aiQ('ceviri', 'json_bozuk', false, { rid: res && res.rid }); throw new Error('AI yanıtı anlaşılamadı'); }
                        part.forEach(k => { const v = j[k]; if (typeof v === 'string' && v.trim() && v.length <= 600 && !/[<>]/.test(v) && mlPh(v) === mlPh(base[k])) { cur[k] = v.trim(); done++; } else skipped++; });
                        aiQ('ceviri', 'ok', true, { rid: res.rid });
                    }
                }
                if (!todo) { mlMsg('Eksik çeviri yok.', false); }
                else { putFile('cs-i18n-strings.js', mlStringsSource(r.obj)); mlEnsureImports(); renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {} mlRender(); mlMsg('✓ ' + done + ' çeviri yazıldı' + (skipped ? ' · ' + skipped + ' tanesi güvenlik kontrolünden geçmedi (tekrar dene ya da elle yaz)' : '') + '. Çevirileri bir de kendin oku.', skipped > 0 && !done); }
            } catch (e) { mlMsg('Çeviri yapılamadı: ' + e.message, true); }
            btn.disabled = !project.i18n;
        }

        /* ---------------- TASARIM TEMASI (v78) ----------------
           Uygulamaya hazır renk/yazı/köşe temaları + bileşen sınıfları (cs-theme.css) ekler. Yazı renkleri her zaman okunur kalacak şekilde
           HESAPLANIR (WCAG kontrastı); açık/koyu mod desteklenir. Taban kurallar :where() ile yazılır: uygulamanın kendi stili üstün gelir. */
        function thRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
        function thHex(r) { return '#' + r.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
        function thLum(h) { const c = thRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
        function thContrast(a, b) { const x = thLum(a), y = thLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
        function thMix(a, b, t) { const x = thRgb(a), y = thRgb(b); return thHex([0, 1, 2].map(i => x[i] + (y[i] - x[i]) * t)); }
        // c rengini target'a doğru, bg'ye göre en az min kontrast olana dek kaydırır (gerekmiyorsa değiştirmez)
        function thEnsure(c, bgs, target, min) { bgs = [].concat(bgs); const ok = x => bgs.every(b => thContrast(x, b) >= min); if (ok(c)) return c; for (let i = 1; i <= 40; i++) { const x = thMix(c, target, i / 40); if (ok(x)) return x; } return target; }
        const TH_PRESETS = [
            { id: 'sade', name: 'Sade', accent: '#2563eb', radius: 8, font: 'sistem', l: { bg: '#ffffff', surface: '#f4f5f7', fg: '#111827' }, d: { bg: '#0f1115', surface: '#181b21', fg: '#f3f4f6' } },
            { id: 'sicak', name: 'Sıcak', accent: '#c2410c', radius: 16, font: 'sistem', l: { bg: '#fffaf3', surface: '#fdeedd', fg: '#2b1d0e' }, d: { bg: '#1c140c', surface: '#2a1f14', fg: '#fbeedd' } },
            { id: 'doga', name: 'Doğa', accent: '#15803d', radius: 12, font: 'sistem', l: { bg: '#f6fbf6', surface: '#e6f2e7', fg: '#10261a' }, d: { bg: '#0d1a12', surface: '#15271c', fg: '#e8f5ea' } },
            { id: 'okyanus', name: 'Okyanus', accent: '#0e7490', radius: 6, font: 'sistem', l: { bg: '#f3f9fb', surface: '#e1f0f5', fg: '#0b2530' }, d: { bg: '#0a1820', surface: '#11252f', fg: '#e3f3f8' } },
            { id: 'seker', name: 'Şeker', accent: '#be185d', radius: 20, font: 'sistem', l: { bg: '#fff7fa', surface: '#ffe6ef', fg: '#2a0f1b' }, d: { bg: '#1d0f16', surface: '#2c1621', fg: '#fde7f0' } },
            { id: 'kagit', name: 'Kâğıt', accent: '#7c2d12', radius: 2, font: 'serif', l: { bg: '#faf8f3', surface: '#efebdf', fg: '#1f1b16' }, d: { bg: '#17140f', surface: '#221e17', fg: '#f1ece1' } }
        ];
        const TH_FONTS = { sistem: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' };
        function thPalette(p, accent, dark) {
            const base = dark ? p.d : p.l, bg = base.bg, surface = base.surface, fg = base.fg, tgt = dark ? '#ffffff' : '#000000';
            let acc = thEnsure(accent, bg, tgt, 3.1);   // düğme/çerçeve arka plana göre seçilebilir olsun
            let onAcc = thContrast(acc, '#ffffff') >= thContrast(acc, '#000000') ? '#ffffff' : '#000000';
            if (thContrast(acc, onAcc) < 4.5) { acc = thEnsure(acc, '#ffffff', '#000000', 4.5); onAcc = '#ffffff'; }   // ortada kalan renklerde düğmeyi koyulaştır
            const link = thEnsure(accent, [bg, surface], tgt, 4.6);
            let muted = fg; for (let t = 0.7; t >= 0; t -= 0.05) { const m = thMix(fg, bg, t); if (thContrast(m, bg) >= 4.6 && thContrast(m, surface) >= 4.6) { muted = m; break; } }
            const border = thEnsure(thMix(bg, fg, 0.15), [bg], fg, 1.25), inputBorder = thEnsure(thMix(bg, fg, 0.5), [bg, surface], fg, 3.1);
            const danger = thEnsure(dark ? '#ff9a8f' : '#b42318', [bg, surface], dark ? '#ffffff' : '#000000', 4.6), ok = thEnsure(dark ? '#6ce9a6' : '#067647', [bg, surface], dark ? '#ffffff' : '#000000', 4.6);
            return { bg, surface, fg, muted, border, inputBorder, accent: acc, onAccent: onAcc, link, danger, ok };
        }
        function thVars(pal, p, font) {
            return '  color-scheme: ' + (pal.__dark ? 'dark' : 'light') + ';\n  --cs-bg: ' + pal.bg + ';\n  --cs-surface: ' + pal.surface + ';\n  --cs-fg: ' + pal.fg + ';\n  --cs-muted: ' + pal.muted + ';\n  --cs-border: ' + pal.border + ';\n  --cs-input-border: ' + pal.inputBorder + ';\n  --cs-accent: ' + pal.accent + ';\n  --cs-on-accent: ' + pal.onAccent + ';\n  --cs-link: ' + pal.link + ';\n  --cs-danger: ' + pal.danger + ';\n  --cs-ok: ' + pal.ok + ';\n';
        }
        function thCss(cfg) {
            const p = TH_PRESETS.find(x => x.id === cfg.preset) || TH_PRESETS[0], accent = /^#[0-9a-f]{6}$/i.test(cfg.accent || '') ? cfg.accent.toLowerCase() : p.accent;
            const L = thPalette(p, accent, false), D = thPalette(p, accent, true); L.__dark = false; D.__dark = true;
            const font = TH_FONTS[cfg.font] || TH_FONTS[p.font], mode = cfg.mode === 'light' || cfg.mode === 'dark' ? cfg.mode : 'auto';
            let css = '/* cs-theme.css: CodeStudio tasarım teması (' + p.name + '). Renkleri sabit yazma; var(--cs-bg) gibi değişkenleri ve .cs-* sınıflarını kullan. */\n';
            if (mode === 'light') css += ':root {\n' + thVars(L) + '}\n';
            else if (mode === 'dark') css += ':root {\n' + thVars(D) + '}\n';
            else css += ':root {\n' + thVars(L) + '}\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n' + thVars(D).replace(/^/gm, '  ') + '  }\n}\n:root[data-theme="dark"] {\n' + thVars(D) + '}\n';
            css += ':root { --cs-radius: ' + (p.radius | 0) + 'px; --cs-font: ' + font + '; --cs-gap: 12px; }\n';
            css += ':where(html) { -webkit-text-size-adjust: 100%; }\n:where(body) { margin: 0; background: var(--cs-bg); color: var(--cs-fg); font-family: var(--cs-font); line-height: 1.5; }\n:where(a) { color: var(--cs-link); }\n' +
                ':where(h1,h2,h3,h4) { line-height: 1.25; }\n:where(button, input, select, textarea) { font: inherit; }\n' +
                ':where(:focus-visible) { outline: 3px solid var(--cs-link); outline-offset: 2px; }\n' +
                '.cs-container { max-width: 720px; margin: 0 auto; padding: 16px; }\n.cs-stack { display: flex; flex-direction: column; gap: var(--cs-gap); }\n.cs-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cs-gap); }\n.cs-muted { color: var(--cs-muted); }\n' +
                '.cs-appbar { background: var(--cs-surface); color: var(--cs-fg); border-bottom: 1px solid var(--cs-border); padding: 12px 16px; font-weight: 700; }\n' +
                '.cs-card { background: var(--cs-surface); color: var(--cs-fg); border: 1px solid var(--cs-border); border-radius: var(--cs-radius); padding: 16px; }\n' +
                '.cs-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 0 18px; border: 2px solid var(--cs-accent); border-radius: var(--cs-radius); background: var(--cs-accent); color: var(--cs-on-accent); font-weight: 600; cursor: pointer; text-decoration: none; }\n' +
                '.cs-btn:disabled { opacity: .55; cursor: not-allowed; }\n.cs-btn-secondary { background: transparent; color: var(--cs-link); }\n.cs-btn-danger { background: transparent; border-color: var(--cs-danger); color: var(--cs-danger); }\n' +
                '.cs-label { display: block; font-weight: 600; margin-bottom: 4px; }\n.cs-input { width: 100%; box-sizing: border-box; min-height: 44px; padding: 8px 12px; border: 2px solid var(--cs-input-border); border-radius: var(--cs-radius); background: var(--cs-bg); color: var(--cs-fg); }\n' +
                '.cs-input::placeholder { color: var(--cs-muted); opacity: 1; }\n.cs-badge { display: inline-block; padding: 2px 10px; border-radius: 999px; background: var(--cs-surface); border: 1px solid var(--cs-border); color: var(--cs-fg); font-size: .85em; }\n' +
                '.cs-list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--cs-border); border-radius: var(--cs-radius); overflow: hidden; }\n.cs-list > * { padding: 12px 16px; background: var(--cs-surface); }\n.cs-list > * + * { border-top: 1px solid var(--cs-border); }\n' +
                '.cs-error { color: var(--cs-danger); }\n.cs-success { color: var(--cs-ok); }\n@media (prefers-reduced-motion: reduce) { * { animation-duration: .01ms !important; transition-duration: .01ms !important; } }\n';
            return css;
        }
        function thSanitize(o) {
            if (!o || typeof o !== 'object' || !TH_PRESETS.some(p => p.id === o.preset)) return null;
            return { preset: o.preset, accent: /^#[0-9a-f]{6}$/i.test(o.accent || '') ? o.accent.toLowerCase() : '', mode: o.mode === 'light' || o.mode === 'dark' ? o.mode : 'auto', font: TH_FONTS[o.font] && o.font !== 'sistem' ? o.font : '' };
        }
        function thTagsInto(html) {
            if (/cs-theme\.css/.test(html)) return html;
            const tag = '<link rel="stylesheet" href="cs-theme.css">\n';
            if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tag + '</head>');
            if (/<body[^>]*>/i.test(html)) return html.replace(/<body[^>]*>/i, m => m + '\n' + tag);
            return tag + html;
        }
        function thEnsureImports() {
            if (!has(project.files, 'cs-theme.css')) return false;
            let ch = false;
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/cs-theme\.css/.test(h) && !/src=["'][^"']*main\.(jsx|tsx)/.test(h)) { putFile('index.html', thTagsInto(h)); ch = true; } }
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName) {
                if (fileText('src/cs-theme.css') !== fileText('cs-theme.css')) putFile('src/cs-theme.css', fileText('cs-theme.css'));
                if (!/cs-theme\.css/.test(fileText(mainName))) { putFile(mainName, "import './cs-theme.css';\n" + fileText(mainName)); ch = true; }
            }
            return ch;
        }
        function thUsageDoc() {
            const d = project.theme; if (!d || !has(project.files, 'cs-theme.css')) return '';
            return 'TASARIM TEMASI (bu projede hazır: ' + (TH_PRESETS.find(p => p.id === d.preset) || {}).name + ', ' + ({ light: 'açık', dark: 'koyu', auto: 'telefona göre açık/koyu' })[d.mode] + '): Renkleri sabit yazma; CSS değişkenlerini kullan: var(--cs-bg) zemin, var(--cs-surface) kart/yüzey, var(--cs-fg) yazı, var(--cs-muted) ikincil yazı, var(--cs-accent) ana renk (üstündeki yazı var(--cs-on-accent)), var(--cs-link), var(--cs-danger), var(--cs-ok), var(--cs-border), var(--cs-radius), var(--cs-font). Hazır sınıflar: .cs-container .cs-stack .cs-row .cs-appbar .cs-card .cs-btn (.cs-btn-secondary / .cs-btn-danger) .cs-label .cs-input .cs-badge .cs-list .cs-muted .cs-error .cs-success. Düğmelerin ve alanların yüksekliği en az 44px kalsın. cs-theme.css dosyasını DEĞİŞTİRME (tema panelinden değişir).\n\n';
        }
        /* --- panel --- */
        function thMsg(t, bad) { const m = $('thMsg'); m.textContent = t || ''; m.className = 'min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); }
        function thCur() {
            const ch = document.querySelector('input[name="thPreset"]:checked');
            return { preset: ch ? ch.value : 'sade', accent: $('thOwn').checked ? $('thAcc').value : '', mode: (document.querySelector('input[name="thMode"]:checked') || {}).value || 'auto', font: $('thFont').value };
        }
        function thBuildList() {
            const box = $('thPresets'); if (box.children.length) return;
            TH_PRESETS.forEach((p, i) => {
                const lab = document.createElement('label'); lab.className = 'flex items-center gap-2 border border-vscode-border rounded-lg px-2 py-1.5 text-gray-100 min-h-[40px] cursor-pointer';
                const r = document.createElement('input'); r.type = 'radio'; r.name = 'thPreset'; r.value = p.id; r.onchange = thRender; if (!i) r.checked = true;
                const sw = document.createElement('span'); sw.className = 'inline-block w-4 h-4 rounded-full border border-gray-400'; sw.style.background = p.accent; sw.setAttribute('aria-hidden', 'true');
                lab.appendChild(r); lab.appendChild(sw); lab.appendChild(document.createTextNode(p.name)); box.appendChild(lab);
            });
        }
        function thOpen() {
            thBuildList(); glShow('thPanel', true); const d = project.theme || { preset: 'sade', accent: '', mode: 'auto', font: '' };
            document.querySelector('input[name="thPreset"][value="' + d.preset + '"]').checked = true;
            document.querySelector('input[name="thMode"][value="' + d.mode + '"]').checked = true;
            $('thOwn').checked = !!d.accent; $('thAcc').value = d.accent || (TH_PRESETS.find(p => p.id === d.preset) || TH_PRESETS[0]).accent; $('thFont').value = d.font || '';
            $('thBrandBtn').classList.toggle('hidden', !(project.brand && BR_HEX.test(project.brand.c1 || '')));
            thRender(); thMsg('');
        }
        function thClose() { glShow('thPanel', false); }
        function thRender() {
            const c = thCur(), p = TH_PRESETS.find(x => x.id === c.preset) || TH_PRESETS[0];
            if (!$('thOwn').checked) $('thAcc').value = p.accent;
            $('thAcc').disabled = !$('thOwn').checked;
            const accent = c.accent || p.accent;
            [['thPrevL', false], ['thPrevD', true]].forEach(([id, dark]) => {
                const el = $(id), pal = thPalette(p, accent, dark), hidden = (c.mode === 'light' && dark) || (c.mode === 'dark' && !dark);
                el.classList.toggle('hidden', hidden);
                const set = { '--cs-bg': pal.bg, '--cs-surface': pal.surface, '--cs-fg': pal.fg, '--cs-muted': pal.muted, '--cs-border': pal.border, '--cs-input-border': pal.inputBorder, '--cs-accent': pal.accent, '--cs-on-accent': pal.onAccent, '--cs-link': pal.link, '--cs-radius': (p.radius | 0) + 'px' };
                Object.keys(set).forEach(k => el.style.setProperty(k, set[k])); el.style.fontFamily = TH_FONTS[c.font] || TH_FONTS[p.font];
            });
            $('thState').textContent = project.theme ? 'Projede ekli: ' + (TH_PRESETS.find(x => x.id === project.theme.preset) || {}).name : 'Henüz eklenmedi.';
            $('thRemove').classList.toggle('hidden', !project.theme); $('thAsk').disabled = !project.theme;
        }
        function thBrand() { if (!project.brand) return; $('thOwn').checked = true; $('thAcc').value = project.brand.c1; thRender(); thMsg('Marka renginin okunur tonu kullanılacak.', false); }
        function thApply() {
            const d = thSanitize(thCur()); if (!d) return thMsg('Tema seçilemedi.', true);
            putFile('cs-theme.css', thCss(d)); project.theme = d; thEnsureImports();
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            aiQ('tema', 'eklendi_' + d.preset, true, { mod: d.mode, ozel: d.accent ? 1 : 0 }); thRender();
            thMsg('✓ Tema eklendi. Uygulamanın kendi renkleri (varsa) üstün gelir; "AI uygulamayı bu temaya uydursun" ile hepsini temaya bağlayabilirsin.', false);
        }
        function thRemove() {
            ['cs-theme.css', 'src/cs-theme.css'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            if (has(project.files, 'index.html')) putFile('index.html', String(fileText('index.html')).replace(/<link rel="stylesheet" href="cs-theme\.css">\n?/g, ''));
            ['src/main.jsx', 'src/main.tsx'].forEach(n => { if (has(project.files, n)) putFile(n, String(fileText(n)).replace(/import '\.\/cs-theme\.css';\n/g, '')); });
            project.theme = null; renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {} thRender(); thMsg('Kaldırıldı. (Koddaki var(--cs-…) kullanımları kalır; AI ile temizletebilirsin.)', false);
        }
        function thAsk() {
            if (!project.theme) return thMsg('Önce "Temayı ekle" de.', true);
            thClose(); switchTab('ai');
            aiSend('Bu uygulamayı projedeki TASARIM TEMASINA uydur: sabit yazılmış renkleri, yazı tipini ve köşe yuvarlaklıklarını cs-theme.css değişkenleriyle (var(--cs-bg), var(--cs-fg), var(--cs-accent) …) ve hazır .cs-* sınıflarıyla değiştir. Düzeni, özellikleri ve yazıları DEĞİŞTİRME; yalnızca görünümü temaya bağla. Düğme ve giriş alanları en az 44px yüksekliğinde kalsın.');
        }
