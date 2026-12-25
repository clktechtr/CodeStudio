        /* ================= PROJE YÖNETİCİSİ (v40) =================
           Her proje Projelerim listesinde ayrı kayıttır (IndexedDB 'projects'). Açılışta proje açık değildir.
           Yeni uygulama / şablon / ZIP / GitHub = yeni, temiz proje; eski proje kapanır, dosyalar karışmaz. */
        let pmActive = false;             // bilinçli olarak açılmış bir proje var mı
        let pmSaveTimer = 0, pmLastSave = 0;
        const PM_PH = '<!-- yeni proje -->\n', PM_PHJ = '// yeni proje\n', PM_PH_RE = /^(<!-- yeni proje -->|\/\/ yeni proje)/;
        function pmHash(s) { s = String(s); let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a ^= c; a = Math.imul(a, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36); }
        function pmHashes(p) { const h = {}; Object.keys(p.files).forEach(n => { h[n] = pmHash(p.files[n]); }); Object.keys(p.bins || {}).forEach(n => { h[n] = pmHash(p.bins[n]); }); return h; }
        function pmAllHash(p) { const h = pmHashes(p); return pmHash(Object.keys(h).sort().map(k => k + ':' + h[k]).join('|')); }
        function pmChanges() {
            const g = project.gh; if (!g || !g.hashes) return null;
            const cur = pmHashes(project), add = [], mod = [], del = [];
            Object.keys(cur).forEach(n => { if (!(n in g.hashes)) add.push(n); else if (g.hashes[n] !== cur[n]) mod.push(n); });
            Object.keys(g.hashes).forEach(n => { if (!(n in cur)) del.push(n); });
            return { add, mod, del, total: add.length + mod.length + del.length };
        }
        function pmSlug(t) {
            const tr = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'Ç': 'c', 'Ğ': 'g', 'İ': 'i', 'I': 'i', 'Ö': 'o', 'Ş': 's', 'Ü': 'u' };
            let s = String(t || '').replace(/[çğıöşüÇĞİIÖŞÜ]/g, c => tr[c]).toLowerCase().replace(/\b(bana|bir|yap|yapar misin|lutfen|lütfen|uygulama|uygulamasi|uygulaması)\b/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/g, '');
            return s || 'yeni-proje';
        }
        function pmNewId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

        /* --- IndexedDB kayıtları --- */
        function pmIdb(mode, fn) {
            return idbOpen().then(db => new Promise((res, rej) => {
                if (!db.objectStoreNames.contains('projects')) return rej(new Error('projects deposu yok'));
                const t = db.transaction('projects', mode), st = t.objectStore('projects');
                let out; try { out = fn(st); } catch (e) { return rej(e); }
                t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
                t.onerror = () => rej(t.error || new Error('IndexedDB hatası')); t.onabort = () => rej(t.error || new Error('IndexedDB iptal'));
            }));
        }
        const pmPut0 = rec => pmIdb('readwrite', st => st.put(rec, rec.id));
        // v105: depolama dolarsa (QuotaExceededError) kütüphane önbelleğini (yeniden indirilebilir) temizleyip bir kez daha dener
        const pmPut = async rec => {
            try { const r0 = await pmPut0(rec); try { pmSyncPost('put', rec && rec.id); } catch (x) {} return r0; }
            catch (e) {
                if (!(e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || e))))) throw e;
                try { await idbClear(); } catch (x) {}
                try { toast('Depolama doluydu: indirilen kütüphane önbelleği temizlendi, kayıt yeniden deneniyor'); } catch (x) {}
                const r1 = await pmPut0(rec); try { pmSyncPost('put', rec && rec.id); } catch (x) {} return r1;
            }
        };
        const pmDel = async id => { const r = await pmIdb('readwrite', st => st.delete(id)); try { pmSyncPost('del', id); } catch (e) {} return r; };
        const pmGet = id => pmIdb('readonly', st => st.get(id));
        function pmAll() { return pmIdb('readonly', st => st.getAll()).then(a => (a || []).filter(r => r && r.id && r.files).sort((x, y) => (y.updated || 0) - (x.updated || 0))); }

        /* --- Kayıt durumu göstergesi --- */
        function pmStatus(kind, text) {
            const el = document.getElementById('saveInd'); if (!el) return;
            el.textContent = text; el.dataset.kind = kind;
            el.className = 'truncate max-w-[3.2rem] sm:max-w-[14rem] text-[10px] ' + (kind === 'err' ? 'text-red-400 font-semibold' : kind === 'warn' ? 'text-amber-300' : 'text-emerald-400');
            el.title = text; try { gsSave(text); } catch (e) {}
        }
        function pmRec() {
            if (!project.id) project.id = pmNewId();
            return { id: project.id, name: project.name, files: project.files, bins: project.bins || {}, active: project.active, gh: project.gh || null, ph: project.ph || null, brand: project.brand || null, sign: project.sign || null, store: project.store || null, hub: project.hub || null, plan: project.plan || null, data: project.data || null, fbk: project.fbk || null, rel: project.rel || null, i18n: project.i18n || null, theme: project.theme || null, game: project.game || null, created: project.created || (project.created = Date.now()), updated: Date.now() };
        }
        async function pmSaveNow() {
            if (!pmActive) return true;
            try {
                await pmPut(pmRec());
                pmLastSave = Date.now();
                const c = pmChanges();
                pmStatus('ok', '✓ Kaydedildi ' + new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + (c && c.total ? ' · GitHub\'a gönderilmedi: ' + c.total : ''));
                return true;
            } catch (e) {
                pmStatus('err', '⚠ Kaydedilemedi: ' + (e && e.message || e) + ((e && e.name === 'QuotaExceededError') ? ' — Depolama dolu. Projeyi ZIP olarak indirip yedekle, sonra eski projeleri sil.' : ''));
                return false;
            }
        }
        function pmSaveSoon() { clearTimeout(pmSaveTimer); pmSaveTimer = setTimeout(pmSaveNow, 400); }

        /* --- Üç seçenekli soru --- */
        function pmChoice(title, msg, labels) {
            return modal({ title, msg, buttons: labels.map((l, i) => ({ label: l, primary: i === labels.length - 1 })) }).then(r => r.index);
        }
        function pmUniqueName(base, list) {
            const used = new Set((list || []).map(r => r.name)); let n = base, i = 2;
            while (used.has(n)) n = base + '-' + (i++);
            return n;
        }

        /* --- Mevcut projeyi bırakma (kapatma) --- */
        function pmPristine() { return !project.ph0 ? false : project.ph0 === pmAllHash(project); }
        async function pmLeave() {
            if (!pmActive) return true;
            if (pmPristine()) { try { await pmDel(project.id); } catch (e) {} pmActive = false; return true; }
            const ok = await pmSaveNow();
            const c = pmChanges();
            if (c && c.total) {
                const i = await pmChoice('GitHub\'a gönderilmemiş değişiklik var',
                    '"' + project.name + '" projesinde ' + c.total + ' dosya GitHub\'a gönderilmedi (' + c.add.length + ' yeni, ' + c.mod.length + ' değişen, ' + c.del.length + ' silinen). Proje bu cihazda Projelerim\'de kayıtlı kalır.',
                    ['İptal', 'Önce GitHub\'a gönder…', 'Gönderme, kapat']);
                if (i === 1) { try { goPublish(); } catch (e) {} return false; }
                if (i !== 2) return false;
            } else {
                const i = await pmChoice('Projeyi kapat', ok
                    ? '"' + project.name + '" Projelerim listesine kaydedildi. Kapatıp devam edilsin mi?'
                    : '⚠ "' + project.name + '" kaydedilemedi! Yine de kapatılsın mı? (Önce ZIP olarak indirmeni öneririm.)',
                    ['İptal', ok ? 'Kapat ve devam et' : 'Yine de kapat']);
                if (i !== 1) return false;
            }
            pmActive = false;
            return true;
        }

        let pmSess = 0;   // v105: her proje değişiminde artar; eski projeye ait AI cevapları atılır
        function pmResetContext() {
            pmSess++;
            try { if (typeof agent !== 'undefined' && agent.running) agentStop(); } catch (e) {}
            try { if (vc && vc.on) { vcShutUp(); } } catch (e) {}   // sesli mod AÇIK kalır (sesle proje açılabilir); yalnız eski cevabın konuşması kesilir
            try { gsTestClose(); } catch (e) {}
            try { ghPoll++; } catch (e) {}
            try { permApproved.clear(); permDenied.clear(); } catch (e) {}
            try { aiUndoStack.length = 0; } catch (e) {}
            try { if (aiMsgs && aiMsgs.length) aiNewChat(); } catch (e) {}
            try { closeVersions(); } catch (e) {}
        }
        function pmGhFields() {
            try {
                const g = project.gh;
                $('ghRepo').value = g ? g.repo : '';
                $('ghBranch').value = g ? g.branch : 'main';
                $('ghMirror').checked = false;
                try { $('ghLog').textContent = ''; $('ghLinks').textContent = ''; } catch (e) {}
                saveGhSettings();
            } catch (e) {}
        }
        // Yeni, temiz proje açar (önce eskisini kapatır). opts: {name, files, bins, active, gh, skipLeave, ph}
        async function pmNew(opts) {
            if (!opts.skipLeave && !(await pmLeave())) return false;
            let list = []; try { list = await pmAll(); } catch (e) {}
            const p = sanitizeProject({ name: opts.name || 'yeni-proje', files: opts.files, bins: opts.bins, active: opts.active }) || sanitizeProject({ name: 'yeni-proje', files: { 'index.html': defaultContent('index.html') } });
            p.name = pmUniqueName(p.name, list);
            p.id = pmNewId(); p.created = Date.now(); p.gh = opts.gh || null; p.ph = opts.ph || null;
            p.ph0 = opts.pristine === false ? null : pmAllHash(p);
            pmResetContext();
            setProject(p);
            pmActive = true;
            pmGhFields();
            pmHideHome();
            await pmSaveNow();
            return true;
        }
        // Tek cümleyle yeni uygulama için boş proje: yer tutucu dosya, AI dosyasını yazınca silinir.
        function pmBlank(name, type) {
            const f = type === 'html' ? 'index.html' : 'App.jsx';
            return { name: pmSlug(name), files: { [f]: (type === 'html' ? PM_PH + defaultContent('index.html') : PM_PHJ + defaultContent('App.jsx')) }, active: f, ph: f };
        }
        function pmPrunePlaceholder() {
            try {
                const f = project.ph;
                if (f && has(project.files, f) && Object.keys(project.files).length > 1 && PM_PH_RE.test(String(project.files[f]))) {
                    delete project.files[f]; if (sessions[f]) { try { sessions[f].destroy(); } catch (e) {} delete sessions[f]; }
                    project.ph = null;
                    if (!has(project.files, project.active)) project.active = Object.keys(project.files)[0];
                    switchFile(project.active);
                }
            } catch (e) {}
        }
        async function pmOpen(id) {
            if (pmActive && project.id === id) { pmHideHome(); return; }
            let rec; try { rec = await pmGet(id); } catch (e) { return toast('Proje okunamadı: ' + e.message); }
            const p = rec && sanitizeProject(rec);
            if (!p) return toast('Bu proje kaydı bozuk görünüyor');
            if (!(await pmLeave())) return;
            p.id = rec.id; p.created = rec.created; p.gh = rec.gh || null; p.ph = null; p.ph0 = null;
            pmResetContext();
            setProject(p);
            pmActive = true;
            pmGhFields();
            pmHideHome();
            toast('Açıldı: ' + p.name);
        }
        async function pmRename(id) {
            const rec = await pmGet(id); if (!rec) return;
            const n = await askText('Projeyi yeniden adlandır', rec.name, 'Harf, rakam, - _ . kullan');
            if (n === null) return;
            const clean = n.replace(/[^\w\-.]/g, '_') || rec.name;
            rec.name = clean; await pmPut(rec);
            if (pmActive && project.id === id) { project.name = clean; $('projectName').value = clean; }
            pmRenderList();
        }
        async function pmRemove(id) {
            const rec = await pmGet(id); if (!rec) return;
            const cur = pmActive && project.id === id;
            if (!(await askConfirm('Projeyi sil', '"' + rec.name + '" bu cihazdan silinecek' + (rec.gh ? ' (GitHub\'daki depo silinmez)' : '') + '. Geri alınamaz.', 'Sil'))) return;
            await pmDel(id);
            if (cur) { pmActive = false; }
            pmRenderList();
            toast('Silindi: ' + rec.name);
        }

        /* --- Açılış / Projelerim ekranı --- */
        function pmShowHome() {
            const h = document.getElementById('pmHome');
            h.classList.remove('hidden'); h.classList.add('flex');
            document.getElementById('pmContinue').classList.toggle('hidden', !pmActive);
            if (pmActive) document.getElementById('pmContinue').textContent = '← "' + project.name + '" projesine dön';
            pmGhShow(false); document.getElementById('pmTpl').classList.add('hidden');
            pmRenderList();
        }
        function pmHideHome() { const h = document.getElementById('pmHome'); h.classList.add('hidden'); h.classList.remove('flex'); try { setTimeout(() => editor.resize(), 50); } catch (e) {} }
        async function pmGoHome() { if (pmActive) await pmSaveNow(); pmShowHome(); }
        function pmAgo(t) { const s = (Date.now() - t) / 1000; return s < 90 ? 'az önce' : s < 5400 ? Math.round(s / 60) + ' dk önce' : s < 129600 ? Math.round(s / 3600) + ' sa önce' : new Date(t).toLocaleDateString('tr-TR'); }
        async function pmRenderList() {
            const box = document.getElementById('pmList'); box.textContent = '';
            let list = [];
            try { list = await pmAll(); } catch (e) { const d = document.createElement('div'); d.className = 'text-red-300 text-xs'; d.textContent = '⚠ Proje listesi okunamadı: ' + e.message; box.appendChild(d); return; }
            if (!list.length) { const d = document.createElement('div'); d.className = 'text-gray-500 text-sm py-3'; d.textContent = 'Henüz proje yok. Yukarıdan bir cümle yaz ya da bir seçenek seç.'; box.appendChild(d); return; }
            list.forEach(r => {
                const row = document.createElement('div'); row.className = 'rounded-xl border border-vscode-border bg-vscode-header p-2.5 flex items-center gap-2';
                const info = document.createElement('button'); info.className = 'min-w-0 flex-1 text-left'; info.onclick = () => pmOpen(r.id);
                const t = document.createElement('div'); t.className = 'text-white font-semibold truncate'; t.textContent = (r.gh ? '🐙 ' : '📁 ') + r.name + (pmActive && project.id === r.id ? '  (açık)' : '');
                const m = document.createElement('div'); m.className = 'text-[11px] text-gray-400 truncate';
                const nb = Object.keys(r.files).length + Object.keys(r.bins || {}).length;
                let extra = '';
                if (r.gh) { const cur = (pmActive && project.id === r.id) ? { files: project.files, bins: project.bins, gh: project.gh } : r; const c = pmCountChanges(cur); extra = ' · ' + r.gh.repo + '@' + r.gh.branch + (c ? ' · ⚠ ' + c + ' değişiklik gönderilmedi' : ' · güncel'); }
                m.textContent = nb + ' dosya · ' + pmAgo(r.updated || 0) + extra;
                info.appendChild(t); info.appendChild(m);
                const mk = (txt, fn, cls, label) => { const b = document.createElement('button'); b.textContent = txt; b.setAttribute('aria-label', label); b.title = label; b.className = 'shrink-0 px-2 py-1.5 rounded text-xs ' + cls; b.onclick = fn; return b; };
                row.appendChild(info);
                row.appendChild(mk('Aç', () => pmOpen(r.id), 'bg-emerald-600 text-white font-semibold', 'Projeyi aç'));
                row.appendChild(mk('✎', () => pmRename(r.id), 'bg-vscode-border text-gray-200', 'Yeniden adlandır'));
                row.appendChild(mk('🗑', () => pmRemove(r.id), 'bg-vscode-border text-red-300', 'Sil'));
                box.appendChild(row);
            });
        }
        function pmCountChanges(r) {
            if (!r.gh || !r.gh.hashes) return 0;
            const cur = pmHashes({ files: r.files, bins: r.bins || {} }); let n = 0;
            Object.keys(cur).forEach(k => { if (r.gh.hashes[k] !== cur[k]) n++; });
            Object.keys(r.gh.hashes).forEach(k => { if (!(k in cur)) n++; });
            return n;
        }
        function pmToggleTpl() { const b = document.getElementById('pmTpl'); b.classList.toggle('hidden'); }
        async function pmFromTemplate(key) {
            const p = templateProject(key);
            if (await pmNew({ name: p.name, files: p.files, bins: p.bins, active: p.active })) { switchTab('preview'); }
        }
        async function pmBlankProject() {
            const p = pmBlank('bos-proje', 'html'); p.files[p.active] = defaultContent('index.html');
            await pmNew({ name: 'bos-proje', files: p.files, active: p.active, pristine: true });
        }
        async function pmHomeGo() {
            const el = document.getElementById('pmIdea'), t = el.value.trim();
            if (!t) return toast('Ne yapmak istediğini yaz');
            if (pmKind === 'game') return gmFromIdea(t);
            if (!aiHasKeyNow()) { toast('Önce ücretsiz AI anahtarını bağla'); pmHideHome(); try { openGuide(2); } catch (e) {} return; }
            if (aiBusy || fixBusy) return toast('AI şu an çalışıyor, birazdan dene');
            const type = simple ? 'html' : (document.getElementById('wizType') ? document.getElementById('wizType').value : 'html');
            const b = pmBlank(t, type === 'html' ? 'html' : 'jsx');
            if (!(await pmNew({ name: b.name, files: b.files, active: b.active, ph: b.ph }))) return;
            el.value = '';
            if (simple) simpleSend(t, true);
            else { openAiDock(); document.getElementById('wizIdea').value = t; aiWizard(true); }
        }
        async function pmOpenZipFile(ev) {
            const f = (ev.target.files || [])[0]; ev.target.value = ''; if (!f) return;
            if (!/\.zip$/i.test(f.name)) return toast('Yalnızca .zip dosyası seç');
            const ctl = new AbortController(), bar = busyShow('ZIP okunuyor…', () => ctl.abort());
            let parsed;
            try { parsed = await readZip(await f.arrayBuffer(), { signal: ctl.signal, onProgress: (i, n) => bar.set('ZIP okunuyor… ' + i + '/' + n) }); }
            catch (e) { busyHide(); return toast('ZIP açılamadı: ' + (e.message || e)); }
            busyHide();
            const { files, bins, skipped } = zipEntriesToFiles(parsed);
            const names = Object.keys(files);
            if (!names.length) return toast('ZIP içinde metin dosyası yok');
            const active = ['src/App.jsx', 'src/App.tsx', 'App.jsx', 'index.html', 'src/main.jsx'].find(x => has(files, x)) || names[0];
            if (await pmNew({ name: f.name.replace(/\.zip$/i, '').replace(/[^\w\-.]/g, '_') || 'zip-proje', files, bins, active, pristine: false })) toast('ZIP yeni proje olarak açıldı' + (skipped ? ' (' + skipped + ' dosya atlandı)' : ''));
        }

        /* --- GitHub'dan proje aç --- */
        let pmRepos = [], pmGhCtl = null;
        function pmGhShow(on) { document.getElementById('pmGhBox').classList.toggle('hidden', !on); if (on) pmGhInit(); }
        async function pmGhInit() {
            const tok = await loadGhToken();
            document.getElementById('pmGhTok').classList.toggle('hidden', !!tok);
            document.getElementById('pmGhRepos').classList.toggle('hidden', !tok);
            if (tok) pmGhLoadRepos(tok);
        }
        async function pmGhConnect() {
            const v = document.getElementById('pmGhToken').value.trim();
            if (!v) return toast('Token\'ı yapıştır');
            $('ghToken').value = v;
            await connectGhToken();
            if (ghHasToken || ghTokenMem) { document.getElementById('pmGhToken').value = ''; pmGhInit(); }
        }
        async function pmGhLoadRepos(tok) {
            const box = document.getElementById('pmGhList'); box.textContent = 'Depolar yükleniyor…';
            try {
                pmRepos = await ghApi(tok, 'GET', '/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member');
                pmGhFilter();
            } catch (e) { box.textContent = '⚠ ' + e.message + ' — depo adını aşağıdan elle yazabilirsin.'; }
        }
        function pmGhFilter() {
            const q = (document.getElementById('pmGhQ').value || '').toLowerCase(), box = document.getElementById('pmGhList'); box.textContent = '';
            const l = pmRepos.filter(r => r.full_name.toLowerCase().includes(q)).slice(0, 60);
            if (!l.length) { box.textContent = 'Eşleşen depo yok.'; return; }
            l.forEach(r => {
                const b = document.createElement('button'); b.className = 'w-full text-left px-2 py-1.5 rounded hover:bg-vscode-border text-gray-200 text-xs flex justify-between gap-2';
                const a = document.createElement('span'); a.className = 'truncate'; a.textContent = (r.private ? '🔒 ' : '') + r.full_name;
                const c = document.createElement('span'); c.className = 'text-gray-500 shrink-0'; c.textContent = r.default_branch;
                b.appendChild(a); b.appendChild(c);
                b.onclick = () => { document.getElementById('pmGhRepo').value = r.full_name; document.getElementById('pmGhBranch').value = r.default_branch; };
                box.appendChild(b);
            });
        }
        async function pmGhOpen() {
            const m = /^([\w.-]+)\/([\w.-]+)$/.exec(document.getElementById('pmGhRepo').value.trim());
            if (!m) return toast('Depo adı "kullanici/depo" biçiminde olmalı');
            const branch = document.getElementById('pmGhBranch').value.trim() || 'main';
            if (!/^[\w./-]+$/.test(branch)) return toast('Geçersiz dal adı');
            const tok = await loadGhToken(); if (!tok) return toast('Önce GitHub token\'ını bağla');
            const owner = m[1], name = m[2], full = owner + '/' + name;
            let list = []; try { list = await pmAll(); } catch (e) {}
            const ex = list.find(r => r.gh && r.gh.repo.toLowerCase() === full.toLowerCase() && r.gh.branch === branch);
            if (ex) {
                const i = await pmChoice('Bu depo zaten Projelerim\'de', '"' + ex.name + '" aynı depo ve dal. Kayıtlıyı açarsan yerel değişikliklerin korunur; yeniden indirirsen yerel değişiklikler yeni bir kopyaya gitmez (yeni ayrı proje açılır).', ['İptal', 'Yeniden indir (ayrı proje)', 'Kayıtlıyı aç']);
                if (i === 2) return pmOpen(ex.id);
                if (i !== 1) return;
            }
            const ctl = new AbortController(); pmGhCtl = ctl;
            const bar = busyShow('GitHub\'dan indiriliyor…', () => ctl.abort());
            try {
                const base = '/repos/' + owner + '/' + name;
                const sig = () => { if (ctl.signal.aborted) throw new Error('İptal edildi'); };
                const info = await ghApi(tok, 'GET', base);
                const ref = await ghApi(tok, 'GET', base + '/git/ref/heads/' + branch); sig();
                const head = ref.object.sha;
                const commit = await ghApi(tok, 'GET', base + '/git/commits/' + head);
                const tree = await ghApi(tok, 'GET', base + '/git/trees/' + commit.tree.sha + '?recursive=1'); sig();
                if (tree.truncated) throw new Error('Depo çok büyük (GitHub dosya listesini kesti). Daha küçük bir depo ya da ZIP kullan.');
                const skipDir = /(^|\/)(node_modules|\.git|dist|build|android\/app\/build|__MACOSX)\//;
                let blobs = (tree.tree || []).filter(x => x.type === 'blob' && !skipDir.test(x.path));
                if (blobs.length > ZIP_LIM.entries) throw new Error('Depoda çok fazla dosya var (' + blobs.length + '). Sınır: ' + ZIP_LIM.entries);
                const files = {}, bins = {}, skipped = [];
                let total = 0, done = 0;
                for (let i = 0; i < blobs.length; i += 6) {
                    sig();
                    const chunk = blobs.slice(i, i + 6);
                    await Promise.all(chunk.map(async x => {
                        const n = cleanPath(x.path);
                        if (!n || (x.size || 0) > 3000000) { skipped.push(x.path); return; }
                        const isBin = BIN_EXT.test(n);
                        if (!isBin && (x.size || 0) > 1500000) { skipped.push(x.path); return; }
                        const j = await ghApi(tok, 'GET', base + '/git/blobs/' + x.sha);
                        const b64 = String(j.content || '').replace(/\s/g, '');
                        if (isBin) { bins[n] = b64; total += b64.length; return; }
                        const bin = atob(b64), u8 = new Uint8Array(bin.length);
                        for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
                        const text = decodeText(u8);
                        if (text === null) { skipped.push(x.path); return; }
                        files[n] = text; total += text.length;
                    }));
                    done += chunk.length; bar.set('GitHub\'dan indiriliyor… ' + done + '/' + blobs.length);
                    if (total > ZIP_LIM.totalBytes) throw new Error('Depo çok büyük (toplam sınır aşıldı).');
                }
                busyHide(); pmGhCtl = null;
                if (!Object.keys(files).length) throw new Error('Depoda açılabilir metin dosyası bulunamadı.');
                const active = ['src/App.jsx', 'src/App.tsx', 'App.jsx', 'index.html', 'src/main.jsx', 'README.md'].find(x => has(files, x)) || Object.keys(files)[0];
                const p = { name: name.replace(/[^\w\-.]/g, '_'), files, bins, active };
                const gh = { repo: info.full_name || full, branch, baseSha: head, hashes: pmHashes({ files, bins }), skipped };
                if (await pmNew({ name: p.name, files, bins, active, gh, pristine: false })) {
                    toast('Açıldı: ' + full + '@' + branch + ' (' + Object.keys(files).length + ' dosya)' + (skipped.length ? ' · ' + skipped.length + ' dosya atlandı (büyük/ikili); push\'ta bunlara dokunulmaz' : ''));
                }
            } catch (e) { busyHide(); pmGhCtl = null; toast('GitHub\'dan açılamadı: ' + (e.message || e)); }
        }
        // Push başarılı olunca: depoya bağla ve "gönderilmemiş değişiklik" ölçüsünü sıfırla.
        function pmAfterPush(owner, name, branch, sha) {
            const keep = project.gh && project.gh.repo.toLowerCase() === (owner + '/' + name).toLowerCase() ? (project.gh.skipped || []) : [];
            project.gh = { repo: owner + '/' + name, branch, baseSha: sha, hashes: pmHashes(project), skipped: keep };
            pmSaveNow();
        }

        /* --- Basit satır farkı (diff) --- */
        function pmLineDiff(a, b) {
            const A = String(a).split('\n'), B = String(b).split('\n');
            if (A.length * B.length > 4e6) return null;
            const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
            for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
            const out = []; let i = 0, j = 0;
            while (i < n && j < m) { if (A[i] === B[j]) { out.push([' ', A[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push(['-', A[i++]]); else out.push(['+', B[j++]]); }
            while (i < n) out.push(['-', A[i++]]); while (j < m) out.push(['+', B[j++]]);
            return out;
        }
        // old/new: {yol: metin}. Fark penceresini gösterir; buttons verilirse seçilen indeksi döndürür.
        function pmShowDiff(title, oldF, newF, buttons) {
            return new Promise(resolve => {
                const ov = document.createElement('div'); ov.id = 'pmDiff'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', title);
                ov.className = 'fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-3';
                const card = document.createElement('div'); card.className = 'w-full max-w-3xl max-h-full flex flex-col rounded-xl border border-vscode-border bg-vscode-bg';
                const h = document.createElement('div'); h.className = 'px-3 py-2 border-b border-vscode-border text-white font-semibold'; h.textContent = title;
                const body = document.createElement('div'); body.className = 'flex-1 overflow-auto p-2 font-mono text-[11px] space-y-3';
                const paths = Array.from(new Set(Object.keys(oldF).concat(Object.keys(newF)))).sort(); let changed = 0;
                paths.forEach(p => {
                    const o = oldF[p], n = newF[p];
                    if (o === n) return; changed++;
                    const sec = document.createElement('div'); sec.className = 'rounded border border-vscode-border overflow-hidden';
                    const hd = document.createElement('div'); hd.className = 'px-2 py-1 bg-vscode-header text-sky-300'; hd.textContent = p + (o === undefined ? '  (yeni dosya)' : n === undefined ? '  (silinecek)' : '');
                    sec.appendChild(hd);
                    const d = pmLineDiff(o === undefined ? '' : o, n === undefined ? '' : n);
                    if (!d) { const x = document.createElement('div'); x.className = 'p-2 text-gray-400'; x.textContent = 'Dosya çok büyük; satır farkı gösterilmiyor (' + String(o || '').length + ' → ' + String(n || '').length + ' karakter).'; sec.appendChild(x); }
                    else {
                        let shown = 0, ctx = 0;
                        d.forEach((l, k) => {
                            const near = d.slice(Math.max(0, k - 2), k + 3).some(z => z[0] !== ' ');
                            if (l[0] === ' ' && !near) { ctx++; return; }
                            if (ctx) { const g = document.createElement('div'); g.className = 'px-2 text-gray-600'; g.textContent = '⋯ ' + ctx + ' aynı satır'; sec.appendChild(g); ctx = 0; }
                            if (shown++ > 400) return;
                            const r = document.createElement('div'); r.className = 'px-2 whitespace-pre-wrap break-all ' + (l[0] === '+' ? 'bg-emerald-900/40 text-emerald-200' : l[0] === '-' ? 'bg-red-900/40 text-red-200' : 'text-gray-400');
                            r.textContent = l[0] + ' ' + l[1]; sec.appendChild(r);
                        });
                        if (ctx) { const g = document.createElement('div'); g.className = 'px-2 text-gray-600'; g.textContent = '⋯ ' + ctx + ' aynı satır'; sec.appendChild(g); }
                    }
                    body.appendChild(sec);
                });
                if (!changed) { const x = document.createElement('div'); x.className = 'text-gray-400 p-3'; x.textContent = 'Fark yok.'; body.appendChild(x); }
                const ft = document.createElement('div'); ft.className = 'flex justify-end gap-2 p-2 border-t border-vscode-border';
                const bl = buttons || ['Kapat'];
                const done = i => { ov.remove(); resolve(i); };
                bl.forEach((l, i) => { const b = document.createElement('button'); b.textContent = l; b.className = 'px-3 py-1.5 rounded text-xs font-semibold ' + (i === bl.length - 1 && bl.length > 1 ? 'bg-sky-600 text-white' : 'bg-vscode-border text-gray-200'); b.onclick = () => done(i); ft.appendChild(b); });
                card.appendChild(h); card.appendChild(body); card.appendChild(ft); ov.appendChild(card); document.body.appendChild(ov);
            });
        }
        function pmToggleApprove() {
            const on = localStorage.getItem('cs_aiapprove') !== '1';
            try { localStorage.setItem('cs_aiapprove', on ? '1' : '0'); } catch (e) {}
            toast('AI değişikliklerini uygulamadan önce göster: ' + (on ? 'açık' : 'kapalı'));
        }
        function pmCurrentFiles() { const o = {}; Object.keys(project.files).forEach(n => { o[n] = fileText(n); }); return o; }
        function pmVersionDiff(id) {
            const v = versions.find(x => x.id === id); if (!v) return;
            pmShowDiff('"' + (v.label || 'Kayıt') + '" sürümü → şimdiki hâl', v.files, pmCurrentFiles());
        }

        // Başlangıç: açılışta proje açık değil. Eski tek-proje kaydı bir kez Projelerim'e taşınır.
        async function pmStartup(stored) {
            pmShowHome();
            try {
                if (stored && !localStorage.getItem('codestudio_pm_migrated')) {
                    const p = sanitizeProject(stored);
                    if (p && pmAllHash(p) !== pmAllHash(templateProject('reactTest'))) {
                        p.id = pmNewId(); p.created = Date.now();
                        await pmPut({ id: p.id, name: p.name, files: p.files, bins: p.bins, active: p.active, gh: null, created: p.created, updated: Date.now() });
                        pmRenderList();
                    }
                    localStorage.setItem('codestudio_pm_migrated', '1');   // v105: bayrak ancak kayıt BAŞARILI olunca yazılır
                }
            } catch (e) { try { toast('Eski projen proje listesine aktarılamadı (' + String(e && e.name || e).slice(0, 40) + '); bir sonraki açılışta yeniden denenecek.'); } catch (x) {} }
        }

