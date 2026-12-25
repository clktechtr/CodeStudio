        /* ---------------- EKLER: PDF / DOCX / XLSX / PPTX → METİN (v105) ---------------- */
        const ATT_MAX_CHARS = 60000;
        function attU8Str(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; }
        function attStrU8(s) { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
        async function attInflate(u8) {
            for (const fmt of ['deflate', 'deflate-raw']) {
                try {
                    const src = fmt === 'deflate-raw' ? u8.subarray(2) : u8;
                    const r = new Blob([src]).stream().pipeThrough(new DecompressionStream(fmt)).getReader(), parts = []; let n = 0;
                    for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; if (n > 30e6) break; }
                    const out = new Uint8Array(n); let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; }); return out;
                } catch (e) {}
            }
            return null;
        }
        function attA85(u8) {
            let s = attU8Str(u8).replace(/\s+/g, ''); const e = s.indexOf('~>'); if (e >= 0) s = s.slice(0, e); if (s.startsWith('<~')) s = s.slice(2);
            const out = []; let grp = [];
            const flush = n => { let v = 0; for (let i = 0; i < 5; i++) v = v * 85 + ((grp[i] === undefined ? 84 : grp[i])); const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; for (let i = 0; i < n; i++) out.push(b[i]); };
            for (const ch of s) { if (ch === 'z' && !grp.length) { out.push(0, 0, 0, 0); continue; } grp.push(ch.charCodeAt(0) - 33); if (grp.length === 5) { flush(4); grp = []; } }
            if (grp.length > 1) flush(grp.length - 1); return Uint8Array.from(out);
        }
        function attAHx(u8) { let h = attU8Str(u8).replace(/\s+/g, ''); const e = h.indexOf('>'); if (e >= 0) h = h.slice(0, e); if (h.length % 2) h += '0'; const o = []; for (let i = 0; i < h.length; i += 2) o.push(parseInt(h.slice(i, i + 2), 16)); return Uint8Array.from(o); }
        function attXml(s) { return s.replace(/<[^>]+>/g, '').replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
        async function attOffice(f, ext) {
            const ents = await readZip(await f.arrayBuffer(), {}), dec = new TextDecoder(), get = n => { const e = ents.find(x => x.name === n); return e ? dec.decode(e.data) : ''; };
            let out = '';
            if (ext === 'docx') {
                out = attXml(get('word/document.xml').replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n'));
            } else if (ext === 'pptx') {
                const sl = ents.filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x.name)).sort((a, b) => parseInt(a.name.match(/\d+/)[0]) - parseInt(b.name.match(/\d+/)[0]));
                sl.forEach((e, i) => { out += '--- Slayt ' + (i + 1) + ' ---\n' + attXml(dec.decode(e.data).replace(/<\/a:p>/g, '\n')) + '\n'; });
            } else if (ext === 'xlsx') {
                const ss = [], sst = get('xl/sharedStrings.xml'); (sst.match(/<si>[\s\S]*?<\/si>/g) || []).forEach(x => ss.push(attXml((x.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).join(''))));
                const names = {}; (get('xl/workbook.xml').match(/<sheet [^>]*>/g) || []).forEach((t, i) => { names[i + 1] = (/name="([^"]*)"/.exec(t) || [])[1] || ('Sayfa' + (i + 1)); });
                ents.filter(x => /^xl\/worksheets\/sheet\d+\.xml$/.test(x.name)).sort((a, b) => parseInt(a.name.match(/\d+/)[0]) - parseInt(b.name.match(/\d+/)[0])).forEach(e => {
                    const n = parseInt(e.name.match(/\d+/)[0]); out += '--- ' + attXml(names[n] || ('Sayfa' + n)) + ' ---\n';
                    (dec.decode(e.data).match(/<row[\s\S]*?<\/row>/g) || []).forEach(r => {
                        const cells = (r.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).map(c => { const t = /t="(\w+)"/.exec(c), v = /<v>([\s\S]*?)<\/v>/.exec(c), is = /<is>([\s\S]*?)<\/is>/.exec(c); if (is) return attXml(is[1]); if (!v) return ''; return t && t[1] === 's' ? (ss[+v[1]] || '') : attXml(v[1]); });
                        out += cells.join('\t').replace(/\t+$/, '') + '\n';
                    });
                });
            }
            return out.replace(/\n{3,}/g, '\n\n').trim();
        }
        // --- PDF: sıkıştırılmış akışları açar, sayfa içerik akışlarındaki metin işleçlerini (Tj/TJ) okur; ToUnicode eşlemelerini kullanır. Taranmış (görüntü) PDF'lerde metin çıkmaz.
        async function attPdf(f) {
            const u8 = new Uint8Array(await f.arrayBuffer()), s = attU8Str(u8), O = {};
            const re = /(\d+)\s+(\d+)\s+obj\b/g; let m; const starts = [];
            while ((m = re.exec(s))) starts.push({ n: +m[1], at: m.index + m[0].length });
            for (let i = 0; i < starts.length; i++) {
                const body = s.slice(starts[i].at, i + 1 < starts.length ? starts[i + 1].at : s.length), si = body.indexOf('stream');
                let dict = body, data = null;
                if (si >= 0 && /^[\r\n ]*<<[\s\S]*>>\s*stream/.test(body)) {
                    dict = body.slice(0, si); let b = starts[i].at + si + 6; if (s[b] === '\r') b++; if (s[b] === '\n') b++;
                    let e = s.indexOf('endstream', b); if (e < 0) e = s.length; while (e > b && (s[e - 1] === '\n' || s[e - 1] === '\r')) e--;
                    let raw = u8.subarray(b, e);
                    const fl = (/\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(dict) || [, ''])[1].match(/\/\w+/g) || [];
                    for (const fn of fl) {
                        if (!raw) break;
                        if (/^\/(ASCII85Decode|A85)$/.test(fn)) raw = attA85(raw); else if (/^\/(ASCIIHexDecode|AHx)$/.test(fn)) raw = attAHx(raw);
                        else if (/^\/(FlateDecode|Fl)$/.test(fn)) raw = await attInflate(raw); else raw = null;
                    }
                    data = raw;
                }
                O[starts[i].n] = { dict, data };
            }
            // nesne akışları (ObjStm)
            for (const k of Object.keys(O)) {
                const o = O[k]; if (!o.data || !/\/ObjStm/.test(o.dict)) continue;
                const t = attU8Str(o.data), N = +(/\/N\s+(\d+)/.exec(o.dict) || [])[1], F = +(/\/First\s+(\d+)/.exec(o.dict) || [])[1]; if (!N || !F) continue;
                const hd = t.slice(0, F).trim().split(/\s+/).map(Number);
                for (let i = 0; i < N; i++) { const num = hd[i * 2], off = hd[i * 2 + 1], end = i + 1 < N ? hd[i * 2 + 3] : t.length - F; if (!(num in O)) O[num] = { dict: t.slice(F + off, F + end), data: null }; }
            }
            const ref = (d, key) => { const r = new RegExp(key + '\\s+(\\d+)\\s+\\d+\\s+R').exec(d); return r ? +r[1] : 0; };
            const inl = (d, key) => { const i = d.search(new RegExp(key + '\\s*<<')); if (i < 0) return ''; let p = d.indexOf('<<', i), depth = 0, j = p; for (; j < d.length - 1; j++) { if (d[j] === '<' && d[j + 1] === '<') { depth++; j++; } else if (d[j] === '>' && d[j + 1] === '>') { depth--; j++; if (!depth) break; } } return d.slice(p, j + 1); };
            const dictOf = (d, key) => { const r = ref(d, key); return r && O[r] ? O[r].dict : inl(d, key); };
            // sayfa sırası: Root → Pages → Kids
            const pages = [];
            const walk = (n, depth) => { const o = O[n]; if (!o || depth > 30) return; if (/\/Type\s*\/Pages\b/.test(o.dict) || (/\/Kids/.test(o.dict) && !/\/Type\s*\/Page\b/.test(o.dict))) { const kids = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict); if (kids) { const rr = /(\d+)\s+\d+\s+R/g; let k; while ((k = rr.exec(kids[1]))) walk(+k[1], depth + 1); } } else pages.push(n); };
            const root = /\/Root\s+(\d+)\s+\d+\s+R/.exec(s); let top = root && O[+root[1]] ? ref(O[+root[1]].dict, '/Pages') : 0;
            if (top) walk(top, 0);
            if (!pages.length) Object.keys(O).forEach(k => { if (/\/Type\s*\/Page\b/.test(O[k].dict)) pages.push(+k); });
            const cmaps = {}, fontInfo = n => {
                if (cmaps[n]) return cmaps[n]; const fo = O[n], info = { map: null, two: false }; cmaps[n] = info; if (!fo) return info;
                info.two = /\/Subtype\s*\/Type0/.test(fo.dict);
                const tu = ref(fo.dict, '/ToUnicode'); if (tu && O[tu] && O[tu].data) {
                    const t = attU8Str(O[tu].data), map = {}; let mm;
                    const cs = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(t); if (cs) info.two = cs[1].length >= 4;
                    const h2s = h => { let r = ''; for (let i = 0; i + 3 < h.length + 1; i += 4) { const c = parseInt(h.slice(i, i + 4), 16); if (!isNaN(c)) r += String.fromCharCode(c); } return r; };
                    const bf = /beginbfchar([\s\S]*?)endbfchar/g; while ((mm = bf.exec(t))) { const r = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g; let x; while ((x = r.exec(mm[1]))) map[parseInt(x[1], 16)] = h2s(x[2].padStart(4, '0')); }
                    const br = /beginbfrange([\s\S]*?)endbfrange/g; while ((mm = br.exec(t))) {
                        const r = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]+>|\[[^\]]*\])/g; let x;
                        while ((x = r.exec(mm[1]))) { const a = parseInt(x[1], 16), b = parseInt(x[2], 16); if (b - a > 70000) continue; if (x[3][0] === '[') { const hs = x[3].match(/<([0-9a-fA-F]+)>/g) || []; hs.forEach((h, i) => { map[a + i] = h2s(h.slice(1, -1).padStart(4, '0')); }); } else { const base = parseInt(x[3].slice(1, -1), 16); for (let c = a; c <= b; c++) map[c] = String.fromCharCode(base + c - a); } }
                    }
                    info.map = map;
                }
                return info;
            };
            const decodeStr = (bytes, fi) => {
                let r = ''; if (fi && fi.map) { const w = fi.two ? 2 : 1; for (let i = 0; i + w <= bytes.length; i += w) { const c = w === 2 ? (bytes[i] << 8) | bytes[i + 1] : bytes[i]; r += (c in fi.map) ? fi.map[c] : ''; } return r; }
                if (fi && fi.two) return ''; for (let i = 0; i < bytes.length; i++) r += String.fromCharCode(bytes[i]); return r;
            };
            const tok = (t, fonts) => {
                let out = '', fi = null, i = 0, stack = [], lastY = null;
                const readStr = () => { const b = []; i++; let depth = 1; while (i < t.length && depth) { const ch = t[i]; if (ch === '\\') { i++; const c = t[i]; if (c === 'n') b.push(10); else if (c === 'r') b.push(13); else if (c === 't') b.push(9); else if (c === 'b') b.push(8); else if (c === 'f') b.push(12); else if (/[0-7]/.test(c)) { let o = c; while (o.length < 3 && /[0-7]/.test(t[i + 1] || '')) o += t[++i]; b.push(parseInt(o, 8) & 255); } else if (c === '\r' || c === '\n') { /* satır devamı */ } else b.push(c.charCodeAt(0) & 255); } else if (ch === '(') { depth++; b.push(40); } else if (ch === ')') { depth--; if (depth) b.push(41); } else b.push(ch.charCodeAt(0) & 255); i++; } return { s: Uint8Array.from(b) }; };
                const readHex = () => { const e = t.indexOf('>', i); let h = t.slice(i + 1, e).replace(/\s+/g, ''); if (h.length % 2) h += '0'; const b = []; for (let k = 0; k < h.length; k += 2) b.push(parseInt(h.slice(k, k + 2), 16)); i = e + 1; return { s: Uint8Array.from(b) }; };
                const show = v => { if (v && v.s) out += decodeStr(v.s, fi); else if (Array.isArray(v)) v.forEach(x => { if (x && x.s) out += decodeStr(x.s, fi); else if (typeof x === 'number' && x < -250) out += ' '; }); };
                while (i < t.length) {
                    const c = t[i];
                    if (c === '(') stack.push(readStr()); else if (c === '<' && t[i + 1] !== '<') stack.push(readHex()); else if (c === '<' || c === '>') i += 2;
                    else if (c === '[') { i++; const arr = []; while (i < t.length && t[i] !== ']') { if (t[i] === '(') arr.push(readStr()); else if (t[i] === '<' && t[i + 1] !== '<') arr.push(readHex()); else if (/[-+.\d]/.test(t[i])) { const mm = /^[-+]?\d*\.?\d+/.exec(t.slice(i, i + 24)); if (mm) { arr.push(parseFloat(mm[0])); i += mm[0].length; } else i++; } else i++; } i++; stack.push(arr); }
                    else if (c === '/') { const mm = /^\/[^\s\/\[\]()<>%]*/.exec(t.slice(i, i + 80)); stack.push({ n: mm[0] }); i += mm[0].length; }
                    else if (c === '%') { while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++; }
                    else if (/[-+.\d]/.test(c)) { const mm = /^[-+]?\d*\.?\d+/.exec(t.slice(i, i + 24)); if (mm) { stack.push(parseFloat(mm[0])); i += mm[0].length; } else i++; }
                    else if (/[A-Za-z'"*]/.test(c)) {
                        const mm = /^[A-Za-z'"*0-9]+/.exec(t.slice(i, i + 12)); const op = mm[0]; i += op.length;
                        if (op === 'Tf') { const nm = stack.find(x => x && x.n); fi = nm && fonts[nm.n] ? fontInfo(fonts[nm.n]) : null; }
                        else if (op === 'Tj' || op === "'") { if (op === "'") out += '\n'; show(stack[stack.length - 1]); }
                        else if (op === '"') { out += '\n'; show(stack[stack.length - 1]); }
                        else if (op === 'TJ') show(stack[stack.length - 1]);
                        else if (op === 'Td' || op === 'TD') { const y = stack[stack.length - 1]; if (typeof y === 'number' && Math.abs(y) > 0.5) out += '\n'; else if (typeof stack[stack.length - 2] === 'number' && stack[stack.length - 2] > 1) out += ' '; }
                        else if (op === 'T*') out += '\n';
                        else if (op === 'Tm') { const y = stack[stack.length - 1]; if (lastY !== null && Math.abs(y - lastY) > 0.5) out += '\n'; else if (lastY !== null) out += ' '; lastY = y; }
                        
                        stack = [];
                    } else i++;
                }
                return out;
            };
            let text = '', pi = 0;
            for (const pn of pages) {
                const po = O[pn]; if (!po) continue; pi++;
                let resD = '', cur = pn, guard = 0; while (cur && guard++ < 12) { const d = O[cur] && O[cur].dict; if (!d) break; resD = dictOf(d, '/Resources'); if (resD) break; cur = ref(d, '/Parent'); }
                const fd = resD ? dictOf(resD, '/Font') : ''; const fonts = {}; if (fd) { const r = /\/([^\s\/\[\]()<>]+)\s+(\d+)\s+\d+\s+R/g; let x; while ((x = r.exec(fd))) fonts['/' + x[1]] = +x[2]; }
                const cd = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(po.dict); const cids = []; if (cd) { const r = /(\d+)\s+\d+\s+R/g; let x; while ((x = r.exec(cd[1]))) cids.push(+x[1]); }
                let pt = ''; for (const c of cids) { const co = O[c]; if (co && co.data) pt += tok(attU8Str(co.data), fonts) + '\n'; }
                pt = pt.replace(/[ \t]{2,}/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
                if (pt) text += '--- Sayfa ' + pi + ' ---\n' + pt + '\n\n';
            }
            return text.trim();
        }
        // Eke dönüştürülebilir dosyalar için metin döner; olmazsa {err}
        async function attToText(f) {
            const ext = (/\.([a-z0-9]+)$/i.exec(f.name) || [, ''])[1].toLowerCase();
            try {
                if (ext === 'pdf') { if (f.size > 20e6) return { err: 'çok büyük (en fazla 20 MB)' }; const t = await attPdf(f); return t ? { text: t, kind: 'PDF' } : { err: 'PDF\'den metin çıkarılamadı (taranmış/görüntü PDF ya da özel şifreleme olabilir)' }; }
                if (ext === 'docx' || ext === 'xlsx' || ext === 'pptx') { if (f.size > 20e6) return { err: 'çok büyük (en fazla 20 MB)' }; const t = await attOffice(f, ext); return t ? { text: t, kind: ext.toUpperCase() } : { err: 'içinden metin çıkarılamadı' }; }
                if (/^(png|jpe?g|gif|webp|bmp|heic)$/.test(ext)) return { err: 'görsel; AI sohbeti şimdilik yalnız metin alıyor' };
                if (/^(doc|xls|ppt)$/.test(ext)) return { err: 'eski Office biçimi (.' + ext + '); .' + ext + 'x olarak kaydedip ekle' };
            } catch (e) { return { err: 'okunamadı: ' + (e.message || e) }; }
            return null;
        }

        /* ---------------- PROJE İÇİ ARAMA / DEĞİŞTİRME ---------------- */
        function fileText(n) { return sessions[n] ? sessions[n].getValue() : project.files[n]; }
        function runSearch() {
            const q = $('searchBox').value, box = $('searchResults');
            box.textContent = '';
            $('replaceRow').classList.toggle('hidden', !q);
            if (!q) return;
            const lq = q.toLowerCase();
            let total = 0, shown = 0;
            Object.keys(project.files).sort().forEach(n => {
                fileText(n).split('\n').forEach((line, idx) => {
                    const col = line.toLowerCase().indexOf(lq);
                    if (col < 0) return;
                    total++;
                    if (shown >= 60) return;
                    shown++;
                    const b = document.createElement('button');
                    b.className = 'w-full text-left px-1.5 py-0.5 rounded hover:bg-vscode-border/50 text-[11px] font-mono truncate text-gray-300';
                    b.title = n + ':' + (idx + 1);
                    const f = document.createElement('span');
                    f.className = 'text-sky-400';
                    f.textContent = baseOf(n) + ':' + (idx + 1) + '  ';
                    b.appendChild(f);
                    b.appendChild(document.createTextNode(line.trim().slice(0, 80)));
                    b.onclick = () => {
                        switchFile(n);
                        editor.gotoLine(idx + 1, col, true);
                        editor.selection.setSelectionRange({ start: { row: idx, column: col }, end: { row: idx, column: col + q.length } });
                        $('sidebar').classList.remove('sidebar-open');
                        editor.focus();
                    };
                    box.appendChild(b);
                });
            });
            const info = document.createElement('div');
            info.className = 'text-[10px] text-gray-500 px-1';
            info.textContent = total ? total + ' sonuç' + (total > shown ? ' (ilk ' + shown + ' gösteriliyor)' : '') : 'Sonuç yok';
            box.appendChild(info);
        }
        async function replaceInProject() {
            const q = $('searchBox').value, r = $('replaceBox').value;
            if (!q) return;
            const lq = q.toLowerCase(), hits = [];
            Object.keys(project.files).forEach(n => { if (fileText(n).toLowerCase().includes(lq)) hits.push(n); });
            if (!hits.length) return toast('Eşleşme yok');
            if (!(await askConfirm('Tümünü değiştir', hits.length + ' dosyada "' + q + '" → "' + r + '" yapılacak.', 'Değiştir'))) return;
            const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
            let count = 0;
            hits.forEach(n => { setFileContent(n, fileText(n).replace(re, () => { count++; return r; })); });
            scheduleSave();
            runSearch();
            toast(count + ' yer değiştirildi (' + hits.length + ' dosya)');
        }
        $('searchBox').addEventListener('input', () => { clearTimeout(runSearch._t); runSearch._t = setTimeout(runSearch, 200); });

        function ensurePlainApkFiles() {
            if (!has(project.files, 'index.html')) return toast('Projede index.html yok; düz HTML projesi için gerekli.');
            const i = getApkInputs();
            if (!i) return;
            const want = {
                'package.json': makePackageJson(i, true),
                'scripts/build-www.mjs': PLAIN_BUILD,
                'capacitor.config.json': makeCapConfig(i, 'www'),
                '.github/workflows/android.yml': makeWorkflow(i),
                '.gitignore': GITIGNORE
            };
            let n = 0;
            Object.keys(want).forEach(k => {
                if (!has(project.files, k) && !pathConflict(project.files, k)) { project.files[k] = want[k]; n++; }
            });
            renderFiles();
            scheduleSave();
            toast(n ? n + ' dosya eklendi (düz HTML → APK).' : 'Gerekli dosyalar zaten projede.');
        }

        function ensureApkFiles(webOnly) {
            const i = getApkInputs(!!webOnly) || getApkInputs(true);
            if (!i) return;
            const want = {
                'package.json': makePackageJson(i),
                'vite.config.js': VITE_CONFIG,
                '.gitignore': GITIGNORE
            };
            if (!webOnly) {
                want['capacitor.config.json'] = makeCapConfig(i);
                want['.github/workflows/android.yml'] = makeWorkflow(i);
            }
            const appFile = ['src/App.jsx', 'src/App.tsx', 'App.jsx', 'App.tsx'].find(x => has(project.files, x));
            let note = '';
            if (appFile) {
                if (!has(project.files, 'index.html')) want['index.html'] = VITE_INDEX;
                if (!has(project.files, 'src/main.jsx') && !has(project.files, 'src/main.tsx')) {
                    const imp = (appFile.startsWith('src/') ? './' : '../') + baseOf(appFile);
                    const selfRender = !/export\s+default/.test(project.files[appFile] || '');
                    if (selfRender) {
                        // AI'ın tek dosya kodu: kendi kendini çizer, React'i global kullanır
                        want['src/globals.js'] = GLOBALS_JS;
                        want['src/main.jsx'] = "import './globals.js';\nimport '" + imp + "';\nimport './index.css';\n";
                    } else {
                        want['src/main.jsx'] = viteMain(imp);
                    }
                    if (!has(project.files, 'src/index.css')) {
                        want['src/index.css'] = TW_CSS;
                        want['tailwind.config.js'] = TW_CONFIG;
                        want['postcss.config.js'] = POSTCSS_CONFIG;
                    }
                }
            } else {
                note = ' App.jsx bulunamadı; index.html ve src/main.jsx eklenmedi.';
            }
            let n = 0;
            Object.keys(want).forEach(k => {
                if (!has(project.files, k) && !pathConflict(project.files, k)) { project.files[k] = want[k]; n++; }
            });
            renderFiles();
            scheduleSave();
            toast(n ? n + ' dosya eklendi.' + note : 'Gerekli dosyalar zaten projede.' + note);
        }

        function copyGeneratedConfig() {
            if (!lastGenerated) return toast('Önce bir dosya üret');
            const text = lastGenerated.content;
            const fallback = () => {
                const ta = document.createElement('textarea');
                ta.value = text; document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); toast('Panoya kopyalandı'); } catch (e) { toast('Kopyalanamadı'); }
                ta.remove();
            };
            if (navigator.clipboard && window.isSecureContext) {
                navigator.clipboard.writeText(text).then(() => toast('Panoya kopyalandı'), fallback);
            } else fallback();
        }

        function downloadGeneratedConfig() {
            if (!lastGenerated) return toast('Önce bir dosya üret');
            downloadBlob(lastGenerated.content, lastGenerated.filename.split('/').pop());
        }

        /* ---------------- DOSYA İŞLEMLERİ ---------------- */
        function downloadBlob(data, filename) {
            const blob = data instanceof Blob ? data : new Blob([data], { type: "text/plain;charset=utf-8" });
            const a = document.createElement("a");
            const url = URL.createObjectURL(blob);
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }



        /* ---------------- TEMA / KENAR ÇUBUĞU ---------------- */
        function setThemeIcon(n) {
            const u = document.querySelector('#themeIcon use');
            if (u) u.setAttribute('href', '#i-' + n);
        }

        function toggleTheme(silent) {
            if (activeTheme === 'monokai') {
                editor.setTheme("ace/theme/chrome");
                activeTheme = 'chrome';
                setThemeIcon('moon');
            } else {
                editor.setTheme("ace/theme/monokai");
                activeTheme = 'monokai';
                setThemeIcon('sun');
            }
            if (silent !== true) scheduleSave();
        }


        /* ---------------- YAZIM ÇUBUĞU: imleç konumlu kod parçası ---------------- */
        // "|" işareti imlecin kalacağı yeri gösterir. Satır başı girinti otomatik korunur.
        function insertCaret(text) {
            const pos = editor.getCursorPosition();
            const line = editor.session.getLine(pos.row);
            const indent = (/^\s*/.exec(line) || [''])[0];
            const t = text.replace(/\n/g, '\n' + indent);
            const k = t.indexOf('|');
            const clean = t.replace('|', '');
            const doc = editor.session.getDocument();
            const startIdx = doc.positionToIndex(editor.getCursorPosition());
            editor.insert(clean);
            if (k >= 0) editor.moveCursorToPosition(doc.indexToPosition(startIdx + k));
            editor.focus();
        }

        /* ---------------- ZEN (ODAK) MODU ---------------- */
        let zenMode = '';
        function setZen(m) {
            zenMode = m || '';
            document.body.classList.remove('zen-editor', 'zen-preview');
            if (zenMode) document.body.classList.add('zen-' + zenMode);
            const bar = document.getElementById('zenBar');
            bar.classList.toggle('hidden', !zenMode);
            bar.classList.toggle('flex', !!zenMode);
            document.getElementById('zenToggle').textContent = zenMode === 'editor' ? 'Önizleme' : 'Editör';
            // Önizleme çerçevesi gizli bölümden çıkınca bazı tarayıcılarda boş kalabiliyor:
            // yerleşim oturduktan sonra çerçeveyi yeniden yerleşime zorla ve (önizleme modunda) yeniden çalıştır.
            setTimeout(() => {
                const fr = document.getElementById('appPreviewFrame');
                fr.style.display = 'none'; void fr.offsetHeight; fr.style.display = '';
                if (zenMode === 'preview') { switchTab('preview'); runOrCompileCode({ manual: false }); }
            }, 80);
            setTimeout(() => { try { editor.resize(); } catch (e) {} if (zenMode === 'editor') editor.focus(); }, 60);
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && zenMode) setZen(''); });
        // Zen modunda yeni yüklenen önizlemenin boş (0x0) kalmaması için yüklenince yerleşimi tazele.
        document.getElementById('appPreviewFrame').addEventListener('load', () => {
            const fr = document.getElementById('appPreviewFrame');
            fr.style.display = 'none'; void fr.offsetHeight; fr.style.display = '';
        });
