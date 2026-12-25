        /* ================= BİÇİMLENDİR + DENETLE (v57) =================
           Prettier (JS/JSX, JSON, CSS, HTML) bir Worker içinde çalışır; kütüphane ilk kullanımda indirilip IndexedDB'de saklanır,
           sonra çevrimdışı da çalışır. Arduino/C++ için yalnız girintiyi düzelten kendi aracım var (kod belirteçleri değişmez). */
        const FMT_VER = '3.3.3';
        const FMT_LIBS = ['standalone.js', 'plugins/babel.js', 'plugins/estree.js', 'plugins/postcss.js', 'plugins/html.js'].map(f => ({ f, urls: ['https://cdn.jsdelivr.net/npm/prettier@' + FMT_VER + '/' + f, 'https://unpkg.com/prettier@' + FMT_VER + '/' + f] }));
        const FMT_PARSER = { js: 'babel', mjs: 'babel', cjs: 'babel', jsx: 'babel', json: 'json', css: 'css', html: 'html', htm: 'html' };
        const FMT_CPP = ['ino', 'cpp', 'c', 'h', 'hpp', 'cc'];
        let FMT = { worker: null, ready: null, id: 0, wait: {}, err: '' };
        async function fmtTexts() {
            const out = [];
            for (const lib of FMT_LIBS) {
                let text = null;
                try { text = await idbGet(lib.urls[0]); } catch (e) {}
                if (!(typeof text === 'string' && text.length > 1000)) {
                    for (const u of lib.urls) {
                        try { const r = await fetch(u); if (!r.ok) continue; const t = await r.text(); if (t.length < 1000) continue; text = t; try { await idbPut(lib.urls[0], t); } catch (e) {} break; } catch (e) {}
                    }
                }
                if (!(typeof text === 'string' && text.length > 1000)) throw new Error('Biçimlendirici (Prettier) indirilemedi. İnternete bağlanıp bir kez dene; sonra çevrimdışı da çalışır.');
                out.push(text);
            }
            return out;
        }
        function fmtWorker() {
            if (FMT.ready) return FMT.ready;
            FMT.ready = (async () => {
                const texts = await fmtTexts();
                const handler = "\n;self.onmessage=async function(e){var d=e.data;try{var P=self.prettierPlugins;var out=await self.prettier.format(d.code,{parser:d.parser,plugins:[P.babel,P.estree,P.postcss,P.html],tabWidth:2,printWidth:100,endOfLine:'lf'});self.postMessage({id:d.id,out:out});}catch(x){var l=x&&x.loc&&x.loc.start?x.loc.start:null;self.postMessage({id:d.id,err:String((x&&x.message)||x).split('\\n')[0],line:l?l.line:(x&&x.line)||0,col:l?l.column:(x&&x.column)||0});}};";
                const url = URL.createObjectURL(new Blob([texts.join(';\n') + handler], { type: 'text/javascript' }));
                const w = new Worker(url);
                w.onmessage = e => { const r = FMT.wait[e.data.id]; if (r) { delete FMT.wait[e.data.id]; r(e.data); } };
                w.onerror = e => { Object.keys(FMT.wait).forEach(k => { const r = FMT.wait[k]; delete FMT.wait[k]; r({ err: 'Biçimlendirici çalışmadı: ' + (e.message || 'bilinmeyen hata'), line: 0, col: 0 }); }); };
                FMT.worker = w; return w;
            })().catch(e => { FMT.ready = null; throw e; });
            return FMT.ready;
        }
        async function fmtPretty(code, parser) {
            const w = await fmtWorker();
            return await new Promise(res => {
                const id = ++FMT.id; const t = setTimeout(() => { delete FMT.wait[id]; res({ err: 'Zaman aşımı (kod çok büyük olabilir).', line: 0, col: 0 }); }, 25000);
                FMT.wait[id] = r => { clearTimeout(t); res(r); };
                w.postMessage({ id, code, parser });
            });
        }
        // Arduino/C++: yalnız satır başı boşluğunu yeniden kurar. Belirteçler değişmez (aşağıda doğrulanır).
        function fmtCpp(code) {
            const lines = code.replace(/\r\n?/g, '\n').split('\n'); const out = []; let depth = 0, inBlock = false; const caseAt = {};
            for (let ln = 0; ln < lines.length; ln++) {
                const raw = lines[ln].replace(/[ \t]+$/, ''), t = raw.trim();
                if (inBlock) { out.push(raw); const k = raw.indexOf('*/'); if (k >= 0) { inBlock = false; } continue; }
                if (!t) { out.push(''); continue; }
                if (t[0] === '#') { out.push(t); continue; }
                // satırı tara: dize/yorum dışındaki parantezleri say
                let opens = 0, closes = 0, lead = 0, seenCode = false, i = 0, block = false;
                for (; i < t.length; i++) {
                    const c = t[i], n = t[i + 1];
                    if (c === '/' && n === '/') break;
                    if (c === '/' && n === '*') { const k = t.indexOf('*/', i + 2); if (k < 0) { block = true; break; } i = k + 1; continue; }
                    if (c === '"' || c === "'") { const q = c; i++; while (i < t.length && t[i] !== q) { if (t[i] === '\\') i++; i++; } seenCode = true; continue; }
                    if ('([{'.includes(c)) { opens++; seenCode = true; }
                    else if (')]}'.includes(c)) { closes++; if (!seenCode) lead++; seenCode = true; }
                    else if (!/\s/.test(c)) seenCode = true;
                }
                if (t[0] === '/' && t[1] === '*' && block) { out.push('  '.repeat(Math.max(0, depth)) + t); inBlock = true; continue; }
                const eff = Math.max(0, depth - lead);
                Object.keys(caseAt).forEach(k => { if (+k > eff) delete caseAt[k]; });
                const isLabel = /^(case\b[^;]*|default)\s*:/.test(t) && !/^[\w]+\s*::/.test(t);
                let ind = eff + (!isLabel && caseAt[eff] ? 1 : 0);
                if (isLabel) caseAt[eff] = true;
                out.push('  '.repeat(ind) + t);
                depth = Math.max(0, depth + opens - closes);
                if (block) inBlock = true;
            }
            const res = out.join('\n');
            const strip = s => s.replace(/\s+/g, '');
            if (strip(res) !== strip(code)) throw new Error('Girinti düzenleyici kodun içeriğini değiştirecekti; güvenlik için vazgeçildi.');
            return res;
        }
        function fmtLineFromMsg(msg) { const m = /(?:satır|line)\s*(\d+)/i.exec(msg); return m ? +m[1] : 0; }
        // Tek dosyayı denetler. Dönüş: [{line,col,msg,level}]
        async function lintFile(name, code, opts) {
            opts = opts || {}; const ext = extOf(name), probs = [];
            if (code.length > 600000) return [{ line: 0, col: 0, msg: 'Dosya çok büyük, denetlenmedi.', level: 'warn' }];
            if (FMT_CPP.includes(ext)) {
                const b = csBalance(code); if (b) probs.push({ line: fmtLineFromMsg(b), col: 0, msg: b, level: 'err' });
                if (ext === 'ino') { if (!/\bvoid\s+setup\s*\(/.test(code)) probs.push({ line: 1, col: 0, msg: 'setup() bulunamadı: Arduino programında "void setup()" gerekir.', level: 'warn' }); if (!/\bvoid\s+loop\s*\(/.test(code)) probs.push({ line: 1, col: 0, msg: 'loop() bulunamadı: Arduino programında "void loop()" gerekir.', level: 'warn' }); }
                return probs;
            }
            const parser = FMT_PARSER[ext]; if (!parser) return probs;
            let viaPretty = false;
            if (!opts.basic) {
                try { const r = await fmtPretty(code, parser); viaPretty = true; if (r.err) probs.push({ line: r.line || 0, col: (r.col || 0), msg: r.err.replace(/\s*\(\d+:\d+\)\s*$/, ''), level: 'err' }); }
                catch (e) { opts.note = e.message; }
            }
            if (!viaPretty || (ext === 'json' && !probs.length)) {   // temel yedek denetim (Prettier yok) · JSON her zaman katı sınanır (Prettier sondaki virgülü hoş görür)
                if (ext === 'json') { try { JSON.parse(code); } catch (e) { const m = /position\s+(\d+)/.exec(e.message); let line = 0; if (m) line = code.slice(0, +m[1]).split('\n').length; else line = fmtLineFromMsg(e.message); probs.push({ line, col: 0, msg: 'JSON hatası: ' + e.message, level: 'err' }); } }
                else if (ext === 'js' || ext === 'mjs' || ext === 'cjs') { const m = csJsSyntax(code); if (m) probs.push({ line: 0, col: 0, msg: m, level: 'err' }); }
                else { const b = csBalance(code.replace(/<[^>]*>/g, ' ')); if (b && ext !== 'html' && ext !== 'htm') probs.push({ line: fmtLineFromMsg(b), col: 0, msg: b, level: 'err' }); }
            }
            return probs;
        }
        function lintClose() { const p = document.getElementById('lintPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function lintGo(name, line, col) {
            lintClose(); if (!has(project.files, name)) return;
            if (project.active !== name) switchFile(name);
            try { editor.gotoLine(Math.max(1, line || 1), Math.max(0, (col || 1) - 1), true); editor.focus(); } catch (e) {}
        }
        function lintShow(results, note) {
            const list = document.getElementById('lintList'); list.textContent = '';
            const total = results.reduce((a, r) => a + r.probs.length, 0), errs = results.reduce((a, r) => a + r.probs.filter(p => p.level === 'err').length, 0);
            document.getElementById('lintSummary').textContent = total ? ('🔴 ' + errs + ' hata, ' + (total - errs) + ' uyarı · ' + results.length + ' dosya denetlendi.') : ('✅ Sorun bulunmadı · ' + results.length + ' dosya denetlendi.') + (note ? ' ' + note : '');
            if (total && note) { const li = document.createElement('li'); li.className = 'text-amber-300'; li.textContent = '⚠ ' + note; list.appendChild(li); }
            results.forEach(r => r.probs.forEach(p => {
                const li = document.createElement('li'), b = document.createElement('button');
                b.type = 'button'; b.className = 'w-full text-left px-2 py-1.5 rounded border border-vscode-border hover:bg-vscode-hover text-gray-200';
                b.textContent = (p.level === 'err' ? '🔴 ' : '🟡 ') + r.name + (p.line ? ':' + p.line + (p.col ? ':' + p.col : '') : '') + ' — ' + p.msg;
                b.onclick = () => lintGo(r.name, p.line, p.col); li.appendChild(b); list.appendChild(li);
            }));
            const pnl = document.getElementById('lintPanel'); pnl.classList.remove('hidden'); pnl.classList.add('flex');
        }
        async function lintProject() {
            const names = Object.keys(project.files).filter(n => FMT_PARSER[extOf(n)] || FMT_CPP.includes(extOf(n)));
            toast('🔍 Proje denetleniyor…'); const results = []; const o = {};
            for (const n of names) results.push({ name: n, probs: await lintFile(n, String(project.files[n] || ''), o) });
            lintShow(results, o.note ? 'Prettier indirilemediği için yalnızca temel denetim yapıldı. (' + o.note + ')' : '');
            return results;
        }
        // Ortak çekirdek: {out} ya da {err,line,col}. Hem düğme hem AI ajanı kullanır.
        async function fmtText(name, code) {
            const ext = extOf(name);
            if (FMT_CPP.includes(ext)) { try { return { out: fmtCpp(code), how: 'girinti' }; } catch (e) { return { err: e.message, line: 0, col: 0 }; } }
            if (FMT_PARSER[ext]) { const r = await fmtPretty(code, FMT_PARSER[ext]); return r.err ? { err: r.err.replace(/\s*\(\d+:\d+\)\s*$/, ''), line: r.line || 0, col: r.col || 0 } : { out: r.out, how: 'Prettier' }; }
            return { err: 'Bu dosya türü (' + (ext || 'uzantısız') + ') için biçimlendirici yok. Destek: JS/JSX, JSON, CSS, HTML, Arduino/C++.', line: 0, col: 0, unsupported: true };
        }
        async function fmtCurrent() {
            const name = project.active; if (!name) return;
            const ext = extOf(name), s = getSession(name), code = s.getValue();
            let out;
            try {
                if (FMT_CPP.includes(ext)) out = fmtCpp(code);
                else if (FMT_PARSER[ext]) {
                    toast('✨ Biçimlendiriliyor…');
                    const r = await fmtPretty(code, FMT_PARSER[ext]);
                    if (r.err) { lintShow([{ name, probs: [{ line: r.line || 0, col: r.col || 0, msg: r.err.replace(/\s*\(\d+:\d+\)\s*$/, ''), level: 'err' }] }]); toast('Biçimlendirilemedi: kodda söz dizimi hatası var.'); return false; }
                    out = r.out;
                } else { toast('Bu dosya türü (' + (ext || 'uzantısız') + ') için biçimlendirici yok. Destek: JS/JSX, JSON, CSS, HTML, Arduino/C++.'); return false; }
            } catch (e) { toast('Biçimlendirilemedi: ' + e.message); return false; }
            if (out === code) { toast('✓ Kod zaten düzenli.'); return true; }
            const pos = editor.session === s ? editor.getCursorPosition() : null;
            s.doc.setValue(out);   // tek geri alma adımı olarak kayıtlanır (Ctrl+Z ile eski haline dönülür)
            if (pos) { try { editor.gotoLine(Math.min(pos.row + 1, s.getLength()), pos.column); } catch (e) {} }
            toast('✨ Biçimlendirildi' + (FMT_CPP.includes(ext) ? ' (girinti)' : ' (Prettier)') + ' · Ctrl+Z ile geri al');
            return true;
        }
        async function fmtPrefetch() { try { await fmtTexts(); return true; } catch (e) { return false; } }

        /* ================= ŞABLON MARKETİ (v58) =================
           1) Şablonlarım: açık projeyi şablon olarak kaydet / JSON olarak dışa-içe aktar (cihazda saklanır).
           2) Market kaynakları: GitHub deposu ("kullanici/depo[@dal]") ya da doğrudan https .json bağlantısı.
              Depoda kökte codestudio-market.json bulunur; şablonlar yalnız dosya olarak indirilir, hiçbir kod kendiliğinden çalıştırılmaz. */
        const MKT = { src: [], idx: {}, user: [], busy: {}, loaded: false };
        const MKT_LIM = { files: 40, file: 300000, total: 2000000, tpls: 100, user: 50 };
        function mktParseSrc(txt) {
            txt = String(txt || '').trim(); let m;
            if (/^https:\/\/[^\s]+\.json(\?[^\s]*)?$/i.test(txt) && txt.length < 300) { const base = txt.replace(/[?#].*$/, '').replace(/[^/]*$/, ''); return { key: txt, kind: 'url', url: txt, base, label: txt.replace(/^https:\/\//, '').slice(0, 60) }; }
            if ((m = /^([A-Za-z0-9][\w.-]{0,38})\/([\w.-]{1,100})(?:@([\w.\/-]{1,60}))?$/.exec(txt))) { const br = m[3] || 'main', base = 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + br + '/'; return { key: m[1] + '/' + m[2] + '@' + br, kind: 'gh', url: base + 'codestudio-market.json', base, label: m[1] + '/' + m[2] + (m[3] ? '@' + m[3] : '') }; }
            return null;
        }
        function mktLoadSrc() { try { const a = JSON.parse(localStorage.getItem('codestudio_mktsrc') || '[]'); MKT.src = (Array.isArray(a) ? a : []).map(mktParseSrc).filter(Boolean).slice(0, 10); } catch (e) { MKT.src = []; } }
        function mktSaveSrc() { try { localStorage.setItem('codestudio_mktsrc', JSON.stringify(MKT.src.map(s => s.key.replace(/@main$/, '')))); } catch (e) {} }
        async function mktLoadUser() { try { const t = await idbGet('codestudio:usertpl'); const a = t ? JSON.parse(t) : []; MKT.user = Array.isArray(a) ? a : []; } catch (e) { MKT.user = []; } }
        async function mktSaveUser() { return idbPut('codestudio:usertpl', JSON.stringify(MKT.user)); }
        function mktClean(t, strict) {   // bir şablon nesnesini doğrular; geçersizse null
            if (!t || typeof t !== 'object') return null;
            const id = String(t.id || '').slice(0, 40), name = String(t.name || '').trim().slice(0, 60); if (!name) return null;
            const o = { id: /^[\w-]{1,40}$/.test(id) ? id : '', name, desc: String(t.desc || '').slice(0, 140), icon: String(t.icon || '📄').slice(0, 4), tags: (Array.isArray(t.tags) ? t.tags : []).map(x => String(x).slice(0, 14)).slice(0, 4), active: typeof t.active === 'string' ? t.active : '' };
            if (t.contents && typeof t.contents === 'object') { o.contents = t.contents; }
            else if (Array.isArray(t.files)) { if (t.files.some(x => typeof x !== 'string' || /(^|[\\/])\.\.([\\/]|$)|^[\\/]|\\/.test(x))) return null; o.files = t.files.slice(0, MKT_LIM.files); o.base = String(t.base || '').replace(/^\/+/, '').slice(0, 120); if (/\.\./.test(o.base)) return null; }
            else if (t.files && typeof t.files === 'object' && !strict) o.contents = t.files;
            else return null;
            return o;
        }
        async function mktFetchIdx(src, force) {
            if (!force && MKT.idx[src.key] && MKT.idx[src.key].ok) return MKT.idx[src.key];
            if (MKT.busy[src.key]) return MKT.busy[src.key];
            MKT.busy[src.key] = (async () => {
                const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
                try {
                    const r = await fetch(src.url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status === 404 ? 'codestudio-market.json bulunamadı (depo adı/dal doğru mu?)' : 'HTTP ' + r.status);
                    const j = JSON.parse(await r.text()); if (!j || !Array.isArray(j.templates)) throw new Error('Geçersiz biçim: "templates" listesi yok');
                    const list = j.templates.slice(0, MKT_LIM.tpls).map(t => mktClean(t, true)).filter(x => x && x.id);
                    return (MKT.idx[src.key] = { ok: true, list, title: String(j.title || '').slice(0, 60) });
                } catch (e) { return (MKT.idx[src.key] = { ok: false, list: [], err: e.name === 'AbortError' ? 'Zaman aşımı' : (navigator.onLine === false ? 'Çevrimdışısın' : e.message) }); }
                finally { clearTimeout(tm); delete MKT.busy[src.key]; }
            })();
            return MKT.busy[src.key];
        }
        function tplAllGroups() {
            const g = [tplGameGroup()].concat(TPL_GROUPS);
            if (MKT.user.length) g.push({ id: 'user', icon: '👤', title: 'Şablonlarım', note: 'Cihazında saklanan kendi şablonların.', items: MKT.user.map(t => ['u:' + t.id, t.icon || '📄', t.name, t.desc || (Object.keys(t.contents || {}).length + ' dosya'), t.tags && t.tags.length ? t.tags : ['Benim']]) });
            MKT.src.forEach((s, i) => { const x = MKT.idx[s.key]; if (x && x.ok && x.list.length) g.push({ id: 'mkt' + i, icon: '🛒', title: (x.title ? x.title + ' · ' : '') + s.label, note: 'Dış kaynak: kodu başkası yazdı. Açmadan önce sana sorulur; çalıştırmadan önce gözden geçir.', items: x.list.map(t => ['m:' + i + ':' + t.id, t.icon, t.name, t.desc, t.tags.length ? t.tags : ['Market']]) }); });
            return g;
        }
        async function mktInit() {
            if (!MKT.loaded) { MKT.loaded = true; mktLoadSrc(); await mktLoadUser(); }
            mktRenderBox(); tplRender();
            await Promise.all(MKT.src.map(s => mktFetchIdx(s))); mktRenderBox(); tplRender();
        }
        function mktRenderBox() {
            const ul = document.getElementById('mktUserList'), sl = document.getElementById('mktSrcList'); if (!ul || !sl) return;
            ul.textContent = ''; sl.textContent = '';
            if (!MKT.user.length) { const li = document.createElement('li'); li.className = 'text-gray-500'; li.textContent = 'Henüz şablonun yok.'; ul.appendChild(li); }
            MKT.user.forEach(t => {
                const li = document.createElement('li'); li.className = 'flex items-center gap-2'; const n = document.createElement('span'); n.className = 'flex-1 min-w-0 truncate text-gray-200'; n.textContent = (t.icon || '📄') + ' ' + t.name + ' · ' + Object.keys(t.contents).length + ' dosya';
                const mk = (txt, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', label + ': ' + t.name); b.className = 'px-2 py-1 rounded border border-vscode-border text-gray-200 hover:bg-vscode-hover'; b.onclick = fn; return b; };
                li.appendChild(n); li.appendChild(mk('⬇', 'Dışa aktar', () => mktExport(t.id))); li.appendChild(mk('🗑', 'Sil', () => mktDelUser(t.id))); ul.appendChild(li);
            });
            if (!MKT.src.length) { const li = document.createElement('li'); li.className = 'text-gray-500'; li.textContent = 'Kaynak eklenmedi.'; sl.appendChild(li); }
            MKT.src.forEach((s, i) => {
                const x = MKT.idx[s.key], li = document.createElement('li'); li.className = 'flex items-center gap-2';
                const n = document.createElement('span'); n.className = 'flex-1 min-w-0 truncate'; n.textContent = '🛒 ' + s.label + (x ? (x.ok ? ' · ' + x.list.length + ' şablon' : ' · ⚠ ' + x.err) : ' · yükleniyor…'); n.className += x && !x.ok ? ' text-amber-300' : ' text-gray-200';
                const b = document.createElement('button'); b.type = 'button'; b.textContent = '✕'; b.setAttribute('aria-label', 'Kaynağı kaldır: ' + s.label); b.className = 'px-2 py-1 rounded border border-vscode-border text-gray-200 hover:bg-vscode-hover'; b.onclick = () => mktSrcDel(i);
                li.appendChild(n); li.appendChild(b); sl.appendChild(li);
            });
        }
        function mktStatus(t) { const e = document.getElementById('mktStatus'); if (e) e.textContent = t || ''; }
        async function mktSrcAdd() {
            const inp = document.getElementById('mktSrcIn'), s = mktParseSrc(inp.value);
            if (!s) return mktStatus('Biçim: kullanici/depo  ya da  kullanici/depo@dal  ya da https://…/codestudio-market.json');
            if (MKT.src.some(x => x.key === s.key)) return mktStatus('Bu kaynak zaten ekli.');
            if (MKT.src.length >= 10) return mktStatus('En çok 10 kaynak eklenebilir.');
            MKT.src.push(s); mktSaveSrc(); inp.value = ''; mktStatus('Kaynak okunuyor…'); mktRenderBox();
            const x = await mktFetchIdx(s, true); mktRenderBox(); tplRender(); mktStatus(x.ok ? '✓ ' + x.list.length + ' şablon bulundu.' : '⚠ Eklendi ama okunamadı: ' + x.err);
        }
        function mktSrcDel(i) { const s = MKT.src[i]; if (!s) return; MKT.src.splice(i, 1); delete MKT.idx[s.key]; mktSaveSrc(); mktRenderBox(); tplRender(); }
        async function mktSaveCurrent() {
            const names = Object.keys(project.files); if (!names.length) return mktStatus('Proje boş.');
            if (MKT.user.length >= MKT_LIM.user) return mktStatus('En çok ' + MKT_LIM.user + ' şablon saklanır; birini sil.');
            const nm = await askText('Şablon adı', String(project.name || 'sablonum').slice(0, 60), 'Açık projenin tüm dosyaları bu adla şablon olarak saklanır.'); if (nm === null) return;
            const desc = await askText('Kısa açıklama', '', 'İsteğe bağlı (en çok 140 karakter).'); if (desc === null) return;
            const contents = {}; let total = 0;
            for (const n of names) { const c = fileText(n); total += c.length; if (c.length > MKT_LIM.file) return mktStatus(n + ' çok büyük (' + MKT_LIM.file + ' karakter sınırı).'); contents[n] = c; }
            if (names.length > MKT_LIM.files || total > MKT_LIM.total) return mktStatus('Proje şablon için çok büyük (en çok ' + MKT_LIM.files + ' dosya / 2 MB).');
            const t = { id: 't' + Date.now().toString(36), name: (nm || 'sablon').trim().slice(0, 60) || 'sablon', desc: (desc || '').slice(0, 140), icon: '📁', tags: Object.keys(contents).some(n => /\.ino$/i.test(n)) ? ['Arduino'] : [], active: project.active, contents, ts: Date.now() };
            MKT.user.unshift(t); await mktSaveUser(); mktRenderBox(); tplRender(); mktStatus('✓ Şablon kaydedildi: ' + t.name);
        }
        async function mktDelUser(id) { const t = MKT.user.find(x => x.id === id); if (!t) return; if (!(await askConfirm('Şablonu sil', '"' + t.name + '" şablonu silinsin mi?', 'Sil'))) return; MKT.user = MKT.user.filter(x => x.id !== id); await mktSaveUser(); mktRenderBox(); tplRender(); }
        function mktExport(id) {
            const t = MKT.user.find(x => x.id === id); if (!t) return;
            const o = { codestudio_template: 1, name: t.name, desc: t.desc, icon: t.icon, tags: t.tags, active: t.active, files: t.contents };
            downloadBlob(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }), t.name.replace(/[^\w\-.]/g, '_') + '.cstemplate.json'); mktStatus('⬇ İndirildi. Bu dosyayı paylaşabilir, başkası "içe aktar" ile ekleyebilir.');
        }
        async function mktImport(inp) {
            const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
            if (f.size > 4000000) return mktStatus('Dosya çok büyük (4 MB sınırı).');
            try {
                const j = JSON.parse(await f.text());
                if (!j || j.codestudio_template !== 1) throw new Error('Bu bir CodeStudio şablon dosyası değil (codestudio_template: 1 yok).');
                const t = mktClean({ id: 'i' + Date.now().toString(36), name: j.name, desc: j.desc, icon: j.icon, tags: j.tags, active: j.active, files: j.files }, false); if (!t || !t.contents) throw new Error('Şablonda dosya yok.');
                const safe = sanitizeProject({ name: t.name, files: t.contents, active: t.active }); if (!safe) throw new Error('Geçerli dosya bulunamadı.');
                let total = 0; const n = Object.keys(safe.files); if (n.length > MKT_LIM.files) throw new Error('Çok fazla dosya (en çok ' + MKT_LIM.files + ').');
                n.forEach(k => { total += safe.files[k].length; if (safe.files[k].length > MKT_LIM.file) throw new Error(k + ' çok büyük.'); }); if (total > MKT_LIM.total) throw new Error('Toplam boyut 2 MB sınırını aşıyor.');
                t.contents = safe.files; t.active = safe.active; t.ts = Date.now(); MKT.user.unshift(t); MKT.user = MKT.user.slice(0, MKT_LIM.user); await mktSaveUser(); mktRenderBox(); tplRender(); mktStatus('✓ İçe aktarıldı: ' + t.name + ' (kodu açmadan önce gözden geçir).');
            } catch (e) { mktStatus('⚠ İçe aktarılamadı: ' + e.message); }
        }
        function mktSampleDownload() {
            const o = { title: 'Örnek market', templates: [{ id: 'ornek-led', name: 'Örnek LED', desc: 'Depodaki dosyalardan gelen şablon', icon: '💡', tags: ['Arduino'], base: 'sablonlar/led/', files: ['led.ino', 'index.html'], active: 'led.ino' }, { id: 'tek-dosya', name: 'Tek dosyalık örnek', desc: 'Dosyalar doğrudan index içinde', icon: '📄', tags: ['HTML'], contents: { 'index.html': '<!DOCTYPE html>\n<html lang="tr"><meta charset="utf-8"><title>Merhaba</title><h1>Merhaba</h1></html>\n' } }] };
            downloadBlob(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }), 'codestudio-market.json'); mktStatus('⬇ Örnek indirildi. Bunu GitHub deposunun köküne koyup "kullanici/depo" olarak ekle.');
        }
        async function mktOpenTpl(si, id) {
            const s = MKT.src[+si], x = s && MKT.idx[s.key], t = x && x.list.find(q => q.id === id); if (!t) return toast('Şablon bulunamadı.');
            if (!(await askConfirm('Dış kaynaktan şablon', '"' + t.name + '" şablonu ' + s.label + ' kaynağından. Kodu sen yazmadın; çalıştırmadan, yayınlamadan veya karta yüklemeden önce gözden geçir. Yeni proje olarak açılsın mı?', 'Aç'))) return;
            let contents = {};
            try {
                if (t.contents) contents = t.contents;
                else {
                    let total = 0; toast('⬇ Şablon indiriliyor…');
                    for (const f of t.files) {
                        const rel = (t.base + f).replace(/\/{2,}/g, '/'); if (/\.\./.test(rel)) throw new Error('Geçersiz yol: ' + f);
                        const r = await fetch(s.base + rel); if (!r.ok) throw new Error(f + ': HTTP ' + r.status); const txt = await r.text();
                        if (txt.length > MKT_LIM.file) throw new Error(f + ' çok büyük'); total += txt.length; if (total > MKT_LIM.total) throw new Error('Toplam boyut sınırı aşıldı'); contents[f] = txt;
                    }
                }
            } catch (e) { return toast('Şablon indirilemedi: ' + e.message); }
            const safe = sanitizeProject({ name: t.name, files: contents, active: t.active });
            if (!safe) return toast('Şablonda geçerli dosya yok.');
            tplClose(); if (await pmNew({ name: safe.name, files: safe.files, bins: {}, active: safe.active })) switchTab('preview');
        }
        async function mktOpenUser(id) {
            const t = MKT.user.find(x => x.id === id); if (!t) return;
            const safe = sanitizeProject({ name: t.name, files: t.contents, active: t.active }); if (!safe) return toast('Şablon bozuk.');
            tplClose(); if (await pmNew({ name: safe.name, files: safe.files, bins: {}, active: safe.active })) switchTab('preview');
        }

        /* ================= AKILLI YAYIN PLANI (v59) =================
           Proje analiz edilir; ön yüz / arka yüz ayrımı ve barındırma kararı otomatik verilir.
           Merkez GitHub'dır: tarayıcıdan güvenilir çalışan tek API odur (CORS). Dosyalar üretilip GitHub'a gönderilir,
           derleme/doğrulama GitHub Actions'ta koşar, günlükler uygulamada okunur, hata olursa AI düzeltip yeniden gönderir.
           Ön yüz: GitHub Pages (tam otomatik) ya da Netlify / Cloudflare Pages / Vercel (tek seferlik bağlama).
           Arka yüz: Render ücretsiz web servisi (render.yaml "Blueprint"; tek seferlik bağlama, sonra her gönderimde otomatik). */
        const DEP_FILE = 'codestudio-deploy.json';
        const DEP_HDR = 'CodeStudio tarafından üretildi';
        const DEP_NODE_VER = { express: '^4.19.2', cors: '^2.8.5', ws: '^8.18.0', dotenv: '^16.4.5', 'body-parser': '^1.20.2', morgan: '^1.10.0', sqlite3: '^5.1.7', 'socket.io': '^4.7.5', fastify: '^4.28.1', koa: '^2.15.3' };
        const DEP_NODE_BUILTIN = /^(fs|path|http|https|os|url|util|crypto|events|stream|child_process|zlib|net|querystring|assert|buffer|readline|timers|tls|dns|cluster|worker_threads|node:.*)$/;
        function depCfg() { try { const j = JSON.parse((project.files || {})[DEP_FILE] || ''); return j && j.v === 1 ? j : null; } catch (e) { return null; } }
        function depDirOf(n) { const i = n.lastIndexOf('/'); return i < 0 ? '' : n.slice(0, i); }
        function depJoin(d, f) { return d ? d + '/' + f : f; }
        function depAnalyze(files) {
            const names = Object.keys(files).filter(n => !/^(node_modules|\.github|android|ios|desktop|dist)\//.test(n) && n !== DEP_FILE);
            const T = n => String(files[n] || '');
            const R = { front: null, back: null, single: false, warn: [], why: [], ports: [], relApi: false };
            const pj = n => { try { return JSON.parse(T(n)); } catch (e) { return null; } };
            const NODE_SRV = /express\s*\(|require\(\s*['"](express|fastify|koa)['"]\s*\)|from\s+['"](express|fastify|koa)['"]|http\.createServer|createServer\s*\(/;
            const PY_SRV = /Flask\s*\(|FastAPI\s*\(|from\s+flask\s+import|from\s+fastapi\s+import/;
            // ---- arka yüz ----
            const nodeEntries = names.filter(n => /(^|\/)(server|index|app|main|api)\.(js|cjs|mjs)$/.test(n) && NODE_SRV.test(T(n)) && !/\.(test|spec)\./.test(n));
            const pyEntries = names.filter(n => /(^|\/)(app|main|server|api)\.py$/.test(n) && PY_SRV.test(T(n)));
            if (nodeEntries.length || pyEntries.length) {
                const node = nodeEntries.sort((a, b) => a.split('/').length - b.split('/').length)[0], py = pyEntries[0];
                const useNode = !!node && (!py || !!(node && node.split('/').length <= py.split('/').length));
                const entry = useNode ? node : py, dir = depDirOf(entry), code = T(entry), base = entry.slice(entry.lastIndexOf('/') + 1);
                const b = { lang: useNode ? 'node' : 'python', dir, entry, base, code };
                if (useNode) {
                    const pk = pj(depJoin(dir, 'package.json')); b.hasPkg = !!pk; b.start = pk && pk.scripts && pk.scripts.start ? 'npm start' : 'node ' + base;
                    b.usesPortEnv = /process\.env\.PORT/.test(code); b.hasCors = /require\(\s*['"]cors['"]\s*\)|from\s+['"]cors['"]|Access-Control-Allow-Origin/i.test(code);
                } else {
                    b.hasPkg = has(files, depJoin(dir, 'requirements.txt')); const mod = base.replace(/\.py$/, '');
                    b.fastapi = /FastAPI\s*\(/.test(code); const app = (/^(\w+)\s*=\s*(Flask|FastAPI)\s*\(/m.exec(code) || [0, 'app'])[1];
                    b.start = b.fastapi ? 'uvicorn ' + mod + ':' + app + ' --host 0.0.0.0 --port $PORT' : 'gunicorn ' + mod + ':' + app;
                    b.usesPortEnv = true; b.hasCors = /flask_cors|CORSMiddleware|Access-Control-Allow-Origin/i.test(code);
                }
                b.health = /['"]\/(health|healthz)['"]/.exec(code) ? (/['"]\/healthz['"]/.test(code) ? '/healthz' : '/health') : '';
                b.serveStatic = /express\.static|sendFile\s*\(|send_from_directory|StaticFiles\s*\(|static_folder|serve_static/.test(code);
                const lp = [...code.matchAll(/listen\s*\(\s*(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?(\d{2,5})/g)].map(m => +m[1]).concat([...code.matchAll(/PORT\s*(?:\|\||\?\?|=)\s*(?:process\.env\.PORT\s*(?:\|\||\?\?)\s*)?(\d{2,5})/g)].map(m => +m[1]), [...code.matchAll(/port\s*=\s*(\d{4,5})/g)].map(m => +m[1]));
                b.ports = [...new Set(lp)]; R.back = b;
            }
            // ---- ön yüz ----
            const viteNames = names.filter(n => /(^|\/)package\.json$/.test(n)).filter(n => { const p = pj(n); return p && p.dependencies !== undefined || p; }).filter(n => { const p = pj(n) || {}, d = Object.assign({}, p.dependencies, p.devDependencies); return d.vite || (p.scripts && /vite/.test(p.scripts.build || '')); });
            const html = names.filter(n => /(^|\/)index\.html$/.test(n)).sort((a, b) => a.split('/').length - b.split('/').length);
            const reactNoPkg = !has(files, 'package.json') && ['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(files, x));
            if (viteNames.length) { const d = depDirOf(viteNames[0]); R.front = { mode: 'vite', dir: d }; }
            else if (reactNoPkg) R.front = { mode: 'vite', dir: '', generated: true };
            else if (html.length) { let h = html.find(n => !R.back || !(depDirOf(n) === R.back.dir && R.back.dir !== '' )) || html[0]; R.front = { mode: 'plain', dir: depDirOf(h) }; }
            // Python/Node arka yüz klasörü ile ön yüz aynıysa (kök) ve kök paket Vite değilse düz ön yüz sayılır
            if (R.front && R.front.mode === 'vite' && R.back && R.back.dir === R.front.dir && R.back.dir === '') { R.warn.push('Hem Vite hem sunucu kodu kökte duruyor; ayrı klasörlere (client/ ve server/) bölmek daha sağlıklı olur.'); }
            // ---- karar ----
            if (!R.front && !R.back) { R.why.push('Projede yayınlanabilir bir web uygulaması (index.html / React) ya da sunucu (Express, Flask, FastAPI) bulunamadı.'); return R; }
            if (R.front && !R.back) { R.kind = 'front'; R.why.push('Yalnızca ön yüz var: ' + (R.front.mode === 'vite' ? 'Vite/React derlenip' : 'dosyalar olduğu gibi') + ' statik site olarak yayınlanır. Sunucu gerekmez.'); }
            else if (!R.front && R.back) { R.kind = 'back'; R.why.push('Yalnızca sunucu var: ' + (R.back.lang === 'node' ? 'Node.js' : 'Python') + ' servisi Render ücretsiz web servisi olarak çalışır.'); }
            else if (R.back.serveStatic) { R.kind = 'single'; R.single = true; R.why.push('Sunucu kendi ön yüzünü de sunuyor (static dosya kodu var): tek Render servisi yeter; ayrı ön yüz barındırması ve CORS gerekmez.'); }
            else { R.kind = 'split'; R.why.push('Ön yüz (statik) ve sunucu (çalışan süreç) farklı türde olduğu için ayrı barındırılır: ön yüz ücretsiz statik hostta (hızlı, uyumaz), sunucu Render\'da çalışır. Ön yüzdeki "localhost" adresleri yayında Render adresiyle değiştirilir.'); }
            // ---- uyarılar ----
            if (R.back) {
                if (R.back.lang === 'node' && !R.back.usesPortEnv) R.warn.push({ id: 'port', t: 'Sunucu PORT ortam değişkenini kullanmıyor (process.env.PORT). Render portu kendisi verir; sabit portla servis açılmaz.' });
                if (R.kind === 'split' && !R.back.hasCors) R.warn.push({ id: 'cors', t: 'Sunucuda CORS izni görünmüyor. Ön yüz farklı adresten istek attığı için tarayıcı bunu engeller.' });
                if (!R.back.health) R.warn.push({ id: 'health', t: 'Sunucuda /health adresi yok (zorunlu değil). Eklenirse Render servisin sağlıklı olduğunu daha doğru anlar.', soft: true });
                if (R.back.lang === 'node' && !R.back.hasPkg) R.warn.push({ id: 'pkg', t: 'package.json yok; kullandığın paketlerden otomatik üretilecek.', soft: true });
                if (R.back.lang === 'python' && !R.back.hasPkg) R.warn.push({ id: 'req', t: 'requirements.txt yok; otomatik üretilecek.', soft: true });
            }
            if (R.kind === 'split' && R.front) {
                const fn = names.filter(n => /\.(html|js|jsx|ts|tsx|vue|svelte)$/.test(n) && (!R.front.dir || n.startsWith(R.front.dir + '/')) && !(R.back && R.back.dir && n.startsWith(R.back.dir + '/')) && n !== (R.back && R.back.entry));
                const ports = new Set(); fn.forEach(n => { for (const m of T(n).matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1):(\d{2,5})/g)) ports.add(+m[1]); if (/fetch\(\s*['"`]\/api\b|axios\.\w+\(\s*['"`]\/api\b/.test(T(n))) R.relApi = true; });
                R.ports = [...ports];
                if (!R.ports.length) R.warn.push({ id: 'api', t: R.relApi ? 'Ön yüz "/api/..." gibi göreli adres kullanıyor; ayrı barındırmada bu adres çalışmaz. API adresini tek bir değişkene toplamak gerekir.' : 'Ön yüzün sunucuyu nasıl çağırdığı anlaşılamadı (localhost adresi bulunamadı). Yayında ön yüz sunucuya ulaşamayabilir.' });
            }
            return R;
        }
        function depSvcName() { const nm = String(project.name || 'uygulama').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'app'; return 'cs-' + nm + '-' + Math.random().toString(36).slice(2, 6); }
        function depBuildScript(a, cfg) {
            const f = a.front, ex = ['./_site', './.git', './.github', './node_modules'];
            if (a.back) { if (a.back.dir) ex.push('./' + a.back.dir); else { ex.push('./' + a.back.entry, './package.json', './package-lock.json', './requirements.txt', './render.yaml'); } }
            ex.push('./cs-build.sh', './' + DEP_FILE);
            const rw = cfg.ports && cfg.ports.length ? cfg.ports.join('|') : '';
            let s = '#!/usr/bin/env bash\n# ' + DEP_HDR + '. Ön yüzü derler, (varsa) arka yüz adresini bağlar. Netlify / Cloudflare Pages / Vercel / GitHub Actions aynı betiği kullanır.\nset -e\nBACKEND_URL="${BACKEND_URL:-' + (cfg.backendUrl || '') + '}"\n';
            if (f.mode === 'vite') s += 'cd "' + (f.dir || '.') + '"\nnpm install\nnpm run build\ncd - > /dev/null\nOUT="' + depJoin(f.dir, 'dist') + '"\n';
            else s += 'rm -rf _site && mkdir _site\n(cd "' + (f.dir || '.') + '" && tar ' + ex.map(x => '--exclude=' + x).join(' ') + ' -cf - .) | tar -xf - -C _site\ntouch _site/.nojekyll\nOUT="_site"\n';
            if (rw) s += 'if [ -n "$BACKEND_URL" ]; then\n  grep -rIlE "https?://(localhost|127\\.0\\.0\\.1):(' + rw + ')" "$OUT" | xargs -r sed -i -E "s#https?://(localhost|127\\.0\\.0\\.1):(' + rw + ')#$BACKEND_URL#g"\n  echo "Arka yüz adresi bağlandı: $BACKEND_URL"\nelse\n  echo "UYARI: arka yüz adresi yok; localhost adresleri olduğu gibi kaldı."\nfi\n';
            return s;
        }
        function depFrontOut(a) { return a.front.mode === 'vite' ? depJoin(a.front.dir, 'dist') : '_site'; }
        function depRenderYaml(a, cfg) {
            const b = a.back, py = b.lang === 'python';
            const env = [py ? '      - key: PYTHON_VERSION\n        value: 3.12.4' : '      - key: NODE_VERSION\n        value: 22'];
            if (a.kind === 'split' && cfg.front === 'pages' && cfg.owner) env.push('      - key: CORS_ORIGIN\n        value: https://' + cfg.owner.toLowerCase() + '.github.io');
            return '# ' + DEP_HDR + ' (Render Blueprint). Ücretsiz plan: 15 dk istek gelmezse uyur, ilk istek ~1 dk sürer.\nservices:\n  - type: web\n    name: ' + cfg.svc + '\n    runtime: ' + (py ? 'python' : 'node') + '\n    plan: free\n' + (b.dir ? '    rootDir: ' + b.dir + '\n' : '') +
                '    buildCommand: ' + (py ? 'pip install -r requirements.txt' : 'npm install') + '\n    startCommand: ' + b.start + '\n' + (b.health ? '    healthCheckPath: ' + b.health + '\n' : '') + '    autoDeploy: true\n    envVars:\n' + env.join('\n') + '\n';
        }
        function depBackendWorkflow(a, cfg) {
            const b = a.back, py = b.lang === 'python', d = b.dir || '.', hp = b.health || '/';
            const setup = py ? '      - uses: actions/setup-python@v5\n        with:\n          python-version: "3.12"\n' : '      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n';
            const inst = py ? 'pip install -r requirements.txt' : 'npm install';
            const check = '  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n' + setup + '      - name: Bağımlılıkları kur\n        working-directory: ' + d + '\n        run: ' + inst + '\n      - name: Sunucuyu başlat ve yanıt veriyor mu bak\n        working-directory: ' + d + '\n        run: |\n          export PORT=3999\n          nohup ' + b.start + ' > server.log 2>&1 &\n          for i in $(seq 1 30); do\n            code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3999' + hp + ') || true\n            if [ "$code" -ge 100 ] && [ "$code" -lt 500 ]; then echo "Sunucu yanıt verdi: HTTP $code"; exit 0; fi\n            sleep 1\n          done\n          echo "HATA: Sunucu 30 sn içinde yanıt vermedi. Sunucu günlüğü:"\n          cat server.log\n          exit 1\n';
            const url = cfg.backendUrl || ('https://' + cfg.svc + '.onrender.com');
            const ver = '  verify-render:\n    needs: check\n    runs-on: ubuntu-latest\n    steps:\n      - name: Render adresi yanıt verene kadar bekle\n        run: |\n          URL="' + url + hp + '"\n          st="bilinmiyor"\n          for i in $(seq 1 48); do\n            code=$(curl -s -o /dev/null -D h.txt -w "%{http_code}" --max-time 25 "$URL") || true\n            if grep -qi "^x-render-routing: no-server" h.txt 2>/dev/null; then st="Render\'da bu adreste hizmet yok"\n            elif [ "$code" -ge 100 ] && [ "$code" -lt 500 ]; then echo "Render yanıt verdi: HTTP $code"; exit 0\n            else st="HTTP $code"; fi\n            echo "[$i/48] $st; 15 sn sonra tekrar..."\n            sleep 15\n          done\n          echo "HATA: Render adresi 12 dakikada yanıt vermedi: $st"\n          exit 1\n';
            return 'name: Arka Yüz Denetimi (Render)\non:\n  push:\n    branches: [ main ]\n  workflow_dispatch:\n\njobs:\n' + check + ver;
        }
        function depFrontCheckWorkflow(a) {
            return 'name: Ön Yüz Denetimi\non:\n  push:\n    branches: [ main ]\n  workflow_dispatch:\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - name: Ön yüzü derle\n        run: bash cs-build.sh\n';
        }
        function depNodePkg(a) {
            const b = a.back, deps = {}; for (const m of b.code.matchAll(/require\(\s*['"]([^'"./][^'"]*)['"]\s*\)|from\s+['"]([^'"./][^'"]*)['"]/g)) { const n = (m[1] || m[2]).replace(/^((?:@[^/]+\/)?[^/]+).*$/, '$1'); if (!DEP_NODE_BUILTIN.test(n)) deps[n] = DEP_NODE_VER[n] || 'latest'; }
            if (!deps.cors && a.kind === 'split') deps.cors = DEP_NODE_VER.cors;
            return JSON.stringify({ name: (project.name || 'sunucu').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40) || 'sunucu', version: '1.0.0', private: true, scripts: { start: 'node ' + b.base }, dependencies: deps }, null, 2) + '\n';
        }
        // Üretilecek dosyalar: {yol: metin}. cfg: {front, svc, backendUrl, owner}
        function depGenerate(a, cfg) {
            const out = {}; if (!a || !a.kind) return out;
            const usePages = a.front && !a.single && cfg.front === 'pages', alt = a.front && !a.single && ['netlify', 'vercel', 'cloudflare'].includes(cfg.front);
            const c = { v: 1, front: a.front && !a.single ? cfg.front : 'none', kind: a.kind, svc: cfg.svc || '', backendUrl: cfg.backendUrl || '', owner: cfg.owner || '', mode: a.front ? a.front.mode : '', dir: a.front ? a.front.dir : '', ports: a.kind === 'split' ? a.ports : [], backDir: a.back ? a.back.dir : '' };
            if (a.back) {
                out['render.yaml'] = depRenderYaml(a, c);
                out['.github/workflows/backend.yml'] = depBackendWorkflow(a, c);
                if (a.back.lang === 'node' && !a.back.hasPkg) out[depJoin(a.back.dir, 'package.json')] = depNodePkg(a);
                if (a.back.lang === 'python') {
                    const rp = depJoin(a.back.dir, 'requirements.txt'), cur = String((project.files || {})[rp] || ''), need = [a.back.fastapi ? 'fastapi' : 'flask', a.back.fastapi ? 'uvicorn' : 'gunicorn'].concat(a.kind === 'split' ? [a.back.fastapi ? '' : 'flask-cors'] : []).filter(Boolean);
                    const add = need.filter(p => !new RegExp('^' + p + '\\b', 'im').test(cur)); if (add.length || !cur) out[rp] = (cur ? cur.replace(/\n?$/, '\n') : '') + add.join('\n') + (add.length ? '\n' : '');
                }
            }
            if ((usePages && a.kind === 'split') || alt) { out['cs-build.sh'] = depBuildScript(a, c); }
            if (alt) {
                out['.github/workflows/frontend-check.yml'] = depFrontCheckWorkflow(a);
                const o = depFrontOut(a);
                if (cfg.front === 'netlify') out['netlify.toml'] = '# ' + DEP_HDR + '\n[build]\n  command = "bash cs-build.sh"\n  publish = "' + o + '"\n';
                if (cfg.front === 'vercel') out['vercel.json'] = JSON.stringify({ buildCommand: 'bash cs-build.sh', outputDirectory: o, installCommand: 'echo skip' }, null, 2) + '\n';
            }
            out[DEP_FILE] = JSON.stringify(c, null, 2) + '\n';
            return out;
        }
        function depPagesWorkflow(mode) {   // makePagesWorkflow tarafından, ayrı barındırma yapılandırılmışsa kullanılır
            return 'name: Web Yayını (GitHub Pages)\non:\n  push:\n    branches: [ main ]\n  workflow_dispatch:\n\npermissions:\n  contents: read\n  pages: write\n  id-token: write\n\nconcurrency:\n  group: pages\n  cancel-in-progress: true\n\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    environment:\n      name: github-pages\n      url: ${{ steps.deployment.outputs.page_url }}\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - name: Siteyi hazırla (cs-build.sh)\n        run: bash cs-build.sh\n      - uses: actions/upload-pages-artifact@v3\n        with:\n          path: ' + (mode === 'vite' ? depJoin((depCfg() || {}).dir || '', 'dist') : '_site') + '\n      - id: deployment\n        uses: actions/deploy-pages@v4\n';
        }
        /* ---------- Arayüz ---------- */
        let DEP = { a: null, busy: false };
        function depAutoChanged() { const c = document.getElementById('depAuto'), g = document.getElementById('aiAutoBuild'); if (c && g) { g.checked = c.checked; autoBuildChanged(); } }
        function depOpen() {
            const p = document.getElementById('depPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            const g = document.getElementById('aiAutoBuild'), c = document.getElementById('depAuto'); if (g && c) c.checked = g.checked;
            const cfg = depCfg(); if (cfg) { document.getElementById('depBackUrl').value = cfg.backendUrl && !/\.onrender\.com$/.test(cfg.backendUrl) ? cfg.backendUrl : (cfg.backendUrl || ''); const sel = document.getElementById('depFront'); if (cfg.front && [...sel.options].some(o => o.value === cfg.front)) sel.value = cfg.front; }
            depRender();
        }
        function depClose() { const p = document.getElementById('depPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function depRepo() { const m = /^([\w.-]+)\/([\w.-]+)$/.exec((document.getElementById('ghRepo').value || '').trim()); return m ? { owner: m[1], name: m[2] } : null; }
        function depRender() {
            const a = DEP.a = depAnalyze(project.files), box = document.getElementById('depPlan'); box.textContent = '';
            const add = (cls, txt) => { const d = document.createElement('div'); d.className = cls; d.textContent = txt; box.appendChild(d); return d; };
            if (!a.kind) { add('text-amber-300', '⚠ ' + a.why[0]); document.getElementById('depApplyBtn').disabled = true; return; }
            document.getElementById('depApplyBtn').disabled = false;
            const title = { front: '🌐 Yalnızca ön yüz (statik site)', back: '⚙ Yalnızca arka yüz (sunucu)', single: '📦 Tek servis (sunucu siteyi de sunuyor)', split: '🔀 Ayrı yayın: ön yüz + arka yüz' }[a.kind];
            add('font-semibold text-white text-sm', 'Karar: ' + title);
            if (a.front) add('text-gray-300', '• Ön yüz: ' + (a.front.mode === 'vite' ? 'Vite / React (derlenir)' : 'HTML / JS (olduğu gibi)') + (a.front.dir ? ' · klasör: ' + a.front.dir + '/' : ''));
            if (a.back) add('text-gray-300', '• Arka yüz: ' + (a.back.lang === 'node' ? 'Node.js' : 'Python') + ' · dosya: ' + a.back.entry + ' · başlatma: ' + a.back.start);
            a.why.forEach(w => add('text-gray-400 text-[11px]', '→ ' + w));
            const fr = document.getElementById('depFrontRow'); fr.classList.toggle('hidden', !(a.front && !a.single));
            document.getElementById('depBackRow').classList.toggle('hidden', !(a.back && a.kind === 'split'));
            a.warn.forEach(w => { const o = typeof w === 'string' ? { t: w } : w; add((o.soft ? 'text-sky-300' : 'text-amber-300') + ' text-[11px]', (o.soft ? 'ℹ ' : '⚠ ') + o.t); });
            document.getElementById('depAiBtn').classList.toggle('hidden', !a.warn.some(w => typeof w !== 'string' && !w.soft) && !a.warn.some(w => typeof w === 'string'));
            const f = document.getElementById('depFront').value, r = depRepo();
            const notes = document.getElementById('depHostNote');
            notes.textContent = ({ pages: 'GitHub Pages: tam otomatik. Ek hesap/token yok; derleme günlüğü uygulamada okunur.', netlify: 'Netlify: ilk seferde Netlify\'da depoyu bağlaman gerekir; sonra her gönderimde otomatik yayınlar. Ücretsiz planda kredi biterse siteler duraklar.', cloudflare: 'Cloudflare Pages: ilk seferde Cloudflare panelinde depoyu bağla (Build command: bash cs-build.sh · Output: ' + (a.front ? depFrontOut(a) : '') + '). Statik bant genişliği ücretsiz.', vercel: 'Vercel (Hobby): ticari kullanıma izin vermez. İlk seferde Vercel\'de depoyu bağla.' })[f] || '';
            const rl = document.getElementById('depLinks'); rl.textContent = '';
            const link = (txt, href) => { const x = document.createElement('a'); x.href = href; x.target = '_blank'; x.rel = 'noopener noreferrer'; x.className = 'inline-block px-3 py-1.5 rounded border border-vscode-border text-sky-300 hover:bg-vscode-hover'; x.textContent = txt; rl.appendChild(x); };
            if (r) {
                const gh = 'https://github.com/' + r.owner + '/' + r.name;
                if (a.back) link('🔗 Render\'a bağla (tek seferlik)', 'https://render.com/deploy?repo=' + gh);
                if (a.front && !a.single) { if (f === 'netlify') link('🔗 Netlify\'a bağla', 'https://app.netlify.com/start/deploy?repository=' + gh); if (f === 'vercel') link('🔗 Vercel\'e bağla', 'https://vercel.com/new/clone?repository-url=' + gh); if (f === 'cloudflare') link('🔗 Cloudflare Pages paneli', 'https://dash.cloudflare.com/?to=/:account/pages/new/provider/github'); }
            } else { const d = document.createElement('span'); d.className = 'text-gray-500'; d.textContent = 'Bağlantılar için önce Yayın/APK sekmesinde GitHub deposunu yaz (kullanici/depo).'; rl.appendChild(d); }
        }
        function depStatus(t, cls) { const e = document.getElementById('depStatus'); e.textContent = t || ''; e.className = 'text-[11px] ' + (cls || 'text-sky-300'); }
        function depAiGoal(a) {
            const w = a.warn.map(x => typeof x === 'string' ? x : x.t).filter(Boolean);
            return 'Bu projeyi yayına hazırla (ücretsiz barındırma: ' + (a.back ? 'sunucu Render, ' : '') + (a.front ? 'ön yüz statik host' : '') + '). Yapılacaklar: ' + w.join(' ') + ' Sunucu PORT ortam değişkenini (process.env.PORT) dinlesin, /health adresi {"ok":true} döndürsün, CORS tüm kökenlere (ya da process.env.CORS_ORIGIN) izin versin; ön yüz sunucu adresini tek bir sabitten (localhost:PORT) kullansın. Mevcut davranışı bozma; yalnız gerekeni değiştir.';
        }
        function depAiPrep() { if (!aiHasKeyNow()) { depClose(); switchTab('ai'); const h = document.getElementById('aiHelp'); if (h) h.open = true; return toast('Önce ücretsiz AI anahtarını bağla'); } const a = DEP.a || depAnalyze(project.files); depClose(); openAiDock(); CSA.runAuto(depAiGoal(a), { max: 8 }); }
        async function depApply(silent) {
            if (DEP.busy) return; const a = depAnalyze(project.files);
            if (!a.kind) return depStatus('⚠ ' + a.why[0], 'text-amber-300');
            const token = await loadGhToken(); if (!token) { depClose(); setBuildStep(2); return toast('Önce GitHub token\'ını kaydet'); }
            const r = depRepo(); if (!r) { depClose(); setBuildStep(2); document.getElementById('ghRepo').focus(); return toast('Depo adını "kullanici/depo" biçiminde yaz'); }
            DEP.busy = true; document.getElementById('depApplyBtn').disabled = true;
            try {
                if (a.front) { await brandEnsure({ kind: 'web' }); await legalEnsure(); await wpEnsure(); }
                const old = depCfg(), sel = document.getElementById('depFront').value;
                let burl = (document.getElementById('depBackUrl').value || '').trim().replace(/\/+$/, '');
                if (burl && !/^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(burl)) throw new Error('Arka yüz adresi https://… biçiminde olmalı.');
                const cfg = { front: sel, svc: (old && old.svc) || depSvcName(), backendUrl: burl || (old && old.backendUrl) || '', owner: r.owner };
                if (!cfg.backendUrl && a.back) cfg.backendUrl = 'https://' + cfg.svc + '.onrender.com';
                const gen = depGenerate(a, cfg); const names = Object.keys(gen); const skipped = [];
                for (const n of names) {
                    const cur = project.files[n];
                    if (cur !== undefined && cur !== gen[n] && !new RegExp(DEP_HDR + '|^name: (Web Yayını|Arka Yüz|Ön Yüz)|^\\{[\\s\\S]*"v": 1').test(cur) && !/package\.json$|requirements\.txt$/.test(n)) { skipped.push(n); delete gen[n]; }
                }
                if (skipped.length) depStatus('ℹ Senin yazdığın şu dosyalara dokunulmadı: ' + skipped.join(', '), 'text-amber-300');
                Object.keys(gen).forEach(n => putFile(n, gen[n]));
                if (a.front && !a.single && cfg.front === 'pages') { const pw = '.github/workflows/pages.yml'; if (!has(project.files, pw) || /^name: Web Yayını/.test(project.files[pw])) putFile(pw, makePagesWorkflow(a.front.mode)); }
                if (a.kind === 'front' && !has(project.files, '.github/workflows/pages.yml') && cfg.front === 'pages') putFile('.github/workflows/pages.yml', makePagesWorkflow(a.front.mode));
                renderFiles(); scheduleSave();
                depStatus('✓ ' + Object.keys(gen).length + ' dosya hazırlandı, GitHub\'a gönderiliyor… (ayrıntı: Yayın/APK sekmesindeki günlük)');
                const usePages = !!(a.front && !a.single && cfg.front === 'pages'), altOnly = !!(a.front && !a.single && cfg.front !== 'pages');
                const kind = usePages ? 'web' : (a.back ? 'backend' : (altOnly ? 'frontend' : 'web'));
                depClose(); switchTab('apkBuilder'); setBuildStep(3);
                const ok = await pushToGitHub({ web: usePages || (a.kind === 'front' && cfg.front === 'pages'), kind });
                if (ok && a.back && kind !== 'backend') {
                    try { const ref = await ghApi(token, 'GET', '/repos/' + r.owner + '/' + r.name + '/git/ref/heads/' + ($('ghBranch').value.trim() || 'main')); await pollGhRuns(token, '/repos/' + r.owner + '/' + r.name, ref.object.sha, r.owner, r.name, $('ghBranch').value.trim() || 'main', 'backend'); } catch (e) { ghLog('Arka yüz takibi başlatılamadı: ' + e.message); }
                }
                if (ok && a.back) ghLog('ℹ Render\'ı ilk kez bağlıyorsan: Yayın planı → "Render\'a bağla" → Blueprint\'i onayla. Sonraki her gönderimde Render kendiliğinden günceller.');
            } catch (e) { depStatus('✗ ' + e.message, 'text-red-300'); }
            finally { DEP.busy = false; const b = document.getElementById('depApplyBtn'); if (b) b.disabled = false; }
        }