        /* ---------------- YAYIN SİHİRBAZI (v68): hedef seç → adım adım → hata yorumu + bildirim + otomatik çözüm ---------------- */
        const WZ_TARGETS = {
            web: { ico: '🌐', name: 'Web sitesi', short: 'Herkese açık adres + QR', btn: 'ghWebBtn', steps: [0, 2, 3], time: '1-3 dakika', cost: 'Ücretsiz (GitHub Pages; ücretsiz hesapta depo herkese açık olur)', need: 'GitHub hesabı', result: 'Siteni herkesin açabileceği bir internet adresine (https) yayınlar. Telefonda "ana ekrana ekle" ile uygulama gibi kurulur.' },
            apk: { ico: '📱', name: 'Android uygulaması (APK)', short: 'Kendi telefonuna kur', btn: 'ghOneClick', steps: [0, 1, 2, 3], time: '5-10 dakika', cost: 'Ücretsiz', need: 'GitHub hesabı', result: 'Telefonuna kurabileceğin bir .apk dosyası ve QR kodu üretir. Kendi cihazlarında denemek içindir; Google Play için "Google Play" seçeneğini kullan.' },
            play: { ico: '🏪', name: 'Google Play için (imzalı AAB)', short: 'Mağazaya yüklenecek dosya + mağaza kiti', btn: 'wzPlayBtn', steps: [0, 1, 2, 3], time: '10-20 dakika', cost: 'Derleme ücretsiz; Play Console hesabı tek seferlik ücretlidir (ücreti Google belirler)', need: 'GitHub hesabı, Play Console hesabı, imza anahtarı yedeği', result: 'İmzalı .aab (Play\'e yüklenir) ve .apk üretir; mağaza metinleri ve görselleri için ayrı bir kit hazırlar. Play Console formlarını sen doldurursun.' },
            desktop: { ico: '🖥️', name: 'Masaüstü programı', short: 'Windows · Mac · Linux', btn: 'ghDesktopBtn', steps: [0, 1, 2, 3], time: '5-10 dakika', cost: 'Ücretsiz', need: 'GitHub hesabı', result: 'Windows, Mac ve Linux için program dosyaları üretir; indirme bağlantılarını verir.' },
            server: { ico: '🧩', name: 'Sunucu + web (arka yüz var)', short: 'Render + GitHub Pages', btn: 'wzServerBtn', steps: [0, 2, 3], time: '5-15 dakika + Render\'da tek seferlik bağlama', cost: 'Ücretsiz katmanlar (Render ücretsiz sunucu bir süre istek gelmezse uyur; ilk açılış ~1 dakika sürer)', need: 'GitHub hesabı, Render hesabı', result: 'Projeyi ön yüz ve arka yüz olarak ayırır, gerekli dosyaları üretir; ön yüzü GitHub Pages\'e, arka yüzü Render\'a yayınlar.' }
        };
        WZ_TARGETS.repo = { ico: '📤', name: 'Sadece GitHub (depo oluştur + gönder)', short: 'Derleme yok; kodun GitHub\'da durur', btn: 'wzRepoBtn', steps: [0, 2, 3], time: '1 dakika', cost: 'Ücretsiz', need: 'GitHub hesabı', result: 'Depoyu yoksa oluşturur ve proje dosyalarını gönderir. APK/masaüstü derlemesi başlatmaz, siteyi yayınlamaz. İstersen aynı ekrandan GitHub Pages\'e de yayınlayabilirsin.' };
        const WZ_LABELS = { 0: 'Ne yayınlayacaksın?', 1: 'Uygulama bilgisi', 2: 'GitHub ve depo', 3: 'Yayınla' };
        const WZ_KIND = { web: 'Web yayını', apk: 'APK derlemesi', release: 'İmzalı APK + AAB', store: 'Mağaza görselleri', desktop: 'Masaüstü programı', backend: 'Sunucu yayını', frontend: 'Ön yüz derlemesi' };
        let wzTarget = '', wzAiBusy = false;
        try { const t = localStorage.getItem('codestudio_wz_t'); if (t && WZ_TARGETS[t]) wzTarget = t; } catch (e) {}
        function wzSteps() { return wzTarget ? WZ_TARGETS[wzTarget].steps : [0]; }
        function wzSuggest() {
            const f = project.files, names = Object.keys(f);
            if (has(f, 'render.yaml') || names.some(n => /(^|\/)(server|backend)(\.(js|py)|\/)/.test(n))) return { k: 'server', why: 'Projende sunucu (arka yüz) kodu var.' };
            if (appUsesNativeHw()) return { k: 'apk', why: 'Bluetooth/USB kullanımı telefon uygulaması gerektirir.' };
            if (platform === 'desktop') return { k: 'desktop', why: 'Yeni uygulama başlatırken masaüstü programı seçmiştin.' };
            if (platform === 'apk') return { k: 'apk', why: 'Yeni uygulama başlatırken telefon uygulaması seçmiştin.' };
            return { k: 'web', why: 'En hızlı ve en kolay yol; kurulum gerektirmez.' };
        }
        function wzSetTarget(t, silent) {
            if (!WZ_TARGETS[t]) return;
            wzTarget = t; try { localStorage.setItem('codestudio_wz_t', t); } catch (e) {}
            if (!silent) { // sihirbazda bilinçli seçim: hata olursa AI düzeltsin (daha önce hiç karar verilmediyse)
                try { if (localStorage.getItem('codestudio_autobuild') === null) { const g = $('aiAutoBuild'); if (g) { g.checked = true; autoBuildChanged(); } } } catch (e) {}
            }
            wzRenderTargets(); wzPills(); wzApplyTarget();
        }
        function wzApplyTarget() {
            const t = wzTarget && WZ_TARGETS[wzTarget];
            ['ghOneClick', 'ghWebBtn', 'ghDesktopBtn'].forEach(id => { const b = $(id); if (b) b.classList.toggle('wz-off', !!t && t.btn !== id); });
            ['wzPlayBtn', 'wzServerBtn', 'wzRepoBtn', 'wzRepoPagesBtn'].forEach(id => { const b = $(id); if (b) b.classList.toggle('wz-off', !t || t.btn !== id); });
            { const ap = $('apOpenBtn'); if (ap) ap.classList.toggle('wz-off', wzTarget === 'repo'); const rp = $('wzRepoPagesBtn'); if (rp) rp.classList.toggle('wz-off', wzTarget !== 'repo'); }
            const sec = $('wzStoreRow'); if (sec) sec.classList.toggle('wz-off', wzTarget !== 'play');
        }
        function wzRenderTargets() {
            const box = $('wzTargets'); if (!box) return; box.textContent = '';
            const sg = wzSuggest();
            Object.keys(WZ_TARGETS).forEach(k => {
                const t = WZ_TARGETS[k], on = k === wzTarget;
                const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on ? 'true' : 'false');
                b.className = 'w-full text-left rounded-xl border p-3 flex items-start gap-3 ' + (on ? 'border-sky-400 bg-sky-900/30' : 'border-vscode-border bg-vscode-bg hover:bg-vscode-hover');
                const ic = document.createElement('span'); ic.className = 'text-2xl'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = t.ico;
                const tx = document.createElement('span'); tx.className = 'min-w-0';
                const a = document.createElement('span'); a.className = 'block text-white font-semibold'; a.textContent = t.name + (k === sg.k ? '  · Önerilen' : ''); tx.appendChild(a);
                const c = document.createElement('span'); c.className = 'block text-gray-400 text-[11px]'; c.textContent = t.short + (k === sg.k ? ' — ' + sg.why : ''); tx.appendChild(c);
                b.appendChild(ic); b.appendChild(tx); b.onclick = () => wzSetTarget(k); box.appendChild(b);
            });
            const info = $('wzTargetInfo'); info.textContent = '';
            if (wzTarget) {
                const t = WZ_TARGETS[wzTarget];
                [['Ne olacak?', t.result], ['Süre', t.time], ['Maliyet', t.cost], ['Gerekenler', t.need]].forEach(r => { const d = document.createElement('div'); const bb = document.createElement('b'); bb.className = 'text-gray-100'; bb.textContent = r[0] + ': '; d.appendChild(bb); d.appendChild(document.createTextNode(r[1])); info.appendChild(d); });
                info.classList.remove('hidden');
            } else info.classList.add('hidden');
        }
        function wzPills() {
            const box = $('bwPills'); if (!box) return; box.textContent = '';
            const st = wzSteps(), cur = st.indexOf(buildStep);
            st.forEach((n, i) => {
                const p = document.createElement('button'); p.type = 'button'; p.id = 'bwPill' + n;
                p.className = 'flex-1 py-2 rounded-lg text-center font-medium ' + (n === buildStep ? 'bg-sky-600 text-white' : i < cur ? 'bg-emerald-600/30 text-emerald-300' : 'bg-vscode-border text-gray-300');
                p.textContent = (i + 1) + ' · ' + (n === 0 ? 'Hedef' : n === 1 ? 'Uygulama' : n === 2 ? 'GitHub' : 'Yayınla');
                if (n === buildStep) p.setAttribute('aria-current', 'step');
                p.onclick = () => wzGo(n); box.appendChild(p);
            });
            const lead = $('wzLead'); if (lead) lead.textContent = buildStep === 0 ? 'Önce ne yayınlayacağını seç; sonra adım adım ilerleriz.' : (WZ_TARGETS[wzTarget] ? WZ_TARGETS[wzTarget].ico + ' ' + WZ_TARGETS[wzTarget].name + ' · ' + WZ_LABELS[buildStep] : '');
        }
        function setBuildStep(n) {
            buildStep = n;
            document.querySelectorAll('#tabContent-apkBuilder [data-wiz]').forEach(el => el.classList.toggle('hidden', el.dataset.wiz !== String(n)));
            wzPills();
            const st = wzSteps(), i = st.indexOf(n);
            document.getElementById('bwPrev').classList.toggle('invisible', i <= 0);
            document.getElementById('bwNext').classList.toggle('invisible', n === 3 || (i === st.length - 1));
            if (n === 0) wzRenderTargets();
            if (n === 2) wzRepoInit();
            if (n === 3) { renderBuildChecklist(); wzPubInfo(); }
            const tab = document.getElementById('tabContent-apkBuilder'); if (tab) tab.scrollTop = 0;
        }
        async function wzCanLeave(n) {
            if (n === 0) { if (!wzTarget) { toast('Önce ne yayınlayacağını seç'); return false; } return true; }
            if (n === 1) {
                const i = getApkInputs(); if (!i) return false;
                if (wzTarget === 'play' && /^com\.(example|codestudio|reactmobile)/i.test(i.appId)) { toast('Google Play için kendine ait bir Uygulama ID yaz (örn: com.adin.uygulama); "' + i.appId + '" mağazada kullanılamaz'); return false; }
                return true;
            }
            if (n === 2) return wzGuardRepo();
            return true;
        }
        async function wzMove(d) {
            const st = wzSteps(), i = st.indexOf(buildStep), j = i + d;
            if (j < 0) return;
            if (d > 0 && !(await wzCanLeave(buildStep))) return;
            if (j >= st.length) return;
            setBuildStep(st[j]);
        }
        async function wzGo(n) {
            const st = wzSteps(); if (st.indexOf(n) < 0) return;
            while (st.indexOf(buildStep) < st.indexOf(n)) { if (!(await wzCanLeave(buildStep))) return; setBuildStep(st[st.indexOf(buildStep) + 1]); }
            if (st.indexOf(buildStep) > st.indexOf(n)) setBuildStep(n);
        }
        function wzPubInfo() {
            const box = $('wzPubInfo'); if (!box) return; box.textContent = '';
            const t = WZ_TARGETS[wzTarget]; if (!t) { box.classList.add('hidden'); return; }
            box.classList.remove('hidden');
            const h = document.createElement('div'); h.className = 'font-semibold text-white'; h.textContent = t.ico + ' ' + t.name; box.appendChild(h);
            [['Ne olacak?', t.result], ['Süre', t.time], ['Maliyet', t.cost]].forEach(r => { const d = document.createElement('div'); const bb = document.createElement('b'); bb.className = 'text-gray-100'; bb.textContent = r[0] + ': '; d.appendChild(bb); d.appendChild(document.createTextNode(r[1])); box.appendChild(d); });
            const n = $('wzNotif'); if (n) n.checked = wzNotifOn();
            const a = $('wzAutoFix'); if (a) a.checked = autoBuildOn();
        }
        function wzInit() {
            wzApplyTarget();
            const st = wzSteps(); setBuildStep(wzTarget ? st[1] : 0);
        }
        /* --- depo seçimi: yeni depo aç / mevcut depoyu kullan --- */
        function wzSlug(s) { return String(s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'uygulamam'; }
        function wzMsg(id, kind, t) { const e = $(id); if (!e) return; e.textContent = t; e.className = 'text-[11px] ' + (kind === 'err' ? 'text-red-300' : kind === 'ok' ? 'text-emerald-300' : 'text-sky-300'); }
        function wzAcceptKey() { return 'codestudio_ghok:' + (project.id || ''); }
        function wzAccepted(repo) { try { return (JSON.parse(localStorage.getItem(wzAcceptKey()) || '[]') || []).includes(String(repo).toLowerCase()); } catch (e) { return false; } }
        function wzAccept(repo) { try { const a = JSON.parse(localStorage.getItem(wzAcceptKey()) || '[]') || []; const r = String(repo).toLowerCase(); if (!a.includes(r)) a.push(r); localStorage.setItem(wzAcceptKey(), JSON.stringify(a.slice(-20))); } catch (e) {} }
        function ghModeChanged() { const n = $('ghModeNew').checked; $('ghNewBox').classList.toggle('hidden', !n); $('ghOldBox').classList.toggle('hidden', n); if (!n && !$('ghOldList').options.length) ghOldReload(); }
        function wzRepoInit() {
            const nm = $('ghNewName'); if (nm && !nm.value) nm.value = wzSlug(legalName());
            ghNewHint();
            const v = $('ghNewVis'); if (v && !v.dataset.set) { v.value = wzTarget === 'web' || wzTarget === 'server' ? 'public' : 'private'; v.dataset.set = '1'; }
            const cur = ($('ghRepo').value || '').trim(); const linked = !!(project.gh && project.gh.repo);
            if (cur && linked && !$('ghModeOld').dataset.touched) { $('ghModeOld').checked = true; ghModeChanged(); }
        }
        async function ghNewRepoUi() {
            const token = await loadGhToken(); if (!token) return wzMsg('ghNewMsg', 'err', 'Önce yukarıdan GitHub\'a bağlan.');
            const name = $('ghNewName').value.trim();
            if (!/^[A-Za-z0-9._-]{1,90}$/.test(name) || /^\.+$/.test(name) || /\.git$/i.test(name)) return wzMsg('ghNewMsg', 'err', 'Depo adı yalnızca harf, rakam, tire, nokta ve alt çizgi içerebilir (boşluk ve Türkçe harf yok).');
            const btn = $('ghNewBtn'); btn.disabled = true; wzMsg('ghNewMsg', 'info', 'Depo oluşturuluyor...');
            try {
                const me = await ghApi(token, 'GET', '/user'), pub = $('ghNewVis').value === 'public';
                let final = '', n = 1;
                for (let i = 0; i < 10; i++) {
                    const cand = i === 0 ? name : name + '-' + (++n);
                    try { await ghApi(token, 'POST', '/user/repos', { name: cand, private: !pub, auto_init: true, description: 'CodeStudio ile oluşturuldu' }); final = cand; break; }
                    catch (e) { if (e.status === 422 && /already exists|name/i.test(e.message)) continue; throw e; }
                }
                if (!final) throw new Error('Uygun bir depo adı bulunamadı; başka bir ad dene.');
                $('ghRepo').value = me.login + '/' + final; $('ghPublic').checked = pub; $('ghCreate').checked = true;
                wzAccept(me.login + '/' + final); saveGhSettings();
                wzMsg('ghNewMsg', 'ok', '✓ Yeni depo oluşturuldu: ' + me.login + '/' + final + (final !== name ? ' ("' + name + '" adı doluydu, bu adı verdim)' : '') + (pub ? ' · herkese açık' : ' · gizli'));
            } catch (e) {
                if (e.status === 403 || e.status === 404) { wzMsg('ghNewMsg', 'err', 'Bu token yeni depo açamıyor (' + e.status + '). Aşağıdaki iki adımla depoyu GitHub\'da kendin aç; ya da "GitHub ile giriş yap" yöntemini kullan.'); ghNewManualShow(ghTokKind(token) === 'klasik' ? 'Klasik token\'da "repo" izni işaretli olmayabilir. Yeni token\'ı "repo" + "workflow" izniyle oluştur ya da depoyu GitHub\'da kendin aç.' : ghTokKind(token) === 'ince' ? 'İnce ayarlı (github_pat_) token\'lar GitHub kuralı gereği yeni depo açamaz. Depoyu GitHub\'da kendin aç.' : 'Bu token yeni depo açma iznine sahip değil. Depoyu GitHub\'da kendin aç.'); } else wzMsg('ghNewMsg', 'err', e.message);
            }
            btn.disabled = false;
        }
        async function ghOldReload() {
            const token = await loadGhToken(); const sel = $('ghOldList'); if (!token) return wzMsg('ghOldMsg', 'err', 'Önce yukarıdan GitHub\'a bağlan.');
            wzMsg('ghOldMsg', 'info', 'Depolar getiriliyor...');
            try {
                const list = await ghApi(token, 'GET', '/user/repos?per_page=50&sort=pushed&affiliation=owner,collaborator');
                sel.textContent = ''; const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '— depo seç —'; sel.appendChild(o0);
                (Array.isArray(list) ? list : []).filter(r => !r.permissions || r.permissions.push !== false).forEach(r => { const o = document.createElement('option'); o.value = r.full_name; o.textContent = (r.private ? '🔒 ' : '🌐 ') + r.full_name; sel.appendChild(o); });
                wzMsg('ghOldMsg', 'info', (sel.options.length - 1) + ' depo bulundu (yazma iznin olanlar).');
            } catch (e) { wzMsg('ghOldMsg', 'err', e.message); }
        }
        async function wzCheckExisting(token, repo, quiet) { // true: kullanılabilir (gerekirse onay alındı)
            const m = /^([\w.-]+)\/([\w.-]+)$/.exec(repo); if (!m) return false;
            const base = '/repos/' + m[1] + '/' + m[2]; let info = null;
            try { info = await ghApi(token, 'GET', base); }
            catch (e) { if (e.status === 404) return $('ghCreate').checked ? true : (wzMsg('ghOldMsg', 'err', 'Bu depo yok ya da erişimin yok.'), false); throw e; }
            if (info.permissions && info.permissions.push === false) { wzMsg('ghOldMsg', 'err', 'Bu depoya yazma iznin yok.'); return false; }
            if (wzAccepted(repo) || (project.gh && project.gh.repo && project.gh.repo.toLowerCase() === repo.toLowerCase())) return true;
            let items = []; try { const c = await ghApi(token, 'GET', base + '/contents'); items = Array.isArray(c) ? c : []; } catch (e) { items = []; }
            const real = items.filter(x => !/^(readme(\.\w+)?|license(\.\w+)?|\.gitignore|\.gitattributes)$/i.test(x.name || ''));
            if (real.length) {
                const names = real.slice(0, 8).map(x => x.name).join(', ') + (real.length > 8 ? ' ve ' + (real.length - 8) + ' tane daha' : '');
                const ok = await askConfirm('Bu depoda zaten dosyalar var', '"' + repo + '" deposunda şunlar var: ' + names + '.\n\nDevam edersen CodeStudio dosyaları bu depoya gönderilir; aynı adlı dosyaların üzerine yazılır' + ($('ghMirror').checked ? ' ve projede olmayan dosyalar SİLİNİR (birebir eşitleme açık)' : '') + '.\n\nEmin değilsen "Yeni depo aç"ı seç.', 'Üzerine yaz');
                if (!ok) return false;
            }
            wzAccept(repo); return true;
        }
        async function ghUseExisting() {
            const token = await loadGhToken(); if (!token) return wzMsg('ghOldMsg', 'err', 'Önce yukarıdan GitHub\'a bağlan.');
            const repo = ($('ghOldList').value || $('ghRepo').value || '').trim();
            if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return wzMsg('ghOldMsg', 'err', 'Listeden bir depo seç ya da aşağıya "kullanici/depo" yaz.');
            try { if (!(await wzCheckExisting(token, repo))) return; } catch (e) { return wzMsg('ghOldMsg', 'err', e.message); }
            $('ghRepo').value = repo; saveGhSettings(); wzMsg('ghOldMsg', 'ok', '✓ Seçildi: ' + repo);
        }
        async function wzGuardRepo() {
            const token = await loadGhToken(); if (!token) { toast('Önce GitHub\'a bağlan'); return false; }
            const repo = ($('ghRepo').value || '').trim();
            if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { toast('Bir depo seç: "Yeni depo aç" ya da "Mevcut depoyu kullan"'); return false; }
            try { return await wzCheckExisting(token, repo); } catch (e) { toast(e.message); return false; }
        }
        /* --- bildirim --- */
        function wzNotifOn() { try { return localStorage.getItem('codestudio_notif') === '1'; } catch (e) { return false; } }
        async function wzNotifToggle(cb) {
            if (cb.checked) {
                if (!('Notification' in window)) { cb.checked = false; return toast('Bu tarayıcı bildirim desteklemiyor; uygulama içi uyarı kullanılacak'); }
                let p = Notification.permission; if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { p = 'denied'; } }
                if (p !== 'granted') { cb.checked = false; return toast('Bildirim izni verilmedi'); }
            }
            try { localStorage.setItem('codestudio_notif', cb.checked ? '1' : '0'); } catch (e) {}
        }
        function wzNotify(kind, title, body) {
            toast((kind === 'ok' ? '✓ ' : '✗ ') + title);
            try { if (navigator.vibrate) navigator.vibrate(kind === 'ok' ? [80] : [120, 60, 120]); } catch (e) {}
            try { if (wzNotifOn() && 'Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('CodeStudio · ' + title, { body: String(body || '').slice(0, 160), tag: 'cs-publish' }); } catch (e) {}
            try { const t0 = document.title.replace(/^[✓✗] /, ''); document.title = (kind === 'ok' ? '✓ ' : '✗ ') + t0; setTimeout(() => { document.title = t0; }, 15000); } catch (e) {}
        }
        /* --- hata: AI yorumu --- */
        async function wzAiExplain(ctx) {
            const box = $('bfAi'); if (!box) return null;
            box.textContent = ''; box.classList.remove('hidden');
            const line = (cls, t) => { const d = document.createElement('div'); d.className = cls; d.textContent = t; box.appendChild(d); };
            if (!aiHasKeyNow()) { line('text-gray-400', 'AI yorumu için ücretsiz bir AI anahtarı bağla (AI sekmesi); hatayı sade Türkçeyle açıklar ve çözebiliyorsa düzeltir.'); return null; }
            if (wzAiBusy) return null;
            wzAiBusy = true; line('text-sky-300', '🤖 AI hatayı inceliyor...');
            try {
                const names = Object.keys(project.files).slice(0, 40).join(', ');
                const prompt = 'Kodlama bilmeyen bir kullanıcı uygulamasını yayınlarken hata aldı. Hata kodunu/günlüğünü yorumla. SADECE tek bir JSON ver, başka metin yazma.\nBiçim: {"ozet":"ne oldu (1 cümle)","neden":"en olası neden (en çok 2 cümle)","adimlar":["kullanıcının yapabileceği kısa adımlar (en çok 4)"],"duzeltilebilir":true}\nKurallar: Sade Türkçe, teknik terimi açıkla. duzeltilebilir: hata projedeki dosyaları (kod, package.json, ayar, workflow) değiştirerek çözülüyorsa true; token/izin, hesap, ücret, GitHub veya Render panelinde yapılacak ayar gerekiyorsa false. Emin değilsen false.\nYayın türü: ' + (WZ_KIND[ctx.kind] || ctx.kind || 'bilinmiyor') + '\nBaşarısız adım: ' + (ctx.step || '-') + '\nProje dosyaları: ' + names + '\nHata / günlük:\n' + String(ctx.raw || '').slice(-3500);
                const r = await Promise.race([aiComplete({ purpose: 'hata_yorum', system: 'Sen sabırlı bir yayın yardımcısısın. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.2, noFallback: false }), new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 40000))]);
                const j = brJson(r && r.text); if (!j || typeof j.ozet !== 'string') { aiQ('hata_yorum', 'json_bozuk', false, { rid: r && r.rid }); throw new Error('yanıt anlaşılamadı'); }
                aiQ('hata_yorum', 'ok', true, { rid: r.rid });
                const clean = s => String(s || '').replace(/[<>]/g, '').slice(0, 400);
                const res = { ozet: clean(j.ozet), neden: clean(j.neden), adimlar: Array.isArray(j.adimlar) ? j.adimlar.slice(0, 4).map(clean) : [], duzeltilebilir: j.duzeltilebilir === true };
                box.textContent = '';
                line('font-semibold text-pink-300', '🤖 AI yorumu'); line('text-gray-100', res.ozet); if (res.neden) line('text-gray-300', 'Neden: ' + res.neden);
                res.adimlar.forEach((a, i) => line('text-gray-200', (i + 1) + '. ' + a));
                line(res.duzeltilebilir ? 'text-emerald-300' : 'text-amber-300', res.duzeltilebilir ? 'AI bu hatayı dosyaları düzelterek çözmeyi deneyebilir.' : 'Bu hata dosyalarla ilgili görünmüyor; yukarıdaki adımları senin yapman gerekiyor.');
                wzAiBusy = false; return res;
            } catch (e) { box.textContent = ''; line('text-gray-400', 'AI yorumu alınamadı (' + (e.message || e) + '); yukarıdaki açıklamaya bak.'); wzAiBusy = false; return null; }
        }
        async function wzReportPushError(e, step) {
            const msg = String(e && e.message || e), st = e && e.status ? ' · HTTP ' + e.status : '';
            lastBuildFail = null;
            $('bfTitle').textContent = '✗ GitHub\'a gönderilemedi' + (step ? ' (' + step + ' adımı)' : '');
            $('bfHint').textContent = msg; $('bfRaw').textContent = msg + st + (step ? '\nadım: ' + step : '');
            $('bfFixBtn').classList.add('hidden'); $('buildFailBox').classList.remove('hidden');
            const ai = await wzAiExplain({ kind: 'push', step, raw: msg + st });
            wzNotify('err', 'Gönderilemedi', ai ? ai.ozet : msg);
        }
        function wzAutoFixChanged(cb) { const g = $('aiAutoBuild'); if (g) { g.checked = cb.checked; autoBuildChanged(); } }
