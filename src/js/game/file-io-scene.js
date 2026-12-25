        /* ---------------- v84: DOSYA AÇ / KAYDET / FARKLI KAYDET ---------------- */
        const FL = { handles: {} };   // proje dosya adı -> FileSystemFileHandle (yalnız bu oturumda; destekleyen tarayıcılarda)
        const flFS = () => typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
        const flAbort = e => e && (e.name === 'AbortError' || /abort|cancel/i.test(String(e.message || '')));
        async function flReadPicked(handles) {
            const out = [];
            for (const h of handles) { try { const f = await h.getFile(); out.push({ f, h }); } catch (e) { toast('Dosya okunamadı: ' + (e.message || e)); } }
            return out;
        }
        async function flPick(asNew) {
            if (!flFS()) { window.__flNew = !!asNew; document.getElementById('openFileInput').click(); return null; }
            try { return await flReadPicked(await window.showOpenFilePicker({ multiple: true })); } catch (e) { if (!flAbort(e)) toast('Dosya seçilemedi: ' + (e.message || e)); return []; }
        }
        // Seçilen dosyaları bu projeye ekler (aynı adlıysa üzerine yazar); destekleyen tarayıcıda aynı dosyaya geri kaydedilebilir.
        async function flOpen() {
            const picked = await flPick(); if (picked === null || !picked.length) return 0;
            let added = 0, skipped = 0, last = null;
            for (const { f, h } of picked) {
                try {
                    if (/\.zip$/i.test(f.name)) { await importZipFile(f); continue; }
                    const text = decodeText(await f.arrayBuffer()); const n = cleanPath(f.name);
                    if (text === null || !n || pathConflict(project.files, n, n)) { skipped++; continue; }
                    setFileContent(n, text); FL.handles[n] = h; added++; last = n;
                } catch (e) { toast('Hata: ' + (e.message || e)); }
            }
            if (last) switchFile(last);
            if (added || skipped) toast(added + ' dosya açıldı' + (skipped ? ', ' + skipped + ' atlandı' : '') + (added && flFS() ? ' · Kaydet aynı dosyaya yazar' : ''));
            return added;
        }
        // Seçilen dosyalardan YENİ proje açar (açılış ekranı).
        async function flOpenAsProject() {
            const picked = await flPick(true); if (picked === null || !picked.length) return false;
            return flBuildProject(picked);
        }
        // Seçilen dosyalardan yeni proje kurar ({f, h} listesi; h yoksa null). Dosya seçici eski tarayıcılarda da buraya gelir.
        async function flBuildProject(picked) {
            const files = {}; let first = '', zip = null;
            for (const { f } of picked) { if (/\.zip$/i.test(f.name)) { zip = f; continue; } if (f.size > 2000000) { toast(f.name + ' çok büyük (2 MB üstü), atlandı'); continue; } const text = decodeText(await f.arrayBuffer()), n = cleanPath(f.name); if (text !== null && n && !files[n]) { files[n] = text; if (!first || /^index\.html?$/i.test(n)) first = n; } }
            if (zip && !Object.keys(files).length) { await importZipFile(zip); return true; }
            if (!first) { toast('Açılabilen metin dosyası yok (HTML, JS, CSS, JSON, Python…).'); return false; }
            const name = (first.replace(/\.[^.]+$/, '') || 'dosya').replace(/[^\w-]+/g, '-').toLowerCase();
            const ok = await pmNew({ name, files, active: first, pristine: false }); if (ok) { picked.forEach(p => { const n = cleanPath(p.f.name); if (n && files[n]) FL.handles[n] = p.h; }); toast(Object.keys(files).length + ' dosya açıldı'); }
            return ok;
        }
        async function flWriteHandle(h, text) { const w = await h.createWritable(); await w.write(text); await w.close(); }
        async function flSave() {
            const n = project.active; if (!n || !has(project.files, n)) return toast('Kaydedilecek açık dosya yok');
            try { scheduleSave(); if (typeof pmSaveNow === 'function') await pmSaveNow(); } catch (e) {}
            const h = FL.handles[n];
            if (h) { try { await flWriteHandle(h, String(project.files[n])); toast('Kaydedildi: ' + baseOf(n)); return true; } catch (e) { delete FL.handles[n]; toast('Aynı dosyaya yazılamadı (' + (e.message || e) + '); Farklı kaydet ile devam.'); return flSaveAs(); } }
            toast('Proje cihaz belleğine kaydedildi' + (flFS() ? '. Dosyaya yazmak için Farklı kaydet' : '. Dosyayı indirmek için Farklı kaydet')); return true;
        }
        async function flSaveToDevice(n, suggested) {
            const text = String(project.files[n]);
            if (flFS()) { try { const h = await window.showSaveFilePicker({ suggestedName: suggested || baseOf(n) }); await flWriteHandle(h, text); FL.handles[n] = h; toast('Kaydedildi: ' + h.name); return true; } catch (e) { if (!flAbort(e)) toast('Kaydedilemedi: ' + (e.message || e)); return false; } }
            downloadBlob(text, suggested || baseOf(n)); toast('İndirildi: ' + (suggested || baseOf(n))); return true;
        }
        async function flSaveAs() {
            const n = project.active; if (!n || !has(project.files, n)) return toast('Açık dosya yok');
            const c = await pmChoice('Farklı kaydet', '"' + n + '" dosyasını nereye kaydedelim?', ['İptal', 'Projede yeni adla (kopya)', 'Cihaza dosya olarak']);
            if (c === 1) {
                const nn = await askText('Yeni dosya adı', n, 'Klasör de yazabilirsin, örn. sayfalar/ana.html'); if (nn === null) return false;
                const np = cleanPath(nn); if (!np) { toast('Geçersiz dosya adı'); return false; } if (pathConflict(project.files, np, null)) { toast('Bu ada sahip bir dosya ya da klasör zaten var'); return false; }
                setFileContent(np, String(project.files[n])); switchFile(np); toast('Kopya oluşturuldu: ' + np); return true;
            }
            if (c === 2) return flSaveToDevice(n);
            return false;
        }
        // Projeyi, bağlı CSS/JS dosyaları içine gömülü TEK bir HTML dosyası olarak kaydeder.
        function flBundleHtml() {
            const main = has(project.files, 'index.html') ? 'index.html' : Object.keys(project.files).find(f => /\.html?$/i.test(f)); if (!main) return null;
            const dir = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : '', rd = p => { const q = cleanPath(dir + String(p).split(/[?#]/)[0].replace(/^\.\//, '')); return q && has(project.files, q) ? String(project.files[q]) : null; };
            let h = String(project.files[main]);
            h = h.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, m => { const u = /href=["']([^"']+)["']/i.exec(m); if (!u || /^(https?:)?\/\//i.test(u[1])) return m; const t = rd(u[1]); return t === null ? m : '<style>\n' + t.replace(/<\/style/gi, '<\\/style') + '\n</style>'; });
            h = h.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (m, a, s, b) => { if (/^(https?:)?\/\//i.test(s)) return m; const t = rd(s); return t === null ? m : '<script' + a + b + '>\n' + t.replace(/<\/script/gi, '<\\/script') + '\n<\/script>'; });
            return h;
        }
        async function flSaveSingleHtml() {
            const h = flBundleHtml(); if (h === null) return toast('Projede HTML dosyası yok');
            const name = ((project.name || 'proje').replace(/[^\w-]+/g, '-') || 'proje') + '.html';
            if (flFS()) { try { const fh = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'HTML', accept: { 'text/html': ['.html'] } }] }); await flWriteHandle(fh, h); toast('Tek HTML kaydedildi: ' + fh.name); } catch (e) { if (!flAbort(e)) toast('Kaydedilemedi: ' + (e.message || e)); } return; }
            downloadBlob(h, name); toast('Tek HTML dosyası indirildi: ' + name);
        }
        document.addEventListener('keydown', ev => {
            if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && String(ev.key).toLowerCase() === 's') {
                const t = ev.target; if (t && t.closest && t.closest('.ace_editor')) return; // Ace kendi komutunu çalıştırır
                ev.preventDefault(); if (ev.shiftKey) flSaveAs(); else flSave();
            }
        });

        /* ---------------- v84: SAHNE DÜZENLEYİCİ (sürükle-bırak yerleştirme) ---------------- */
        const GS_FILE = 'game/layout.js';
        const GS = { scene: '', W: 360, H: 640, bg: '#222', sc: 1, sel: -1, snap: 8, imgs: {}, drag: null, undo: [], redo: [], lay: { scenes: {} }, q: '', open: false, tdrag: null, saveT: 0 };
        function gsParse(text) {
            const m = /CSGame\.setLayout\((\{[\s\S]*\})\);?\s*$/.exec(String(text || '').trim()); if (!m) return null;
            try { const o = JSON.parse(m[1]); if (!o || typeof o !== 'object' || typeof o.scenes !== 'object' || Array.isArray(o.scenes)) return null; return o; } catch (e) { return null; }
        }
        function gsSource(lay) {
            const sc = Object.keys(lay.scenes).filter(k => lay.scenes[k].length);
            return '// game/layout.js: sahne düzenleyicide yerleştirilen nesneler (konumlar). Sahne düzenleyiciden ya da AI ile değiştirilir.\n// x,y = nesnenin ORTASI; w,h = boyut; r = derece; f = 1 ayna; al = saydamlık 0-1; z = "alt" (oyunun altında) ya da "ust" (üstünde); id = koddan g.obj("id") ile ulaşmak için.\nCSGame.setLayout({"scenes":{\n' + sc.map(k => JSON.stringify(k) + ':[\n' + lay.scenes[k].map(i => JSON.stringify(i)).join(',\n') + '\n]').join(',\n') + '\n}});\n';
        }
        function gsRead() {
            if (!has(project.files, GS_FILE)) return { scenes: {} };
            const o = gsParse(fileText(GS_FILE)); if (!o) { GS.bad = true; return { scenes: {} }; } GS.bad = false;
            Object.keys(o.scenes).forEach(k => { if (!Array.isArray(o.scenes[k])) o.scenes[k] = []; });
            return o;
        }
        function gsInfo() {
            const src = Object.keys(project.files).filter(f => /\.(js|jsx|html)$/i.test(f) && !GM_HIDE.test(f) && f !== GS_FILE).map(f => String(fileText(f))).join('\n');
            const scenes = []; src.replace(/\.scene\(\s*['"]([\w-]+)['"]/g, (m, n) => { if (!scenes.includes(n)) scenes.push(n); return m; });
            const d = /width\s*:\s*(\d{2,4})\s*,\s*height\s*:\s*(\d{2,4})/.exec(src), b = /\bbg\s*:\s*['"]([#\w(),.% ]{3,30})['"]/.exec(src);
            return { scenes, W: d ? +d[1] : 360, H: d ? +d[2] : 640, bg: b ? b[1] : '#222' };
        }
        function gsItems() { const k = GS.scene; if (!GS.lay.scenes[k]) GS.lay.scenes[k] = []; return GS.lay.scenes[k]; }
        function gsPush() { GS.undo.push(JSON.stringify(GS.lay)); if (GS.undo.length > 60) GS.undo.shift(); GS.redo.length = 0; gsBtns(); }
        function gsApply(s) { GS.lay = JSON.parse(s); GS.sel = -1; gsDirty(); gsRender(); }
        function gsUndo() { if (!GS.undo.length) return; GS.redo.push(JSON.stringify(GS.lay)); gsApply(GS.undo.pop()); gsBtns(); }
        function gsRedo() { if (!GS.redo.length) return; GS.undo.push(JSON.stringify(GS.lay)); gsApply(GS.redo.pop()); gsBtns(); }
        function gsBtns() { const u = $('gsUndo'), r = $('gsRedo'); if (u) u.disabled = !GS.undo.length; if (r) r.disabled = !GS.redo.length; }
        function gsDirty() { clearTimeout(GS.saveT); GS.saveT = setTimeout(gsPersist, 350); }
        function gsPersist() {
            clearTimeout(GS.saveT); if (!project.game) return;
            if (gmLibOld()) putFile('cs-game.js', gmLibSource());
            putFile(GS_FILE, gsSource(GS.lay));
            if (has(project.files, 'index.html')) { const h = String(fileText('index.html')); if (!/game\/layout\.js/.test(h)) { const t = '<script src="game/layout.js"><\/script>\n'; putFile('index.html', /<script[^>]*src=["']game\/sounds\.js["'][^>]*><\/script>\s*/i.test(h) ? h.replace(/(<script[^>]*src=["']game\/sounds\.js["'][^>]*><\/script>\s*)/i, '$1' + t) : /<script[^>]*src=["']game\.js["']/i.test(h) ? h.replace(/(<script[^>]*src=["']game\.js["'])/i, t + '$1') : h.replace(/<\/body>/i, t + '</body>')); } }
            scheduleSave(); renderFiles(); gsMsg('✓ Kaydedildi (game/layout.js)');
        }
        function gsMsg(t, bad) { const m = $('gsMsg'); if (m) { m.textContent = t || ''; m.className = 'text-[11px] min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-emerald-300'); } }
        function gsUniq(base) { const all = new Set(); Object.keys(GS.lay.scenes).forEach(k => GS.lay.scenes[k].forEach(i => all.add(i.id))); let n = 1, id; do { id = base + n++; } while (all.has(id)); return id; }
        function gsImg(name) {
            if (GS.imgs[name] !== undefined) return GS.imgs[name]; GS.imgs[name] = null;
            const r = gmReadAssets(); let d = r.map && r.map[name]; if (d && d.k === 'anim') d = r.map[(d.frames || [])[0]];
            if (d) gmToCanvas(d).then(c => { GS.imgs[name] = c; if (GS.open) gsDraw(); }).catch(() => { GS.imgs[name] = false; });
            return null;
        }
        function gsOpen() {
            if (!project.game) { gmOpen(); gmTab('sablon'); gmMsg('Sahne düzenleyici oyun projeleri içindir: önce bir şablonla başla ya da Varlıklar sekmesinden "Bu projeyi oyun yap" de.', true); return; }
            try { gmClose(); } catch (e) {}
            if (gmLibOld()) putFile('cs-game.js', gmLibSource());
            try { wsSceneDockPre(); } catch (e) {}
            const inf = gsInfo(); GS.W = inf.W; GS.H = inf.H; GS.bg = inf.bg; GS.lay = gsRead(); GS.undo = []; GS.redo = []; GS.sel = -1; GS.imgs = {};
            const sc = $('gsScene'); sc.textContent = ''; [['*', 'Tüm sahneler'], ...inf.scenes.map(s => [s, 'Sahne: ' + s])].forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sc.appendChild(o); });
            GS.scene = inf.scenes[0] || '*'; sc.value = GS.scene; GS.open = true; glShow('gsPanel', true); gsBtns(); gsTray(); gsRender(); gsMsg(GS.bad ? 'game/layout.js biçimi bozuktu; boş sahneyle başlandı (kaydedersen yenilenir).' : '', GS.bad);
            gsFit(); gsDraw(); requestAnimationFrame(() => { gsFit(); gsDraw(); const cv = $('gsCv'); if (cv) cv.focus(); });
            try { wsSceneDockPost(); } catch (e) {}
        }
        function gsClose() { try { gsTestClose(); } catch (e) {} gsPersist(); GS.open = false; glShow('gsPanel', false); try { wsSceneDockClose(); } catch (e) {} }
        function gsSetScene(v) { GS.scene = v; GS.sel = -1; gsRender(); }
        function gsFit() {
            const st = $('gsStage'), cv = $('gsCv'); if (!st || !cv) return; const aw = Math.max(120, st.clientWidth - 8), ah = Math.max(120, st.clientHeight - 8);
            GS.sc = Math.min(aw / GS.W, ah / GS.H); const dpr = Math.min(2, window.devicePixelRatio || 1);
            cv.style.width = Math.round(GS.W * GS.sc) + 'px'; cv.style.height = Math.round(GS.H * GS.sc) + 'px'; cv.width = Math.round(GS.W * GS.sc * dpr); cv.height = Math.round(GS.H * GS.sc * dpr); GS.dpr = dpr;
        }
        function gsOrder() { const a = gsItems(), idx = a.map((_, i) => i); return idx.filter(i => a[i].z === 'alt').concat(idx.filter(i => a[i].z !== 'alt')); }
        function gsDraw() {
            const cv = $('gsCv'); if (!cv || !GS.open) return; const x = cv.getContext('2d'), s = GS.sc * (GS.dpr || 1); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = GS.bg; try { x.fillRect(0, 0, cv.width, cv.height); } catch (e) {}
            if (GS.snap > 1) { x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 1; const st = GS.snap * s; if (st >= 6) { x.beginPath(); for (let i = GS.snap; i < GS.W; i += GS.snap) { x.moveTo(i * s, 0); x.lineTo(i * s, cv.height); } for (let j = GS.snap; j < GS.H; j += GS.snap) { x.moveTo(0, j * s); x.lineTo(cv.width, j * s); } x.stroke(); } }
            x.strokeStyle = 'rgba(255,255,255,.25)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(cv.width / 2, 0); x.lineTo(cv.width / 2, cv.height); x.moveTo(0, cv.height / 2); x.lineTo(cv.width, cv.height / 2); x.stroke(); x.setLineDash([]);
            const a = gsItems(); gsOrder().forEach(i => {
                const it = a[i], im = gsImg(it.a); x.save(); x.globalAlpha = it.al == null ? 1 : it.al; x.translate(it.x * s, it.y * s); x.rotate((it.r || 0) * Math.PI / 180); x.scale(it.f ? -1 : 1, 1); x.imageSmoothingEnabled = false;
                if (im) x.drawImage(im, -it.w * s / 2, -it.h * s / 2, it.w * s, it.h * s); else { x.fillStyle = 'rgba(239,68,68,.35)'; x.fillRect(-it.w * s / 2, -it.h * s / 2, it.w * s, it.h * s); x.fillStyle = '#fff'; x.font = '12px sans-serif'; x.textAlign = 'center'; x.fillText(im === false ? '?' : '…', 0, 4); }
                x.restore();
            });
            const it = a[GS.sel]; if (it) { x.save(); x.translate(it.x * s, it.y * s); x.rotate((it.r || 0) * Math.PI / 180); x.strokeStyle = '#38bdf8'; x.lineWidth = 2; x.setLineDash([6, 3]); x.strokeRect(-it.w * s / 2, -it.h * s / 2, it.w * s, it.h * s); x.setLineDash([]); x.fillStyle = '#38bdf8'; const hs = 7 * (GS.dpr || 1); x.fillRect(it.w * s / 2 - hs, it.h * s / 2 - hs, hs * 2, hs * 2); x.restore(); }
        }
        function gsPt(ev) { const cv = $('gsCv'), r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / GS.sc, y: (ev.clientY - r.top) / GS.sc }; }
        function gsLocal(it, p) { const a = -(it.r || 0) * Math.PI / 180, dx = p.x - it.x, dy = p.y - it.y; let lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); if (it.f) lx = -lx; return { x: lx, y: ly }; }
        function gsHit(p) { const a = gsItems(), o = gsOrder().reverse(); for (const i of o) { const l = gsLocal(a[i], p); if (Math.abs(l.x) <= a[i].w / 2 && Math.abs(l.y) <= a[i].h / 2) return i; } return -1; }
        function gsHandle(p) { const it = gsItems()[GS.sel]; if (!it) return false; const l = gsLocal(it, p), r = Math.min(14 / GS.sc, Math.min(it.w, it.h) * 0.3); return Math.abs(l.x - it.w / 2) <= r && Math.abs(l.y - it.h / 2) <= r; }
        const gsSn = v => GS.snap > 1 ? Math.round(v / GS.snap) * GS.snap : Math.round(v);
        function gsDown(ev) {
            const p = gsPt(ev), a = gsItems(); ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId);
            if (gsHandle(p)) { gsPush(); GS.drag = { m: 'size', it: a[GS.sel], p0: p, w0: a[GS.sel].w, h0: a[GS.sel].h }; return; }
            const i = gsHit(p); GS.sel = i; if (i >= 0) { gsPush(); GS.drag = { m: 'move', it: a[i], dx: a[i].x - p.x, dy: a[i].y - p.y, moved: false }; } gsProps(); gsDraw(); gsListSel();
        }
        function gsMove(ev) {
            const d = GS.drag; if (!d) return; const p = gsPt(ev), it = d.it;
            if (d.m === 'move') { it.x = gsSn(p.x + d.dx); it.y = gsSn(p.y + d.dy); d.moved = true; }
            else { const l = gsLocal(it, p); const w = Math.max(4, gsSn(Math.abs(l.x) * 2)); if ($('gsKeep').checked) { it.h = Math.max(4, Math.round(w * d.h0 / d.w0)); } else it.h = Math.max(4, gsSn(Math.abs(l.y) * 2)); it.w = w; }
            gsProps(true); gsDraw();
        }
        function gsUp() { const d = GS.drag; GS.drag = null; if (d) { if (d.m === 'move' && !d.moved) { GS.undo.pop(); gsBtns(); } else gsDirty(); } }
        function gsAdd(name, x, y) {
            const r = gmReadAssets(), d = r.map && r.map[name]; if (!d) return; const a = gsItems(); let w = d.w || 32, h = d.h || 32; if (d.k === 'grid') { h = d.rows.length * 2; w = (d.rows[0] || '').length * 2; } if (d.k === 'anim') { const f = r.map[(d.frames || [])[0]] || {}; w = f.w || 32; h = f.h || 32; if (f.k === 'grid') { h = f.rows.length * 2; w = (f.rows[0] || '').length * 2; } }
            const m = Math.max(w, h); if (m > GS.W / 3) { w = Math.round(w * (GS.W / 3) / m); h = Math.round(h * (GS.W / 3) / m); } w = Math.max(8, w); h = Math.max(8, h);
            gsPush(); a.push({ id: gsUniq(name.slice(0, 12)), a: name, x: gsSn(x == null ? GS.W / 2 : Math.max(0, Math.min(GS.W, x))), y: gsSn(y == null ? GS.H / 2 : Math.max(0, Math.min(GS.H, y))), w, h, r: 0, z: 'ust' }); GS.sel = a.length - 1; gsRender(); gsDirty(); gsMsg('Eklendi: ' + name + ' — sürükleyerek taşı, köşesinden büyüt.');
        }
        function gsTray() {
            const box = $('gsTray'); box.textContent = ''; const r = gmReadAssets(), q = GS.q.toLowerCase(); const names = Object.keys(r.map || {}).filter(n => !q || n.toLowerCase().includes(q) || String((r.map[n] || {}).label || '').toLowerCase().includes(q));
            if (!names.length) { const e = document.createElement('div'); e.className = 'text-gray-400 col-span-full'; e.textContent = Object.keys(r.map || {}).length ? 'Eşleşen varlık yok.' : 'Projede varlık yok. "Varlıklar" sekmesinden ekle ya da bir görseli buraya sürükle.'; box.appendChild(e); return; }
            names.forEach(n => {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'flex flex-col items-center gap-0.5 p-1 rounded-lg border border-vscode-border hover:border-sky-400 text-[10px] text-gray-300 min-w-0'; b.style.touchAction = 'none'; b.setAttribute('aria-label', n + ' varlığını sahneye ekle (sürükle ya da dokun)'); b.dataset.name = n;
                b.appendChild(gmThumb(r.map[n], 44)); const s = document.createElement('span'); s.className = 'truncate w-full text-center'; s.textContent = n; b.appendChild(s);
                b.addEventListener('pointerdown', ev => gsTrayDown(ev, n)); b.addEventListener('click', ev => { if (ev.detail === 0) gsAdd(n); }); box.appendChild(b);
            });
        }
        function gsTrayDown(ev, n) {
            if (ev.button > 0) return; const g = document.createElement('div'); g.style.cssText = 'position:fixed;z-index:200;pointer-events:none;opacity:.85;width:48px;height:48px;left:' + (ev.clientX - 24) + 'px;top:' + (ev.clientY - 24) + 'px'; const r = gmReadAssets(); g.appendChild(gmThumb(r.map[n], 48)); document.body.appendChild(g);
            GS.tdrag = { n, g, x0: ev.clientX, y0: ev.clientY, moved: false };
            const mv = e => { const t = GS.tdrag; if (!t) return; t.g.style.left = (e.clientX - 24) + 'px'; t.g.style.top = (e.clientY - 24) + 'px'; if (Math.abs(e.clientX - t.x0) + Math.abs(e.clientY - t.y0) > 6) t.moved = true; };
            const up = e => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cn); const t = GS.tdrag; GS.tdrag = null; if (!t) return; t.g.remove(); const cv = $('gsCv'), rc = cv.getBoundingClientRect(); const inside = e.clientX >= rc.left && e.clientX <= rc.right && e.clientY >= rc.top && e.clientY <= rc.bottom; if (inside && t.moved) gsAdd(t.n, (e.clientX - rc.left) / GS.sc, (e.clientY - rc.top) / GS.sc); else if (!t.moved) gsAdd(t.n); };
            const cn = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cn); const t = GS.tdrag; GS.tdrag = null; if (t) t.g.remove(); };
            window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cn);
        }
        async function gsFileDrop(ev) {
            ev.preventDefault(); const files = [...(ev.dataTransfer && ev.dataTransfer.files || [])].filter(f => /^image\//.test(f.type) || /\.svg$/i.test(f.name)); if (!files.length) return; const p = gsPt(ev), r = gmReadAssets(); if (r.err) return gsMsg(r.err, true);
            let last = '', bad = []; for (const f of files) { try { const d = await gmImportFile(f); const n = gmUniqueName(f.name, r.map); r.map[n] = Object.assign({ cat: 'Benim', label: n }, d); last = n; gsPushName = n; } catch (e) { bad.push(e.message); } }
            if (last) { gmWriteAssets(r.map); GS.imgs = {}; gsTray(); gsAdd(last, p.x, p.y); } if (bad.length) gsMsg('⚠ ' + bad.join(' · '), true);
        }
        let gsPushName = '';
        function gsRender() { gsDraw(); gsProps(); gsList(); }
        function gsList() {
            const box = $('gsList'); box.textContent = ''; const a = gsItems(); if (!a.length) { const e = document.createElement('div'); e.className = 'text-gray-400'; e.textContent = 'Bu sahnede nesne yok. Soldaki varlıklardan birini sahneye sürükle.'; box.appendChild(e); return; }
            a.forEach((it, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.className = 'w-full text-left px-2 py-1 rounded ' + (i === GS.sel ? 'bg-sky-800 text-white' : 'bg-vscode-header text-gray-200 hover:bg-vscode-border'); b.textContent = it.id + ' · ' + it.a + ' (' + Math.round(it.x) + ',' + Math.round(it.y) + ')' + (it.z === 'alt' ? ' · altta' : ''); b.setAttribute('aria-pressed', i === GS.sel ? 'true' : 'false'); b.onclick = () => { GS.sel = i; gsRender(); }; box.appendChild(b); });
        }
        function gsListSel() { gsList(); }
        function gsProps(quick) {
            const it = gsItems()[GS.sel], box = $('gsProps'); $('gsNoSel').classList.toggle('hidden', !!it); box.classList.toggle('hidden', !it); if (!it) return;
            const set = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = v; };
            set('gsId', it.id); set('gsX', Math.round(it.x)); set('gsY', Math.round(it.y)); set('gsW', Math.round(it.w)); set('gsH', Math.round(it.h)); set('gsR', Math.round(it.r || 0)); set('gsRn', Math.round(it.r || 0)); set('gsAl', it.al == null ? 1 : it.al); $('gsF').checked = !!it.f; $('gsZ').value = it.z === 'alt' ? 'alt' : 'ust';
            if (!quick) { const sel = $('gsA'); if (!sel.options.length || sel.dataset.v !== String(Object.keys((gmReadAssets().map) || {}).length)) { sel.textContent = ''; const nm = Object.keys(gmReadAssets().map || {}); nm.forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); }); sel.dataset.v = String(nm.length); } $('gsA').value = it.a; }
        }
        function gsEdit(k, raw) {
            const it = gsItems()[GS.sel]; if (!it) return; gsPush(); const n = parseFloat(raw);
            if (k === 'id') { const v = String(raw).replace(/[^\w-]/g, '').slice(0, 24); if (v) it.id = v; }
            else if (k === 'a') { it.a = String(raw); }
            else if (k === 'z') { it.z = raw === 'alt' ? 'alt' : 'ust'; }
            else if (k === 'f') { it.f = raw ? 1 : 0; }
            else if (!isNaN(n)) { if (k === 'x' || k === 'y') it[k] = Math.max(-GS.W, Math.min(GS.W * 2, n)); else if (k === 'w' || k === 'h') it[k] = Math.max(2, Math.min(2000, n)); else if (k === 'r') it.r = Math.max(-360, Math.min(360, n)); else if (k === 'al') it.al = Math.max(0, Math.min(1, n)); }
            gsDirty(); gsDraw(); gsProps(true); gsList();
        }
        function gsAct(k) {
            const a = gsItems(), i = GS.sel, it = a[i]; if (!it && k !== 'undo') return;
            if (k === 'dup') { gsPush(); a.push(Object.assign({}, it, { id: gsUniq(it.a.slice(0, 12)), x: it.x + 16, y: it.y + 16 })); GS.sel = a.length - 1; }
            else if (k === 'del') { gsPush(); a.splice(i, 1); GS.sel = -1; }
            else if (k === 'front' && i < a.length - 1) { gsPush(); a.push(a.splice(i, 1)[0]); GS.sel = a.length - 1; }
            else if (k === 'back' && i > 0) { gsPush(); a.unshift(a.splice(i, 1)[0]); GS.sel = 0; }
            else if (k === 'center') { gsPush(); it.x = GS.W / 2; it.y = GS.H / 2; }
            else if (k === 'centerx') { gsPush(); it.x = GS.W / 2; }
            gsDirty(); gsRender();
        }
        function gsKey(ev) {
            const it = gsItems()[GS.sel]; const st = ev.shiftKey ? GS.snap > 1 ? GS.snap : 8 : 1;
            if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? gsRedo() : gsUndo(); return; }
            if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'd') { ev.preventDefault(); gsAct('dup'); return; }
            if (!it) return; const mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[ev.key];
            if (mv) { ev.preventDefault(); gsPush(); it.x += mv[0]; it.y += mv[1]; gsDirty(); gsDraw(); gsProps(true); gsList(); }
            else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); gsAct('del'); }
        }
        function gsRun() { gsPersist(); try { runOrCompileCode({ manual: true }); } catch (e) {} gsClose(); try { switchTab('preview'); } catch (e) {} toast('Oyun önizlemede çalışıyor'); }
        window.addEventListener('resize', () => { if (GS.open) { gsFit(); gsDraw(); } });
        // AI/ses ajanı için: yerleşimi AI'ya anlatan kısa özet
        function gsDoc() {
            if (!project.game) return ''; const lay = has(project.files, GS_FILE) ? gsParse(fileText(GS_FILE)) : null, inf = gsInfo();
            const cur = lay ? JSON.stringify(lay.scenes) : '{}';
            return ' SAHNE YERLEŞİMİ (sürükle-bırak düzenleyicinin dosyası): game/layout.js içinde CSGame.setLayout({"scenes":{"sahneAdı":[{"id":"agac1","a":"varlikAdı","x":100,"y":200,"w":32,"h":32,"r":0,"f":0,"al":1,"z":"ust"}]}}); biçimi vardır (x,y nesnenin ORTASI, oyun ekranı ' + inf.W + '×' + inf.H + '; r derece; f=1 aynalar; z "alt" = oyunun arkasına, "ust" = önüne çizilir; "*" anahtarı tüm sahnelerde gösterilir; sahne adları: ' + (inf.scenes.join(', ') || 'oyun') + '). Motor bu nesneleri kendiliğinden çizer; kodda g.obj("id") ile canlı nesneye ulaşılır (x,y değiştirilebilir). Kullanıcı "şuraya ağaç koy / şunu sola taşı / büyüt / sil" derse game/layout.js dosyasını AYNI biçimle, TAMAMEN yazarak güncelle (JSON geçerli olmalı, yalnız mevcut varlık adları kullanılmalı). Şu anki yerleşim: ' + (cur.length > 2500 ? cur.slice(0, 2500) + '…' : cur) + '.';
        }

