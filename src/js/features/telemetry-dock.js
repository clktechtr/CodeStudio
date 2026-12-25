        /* ================= GERİ BİLDİRİM, HATA RAPORU VE SİSTEM SAĞLIĞI (telemetri) ================= */
        // Gizlilik: varsayılan KAPALI (yalnız cihazda yerel günlük). Kod, dosya içeriği, sohbet, anahtar/token, proje adı GÖNDERİLMEZ.
        const TELEMETRY_DEFAULT_ENDPOINT = '';   // Geliştirici: Apps Script / webhook adresini buraya yazarsan kullanıcılar için varsayılan olur
        class CSTelemetry {
            constructor() {
                this.K = 'codestudio_tel'; this.LOG = 'codestudio_tel_log';
                this.cfg = { level: -1, endpoint: '', id: '' };
                try { Object.assign(this.cfg, JSON.parse(localStorage.getItem(this.K) || '{}')); } catch (e) { }
                if (!this.cfg.id) { this.cfg.id = 'i' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); this.saveCfg(); }
                this.session = 's' + Math.random().toString(36).slice(2, 8);
                try { this.log = JSON.parse(localStorage.getItem(this.LOG) || '[]') || []; } catch (e) { this.log = []; }
                this.win = {}; this.counters = {}; this.sentThisSession = 0; this.alertAt = {}; this.timer = null; this.fetchRaw = window.fetch ? window.fetch.bind(window) : (() => Promise.reject(new Error('fetch yok'))); this.lastSend = '';
                this.t0 = Date.now();
            }
            get endpoint() { return (this.cfg.endpoint || TELEMETRY_DEFAULT_ENDPOINT || '').trim(); }
            saveCfg() { try { localStorage.setItem(this.K, JSON.stringify(this.cfg)); } catch (e) { } }
            saveLog() { try { localStorage.setItem(this.LOG, JSON.stringify(this.log.slice(-300))); } catch (e) { } }
            static scrub(s, n) {
                let t = String(s == null ? '' : s);
                t = t.replace(/github_pat_\w+|gh[pousr]_[A-Za-z0-9]{16,}/g, '[token]').replace(/AIza[0-9A-Za-z_\-]{16,}/g, '[key]').replace(/\bsk-[A-Za-z0-9_\-]{12,}/g, '[key]').replace(/\bgsk_[A-Za-z0-9]{12,}/g, '[key]')
                    .replace(/Bearer\s+\S+/gi, 'Bearer [token]').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
                    .replace(/(https?:\/\/[^\s?#"'<>)]+)[?#][^\s"'<>)]*/g, '$1').replace(/(?:file|blob):\S*\/([^\/\s]+)/g, '$1').replace(/[A-Za-z0-9+\/=_-]{48,}/g, '[data]');
                return t.slice(0, n || 300);
            }
            level() { return this.cfg.level; }
            canSend() { return this.cfg.level >= 1 && !!this.endpoint; }
            // olay kaydı (her zaman yerel; gönderim izne bağlı)
            event(type, data) {
                try {
                    const e = Object.assign({ type, t: Date.now(), n: 1 }, data || {});
                    Object.keys(e).forEach(k => { if (typeof e[k] === 'string') e[k] = CSTelemetry.scrub(e[k], k === 'stack' ? 700 : 240); });
                    if (type === 'error') { e.sig = (e.msg || '').replace(/\d+/g, '#').slice(0, 80) + '|' + (e.at || ''); const same = this.log.find(x => x.type === 'error' && x.sig === e.sig && !x.sent); if (same) { same.n++; same.last = e.t; this.saveLog(); this.ui(); this.schedule(); return same; } }
                    this.log.push(e); while (this.log.length > 300) this.log.shift();
                    this.saveLog(); this.ui(); this.schedule(); return e;
                } catch (x) { return null; }
            }
            count(feature) { this.counters[feature] = (this.counters[feature] || 0) + 1; this.cntDirty = true; }
            // hizmet sağlığı: ok/fail penceresi
            svc(name, ok, info) {
                const w = this.win[name] || (this.win[name] = []); const now = Date.now(); w.push({ t: now, ok }); while (w.length && now - w[0].t > 15 * 60000) w.shift();
                if (!ok) {
                    const e = this.event('svc', Object.assign({ svc: name }, info || {}));
                    const fails = w.filter(x => !x.ok).length;
                    if (fails >= 3 && fails / w.length >= 0.6 && now - (this.alertAt[name] || 0) > 15 * 60000) { this.alertAt[name] = now; try { toast('⚠ ' + CSTelemetry.label(name) + ' şu an sık hata veriyor (kesinti olabilir). Biraz bekle ya da başka sağlayıcı/model dene.'); } catch (x) { } }
                    return e;
                }
            }
            static label(n) { return ({ gemini: 'Gemini', openrouter: 'OpenRouter', groq: 'Groq', github: 'GitHub', cdn: 'Kütüphane sunucusu (CDN)', network: 'İnternet bağlantısı' })[n] || n; }
            health() {
                const now = Date.now(), out = [];
                Object.keys(this.win).forEach(n => { const w = this.win[n].filter(x => now - x.t < 15 * 60000), f = w.filter(x => !x.ok).length; if (w.length) out.push({ svc: n, total: w.length, fail: f, bad: f >= 3 && f / w.length >= 0.6, warn: f > 0 }); });
                return out;
            }
            device() { const ua = navigator.userAgent || ''; return { os: /Android/.test(ua) ? 'android' : /iPhone|iPad/.test(ua) ? 'ios' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other', browser: /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other', screen: Math.round(screen.width / 100) * 100 + 'x' + Math.round(screen.height / 100) * 100, lang: (navigator.language || '').slice(0, 5), online: navigator.onLine !== false }; }
            payload(evts) {
                const day = new Date().toISOString().slice(0, 10), p = { v: 1, app: 'CodeStudio', ver: APP_VERSION, install: this.cfg.id, session: this.session, ts: Date.now(), level: this.cfg.level, device: this.device(), events: evts.map(e => { const c = Object.assign({}, e); delete c.sent; return c; }) };
                if (this.cfg.level >= 2 && this.cntDirty && Object.keys(this.counters).length) p.usage = { day, counters: Object.assign({}, this.counters) };
                return p;
            }
            pending() { return this.log.filter(e => !e.sent && (this.cfg.level >= 2 || (e.type !== 'usage' && !((e.type === 'ai' || e.type === 'ai_q') && e.ok)))).slice(0, 40); }
            schedule() { if (!this.canSend() || this.timer) return; this.timer = setTimeout(() => { this.timer = null; this.flush(false); }, 30000); }
            async flush(force) {
                if (!this.canSend()) return { sent: 0, reason: this.cfg.level < 1 ? 'izin yok' : 'adres yok' };
                const evts = this.pending(); if (!evts.length && !(this.cfg.level >= 2 && this.cntDirty)) return { sent: 0, reason: 'gönderilecek veri yok' };
                if (!force && this.sentThisSession > 300) return { sent: 0, reason: 'oturum sınırı' };
                const body = JSON.stringify(this.payload(evts));
                try {
                    let ok = false;
                    if (navigator.sendBeacon && !force) { ok = navigator.sendBeacon(this.endpoint, new Blob([body], { type: 'text/plain;charset=UTF-8' })); }
                    if (!ok) { await this.fetchRaw(this.endpoint, { method: 'POST', mode: 'no-cors', keepalive: body.length < 60000, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body }); ok = true; }
                    if (ok) { evts.forEach(e => { e.sent = true; }); this.sentThisSession += evts.length; this.cntDirty = false; this.lastSend = new Date().toLocaleTimeString('tr-TR'); this.saveLog(); this.ui(); return { sent: evts.length }; }
                } catch (e) { this.svc('network', false, { what: 'telemetri gönderilemedi' }); }
                return { sent: 0, reason: 'gönderilemedi (sonra tekrar denenecek)' };
            }
            summary() {
                const errs = {}, svc = {}, builds = {}, agents = { ok: 0, fail: 0, reasons: {} };
                this.log.forEach(e => {
                    if (e.type === 'error') { const k = e.msg + ' @' + (e.at || '?'); errs[k] = (errs[k] || 0) + e.n; }
                    else if (e.type === 'svc') { const k = e.svc + (e.status ? ' ' + e.status : '') + (e.what ? ' ' + e.what : ''); svc[k] = (svc[k] || 0) + e.n; }
                    else if (e.type === 'build_fail') { const k = e.kind + ': ' + e.title; builds[k] = (builds[k] || 0) + e.n; }
                    else if (e.type === 'agent') { if (e.ok) agents.ok++; else { agents.fail++; agents.reasons[e.reason] = (agents.reasons[e.reason] || 0) + 1; } }
                });
                const aiS = {}, aiQs = {}; this.log.forEach(e => { if (e.type === 'ai') { const k = (e.prov || '?') + ' · ' + (e.model || '?'); const a = aiS[k] || (aiS[k] = { n: 0, ok: 0, ms: [], ec: {} }); a.n++; if (e.ok) { a.ok++; a.ms.push(e.ms || 0); } else a.ec[e.ec || 'diger'] = (a.ec[e.ec || 'diger'] || 0) + 1; } else if (e.type === 'ai_q') { const k = e.purpose + ': ' + e.outcome; aiQs[k] = (aiQs[k] || 0) + 1; } });
                const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n || 6);
                let t = '# CodeStudio ' + APP_VERSION + ' kullanım ve sağlık özeti\n';
                t += '\n## En sık uygulama hataları\n' + (top(errs).map(([k, v]) => '- ×' + v + ' ' + k).join('\n') || '- (yok)');
                t += '\n\n## Hizmet / kesinti olayları\n' + (top(svc).map(([k, v]) => '- ×' + v + ' ' + k).join('\n') || '- (yok)');
                t += '\n\n## Derleme hataları\n' + (top(builds).map(([k, v]) => '- ×' + v + ' ' + k).join('\n') || '- (yok)');
                t += '\n\n## AI ajan\n- başarılı: ' + agents.ok + ', başarısız: ' + agents.fail + (Object.keys(agents.reasons).length ? ' (' + top(agents.reasons).map(([k, v]) => k + ' ×' + v).join(', ') + ')' : '');
                t += '\n\n## AI sağlayıcı / model sonuçları\n' + (Object.entries(aiS).map(([k, a]) => { const ms = a.ms.slice().sort((x, y) => x - y); return '- ' + k + ': ' + a.n + ' çağrı, %' + Math.round(100 * a.ok / a.n) + ' başarılı' + (ms.length ? ', ortanca ' + ms[Math.floor(ms.length / 2)] + ' ms' : '') + (Object.keys(a.ec).length ? ' · hatalar: ' + Object.entries(a.ec).map(([x, v]) => x + ' ×' + v).join(', ') : ''); }).join('\n') || '- (yok)');
                t += '\n\n## AI kalite sinyalleri\n' + (top(aiQs, 12).map(([k, v]) => '- ×' + v + ' ' + k).join('\n') || '- (yok)');
                const c = Object.entries(this.counters).sort((a, b) => b[1] - a[1]); if (c.length) t += '\n\n## Bu oturumda özellik kullanımı\n' + c.slice(0, 12).map(([k, v]) => '- ' + k + ': ' + v).join('\n');
                const fb = this.log.filter(e => e.type === 'feedback').slice(-5); if (fb.length) t += '\n\n## Kullanıcı geri bildirimi\n' + fb.map(e => '- ' + e.rating + '/5 ' + (e.comment || '')).join('\n');
                return t;
            }
            ui() {
                const L = document.getElementById('telList'); if (!L) return;
                const st = document.getElementById('telState'); const lv = this.cfg.level;
                if (st) st.textContent = lv < 0 ? 'Karar verilmedi · yalnız cihazda yerel günlük tutuluyor' : lv === 0 ? 'Kapalı · hiçbir şey gönderilmez (yerel günlük cihazda kalır)' : (lv === 1 ? 'Yalnız hata ve kesinti raporları' : 'Hata + kesinti + kullanım sayaçları') + (this.endpoint ? ' · adres tanımlı' : ' · ⚠ adres yok: gönderim yapılmaz') + (this.lastSend ? ' · son gönderim ' + this.lastSend : '');
                document.querySelectorAll('input[name="telLevel"]').forEach(r => { r.checked = String(lv) === r.value || (lv < 0 && r.value === '0' && false); });
                const hb = document.getElementById('telHealth'); if (hb) { const h = this.health(); hb.textContent = h.length ? h.map(x => (x.bad ? '⚠ ' : x.warn ? '• ' : '✓ ') + CSTelemetry.label(x.svc) + ': ' + (x.total - x.fail) + '/' + x.total + ' başarılı (son 15 dk)').join('\n') : '✓ Son 15 dakikada dış hizmet hatası yok'; }
                const banner = document.getElementById('telBanner'); if (banner) banner.classList.toggle('hidden', lv >= 0); const dot = document.getElementById('sbToolsDot'); if (dot) dot.classList.toggle('hidden', lv >= 0);
                L.textContent = '';
                this.log.slice(-30).reverse().forEach(e => {
                    const d = document.createElement('div'); d.className = 'flex gap-1.5 ' + (e.type === 'error' ? 'text-red-300' : e.type === 'svc' ? 'text-amber-300' : 'text-gray-300');
                    const tm = new Date(e.t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                    const txt = e.type === 'error' ? 'Hata: ' + e.msg + (e.at ? ' @' + e.at : '') : e.type === 'svc' ? 'Hizmet: ' + CSTelemetry.label(e.svc) + (e.status ? ' ' + e.status : '') + (e.what ? ' ' + e.what : '') : e.type === 'build_fail' ? 'Derleme hatası: ' + e.title : e.type === 'ai' ? 'AI: ' + e.title + ' ' + (e.ok ? '✓' : '✗ ' + (e.ec || '')) + ' ' + (e.ms || 0) + 'ms' : e.type === 'ai_q' ? 'AI kalite: ' + e.title : e.type === 'agent' ? 'Ajan: ' + (e.ok ? 'başarılı' : 'başarısız (' + e.reason + ')') : e.type === 'feedback' ? 'Geri bildirim: ' + e.rating + '/5' : e.type;
                    const s = document.createElement('span'); s.className = 'text-gray-500 whitespace-nowrap'; s.textContent = tm; const b = document.createElement('span'); b.className = 'break-words min-w-0'; b.textContent = (e.n > 1 ? '×' + e.n + ' ' : '') + txt + (e.sent ? ' ✓' : '');
                    d.appendChild(s); d.appendChild(b); L.appendChild(d);
                });
                if (!this.log.length) { const d = document.createElement('div'); d.className = 'text-gray-500'; d.textContent = 'Henüz olay yok.'; L.appendChild(d); }
                const ep = document.getElementById('telEndpoint'); if (ep && document.activeElement !== ep) ep.value = this.cfg.endpoint || '';
            }
        }
        const CST = new CSTelemetry();
        function openTelemetry() { const sb = document.getElementById('sidebar'); if (sb) sb.classList.remove('sidebar-open'); const p = document.getElementById('telPanel'); p.classList.remove('hidden'); p.classList.add('flex'); CST.ui(); }
        function closeTelemetry() { const p = document.getElementById('telPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function telSetLevel(v) { CST.cfg.level = parseInt(v, 10); CST.saveCfg(); CST.ui(); if (CST.cfg.level >= 1) { CST.schedule(); toast(CST.endpoint ? '📡 Anonim raporlama açıldı' : 'Raporlama açıldı ama gönderim adresi tanımlı değil'); } else toast('📡 Raporlama kapalı'); }
        function telSaveEndpoint() { const v = document.getElementById('telEndpoint').value.trim(); if (v && !/^https:\/\//i.test(v)) return toast('Adres https:// ile başlamalı'); CST.cfg.endpoint = v; CST.saveCfg(); CST.ui(); toast(v ? 'Adres kaydedildi' : 'Adres temizlendi'); }
        async function telAct(a) {
            if (a === 'send') { const r = await CST.flush(true); return toast(r.sent ? '📡 ' + r.sent + ' olay gönderildi' : 'Gönderilmedi: ' + r.reason); }
            if (a === 'test') { if (!CST.endpoint) return toast('Önce gönderim adresini yaz'); const keep = CST.cfg.level; CST.cfg.level = Math.max(1, keep); CST.event('ping', { note: 'test' }); const r = await CST.flush(true); CST.cfg.level = keep; return toast(r.sent ? '📡 Test gönderildi (yanıt tarayıcıdan okunamaz; adresin tarafında kontrol et)' : 'Test gönderilemedi: ' + r.reason); }
            if (a === 'preview') { const el = document.getElementById('telPreview'); const ev = CST.pending(); el.textContent = JSON.stringify(CST.payload(ev), null, 1).slice(0, 5000); el.classList.remove('hidden'); return; }
            if (a === 'copyLog') return toast((await copyText(JSON.stringify(CST.log.slice(-60), null, 1))) ? 'Günlük kopyalandı' : 'Kopyalanamadı');
            if (a === 'clear') { if (!(await askConfirm('Günlüğü sil', 'Yerel olay günlüğü silinsin mi? (Gönderilmiş olanlar geri alınamaz.)', 'Sil'))) return; CST.log = []; CST.saveLog(); CST.ui(); return; }
            if (a === 'summary') { const t = CST.summary(); document.getElementById('telSummary').textContent = t; document.getElementById('telSummary').classList.remove('hidden'); return toast((await copyText(t)) ? 'Özet kopyalandı (Claude\'a yapıştırıp düzeltme isteyebilirsin)' : 'Özet aşağıda'); }
            if (a === 'ai') {
                if (!aiHasKeyNow()) return toast('AI anahtarı bağlı değil');
                const el = document.getElementById('telSummary'); el.classList.remove('hidden'); el.textContent = 'AI analiz ediyor…';
                try { const r = await aiComplete({ purpose: 'telemetri_ozet', system: 'Sen deneyimli bir ürün/yazılım mühendisisin. Türkçe, kısa ve net yaz.', turns: [{ role: 'user', text: 'Bir mobil IDE uygulamasının aşağıdaki hata/kesinti özetine bakarak EN FAZLA 5 maddelik, etki sırasına göre bir iyileştirme listesi yaz (her madde: sorun → önerilen düzeltme).\n\n' + CST.summary() }], temperature: 0.3 }); el.textContent = r.text; }
                catch (e) { el.textContent = 'Analiz başarısız: ' + (e.message || e); }
                return;
            }
            if (a === 'script') return toast((await copyText(TEL_SCRIPT)) ? 'Apps Script kodu kopyalandı' : 'Kopyalanamadı');
        }
        async function telFeedback() {
            const r = parseInt(document.getElementById('telRate').value, 10), c = document.getElementById('telComment').value.trim(), withLog = document.getElementById('telWithLog').checked;
            if (!c && !r) return toast('Puan ya da yorum yaz');
            const e = CST.event('feedback', { rating: r || 0, comment: CSTelemetry.scrub(c, 500), log: withLog ? CST.log.filter(x => x.type === 'error' || x.type === 'svc').slice(-8).map(x => (x.msg || x.svc || '') + (x.status ? ' ' + x.status : '')).join(' | ') : '' });
            document.getElementById('telComment').value = '';
            if (CST.canSend()) { const res = await CST.flush(true); toast(res.sent ? '💬 Geri bildirimin gönderildi, teşekkürler!' : 'Kaydedildi; gönderilemedi (sonra tekrar denenecek)'); } else toast('💬 Kaydedildi (gönderim kapalı/adres yok); "Günlüğü kopyala" ile paylaşabilirsin');
            return e;
        }
        const TEL_SCRIPT = [
            "// Google E-Tablolar > Uzantılar > Apps Script içine yapıştır; Dağıt > Web uygulaması (Herkes) olarak yayınla; adresi CodeStudio'ya yaz.",
            "// AI olayları ayrı 'AI' sayfasına, diğerleri ilk sayfaya yazılır.",
            'function doPost(e) {',
            '  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheets()[0];',
            '  var p = JSON.parse(e.postData.contents);',
            "  var ai = ss.getSheetByName('AI') || ss.insertSheet('AI');",
            "  if (ai.getLastRow() === 0) ai.appendRow(['Zaman', 'Sürüm', 'Kurulum', 'Tür', 'Amaç', 'Sağlayıcı', 'Model', 'Başarılı', 'ms', 'Hata sınıfı', 'Durum', 'Yedek', 'Giriş kar.', 'Çıkış kar.', 'Sonuç', 'Neden', 'Denemeler', 'Ham']);",
            '  (p.events || []).forEach(function (ev) {',
            "    if (ev.type === 'ai' || ev.type === 'ai_q') ai.appendRow([new Date(ev.t), p.ver, p.install, ev.type, ev.purpose || '', ev.prov || '', ev.model || '', ev.ok === undefined ? '' : ev.ok, ev.ms || '', ev.ec || '', ev.status || '', ev.fb || '', ev.ic || '', ev.oc || '', ev.outcome || '', ev.reason || '', JSON.stringify(ev.tries || ''), JSON.stringify(ev)]);",
            "    else sh.appendRow([new Date(ev.t), p.ver, p.install, ev.type, ev.msg || ev.svc || ev.title || ev.rating || '', ev.status || ev.at || ev.comment || '', ev.n || 1, JSON.stringify(ev)]);",
            '  });',
            "  if (p.usage) sh.appendRow([new Date(), p.ver, p.install, 'usage', '', '', 1, JSON.stringify(p.usage)]);",
            "  return ContentService.createTextOutput('ok');",
            '}'
        ].join('\n');
        // ---- kancalar ----
        (function () {
            const host = u => { try { const h = new URL(u, location.href).hostname; return /generativelanguage\.googleapis/.test(h) ? 'gemini' : /openrouter\.ai$/.test(h) ? 'openrouter' : /groq\.com$/.test(h) ? 'groq' : /api\.github\.com$/.test(h) ? 'github' : /(jsdelivr|cdnjs|unpkg|tailwindcss|jquery|pyodide)/.test(h) ? 'cdn' : ''; } catch (e) { return ''; } };
            const cdnWhat = u => { try { const x = new URL(u, location.href); return x.hostname + '/' + (x.pathname.split('/').filter(Boolean).slice(-1)[0] || '').slice(0, 40); } catch (e) { return '?'; } };
            const raw = window.fetch;
            if (raw) window.fetch = function (input, init) {
                const url = typeof input === 'string' ? input : (input && input.url) || '', svc = host(url);
                const p = raw.apply(this, arguments); if (!svc) return p;
                return p.then(r => { try { if (r.status >= 500 || r.status === 429) CST.svc(svc, false, { status: r.status }); else CST.svc(svc, true); } catch (e) { } return r; },
                    e => { try { if (e && e.name === 'AbortError') CST.svc(svc, false, { what: 'zaman aşımı' }); else CST.svc(svc, false, { what: svc === 'cdn' ? 'ağ hatası: ' + cdnWhat(url) : 'ağ hatası' }); } catch (x) { } throw e; });
            };
            if (raw) CST.fetchRaw = raw.bind(window);
            window.addEventListener('error', ev => {
                try {
                    const t = ev.target;
                    if (t && t !== window && t.tagName) { const u = t.src || t.href || ''; if (/^(SCRIPT|LINK)$/.test(t.tagName) && host(u)) CST.svc('cdn', false, { what: 'dosya yüklenemedi: ' + new URL(u).hostname }); return; }
                    const st = String(ev.error && ev.error.stack || '').split('\n').slice(0, 5).join(' ← ');
                    CST.event('error', { msg: ev.message || 'Hata', at: String(ev.filename || '').split('/').pop() + ':' + (ev.lineno || 0), stack: st });
                } catch (x) { }
            }, true);
            window.addEventListener('unhandledrejection', ev => { try { const r = ev.reason; CST.event('error', { msg: 'Promise: ' + String(r && r.message || r), at: 'promise', stack: String(r && r.stack || '').split('\n').slice(0, 4).join(' ← ') }); } catch (x) { } });
            window.addEventListener('offline', () => CST.svc('network', false, { what: 'çevrimdışı' }));
            window.addEventListener('online', () => CST.svc('network', true));
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') CST.flush(false); });
            const wrap = (name, feat) => { try { const f = window[name]; if (typeof f !== 'function') return; window[name] = function () { try { CST.count(feat || name); } catch (e) { } return f.apply(this, arguments); }; } catch (e) { } };
            [['openCircuit', 'devre_sihirbazi'], ['cbCreate', 'devre_olustur'], ['runReactTests', 'test_calistir'], ['exportZip', 'zip_indir'], ['pushToGitHub', 'github_gonder'], ['openGuide', 'rehber'], ['agentRun', 'ajan_gorevi'], ['arduinoCheckUi', 'arduino_denetim'], ['csaFixLibs', 'kutuphane_tamamla'], ['oneClickBuild', 'apk_derle'], ['publishWeb', 'web_yayin'], ['showApkQr', 'derleme_basarili'], ['aiSend', 'ai_mesaj'], ['runOrCompileCode', 'calistir']].forEach(a => wrap(a[0], a[1]));
            setTimeout(() => { try { if (CST.cfg.level >= 1) CST.event('session', { ver: APP_VERSION, loadMs: Math.round(performance.now()) }); } catch (e) { } }, 3000);
        })();
        try { CST.ui(); } catch (e) {}
        try { const mx = document.getElementById('aiAgentMax'), sv = localStorage.getItem('codestudio_agentmax'); if (mx && sv) mx.value = sv; } catch (e) {}
        try { const c = document.getElementById('aiAgent'); if (c && localStorage.getItem('codestudio_agent') === '1') { c.checked = true; agentChanged(); } } catch (e) {}

        /* ---------------- AYRI AI PANELİ (önizleme / konsol / test ile aynı anda) ---------------- */
        (function () {
            const dock = document.getElementById('aiDock'), body = document.getElementById('aiDockBody'), tc = document.getElementById('tabContent-ai'), rp = document.getElementById('rightPane');
            if (!dock || !tc || !rp) return;
            tc.classList.remove('hidden');
            body.appendChild(tc);
            rp.insertAdjacentElement('afterend', dock);
        })();
        function aiDockBtn() {
            const b = document.getElementById('tabBtn-ai'), on = document.body.classList.contains('aidock-open');
            if (!b) return;
            ['bg-vscode-bg', 'text-white', 'border-t-2', 'border-pink-500'].forEach(c => b.classList.toggle(c, on));
            b.classList.toggle('text-gray-400', !on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        }
        function aiChatFocus(e) { try { const sel = window.getSelection && String(window.getSelection()); if (sel) return; if (e && e.target && e.target.closest && e.target.closest('button,a,summary,input,textarea,select')) return; const i = document.getElementById('aiInput'); if (i) { i.scrollIntoView({ block: 'nearest' }); i.focus(); } } catch (x) {} }
        function openAiDock() {
            if (isMob()) { if (document.body.dataset.m !== 'ai') mLast = document.body.dataset.m || 'prev'; document.body.dataset.m = 'ai'; }
            document.body.classList.add('aidock-open'); aiDockBtn();
            try { localStorage.setItem('codestudio_aidock', '1'); } catch (e) {}
            setTimeout(() => {
                try { editor.resize(); } catch (e) {} try { nudgePreview(); } catch (e) {}
                const c = document.getElementById('aiChat'); if (c) c.scrollTop = c.scrollHeight;
                aiSuggestMaybe();
            }, 80);
        }
        function closeAiDock() {
            if (isMob() && document.body.dataset.m === 'ai') document.body.dataset.m = mLast || 'prev';
            document.body.classList.remove('aidock-open', 'aidock-big'); aiDockBtn();
            try { localStorage.setItem('codestudio_aidock', '0'); } catch (e) {}
            setTimeout(() => { try { editor.resize(); } catch (e) {} try { nudgePreview(); } catch (e) {} }, 80);
        }
        function toggleAiDock() { document.body.classList.contains('aidock-open') ? closeAiDock() : openAiDock(); }
        function aiDockSize() { document.body.classList.toggle('aidock-big'); setTimeout(() => { try { nudgePreview(); } catch (e) {} }, 80); }
        try { if (localStorage.getItem('codestudio_aidock') === '1' && !navigator.webdriver) openAiDock(); } catch (e) {}
