        /* ---------------- FİKİRDEN UYGULAMAYA: PLANLAMA GÖRÜŞMESİ (v71) ---------------- */
        let planSt = { idea: '', qs: [], plan: null, busy: false }, wizPlanPending = null;
        function planClip(s, n) { return String(s == null ? '' : s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n); }
        function planSanitize(o) {
            if (!o || typeof o !== 'object') return null;
            const arr = (a, n, m) => (Array.isArray(a) ? a : []).map(x => planClip(x, m)).filter(Boolean).slice(0, n);
            const out = { ad: planClip(o.ad, 40), ozet: planClip(o.ozet, 400), ekranlar: [], ozellikler: arr(o.ozellikler, 10, 120), veri: arr(o.veri, 10, 80), disarida: arr(o.disarida, 8, 120), onay: o.onay === true, at: +o.at || 0 };
            (Array.isArray(o.ekranlar) ? o.ekranlar : []).slice(0, 6).forEach(e => { if (e && typeof e === 'object') { const a = planClip(e.ad, 40); if (a) out.ekranlar.push({ ad: a, ne: planClip(e.ne, 160) }); } });
            if (!out.ozet && !out.ekranlar.length && !out.ozellikler.length) return null;
            return out;
        }
        function planPrompt(p) {
            if (!p || !p.onay) return '';
            return 'KULLANICI ONAYLI UYGULAMA PLANI (bunun dışına çıkma; planda olmayan bir özellik eklemeden önce kullanıcıya sor; planın tüm ekranlarını uygula):\n' +
                (p.ad ? 'Ad: ' + p.ad + '\n' : '') + (p.ozet ? 'Özet: ' + p.ozet + '\n' : '') +
                (p.ekranlar.length ? 'Ekranlar:\n' + p.ekranlar.map(e => '- ' + e.ad + (e.ne ? ': ' + e.ne : '')).join('\n') + '\n' : '') +
                (p.ozellikler.length ? 'Özellikler:\n' + p.ozellikler.map(x => '- ' + x).join('\n') + '\n' : '') +
                (p.veri.length ? 'Tutulacak veriler: ' + p.veri.join(', ') + '\n' : '') +
                (p.disarida.length ? 'Bu sürümde YAPILMAYACAKLAR: ' + p.disarida.join('; ') + '\n' : '');
        }
        let planHost = null;
        function planBox() { return (planHost && document.body.contains(planHost)) ? planHost : document.getElementById('planBox'); }
        function planEl(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
        function planBtn(label, id, cls, fn) { const b = planEl('button', 'px-3 py-1.5 rounded-lg text-white ' + cls, label); b.type = 'button'; b.id = id; b.onclick = fn; return b; }
        function planStatus(t) { const s = document.getElementById('planStatus'); if (s) s.textContent = t || ''; }
        function planClose() { const b = planBox(); if (b) { b.classList.add('hidden'); b.textContent = ''; } planSt.busy = false; wizPlanPending = null; planHost = null; planShowSync(); }
        function planShowSync() { const l = document.getElementById('planShowBtn'); if (l) l.classList.toggle('hidden', !(project.plan && project.plan.onay)); }
        function planNeedKey() {
            if (aiHasKeyNow()) return false;
            if (planHost) { toast('Önce ücretsiz AI anahtarını bağla'); pmHideHome(); planHost = null; try { openGuide(2); } catch (e) {} return true; }
            wizStatus('Önce aşağıdan ücretsiz AI anahtarını bağla (3 adım, bir kez).');
            try { document.getElementById('aiHelp').open = true; document.getElementById('aiProvider').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            return true;
        }
        async function planStart(ideaIn, kind) {
            if (typeof ideaIn !== 'string') { ideaIn = ''; kind = 'app'; planHost = null; }
            const idea = ideaIn || document.getElementById('wizIdea').value.trim();
            if (!idea) return toast('Önce ne yapmak istediğini yaz');
            if (planNeedKey() || planSt.busy || aiBusy) return;
            planSt = { idea, qs: [], plan: null, busy: true, kind: kind === 'game' ? 'game' : 'app' }; wizPlanPending = null;
            const box = planBox(); box.classList.remove('hidden'); box.textContent = '';
            box.appendChild(planEl('div', 'text-pink-200', '🧭 AI fikrini inceliyor ve birkaç kısa soru hazırlıyor…'));
            try {
                const r = await aiComplete({ purpose: 'plan_soru', noFallback: false, temperature: 0.4,
                    system: (planSt.kind === 'game' ? 'Sen yeni bir OYUN fikrini netleştiren sabırlı bir oyun tasarım danışmanısın (oyun türü fikirde yazandır; türü değiştirme). Kullanıcı kodlama bilmiyor. Oyunun şeklini değiştiren konuları sor (nasıl kontrol edilir, amaç/kazanma-kaybetme, kaç bölüm, zorluk, görünüm, ses).' : 'Sen yeni bir uygulama fikrini netleştiren sabırlı bir ürün danışmanısın. Kullanıcı kodlama bilmiyor.') + ' Yalnızca JSON ver: {"sorular":[{"id":"q1","soru":"...","secenekler":["...","..."]}]}. En çok 5 soru; kısa ve sade Türkçe; her soru için 2-4 kısa hazır seçenek. Yalnızca uygulamanın şeklini gerçekten değiştiren konuları sor (kim kullanacak, hangi bilgiler tutulacak, giriş/üyelik gerekir mi, internet gerekir mi, nasıl görünsün). Fikirde zaten yazan şeyi sorma.',
                    turns: [{ role: 'user', text: 'Fikir: ' + idea + '\nYayın türü: ' + (typeof platLine === 'function' ? platLine() : '') }] });
                const j = brJson(r && r.text); const qs = j && Array.isArray(j.sorular) ? j.sorular.map((q, i) => ({ id: 'q' + i, soru: planClip(q && q.soru, 140), secenekler: (Array.isArray(q && q.secenekler) ? q.secenekler : []).map(x => planClip(x, 50)).filter(Boolean).slice(0, 4), cevap: '' })).filter(q => q.soru).slice(0, 5) : [];
                if (!qs.length) { aiQ('plan', 'soru_json_bozuk', false, { rid: r && r.rid }); throw new Error('AI soru üretemedi'); }
                aiQ('plan', 'soru_ok', true, { rid: r.rid, n: qs.length });
                planSt.qs = qs; planSt.busy = false; planRenderQs();
            } catch (e) {
                planSt.busy = false; box.textContent = '';
                box.appendChild(planEl('div', 'text-amber-300', 'Sorular hazırlanamadı (' + String(e.message || e).split('\n')[0].slice(0, 120) + '). İstersen doğrudan "Uygulamayı Üret ve Çalıştır"a bas.'));
                box.appendChild(planBtn('Kapat', 'planClose', 'bg-vscode-border', planClose));
            }
        }
        function planRenderQs() {
            const box = planBox(); box.textContent = '';
            box.appendChild(planEl('div', 'text-white font-semibold', '🧭 Birkaç kısa soru'));
            box.appendChild(planEl('div', 'text-gray-300 text-[11px]', 'Cevaplamak istemediğin soruyu boş bırak; AI makul bir varsayım yapar ve planda yazar.'));
            planSt.qs.forEach((q, i) => {
                const fs = planEl('fieldset', 'min-w-0 border border-vscode-border rounded-lg p-2 space-y-1.5'); fs.appendChild(planEl('legend', 'px-1 text-gray-100', (i + 1) + '. ' + q.soru));
                q.secenekler.forEach((o, k) => {
                    const l = planEl('label', 'flex items-center gap-2 text-gray-200'); const r = document.createElement('input'); r.type = 'radio'; r.name = 'planQ' + i; r.id = 'planQ' + i + '_' + k; r.value = o; r.checked = q.cevap === o;
                    r.onchange = () => { q.cevap = o; const t = document.getElementById('planOther' + i); if (t) t.value = ''; }; l.appendChild(r); l.appendChild(planEl('span', '', o)); fs.appendChild(l);
                });
                const t = document.createElement('input'); t.type = 'text'; t.id = 'planOther' + i; t.maxLength = 120; t.placeholder = 'Kendi cevabım'; t.setAttribute('aria-label', 'Kendi cevabım: ' + q.soru); t.className = 'w-full bg-vscode-bg border border-vscode-border rounded px-2 py-1 text-white'; if (q.cevap && q.secenekler.indexOf(q.cevap) < 0) t.value = q.cevap;
                t.oninput = () => { q.cevap = t.value; fs.querySelectorAll('input[type=radio]').forEach(r => { r.checked = false; }); }; fs.appendChild(t); box.appendChild(fs);
            });
            const row = planEl('div', 'flex flex-wrap gap-2');
            row.appendChild(planBtn('📋 Planı oluştur', 'planMake', 'bg-purple-700 hover:bg-purple-600', planMakePlan)); row.appendChild(planBtn('Vazgeç', 'planClose', 'bg-vscode-border', planClose));
            box.appendChild(row); box.appendChild(planEl('div', 'text-pink-200 text-[11px] min-h-[1rem]', '')).id = 'planStatus';
        }
        async function planMakePlan() {
            if (planSt.busy) return; planSt.busy = true; planStatus('AI planı hazırlıyor…');
            const qa = planSt.qs.map(q => ({ soru: q.soru, cevap: planClip(q.cevap, 120) }));
            try {
                const r = await aiComplete({ purpose: 'plan_olustur', temperature: 0.3,
                    system: 'Fikir ve cevaplardan bir ' + (planSt.kind === 'game' ? 'oyun planı çıkar (ekranlar = menü, bölümler, oyun sahnesi gibi oyun ekranları; özellikler = oynanış kuralları; oyun türünü değiştirme). ' : 'uygulama planı çıkar. ') + 'Yalnızca JSON ver: {"ad":"...","ozet":"1-2 cümle","ekranlar":[{"ad":"","ne":""}],"ozellikler":["..."],"veri":["tutulacak bilgiler"],"disarida":["bu sürümde yapılmayacaklar"]}. Kurallar: en çok 5 ekran ve 8 özellik; tek dosyalık küçük bir uygulamaya sığacak kadar gerçekçi ol; cevaplanmayan konularda makul varsayım yap ve özet içinde belirt; giriş/üyelik, sunucu, ödeme gibi şeyleri yalnızca kullanıcı istediyse ekle, aksi halde "disarida" listesine yaz. Sade Türkçe.',
                    turns: [{ role: 'user', text: 'Fikir: ' + planSt.idea + '\nCevaplar:\n' + qa.map(x => '- ' + x.soru + ' → ' + (x.cevap || '(boş: sen karar ver)')).join('\n') }] });
                const p = planSanitize(brJson(r && r.text));
                if (!p || !p.ozet || !p.ekranlar.length) { aiQ('plan', 'plan_json_bozuk', false, { rid: r && r.rid }); throw new Error('Plan anlaşılamadı'); }
                aiQ('plan', 'plan_ok', true, { rid: r.rid }); planSt.plan = p; planSt.busy = false; planRenderPlan(false);
            } catch (e) { planSt.busy = false; planStatus('✗ ' + String(e.message || e).split('\n')[0].slice(0, 140) + ' — tekrar dene.'); }
        }
        function planRenderPlan(view) {
            const p = view ? project.plan : planSt.plan; const box = planBox(); box.classList.remove('hidden'); box.textContent = '';
            if (!p) return;
            box.appendChild(planEl('div', 'text-white font-semibold', '📋 ' + (p.ad || 'Uygulama planı')));
            box.appendChild(planEl('div', 'text-gray-200', p.ozet));
            const sec = (t, items) => { if (!items.length) return; const h = planEl('div', 'text-gray-300 font-medium pt-1', t); box.appendChild(h); const ul = planEl('ul', 'list-disc ml-5 text-gray-200 space-y-0.5'); items.forEach(x => ul.appendChild(planEl('li', '', x))); box.appendChild(ul); };
            sec('Ekranlar', p.ekranlar.map(e => e.ad + (e.ne ? ' — ' + e.ne : '')));
            if (view) sec('Özellikler', p.ozellikler);
            else if (p.ozellikler.length) {
                const fs = planEl('fieldset', 'min-w-0 border border-vscode-border rounded-lg p-2 space-y-1'); fs.appendChild(planEl('legend', 'px-1 text-gray-300', 'Özellikler (istemediğinin işaretini kaldır)'));
                p.ozellikler.forEach((f, k) => { const l = planEl('label', 'flex items-start gap-2 text-gray-200'); const c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.id = 'planFeat' + k; c.value = f; l.appendChild(c); l.appendChild(planEl('span', '', f)); fs.appendChild(l); }); box.appendChild(fs);
            }
            sec('Tutulacak veriler', p.veri); sec('Bu sürümde yapılmayacaklar', p.disarida);
            const row = planEl('div', 'flex flex-wrap gap-2 pt-1');
            if (view) row.appendChild(planBtn('Kapat', 'planClose', 'bg-vscode-border', planClose));
            else { row.appendChild(planBtn('✅ Onayla ve uygulamayı üret', 'planOk', 'bg-emerald-700 hover:bg-emerald-600', planApprove)); row.appendChild(planBtn('↩ Sorulara dön', 'planBack', 'bg-vscode-border', planRenderQs)); row.appendChild(planBtn('Vazgeç', 'planClose', 'bg-vscode-border', planClose)); }
            box.appendChild(row);
        }
        function planShow() { planRenderPlan(true); }
        function planApprove() {
            const p = planSt.plan; if (!p) return;
            const keep = Array.from(planBox().querySelectorAll('input[id^=planFeat]')).filter(c => c.checked).map(c => c.value);
            const dropped = p.ozellikler.filter(x => keep.indexOf(x) < 0);
            p.ozellikler = keep; dropped.forEach(x => { if (p.disarida.length < 8) p.disarida.push(x); });
            p.onay = true; p.at = Date.now(); wizPlanPending = p;
            aiQ('plan', 'onaylandi', true, { ozellik: keep.length, cikarilan: dropped.length });
            const b = planBox(); b.classList.add('hidden'); b.textContent = '';
            if (planHost) { const home = planSt.kind || 'app', idea = planSt.idea; planHost = null; return pmPlanGo(home, idea, p); }
            aiWizard();
        }
        /* Açılış ekranı: tek cümle + "önce birlikte planlayalım" (soru → plan → onay → üretim) */
        async function pmHomePlan() {
            const t = ($('pmIdea').value || '').trim();
            if (!t) return toast('Önce ne yapmak istediğini yaz');
            if (!aiHasKeyNow()) { toast('Önce ücretsiz AI anahtarını bağla'); pmHideHome(); try { openGuide(2); } catch (e) {} return; }
            if (aiBusy || fixBusy || planSt.busy) return toast('AI şu an çalışıyor, birazdan dene');
            planHost = $('pmPlanBox'); planStart(t, pmKind);
            try { $('pmPlanBox').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
        }
        async function pmPlanGo(kind, idea, plan) {
            if (aiBusy || fixBusy) return toast('AI şu an çalışıyor, birazdan dene');
            if (kind === 'game') { $('pmIdea').value = ''; return gmFromIdea(idea + '\n\n' + planPrompt(plan)); }
            const type = simple ? 'html' : (document.getElementById('wizType') ? document.getElementById('wizType').value : 'html');
            const b = pmBlank(idea, type === 'html' ? 'html' : 'jsx');
            if (!(await pmNew({ name: b.name, files: b.files, active: b.active, ph: b.ph }))) return;
            $('pmIdea').value = ''; wizPlanPending = plan;
            if (simple) simpleSend(idea + '\n\n' + planPrompt(plan), true);
            else { openAiDock(); document.getElementById('wizIdea').value = idea; aiWizard(true); }
        }

        /* ---------------- VERİ VE HESAPLAR (v72) ----------------
           Uygulamaya eklenen küçük "veri katmanı" (cs-data.js): aynı kodla hem cihazda (localStorage) hem bulutta (Supabase) çalışır.
           Uygulama kodu yalnız CSData / CSAuth kullanır; yerel ↔ bulut geçişi cs-config.js dosyasını değiştirerek olur. */
        function csDataLib(root) {
            if (root.CSData) return;
            var LS = null;
            try { var kk = '__cs_t'; root.localStorage.setItem(kk, '1'); root.localStorage.removeItem(kk); LS = root.localStorage; } catch (e) { LS = null; }
            var mem = {};
            var store = {
                get: function (k) { try { return LS ? LS.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } },
                set: function (k, v) { try { if (LS) LS.setItem(k, v); else mem[k] = v; } catch (e) { mem[k] = v; } },
                del: function (k) { try { if (LS) LS.removeItem(k); } catch (e) {} delete mem[k]; }
            };
            var cfg = { mode: 'local', url: '', anonKey: '', access: 'private', app: 'app', scoreFn: '' };
            var L = { data: [], auth: [] };
            function emit(t) { L[t].slice().forEach(function (f) { try { f(); } catch (e) {} }); }
            function sub(t, fn) { L[t].push(fn); return function () { L[t] = L[t].filter(function (x) { return x !== fn; }); }; }
            function uid() { return root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
            function jwtRole(k) { try { var p = String(k).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(root.atob(p)).role || ''; } catch (e) { return ''; } }
            function fail(msg, status) { var e = new Error(msg); e.status = status || 0; return e; }
            function readJson(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
            function cloud() { return cfg.mode === 'supabase'; }
            function base() { return String(cfg.url || '').replace(/\/+$/, ''); }
            var session = readJson(store.get('csdata:session'), null);
            function saveSession(s) { session = s; if (s) store.set('csdata:session', JSON.stringify(s)); else store.del('csdata:session'); emit('auth'); }
            function msgFor(st, body) {
                var m = body && (body.message || body.msg || body.error_description || body.error) || '';
                if (st === 401 || st === 403) return 'Bu işlem için giriş yapman gerekiyor ya da iznin yok.' + (m ? ' (' + m + ')' : '');
                if (st === 404 || (body && body.code === 'PGRST205')) return 'Tablo bulunamadı. Supabase\'de SQL\'i çalıştırdın mı?' + (m ? ' (' + m + ')' : '');
                if (st === 429) return 'Çok fazla istek gitti, biraz bekle.';
                if (st >= 500) return 'Sunucu şu an cevap vermiyor, sonra tekrar dene.';
                return m || ('İstek başarısız (' + st + ')');
            }
            function fnMsg(st, body) {
                var m = body && (body.hata || body.message || body.msg || body.error) || '';
                if (st === 404) return 'Sunucu fonksiyonu bulunamadı: Supabase\'de deploy ettin mi, adı doğru mu?';
                if (st === 401 || st === 403) return 'Sunucu fonksiyonu izin vermedi. Fonksiyon ayarlarında "Verify JWT" kapalı mı, anahtar doğru mu?' + (m ? ' (' + m + ')' : '');
                if (st === 429) return 'Çok fazla istek gitti, biraz bekle.';
                if (st >= 500) return m || 'Sunucu fonksiyonu şu an cevap vermiyor, sonra tekrar dene.';
                return m || ('Sunucu fonksiyonu başarısız (' + st + ')');
            }
            async function http(method, path, body, o) {
                o = o || {};
                if (!base() || !cfg.anonKey) throw fail('Bulut bağlantısı ayarlı değil (cs-config.js).');
                if (!o.noAuth && session && session.refresh_token && session.expires_at && session.expires_at - 60 < Date.now() / 1000 && !o.retried) { try { await refresh(); } catch (e) {} }
                var h = { apikey: cfg.anonKey, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (!o.noAuth && session && session.access_token ? session.access_token : cfg.anonKey) };
                if (o.prefer) h.Prefer = o.prefer;
                var r;
                try { r = await root.fetch(base() + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); }
                catch (e) { var er = fail('İnternet bağlantısı yok ya da adres yanlış.', 0); er.network = true; throw er; }
                var txt = ''; try { txt = await r.text(); } catch (e) {}
                var js = txt ? readJson(txt, null) : null;
                if (r.status === 401 && !o.noAuth && !o.retried && session && session.refresh_token) { try { await refresh(); return http(method, path, body, Object.assign({}, o, { retried: true })); } catch (e) {} }
                if (!r.ok) throw fail(o.fn ? fnMsg(r.status, js) : msgFor(r.status, js), r.status);
                return js;
            }
            async function refresh() {
                if (!session || !session.refresh_token) throw fail('Oturum yok');
                var s = await http('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }, { noAuth: true, retried: true });
                saveSession(toSession(s)); return session;
            }
            function toSession(s) { return { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: s.user ? { id: s.user.id, email: s.user.email } : null }; }
            var Auth = {
                user: function () { if (!cloud()) return { id: 'local', email: 'bu-cihaz', local: true }; return session && session.user ? session.user : null; },
                signUp: async function (email, password) {
                    if (!cloud()) return { user: Auth.user() };
                    var s = await http('POST', '/auth/v1/signup', { email: String(email), password: String(password) }, { noAuth: true });
                    if (s && s.access_token) { saveSession(toSession(s)); return { user: Auth.user() }; }
                    return { user: null, needsConfirm: true };
                },
                signIn: async function (email, password) {
                    if (!cloud()) return { user: Auth.user() };
                    var s = await http('POST', '/auth/v1/token?grant_type=password', { email: String(email), password: String(password) }, { noAuth: true });
                    saveSession(toSession(s)); return { user: Auth.user() };
                },
                signOut: async function () {
                    if (!cloud()) return;
                    try { if (session) await http('POST', '/auth/v1/logout', {}); } catch (e) {}
                    saveSession(null);
                },
                onChange: function (fn) { return sub('auth', fn); }
            };
            function colName(n) { n = String(n); if (!/^[a-z_][a-z0-9_]{0,30}$/.test(n)) throw fail('Tablo adı küçük harf, rakam ve _ içermeli (örn: notlar): ' + n); return n; }
            function pub(row) { var d = row && row.data && typeof row.data === 'object' ? row.data : {}; var o = {}; Object.keys(d).forEach(function (k) { o[k] = d[k]; }); o.id = row.id; o.createdAt = row.created_at || row.createdAt || null; return o; }
            function strip(o) { var d = {}; Object.keys(o || {}).forEach(function (k) { if (k !== 'id' && k !== 'createdAt') d[k] = o[k]; }); return d; }
            function Collection(name) {
                name = colName(name);
                var key = 'csdata:' + cfg.app + ':' + name;
                function lrows() { var v = readJson(store.get(key), []); return Array.isArray(v) ? v : []; }
                function lsave(a) { store.set(key, JSON.stringify(a)); emit('data'); }
                async function getOne(id) {
                    if (!cloud()) { var r = lrows().filter(function (x) { return x.id === id; })[0]; return r ? pub(r) : null; }
                    var rows = await http('GET', '/rest/v1/' + name + '?select=id,data,created_at&id=eq.' + encodeURIComponent(id));
                    return rows && rows[0] ? pub(rows[0]) : null;
                }
                return {
                    name: name,
                    list: async function (o) {
                        o = o || {}; var wk = Object.keys(o.where || {}), ok = o.order ? String(o.order) : '', lim = Math.max(0, Math.min(100, o.limit | 0));
                        wk.forEach(function (k) { if (!/^[a-z_][a-z0-9_]{0,30}$/i.test(k)) throw fail('Geçersiz alan adı: ' + k); }); if (ok && !/^[a-z_][a-z0-9_]{0,30}$/i.test(ok)) throw fail('Geçersiz sıralama alanı: ' + ok);
                        if (!cloud()) {
                            var a = lrows().map(pub).filter(function (r) { return wk.every(function (k) { return r[k] === o.where[k]; }); });
                            if (ok) a.sort(function (x, y) { var p = x[ok], q = y[ok]; var c = p < q ? -1 : p > q ? 1 : 0; return o.desc ? -c : c; });
                            return lim ? a.slice(0, lim) : a;
                        }
                        var q = '?select=id,data,created_at' + wk.map(function (k) { return '&data->>' + k + '=eq.' + encodeURIComponent(o.where[k]); }).join('') + '&order=' + (ok ? 'data->' + ok + (o.desc ? '.desc' : '.asc') : 'created_at.asc') + (lim ? '&limit=' + lim : '');
                        var rows = await http('GET', '/rest/v1/' + name + q);
                        return (rows || []).map(pub);
                    },
                    get: getOne,
                    add: async function (obj) {
                        var d = strip(obj);
                        if (!cloud()) { var a = lrows(), row = { id: uid(), data: d, created_at: new Date().toISOString() }; a.push(row); lsave(a); return pub(row); }
                        var rows = await http('POST', '/rest/v1/' + name, { data: d }, { prefer: 'return=representation' });
                        emit('data'); return pub(rows && rows[0] ? rows[0] : { id: '', data: d });
                    },
                    update: async function (id, patch) {
                        var p = strip(patch);
                        if (!cloud()) { var a = lrows(), i = a.findIndex(function (x) { return x.id === id; }); if (i < 0) throw fail('Kayıt bulunamadı'); a[i].data = Object.assign({}, a[i].data, p); lsave(a); return pub(a[i]); }
                        var cur = await getOne(id); if (!cur) throw fail('Kayıt bulunamadı', 404);
                        var merged = Object.assign(strip(cur), p);
                        var rows = await http('PATCH', '/rest/v1/' + name + '?id=eq.' + encodeURIComponent(id), { data: merged, updated_at: new Date().toISOString() }, { prefer: 'return=representation' });
                        emit('data'); return pub(rows && rows[0] ? rows[0] : { id: id, data: merged });
                    },
                    remove: async function (id) {
                        if (!cloud()) { lsave(lrows().filter(function (x) { return x.id !== id; })); return true; }
                        await http('DELETE', '/rest/v1/' + name + '?id=eq.' + encodeURIComponent(id)); emit('data'); return true;
                    },
                    onChange: function (fn) { return sub('data', fn); }
                };
            }
            if (root.addEventListener) root.addEventListener('storage', function (e) { if (e && e.key && String(e.key).indexOf('csdata:') === 0) emit('data'); });
            root.CSAuth = Auth;
            root.CSData = {
                configure: function (c) {
                    c = c || {};
                    if (c.mode === 'supabase') {
                        if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(String(c.url || '')) && !/^https:\/\/[^\s/]+\/?$/i.test(String(c.url || ''))) throw fail('Supabase adresi https://....supabase.co biçiminde olmalı.');
                        var k = String(c.anonKey || '');
                        if (/^sb_secret_/.test(k) || jwtRole(k) === 'service_role') throw fail('Bu anahtar GİZLİ (service_role/secret): uygulamaya KONMAZ. Supabase > Project Settings > API bölümündeki "anon" (publishable) anahtarı kullan.');
                        if (k.length < 20) throw fail('Anon anahtarı eksik görünüyor.');
                    }
                    cfg = Object.assign(cfg, { mode: c.mode === 'supabase' ? 'supabase' : 'local', url: c.url || '', anonKey: c.anonKey || '', access: c.access === 'public' ? 'public' : c.access === 'board' ? 'board' : 'private', app: String(c.app || cfg.app).replace(/[^\w.-]/g, '').slice(0, 40) || 'app', scoreFn: String(c.scoreFn || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40) });
                    if (!cloud()) { session = null; }
                    emit('auth'); emit('data'); return root.CSData.status();
                },
                collection: Collection,
                status: function () { return { mode: cfg.mode, access: cfg.access, user: Auth.user(), scoreFn: cfg.scoreFn || '' }; },
                fn: async function (name, body) {
                    if (!cloud()) throw fail('Sunucu fonksiyonları yalnız bulut modunda çalışır.');
                    name = String(name || '');
                    if (!/^[a-z][a-z0-9_-]{0,39}$/i.test(name)) throw fail('Geçersiz fonksiyon adı.');
                    return http('POST', '/functions/v1/' + name, body == null ? {} : body, { fn: true });
                },
                version: 3
            };
        }
        const DV_BANNER = '// CodeStudio veri katmanı (cs-data.js). Kullanım: const notlar = CSData.collection("notlar"); await notlar.list() / add({...}) / update(id,{...}) / remove(id) / onChange(fn)\n// Hesap: CSAuth.user() / signUp(email,şifre) / signIn(email,şifre) / signOut() / onChange(fn). Ayarlar cs-config.js dosyasındadır; bu dosyayı elle değiştirme.\n';
        function dvLibSource() { return DV_BANNER + '(' + csDataLib.toString() + ')(typeof window !== "undefined" ? window : globalThis);\n'; }
        function dvCols(txt) {
            const seen = new Set(), out = [];
            String(txt || '').split(/[,\s]+/).forEach(x => { const c = x.toLowerCase().replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9_]/g, '_').replace(/^(\d)/, '_$1').slice(0, 30); if (c && !seen.has(c)) { seen.add(c); out.push(c); } });
            return out.slice(0, 10);
        }
        function dvSql(cols, access) {
            const pubA = access === 'public', boardA = access === 'board';
            let s = '-- CodeStudio veri tabloları. Supabase > SQL Editor içine yapıştırıp "Run" de.\n' + (pubA ? '-- UYARI: Bu tablolara İNTERNETTEKİ HERKES okuyup yazabilir. Gizli bilgi koyma.\n' : boardA ? '-- Skor tablosu: herkes okuyabilir ve yeni kayıt ekleyebilir; kimse mevcut kaydı değiştiremez ya da silemez.\n' : '-- Her kullanıcı yalnızca kendi kayıtlarını görür ve değiştirir.\n') + '\n';
            cols.forEach(c => {
                s += 'create table if not exists public.' + c + ' (\n  id uuid primary key default gen_random_uuid(),\n  user_id uuid default auth.uid(),\n  data jsonb not null default \'{}\'::jsonb,\n  created_at timestamptz not null default now(),\n  updated_at timestamptz not null default now()\n);\nalter table public.' + c + ' enable row level security;\n';
                if (boardA) {
                    [['select', 'for select to anon, authenticated using (true)'], ['insert', 'for insert to anon, authenticated with check (true)']].forEach(p => { s += 'create policy "' + c + '_' + p[0] + '" on public.' + c + ' ' + p[1] + ';\n'; });
                } else if (pubA) {
                    [['select', 'for select to anon, authenticated using (true)'], ['insert', 'for insert to anon, authenticated with check (true)'], ['update', 'for update to anon, authenticated using (true) with check (true)'], ['delete', 'for delete to anon, authenticated using (true)']].forEach(p => { s += 'create policy "' + c + '_' + p[0] + '" on public.' + c + ' ' + p[1] + ';\n'; });
                } else {
                    [['select', 'for select to authenticated using (auth.uid() = user_id)'], ['insert', 'for insert to authenticated with check (auth.uid() = user_id)'], ['update', 'for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)'], ['delete', 'for delete to authenticated using (auth.uid() = user_id)']].forEach(p => { s += 'create policy "' + c + '_' + p[0] + '" on public.' + c + ' ' + p[1] + ';\n'; });
                }
                s += '\n';
            });
            return s;
        }
        function dvConfigSource(d) {
            const o = { mode: d.mode, access: d.access, app: dvAppId() };
            if (d.mode === 'supabase') { o.url = d.url; o.anonKey = d.anonKey; if (d.scoreFn) o.scoreFn = d.scoreFn; }
            return '// cs-config.js: veri katmanı ayarları. "anon" anahtarı herkese açıktır (güvenlik tablo kurallarındadır); GİZLİ (service_role) anahtar buraya KONMAZ.\nCSData.configure(' + JSON.stringify(o, null, 2) + ');\n';
        }
        function dvAppId() { return String(project.name || 'app').toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 40) || 'app'; }
        function dvTagsInto(html) {
            if (/cs-data\.js/.test(html)) return html;
            const tags = '<script src="cs-data.js"><\/script>\n<script src="cs-config.js"><\/script>\n';
            if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, tags + '</head>');
            if (/<body[^>]*>/i.test(html)) return html.replace(/<body[^>]*>/i, m => m + '\n' + tags);
            return tags + html;
        }
        function ensureDataImports() {
            if (!has(project.files, 'cs-data.js')) return false;
            let ch = false;
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/cs-data\.js/.test(h) && !/src=["'][^"']*main\.(jsx|tsx)/.test(h)) { putFile('index.html', dvTagsInto(h)); ch = true; } }
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName && !/cs-data/.test(fileText(mainName))) {
                ['cs-data.js', 'cs-config.js'].forEach(n => { if (has(project.files, n) && !has(project.files, 'src/' + n)) putFile('src/' + n, fileText(n)); });
                putFile(mainName, "import './cs-data.js';\nimport './cs-config.js';\n" + fileText(mainName)); ch = true;
            }
            return ch;
        }
        function dvUsageDoc() {
            const d = project.data; if (!d || !has(project.files, 'cs-data.js')) return '';
            return 'VERİ KATMANI (bu projede hazır; localStorage ve fetch/Supabase\'i DOĞRUDAN kullanma, yalnız bunu kullan):\n' +
                '- Tablolar: ' + (d.cols || []).join(', ') + ' · Depolama: ' + (d.mode === 'supabase' ? 'bulut (Supabase)' : 'bu cihaz') + ' · Erişim: ' + (d.access === 'public' ? 'herkese açık' : d.access === 'board' ? 'skor tablosu (herkes okur/ekler, silinmez)' : 'her kullanıcı kendi kaydını görür') + '\n' +
                '- Kayıtlar: const t = CSData.collection("' + ((d.cols || ['kayitlar'])[0]) + '"); await t.list() → [{id, createdAt, ...alanlar}] (süzme/sıralama: t.list({where:{oyun:"x"}, order:"skor", desc:true, limit:10})); await t.add({alan: değer}); await t.update(id, {alan: yeni}); await t.remove(id); const stop = t.onChange(fn) (veri değişince fn çağrılır).\n' +
                '- Tüm çağrılar async ve hata fırlatabilir: try/catch ile kullanıcıya Türkçe, anlaşılır mesaj göster; yükleniyor durumu göster.\n' +
                (d.access !== 'private' ? '' : '- Hesap: CSAuth.user() (giriş yoksa null), await CSAuth.signUp(email, şifre) (needsConfirm:true ise e-postayı onaylamasını söyle), await CSAuth.signIn(email, şifre), await CSAuth.signOut(), CSAuth.onChange(fn). Bulut modunda giriş yapılmadan veri çağrıları hata verir: önce giriş ekranı göster.\n') +
                (d.mode === 'supabase' && d.fns && d.fns.length ? '- Sunucu fonksiyonları (supabase/functions/ altında, Supabase\'de çalışır): ' + d.fns.map(f => f.name).join(', ') + '. Uygulamadan: const cevap = await CSData.fn("ad", {veri}) (hata fırlatabilir; try/catch). Gizli anahtarı (API anahtarı, service_role) ASLA uygulama koduna, cs-config.js\'e ya da bir değişkene yazma: gizli değerler yalnız fonksiyonda Deno.env.get("AD") ile okunur. Fonksiyon dosyalarını (index.ts) yalnız kullanıcı isterse düzenle.\n' : '') +
                '- cs-data.js ve cs-config.js dosyalarını DEĞİŞTİRME. Kullanıcı verisini konsola yazma.\n' +
                (has(project.files, 'index.html') && !has(project.files, 'src/main.jsx') ? '- HTML projesinde <script src="cs-data.js"> ve <script src="cs-config.js"> index.html içinde zaten var.\n' : '') + '\n';
        }
        /* --- panel --- */
        function dvSt() { return project.data && typeof project.data === 'object' ? project.data : null; }
        function dvLibOld() { return has(project.files, 'cs-data.js') && !/version: 3/.test(String(fileText('cs-data.js'))); }
        function dvOpen() {
            try { if (dvLibOld()) putFile('cs-data.js', dvLibSource()); } catch (e) {}
            glShow('dvPanel', true);
            const d = dvSt() || {}, mode = d.mode === 'supabase' ? 'supabase' : 'local';
            document.getElementById('dvModeLocal').checked = mode === 'local'; document.getElementById('dvModeCloud').checked = mode === 'supabase';
            document.getElementById('dvAccPriv').checked = d.access !== 'public' && d.access !== 'board'; document.getElementById('dvAccPub').checked = d.access === 'public'; document.getElementById('dvAccBoard').checked = d.access === 'board';
            const guess = (d.cols && d.cols.join(', ')) || (project.plan && project.plan.veri && project.plan.veri.length ? dvCols(project.plan.veri.join(' ')).slice(0, 3).join(', ') : '') || 'kayitlar';
            document.getElementById('dvCols').value = guess;
            document.getElementById('dvUrl').value = d.url || ''; document.getElementById('dvKey').value = d.anonKey || '';
            dvRender();
        }
        function dvClose() { glShow('dvPanel', false); }
        function dvMode() { return document.getElementById('dvModeCloud').checked ? 'supabase' : 'local'; }
        function dvAccess() { return document.getElementById('dvAccPub').checked ? 'public' : document.getElementById('dvAccBoard').checked ? 'board' : 'private'; }
        function dvKeyProblem(k) {
            k = String(k || '').trim(); if (!k) return 'Anon anahtarını yapıştır.';
            if (/^sb_secret_/.test(k)) return 'Bu GİZLİ (secret) bir anahtar. Uygulamaya KONMAZ; "publishable/anon" anahtarını kullan.';
            try { const p = JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); if (p.role === 'service_role') return 'Bu "service_role" anahtarı GİZLİDİR; uygulamaya KONMAZ. "anon" anahtarını kullan.'; } catch (e) {}
            if (k.length < 20) return 'Anahtar eksik görünüyor.';
            return '';
        }
        function dvUrlProblem(u) { u = String(u || '').trim(); return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(u) ? '' : 'Adres https://PROJEKODU.supabase.co biçiminde olmalı.'; }
        function dvRender() {
            const cloudOn = dvMode() === 'supabase', cols = dvCols(document.getElementById('dvCols').value);
            document.getElementById('dvCloudBox').classList.toggle('hidden', !cloudOn);
            document.getElementById('dvPubWarn').classList.toggle('hidden', !(cloudOn && dvAccess() === 'public'));
            document.getElementById('dvSql').textContent = cloudOn ? dvSql(cols, dvAccess()) : '';
            document.getElementById('dvSqlRow').classList.toggle('hidden', !cloudOn);
            const d = dvSt(); document.getElementById('dvRemove').classList.toggle('hidden', !d);
            try { dvFnRender(); } catch (e) {} document.getElementById('dvState').textContent = d ? 'Projede ekli: ' + (d.mode === 'supabase' ? 'bulut (Supabase)' : 'bu cihaz') + ' · tablolar: ' + (d.cols || []).join(', ') : 'Henüz eklenmedi.';
        }
        function dvMsg(t, bad) { const m = document.getElementById('dvMsg'); m.textContent = t || ''; m.className = 'min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); }
        async function dvCopySql() { dvMsg((await copyText(document.getElementById('dvSql').textContent)) ? 'SQL kopyalandı. Supabase > SQL Editor\'e yapıştırıp Run de.' : 'Kopyalanamadı', false); }
        async function dvTest() {
            const u = document.getElementById('dvUrl').value.trim(), k = document.getElementById('dvKey').value.trim();
            const pu = dvUrlProblem(u), pk = dvKeyProblem(k); if (pu || pk) return dvMsg(pu || pk, true);
            dvMsg('Bağlantı deneniyor…', false);
            try {
                const r = await fetch(u.replace(/\/+$/, '') + '/rest/v1/', { headers: { apikey: k, Authorization: 'Bearer ' + k } });
                if (r.ok) dvMsg('✓ Bağlantı çalışıyor (adres ve anahtar kabul edildi). Tabloların varlığını SQL\'i çalıştırınca uygulamada görürsün.', false);
                else if (r.status === 401 || r.status === 403) dvMsg('✗ Anahtar kabul edilmedi (' + r.status + '). Doğru projenin anon anahtarını kopyaladığından emin ol.', true);
                else dvMsg('✗ Beklenmeyen cevap (' + r.status + '). Adresi kontrol et.', true);
            } catch (e) { dvMsg('✗ Bağlanılamadı: internet ya da adres sorunu olabilir.', true); }
        }
        function dvApply() {
            const mode = dvMode(), access = dvAccess(), cols = dvCols(document.getElementById('dvCols').value);
            if (!cols.length) return dvMsg('En az bir tablo adı yaz (örn: notlar).', true);
            const d = { mode, access, cols };
            if (mode === 'supabase') {
                const u0 = dvSt(); if (u0 && u0.fns) d.fns = u0.fns; if (u0 && u0.scoreFn) d.scoreFn = u0.scoreFn;
                const u = document.getElementById('dvUrl').value.trim(), k = document.getElementById('dvKey').value.trim();
                const pu = dvUrlProblem(u), pk = dvKeyProblem(k); if (pu || pk) return dvMsg(pu || pk, true);
                d.url = u.replace(/\/+$/, ''); d.anonKey = k;
            }
            putFile('cs-data.js', dvLibSource()); putFile('cs-config.js', dvConfigSource(d));
            if (mode === 'supabase') putFile('veri/supabase.sql', dvSql(cols, access)); else if (has(project.files, 'veri/supabase.sql')) delete project.files['veri/supabase.sql'];
            const dd = { mode, access, cols }; if (mode === 'supabase') { dd.url = d.url; dd.anonKey = d.anonKey; if (d.fns) dd.fns = d.fns; if (d.scoreFn) dd.scoreFn = d.scoreFn; }
            project.data = dd;
            ensureDataImports();
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            aiQ('veri', 'eklendi_' + mode, true, { access, tablo: cols.length });
            dvRender(); dvMsg('✓ Projeye eklendi. AI artık veriyi bu katmanla kullanır. "AI ile uygulamaya bağla" ile mevcut uygulamayı da buna geçirebilirsin.', false);
        }
        function dvRemove() {
            ['cs-data.js', 'cs-config.js', 'veri/supabase.sql', 'src/cs-data.js', 'src/cs-config.js'].forEach(n => { if (has(project.files, n)) delete project.files[n]; });
            if (has(project.files, 'index.html')) putFile('index.html', String(fileText('index.html')).replace(/<script src="cs-(?:data|config)\.js"><\/script>\n?/g, ''));
            ['src/main.jsx', 'src/main.tsx'].forEach(n => { if (has(project.files, n)) putFile(n, String(fileText(n)).replace(/import '\.\/cs-(?:data|config)\.js';\n/g, '')); });
            project.data = null; renderFiles(); scheduleSave(); dvRender(); dvMsg('Kaldırıldı. (Uygulama kodundaki CSData çağrıları kalır; AI ile temizletebilirsin.)', false);
        }
        function dvAskAi() {
            if (!dvSt()) return dvMsg('Önce "Projeye ekle" de.', true);
            dvClose(); switchTab('ai');
            aiSend('Bu uygulamada veri saklayan yerleri (localStorage, değişkenler, sahte listeler) projedeki VERİ KATMANI (CSData' + (dvSt().access === 'public' ? '' : ' ve gerekiyorsa CSAuth giriş/üyelik ekranı') + ') ile değiştir. Mevcut görünümü ve özellikleri bozma; yükleniyor ve hata durumlarını göster.');
        }
        function dvSanitize(o) {
            if (!o || typeof o !== 'object') return null;
            const cols = Array.isArray(o.cols) ? dvCols(o.cols.join(' ')) : [];
            if (!cols.length) return null;
            const out = { mode: o.mode === 'supabase' ? 'supabase' : 'local', access: o.access === 'public' ? 'public' : o.access === 'board' ? 'board' : 'private', cols };
            if (out.mode === 'supabase') { if (dvUrlProblem(o.url) || dvKeyProblem(o.anonKey)) return null; out.url = String(o.url).trim().replace(/\/+$/, ''); out.anonKey = String(o.anonKey).trim();
                if (Array.isArray(o.fns)) out.fns = o.fns.filter(f => f && efValidName(f.name) && EF_TPL[f.tpl]).slice(0, 20).map(f => ({ name: f.name, tpl: f.tpl }));
                if (typeof o.scoreFn === 'string' && /^[a-z0-9_-]{1,40}$/i.test(o.scoreFn)) out.scoreFn = o.scoreFn; }
            return out;
        }
