        /* ---------------- SESLİ MOD: SADE EKRAN + CANLI AKIŞ (v105) ----------------
           Sesli mod açılınca büyük pencere kapanır, Sade mod'a geçilir; yapılan değişiklikler, hatalar ve kod farkları
           önizlemenin altındaki küçük bir akışta görünür. Önizleme ekranda kalır. */
        const vcFlowSt = { items: [], open: true, prevSimple: null };
        function vcDiffLines(oldT, newT) {
            const a = String(oldT == null ? '' : oldT).split('\n'), b = String(newT == null ? '' : newT).split('\n');
            const cnt = (arr) => { const m = new Map(); arr.forEach(l => { const k = l.trim(); if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
            const ma = cnt(a), mb = cnt(b), minus = [], plus = [];
            const mm = new Map(mb); a.forEach(l => { const k = l.trim(); if (!k) return; if ((mm.get(k) || 0) > 0) mm.set(k, mm.get(k) - 1); else minus.push(k); });
            const mm2 = new Map(ma); b.forEach(l => { const k = l.trim(); if (!k) return; if ((mm2.get(k) || 0) > 0) mm2.set(k, mm2.get(k) - 1); else plus.push(k); });
            return { minus, plus };
        }
        function vcFlow(kind, text, detail) {
            if (!vc.on) return;
            const last = vcFlowSt.items[vcFlowSt.items.length - 1];
            if (last && last.kind === kind && last.text === text && !detail && Date.now() - last.t < 4000) return;
            vcFlowSt.items.push({ kind, text: String(text).slice(0, 300), detail: detail || null, t: Date.now() });
            if (vcFlowSt.items.length > 30) vcFlowSt.items.shift();
            vcFlowRender();
        }
        function vcFlowRender() {
            const el = $('vcFlowLog'); if (!el) return; el.textContent = '';
            const col = { user: 'text-sky-300', ai: 'text-emerald-300', code: 'text-violet-200', err: 'text-red-300', ok: 'text-emerald-300', sys: 'text-amber-300' };
            const ic = { user: '🧑', ai: '🤖', code: '✏️', err: '❌', ok: '✅', sys: 'ℹ' };
            vcFlowSt.items.forEach(it => {
                const d = document.createElement('div'); d.className = col[it.kind] || 'text-gray-200';
                if (it.detail && (it.detail.plus.length || it.detail.minus.length)) {
                    const dt = document.createElement('details'); dt.open = it === vcFlowSt.items[vcFlowSt.items.length - 1];
                    const sm = document.createElement('summary'); sm.className = 'cursor-pointer'; sm.textContent = ic[it.kind] + ' ' + it.text; dt.appendChild(sm);
                    const pre = document.createElement('pre'); pre.className = 'whitespace-pre-wrap break-words bg-black/40 rounded p-1 mt-0.5 max-h-24 overflow-y-auto';
                    it.detail.minus.slice(0, 6).forEach(l => { const r = document.createElement('div'); r.className = 'text-red-300'; r.textContent = '− ' + l.slice(0, 110); pre.appendChild(r); });
                    it.detail.plus.slice(0, 8).forEach(l => { const r = document.createElement('div'); r.className = 'text-emerald-300'; r.textContent = '+ ' + l.slice(0, 110); pre.appendChild(r); });
                    const more = Math.max(0, it.detail.minus.length - 6) + Math.max(0, it.detail.plus.length - 8); if (more) { const r = document.createElement('div'); r.className = 'text-gray-400'; r.textContent = '… +' + more + ' satır daha'; pre.appendChild(r); }
                    dt.appendChild(pre); d.appendChild(dt);
                } else d.textContent = ic[it.kind] + ' ' + it.text;
                el.appendChild(d);
            });
            el.scrollTop = el.scrollHeight;
        }
        function vcFlowToggle() { vcFlowSt.open = !vcFlowSt.open; $('vcFlowLog').style.display = vcFlowSt.open ? '' : 'none'; const b = $('vcFlowTog'); b.textContent = (vcFlowSt.open ? '▾' : '▸') + ' Akış'; b.setAttribute('aria-expanded', vcFlowSt.open ? 'true' : 'false'); b.setAttribute('aria-label', vcFlowSt.open ? 'Akışı daralt' : 'Akışı genişlet'); }
        function vcFlowPlace() {
            const bar = $('vcBar'), fl = $('vcFlow'); if (!bar || !fl) return;
            const inFlow = simple;
            if (inFlow) { bar.className = 'hidden flex-1 min-w-0 items-center gap-2 bg-rose-900/95 border border-rose-500 rounded-lg px-2 py-1 text-white text-xs'; $('vcFlowHead').insertBefore(bar, $('vcFlowHead').firstChild); }
            else { bar.className = 'hidden fixed left-2 right-2 bottom-2 z-[75] items-center gap-2 bg-rose-900/95 border border-rose-500 rounded-xl px-3 py-2 text-white text-xs shadow-lg max-w-xl mx-auto'; document.body.appendChild(bar); }
            fl.classList.toggle('hidden', !(vc.on && simple)); fl.classList.toggle('flex', !!(vc.on && simple));
            vcBarSet(vc.on ? 'idle' : '');
        }
        function vcFlowOn(on) {
            if (on) {
                vcFlowSt.prevSimple = !!simple; vcFlowSt.items = [];
                if (!simple) { try { setSimple(true); } catch (e) {} }
                try { vcClose(); } catch (e) {}
                vcFlowPlace(); vcFlow('sys', 'Sesli mod açık: Sade ekran. Değişiklikler, hatalar ve kod farkları burada görünür.');
            } else {
                const was = vcFlowSt.prevSimple; vcFlowSt.prevSimple = null; vcFlowSt.items = []; vcFlowRender();
                vcFlowPlace();
                if (was === false && simple) { try { setSimple(false); } catch (e) {} }
            }
        }
        (function () {
            const sS = setSimple; setSimple = function () { const r = sS.apply(this, arguments); try { vcFlowPlace(); } catch (e) {} return r; };
            const vL = vcLog; vcLog = function (role, text) { vL(role, text); vcFlow(role === 'user' ? 'user' : role === 'sys' ? 'sys' : 'ai', text); };
            const tS = toast; toast = function (msg) { tS(msg); try { if (vc.on && msg) vcFlow(/hata|uygulanamadı|başarısız|olmadı|✗/i.test(String(msg)) ? 'err' : 'sys', String(msg)); } catch (e) {} };
            const lC = logToConsole; logToConsole = function (text, type) { const r = lC.apply(this, arguments); try { if (type === 'error') vcFlow('err', String(text).slice(0, 200)); } catch (e) {} return r; };
            const aA = aiApplyFiles; aiApplyFiles = function (list, opt) {
                const before = {}; try { (list || []).forEach(f => { if (f && f.path) before[f.path] = has(project.files, f.path) ? project.files[f.path] : null; }); } catch (e) {}
                const r = aA.apply(this, arguments);
                try { if (vc.on) (list || []).forEach(f => { if (!f || !f.path || typeof f.v !== 'string') return; const cur = has(project.files, f.path) ? project.files[f.path] : null; if (cur === before[f.path]) return; const d = vcDiffLines(before[f.path], cur); vcFlow('code', (before[f.path] == null ? 'Yeni dosya: ' : 'Değişti: ') + f.path + '  (+' + d.plus.length + ' / −' + d.minus.length + ')', d); }); } catch (e) {}
                return r;
            };
        })();
        function vcFlowProposal(files, parts) {
            try {
                (files || []).forEach(f => { const d = vcDiffLines(has(project.files, f.path) ? project.files[f.path] : null, f.v); vcFlow('code', 'Öneri: ' + f.path + '  (+' + d.plus.length + ' / −' + d.minus.length + ') — henüz uygulanmadı', d); });
                if (parts && parts.patchErr && parts.patchErr.length) parts.patchErr.slice(0, 3).forEach(e => vcFlow('err', 'Yama uygulanamadı: ' + e));
            } catch (e) {}
        }

        /* ---------------- OYUNDA ŞABLON/TÜR DEĞİŞTİRME (v105) ----------------
           Oyun projesinde "mario'ya çevir", "yılan oyunu olsun" gibi tür değiştiren bir istek yazılınca AI'a rastgele
           yeniden yazdırmak yerine önce o türün hazır şablonu konur (onayla), sonra AI isteğe göre özelleştirir. */
        async function gmGenreSwitch(text) {
            try {
                if (true) return text;   // v105: oyunda şablon yüklenmez; tür değişimi AI'a bırakılır
                if (!project || !project.game || !text || gmAiBusy2) return text;
                const x = gmAscii(text);
                if (!/(cevir|donustur|degistir|olsun|yap\b|yapsana|sablon|yerine)/.test(x)) return text;
                const tid = gmPickTpl(text, true); if (!tid || tid === project.game.tpl) return text;
                const t = GM_TPL.find(q => q.id === tid), cur = GM_TPL.find(q => q.id === project.game.tpl);
                const yes = await askConfirm('Oyun türü değişsin mi?', 'İsteğin "' + t.name + '" türüne benziyor. Şu an: ' + (cur ? cur.name : 'özel oyun') + '.\n\n"Değiştir"i seçersen game.js yerine hazır "' + t.name + '" şablonu konur (eski game.js\'in yedeği game.eski.js olarak kalır), sonra AI isteğini bu şablona göre uygular.\n"Aynen kalsın" dersen oyun türü değişmez, AI mevcut oyunu değiştirir.', 'Değiştir');
                if (!yes) return text;
                const old = fileText('game.js'); if (old) { project.files['game.eski.js'] = old; }
                project.files['game.js'] = gmWireScore(t.js); project.game.tpl = tid; if (t.orient) project.game.orient = t.orient;
                scheduleSave(); renderFiles(); try { runOrCompileCode({ manual: true }); } catch (e) {}
                toast('🎮 ' + t.name + ' şablonu konuldu; AI isteğine göre özelleştiriyor');
                return text + '\n\n(Not: game.js şimdi hazır "' + t.name + '" şablonudur. Türü ve kontrolleri koru; yukarıdaki isteğe göre tema, isim, düşmanlar ve yerleşimi özelleştir.)';
            } catch (e) { return text; }
        }
        (function () {
            const aS = aiSend; aiSend = async function (ft) {
                if (typeof ft !== 'string' && project && project.game && !agentOn()) { const inp = document.getElementById('aiInput'), t0 = inp ? inp.value.trim() : ''; const t1 = await gmGenreSwitch(t0); if (t1 !== t0) ft = t1; }
                return aS.call(this, ft);
            };
            const aR = agentRun; agentRun = async function (t) {
                if (project && project.game) { const t1 = await gmGenreSwitch(String(t || '')); if (t1 !== t) t = t1; }
                return aR.call(this, t);
            };
        })();

        (function () {
            const aC = aiComplete; aiComplete = async function () {
                const sid = pmSess, r = await aC.apply(this, arguments);
                if (sid !== pmSess) throw new Error('Proje değişti; bu AI isteği iptal edildi.');
                return r;
            };
        })();

        /* ---------------- SEKMELER ARASI SENKRON + DONANIM SUNUCUSU ÖN ISITMA (v105) ---------------- */
        const PM_TAB = Math.random().toString(36).slice(2, 8); let pmBC = null, pmBCWarned = 0;
        function pmSyncPost(op, id) { if (pmBC) pmBC.postMessage({ tab: PM_TAB, op, id }); }
        try {
            if (typeof BroadcastChannel === 'function') {
                pmBC = new BroadcastChannel('codestudio_sync');
                pmBC.onmessage = ev => {
                    const m = ev && ev.data; if (!m || m.tab === PM_TAB) return;
                    try { pmRenderList(); } catch (e) {}
                    try {
                        if (pmActive && project && project.id === m.id) {
                            if (m.op === 'del') toast('⚠ Bu proje başka bir sekmede silindi. Burada kaydedersen yeniden oluşur.');
                            else if (Date.now() - pmBCWarned > 60000) { pmBCWarned = Date.now(); toast('⚠ Bu proje başka bir sekmede de değişti. İki sekmede aynı projeyi düzenleme: son kaydeden kazanır.'); }
                        }
                    } catch (e) {}
                };
            }
        } catch (e) { pmBC = null; }
        let ckWarmAt = 0;
        function ckWarm() {   // ücretsiz Render sunucusu uyuyorsa, donanım projesine girer girmez uyandır (derleme beklemesi kısalır)
            try {
                if (navigator.onLine === false || Date.now() - ckWarmAt < 10 * 60 * 1000) return;
                const u = ckUrlNorm(ckUrlInit(ckCfg())); if (!u || !/^https:\/\//.test(u)) return; ckWarmAt = Date.now();
                fetch(u + '/health', { cache: 'no-store', signal: (AbortSignal.timeout ? AbortSignal.timeout(70000) : undefined) }).catch(() => {});
            } catch (e) {}
        }
        (function () { const wA = wsApply; wsApply = function (force) { const before = document.body.dataset.kind; const r = wA.apply(this, arguments); try { if (document.body.dataset.kind === 'hw' && (before !== 'hw' || force)) ckWarm(); } catch (e) {} return r; }; })();

        /* ---------------- AĞ SEKMESİ + TOKEN SAYACI (v105) ---------------- */
        const netLog = []; let netOnlyErr = false, netT = 0;
        function netClear() { netLog.length = 0; netRender(); }
        function netAdd(d) {
            const s = Math.max(0, Math.min(999, parseInt(d.s, 10) || 0));
            netLog.push({ t: Date.now(), m: String(d.m || 'GET').slice(0, 8), u: String(d.u || '').slice(0, 220), s, ms: Math.max(0, Math.round(d.ms || 0)), err: d.err ? String(d.err).slice(0, 80) : '' });
            if (netLog.length > 200) netLog.shift();
            if (!netT) netT = setTimeout(() => { netT = 0; netRender(); }, 150);
        }
        function netEnsure() {
            const body = $('bpBody'); if (!body || $('tabContent-net')) return;
            const c = document.createElement('div'); c.id = 'tabContent-net'; c.className = 'hidden flex flex-col min-h-0'; c.style.flex = '1 1 0';
            c.innerHTML = '<div class="flex items-center gap-2 px-2 py-1 border-b border-vscode-border text-[11px] text-gray-300"><button type="button" id="netClr" class="px-2 py-1 rounded bg-vscode-border text-gray-100">🗑 Temizle</button><label class="flex items-center gap-1"><input type="checkbox" id="netErrOnly"> yalnız hatalar</label><span id="netSum" class="ml-auto text-gray-400"></span></div><div id="netList" role="log" aria-label="Ağ istekleri" tabindex="0" class="flex-1 min-h-0 overflow-y-auto font-mono text-[11px] p-1"></div>';
            body.appendChild(c); $('netClr').onclick = netClear; $('netErrOnly').onchange = e => { netOnlyErr = e.target.checked; netRender(); }; netRender();
        }
        function netRender() {
            const bad = netLog.filter(r => r.s === 0 || r.s >= 400).length, bd = $('netBadge');
            if (bd) { bd.classList.toggle('hidden', !bad); bd.textContent = bad; }
            const el = $('netList'); if (!el) return; el.textContent = '';
            const rows = netOnlyErr ? netLog.filter(r => r.s === 0 || r.s >= 400) : netLog;
            if (!rows.length) { const e = document.createElement('div'); e.className = 'text-gray-400 p-2'; e.textContent = netLog.length ? 'Hatalı istek yok.' : 'Henüz ağ isteği yok. Uygulama fetch/XMLHttpRequest ile bir yere bağlanınca burada görünür (adreslerin ? sonrası gizlenir).'; el.appendChild(e); }
            rows.forEach(r => {
                const d = document.createElement('div'), ok = r.s >= 200 && r.s < 300, warn = r.s >= 300 && r.s < 400, col = ok ? 'text-emerald-300' : warn ? 'text-gray-300' : r.s >= 400 && r.s < 500 ? 'text-amber-300' : 'text-red-300';
                d.className = 'py-0.5 border-b border-vscode-border/40 break-all ' + col;
                d.textContent = new Date(r.t).toLocaleTimeString('tr-TR') + '  ' + (r.s ? r.s : 'HATA') + '  ' + r.m + '  ' + r.u + '  ' + r.ms + ' ms' + (r.err ? '  — ' + r.err : '') + (r.s === 401 || r.s === 403 ? '  — yetki/anahtar sorunu olabilir' : r.s === 404 ? '  — adres bulunamadı' : r.s === 429 ? '  — çok sık istek (hız sınırı)' : r.s >= 500 ? '  — sunucu hatası' : '');
                el.appendChild(d);
            });
            el.scrollTop = el.scrollHeight;
            const sm = $('netSum'); if (sm) sm.textContent = netLog.length + ' istek · ' + bad + ' hatalı';
        }
        // ---- token sayacı (tahmin: ~3,5 karakter = 1 token; sağlayıcılar gerçek sayıyı vermiyorsa bu tahmin kullanılır)
        const AIT = { calls: 0, tin: 0, tout: 0, last: 0, e429: 0, sid: -1 };
        const aitFmt = n => n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' bin' : String(n);
        function aitRender() {
            const el = $('aiTokLine'); if (!el) return; if (!AIT.calls && !AIT.e429) { el.classList.add('hidden'); return; }
            el.classList.remove('hidden');
            el.textContent = '≈ ' + aitFmt(AIT.tin + AIT.tout) + ' token (gönderilen ' + aitFmt(AIT.tin) + ', gelen ' + aitFmt(AIT.tout) + ') · ' + AIT.calls + ' çağrı · son çağrı ≈ ' + aitFmt(AIT.last) + (AIT.e429 ? ' · ⚠ ' + AIT.e429 + ' kez hız sınırı (429)' : '') + ' — ücretsiz kotan günlük/dakikalık dolabilir; sık 429 görürsen biraz bekle.';
        }
        function aitCount(o, r) {
            if (AIT.sid !== pmSess) { AIT.calls = AIT.tin = AIT.tout = AIT.last = AIT.e429 = 0; AIT.sid = pmSess; }
            let tin = 0; try { tin = String((o && o.system) || '').length + (o && o.turns ? o.turns.reduce((a, t) => a + String(t.text || '').length, 0) : 0); } catch (e) {}
            const tout = String((r && r.text) || '').length;
            AIT.calls++; AIT.tin += Math.round(tin / 3.5); AIT.tout += Math.round(tout / 3.5); AIT.last = Math.round((tin + tout) / 3.5); aitRender();
        }
        (function () {
            const aC2 = aiComplete; aiComplete = async function (o) {
                let r; try { r = await aC2.apply(this, arguments); } catch (e) { if (/429/.test(String(e && e.message))) { AIT.e429++; aitRender(); } throw e; }
                try { aitCount(o, r); } catch (e) {} return r;
            };
            const aSt = agentStatus; agentStatus = function (t) { try { if (t && AIT.calls && !/^⏹/.test(String(t))) t = t + ' · ≈ ' + aitFmt(AIT.tin + AIT.tout) + ' token'; } catch (e) {} return aSt.call(this, t); };
        })();

        /* ---------------- KAYDET + DEVRE SİHİRBAZI YERİ (v105) ---------------- */
        async function csSaveNow() {
            try {
                if (typeof scheduleSave === 'function') { try { scheduleSave(); } catch (e) {} }
                const ok = await pmSaveNow();
                toast(ok ? '✓ Kaydedildi. Projelerin 🏠 ana sayfada duruyor. Telefon değiştirirsen ya da tarayıcı verisini silersen kaybolur: ZIP indir ya da GitHub\'a gönder.' : '⚠ Kaydedilemedi; ZIP olarak indirmeyi dene');
            } catch (e) { toast('⚠ Kaydedilemedi: ' + (e && e.message || e)); }
        }
        function csCircuitSync() {
            let hw = false; try { hw = wsKind() === 'hw'; } catch (e) {}
            ['aiqCircuit', 'sdCircuit'].forEach(id => { const b = document.getElementById(id); if (b) b.style.display = hw ? '' : 'none'; });
        }
        (function () {
            const o = renderFiles; renderFiles = function () { const r = o.apply(this, arguments); try { csCircuitSync(); } catch (e) {} return r; };
            const o2 = switchTab; switchTab = function () { const r = o2.apply(this, arguments); try { csCircuitSync(); } catch (e) {} return r; };
        })();
        window.addEventListener('DOMContentLoaded', () => {
            try { csCircuitSync(); } catch (e) {}
            const si = document.getElementById('saveInd'); if (si) { si.style.cursor = 'pointer'; si.addEventListener('click', () => csSaveNow()); }
        });
        window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); csSaveNow(); } });

        /* ---------------- AJAN: ANLADIĞINI ONAYLA + TÜM İŞİ GERİ AL (v105) ---------------- */
        function agentSplit(goal) { const m = /\n\nONAYLANAN ANLAYIŞ[^\n]*\n/.exec(goal); return m ? { g: goal.slice(0, m.index), note: goal.slice(m.index + m[0].length) } : { g: goal, note: '' }; }
        function understandOn() { const c = document.getElementById('aiUnderstand'); return !c || c.checked; }
        try { if (localStorage.getItem('codestudio_understand') === '0') { const e = document.getElementById('aiUnderstand'); if (e) e.checked = false; } } catch (e) {}
        window.addEventListener('DOMContentLoaded', () => { try { if (localStorage.getItem('codestudio_understand') === '0') { const e = document.getElementById('aiUnderstand'); if (e) e.checked = false; } } catch (e) {} });
        // null: vazgeçti; metin: (düzenlenmiş olabilir) onaylanan istek
        async function agentUnderstand(goal) {
            let summary = '';
            try {
                const names = Object.keys(project.files).filter(n => !/^(node_modules|\.git)\//.test(n)).slice(0, 40).join(', ');
                const r = await aiComplete({
                    purpose: 'agent_anla', temperature: 0.2,
                    system: 'Sen bir yazılım yardımcısısın. Kullanıcı kod bilmeyebilir. Kullanıcının isteğini hiç kod yazmadan, sade Türkçeyle 2-4 kısa maddeyle özetle: (1) ne yapmamı istediğini anladım, (2) hangi dosya ya da bölümleri değiştireceğim, (3) neye DOKUNMAYACAĞIM. Yalnızca listedeki dosya adlarını an; olmayan dosya uydurma. Dosyaları sonra kendim okurum, bu yüzden sana "hangi kodu inceleyeyim" diye SORMA. Yalnızca isteğin AMACI gerçekten belirsizse en sonda "Soru:" ile tek kısa soru sor. En fazla 90 kelime. Kod bloğu yazma.',
                    turns: [{ role: 'user', text: 'Projedeki dosyalar: ' + names + '\nŞu an açık dosya: ' + project.active + '\n\nKullanıcının isteği:\n' + goal }]
                });
                summary = String(r.text || '').replace(/```[\s\S]*?```/g, '').trim().slice(0, 900);
            } catch (e) { return goal; } // anlama adımı çalışmazsa işi engelleme
            if (!summary) return goal;
            const ask = /soru\s*:/i.test(summary);
            agentStatus('');
            const res = await modal({ title: '🤖 Ben şöyle anladım', msg: summary + '\n\n' + (ask ? 'Sorumu cevapla (aşağıdaki kutuya ekle), sonra başla.' : 'Yanlışsa aşağıdaki isteği düzelt, doğruysa başla.'), input: true, def: ask ? goal + '\n\nCevabım: ' : goal, buttons: [{ label: 'Vazgeç' }, { label: 'Evet, başla', primary: true }] });
            if (res.index !== 1) return null;
            const g = String(res.value || '').trim() || goal;
            // sohbette kullanıcının yazdığı (düzeltilmiş) istek + onaylanan anlayış görünür; AI ikisini birlikte alır
            return g + '\n\nONAYLANAN ANLAYIŞ (kullanıcı onayladı' + (ask ? '; sorumun cevabı isteğin içinde' : '') + '):\n' + summary;
        }
        async function aiUndoAgent() {
            let c = null; try { c = CSA.cp.last(); } catch (e) {}
            const v = versions.slice().reverse().find(x => /^Ajan öncesi/.test(x.label || ''));
            if (!c && !v) return toast('Geri dönülecek ajan öncesi kaydı yok');
            if (c && (!v || c.t >= v.t)) {
                if (!(await askConfirm('Ajanın işini geri al', 'Proje, "' + c.label + '" anındaki hâline döner (' + new Date(c.t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + ').', 'Geri al'))) return;
                snapshotVersion('Geri almadan önce'); CSA.cp.rollback(c.id);
            } else restoreVersion(v.id);
        }

        /* ---------------- FARKLI KAYDET (v105) ---------------- */
        async function csSaveAs() {
            if (!pmActive) return toast('Önce bir proje aç');
            let list = []; try { list = await pmAll(); } catch (e) {}
            const def = pmUniqueName(String(project.name || 'proje').replace(/-\d+$/, '') + '-2', list);
            const r = await modal({ title: '📑 Farklı kaydet', msg: 'Yeni bir ad ver. Şu anki proje olduğu gibi kalır; değiştirdiklerinle birlikte yeni adla bir kopya oluşur ve çalışmaya o kopyada devam edersin.', input: true, def, buttons: [{ label: 'Vazgeç' }, { label: '💾 Bu cihaza' }, { label: '💾 + 🐙 Yeni GitHub deposu', primary: true }] });
            if (!r || r.index === 0 || r.index === undefined) return;
            const name = String(r.value || '').trim().slice(0, 60);
            if (!name) return toast('Ad boş olamaz');
            const wantGh = r.index === 2;
            try { await pmSaveNow(); } catch (e) {}
            const old = project, files = {}; Object.keys(old.files).forEach(n => { files[n] = fileText(n); });
            const keep = {}; ['brand', 'sign', 'store', 'hub', 'plan', 'data', 'fbk', 'rel', 'i18n', 'theme', 'game'].forEach(k => { if (old[k] !== undefined && old[k] !== null) { try { keep[k] = JSON.parse(JSON.stringify(old[k])); } catch (e) {} } });
            const ok = await pmNew({ name, files, bins: Object.assign({}, old.bins || {}), active: old.active, pristine: false, skipLeave: true });
            if (!ok) return;
            Object.assign(project, keep); project.gh = null;
            await pmSaveNow(); try { pmRenderList(); } catch (e) {}
            toast('✓ "' + project.name + '" olarak kaydedildi (eski proje "' + old.name + '" olarak duruyor)');
            if (!wantGh) return;
            // yeni GitHub deposu
            const token = await loadGhToken();
            if (!token) return toast('Yerel kopya hazır. GitHub için önce Yayın → GitHub bölümünde token\'ını kaydet, sonra tekrar dene.');
            let owner = ((($('ghRepo') && $('ghRepo').value) || '').trim().split('/')[0] || '');
            try { if (!/^[\w.-]+$/.test(owner)) owner = (await ghApi(token, 'GET', '/user')).login; } catch (e) { return toast('GitHub hesabına ulaşılamadı: ' + (e && e.message || e)); }
            const repo = pmSlug(project.name);
            try {
                await ghApi(token, 'GET', '/repos/' + owner + '/' + repo);
                return toast('GitHub\'da "' + owner + '/' + repo + '" zaten var. Üstüne yazmamak için durdum; farklı bir adla tekrar dene.');
            } catch (e) { if (!e || e.status !== 404) return toast('GitHub kontrolü başarısız: ' + (e && e.message || e)); }
            if ($('ghRepo')) $('ghRepo').value = owner + '/' + repo;
            if ($('ghCreate')) $('ghCreate').checked = true;
            toast('GitHub\'da yeni depo oluşturuluyor: ' + owner + '/' + repo);
            await pushToGitHub();
        }
        window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); csSaveAs(); } });
