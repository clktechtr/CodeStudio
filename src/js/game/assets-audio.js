        /* ---------------- v81: AI ile varlık üretme/düzenleme + piksel editörü ---------------- */
        let gmAiBusy = false, gmPxD = null, gmPxCh = 'a', gmPxTool = 'pen', gmPxUndo = [], gmPxCell = 16, gmPxDown = false, gmPxNote = '';
        function gmHex6(c) { c = String(c || '').trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/.test(c) ? c : null; }
        function gmValidGrid(o) {
            if (!o || typeof o !== 'object') return { err: 'çizim biçimi yok' };
            const src = o.pal || o.palette; if (!src || typeof src !== 'object') return { err: 'palet yok' };
            const pal = {}; let np = 0;
            Object.keys(src).forEach(k => { if (k.length !== 1 || k === '.') return; const h = gmHex6(src[k]); if (h) { pal[k] = h; np++; } });
            if (!np) return { err: 'palet boş' }; if (np > 24) return { err: 'çok fazla renk (en fazla 24)' };
            let rows = o.rows; if (typeof rows === 'string') rows = rows.split(/[\n|,]/);
            if (!Array.isArray(rows)) return { err: 'rows (satırlar) yok' };
            rows = rows.map(r => String(r).replace(/\s/g, '')); if (rows.length < 4 || rows.length > 48) return { err: 'satır sayısı 4-48 arası olmalı' };
            const w = Math.max.apply(null, rows.map(r => r.length)); if (w < 4 || w > 48) return { err: 'genişlik 4-48 arası olmalı' };
            if (rows.filter(r => r.length < w - 2).length > rows.length / 3) return { err: 'satır uzunlukları tutmuyor' };
            let bad = 0, tot = 0;
            rows = rows.map(r => (r + '.'.repeat(w - r.length)).split('').map(ch => { tot++; if (ch === '.') return '.'; if (pal[ch]) return ch; bad++; return '.'; }).join(''));
            if (bad > tot * 0.1) return { err: 'paletde olmayan harfler var' };
            if (!rows.some(r => /[^.]/.test(r))) return { err: 'çizim boş' };
            const used = new Set(rows.join('')); Object.keys(pal).forEach(k => { if (!used.has(k)) delete pal[k]; });
            return { def: { k: 'grid', pal, rows } };
        }
        function gmAiParse(text, kind, frames) {
            text = String(text || '');
            if (kind === 'svg') {
                let s = ''; const j = brJson(text); if (j && typeof j.svg === 'string') s = j.svg; else { const m = /<svg[\s\S]*<\/svg>/i.exec(text); if (m) s = m[0]; }
                if (!s) return { err: 'SVG bulunamadı' }; const c = gmSvgClean(s); if (!c) return { err: 'SVG geçersiz (width/height veya viewBox gerekli)' };
                if (!(c.w > 0 && c.h > 0 && c.w <= 1024 && c.h <= 1024)) return { err: 'SVG boyutu geçersiz' };
                return { defs: [{ k: 'svg', d: c.d, w: c.w, h: c.h }] };
            }
            const j = brJson(text); if (!j) { const a = /\[[\s\S]*\]/.exec(text); if (!a) return { err: 'JSON bulunamadı' }; let arr; try { arr = JSON.parse(a[0]); } catch (e) { return { err: 'JSON bozuk' }; } return gmAiFrames(arr, frames); }
            return gmAiFrames(Array.isArray(j.frames) ? j.frames : [j], frames);
        }
        function gmAiFrames(arr, frames) {
            if (!Array.isArray(arr) || !arr.length) return { err: 'kare yok' }; arr = arr.slice(0, frames); const defs = [];
            for (const a of arr) { const r = gmValidGrid(a); if (r.err) return { err: r.err }; defs.push(r.def); }
            if (defs.length < frames) return { err: 'istenen kare sayısı gelmedi (' + defs.length + '/' + frames + ')' };
            const w = defs[0].rows[0].length, h = defs[0].rows.length; if (defs.some(d => d.rows[0].length !== w || d.rows.length !== h)) return { err: 'kareler aynı boyutta değil' };
            return { defs };
        }
        function gmAiSystem() { return 'Sen deneyimli bir 2D oyun grafik sanatçısısın. Yalnızca istenen JSON\'u ver; kod bloğu, açıklama veya ek metin yazma.'; }
        function gmAiSpec(kind, n, frames) {
            if (kind === 'svg') return 'Biçim: {"svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" width=\\"' + n + '\\" height=\\"' + n + '\\" viewBox=\\"0 0 ' + n + ' ' + n + '\\">...</svg>"}. Yalnızca basit şekiller (rect, circle, ellipse, path, polygon, g) ve düz renkler kullan; script, image, harici bağlantı, filtre yok. Arka plan çizme (saydam kalsın). Nesne kadrajı doldursun.';
            const one = '{"pal":{"a":"#rrggbb","b":"#rrggbb"},"rows":["........","........"]}';
            return (frames > 1 ? 'Biçim: {"frames":[' + one + ', ... tam ' + frames + ' kare]}. Karelerin hepsi aynı boyutta ve aynı palette olsun; kareler arasında küçük hareket farkları olsun (animasyon). ' : 'Biçim: ' + one + '. ') +
                'Kurallar: her çizim tam ' + n + ' satır ve her satır tam ' + n + ' karakter olsun. "." saydam pikseldir. pal anahtarları tek harf (a-p), en çok 12 renk, değerler #rrggbb. Nesne kadrajı iyi doldursun, koyu ince kontur ve 2-3 ton gölge kullan, arka plan çizme.';
        }
        function gmAiTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), ms))]); }
        async function gmAiAsk(userText, kind, n, frames) {
            let err = '', last = '';
            for (let a = 0; a < 2; a++) {
                const t = userText + (a ? '\n\nÖnceki cevabın geçersizdi (' + err + '). Biçime tam uyarak yeniden ver.' : '');
                const r = await gmAiTimeout(aiComplete({ purpose: 'oyun_varlik', system: gmAiSystem(), turns: [{ role: 'user', text: t }], temperature: a ? 0.4 : 0.8 }), 60000);
                last = r && r.text; const p = gmAiParse(last, kind, frames); if (p.defs) { p.rid = r.rid; return p; } err = p.err;
            }
            throw new Error('AI geçerli bir çizim veremedi (' + err + '). Tarifi sadeleştirip tekrar dene.');
        }
        function gmAiSetBusy(b) { gmAiBusy = b; ['gmAiNew', 'gmAiEdit'].forEach(id => { const e = $(id); if (e) e.disabled = b; }); }
        function gmAiRefresh() {
            const e = $('gmAiEdit'); if (!e) return; const r = gmReadAssets(), d = r.map && r.map[gmSel];
            e.classList.toggle('hidden', !d || d.k === 'anim'); $('gmAiSel').textContent = d ? 'Seçili varlık: ' + gmSel : 'Düzenlemek için aşağıdan bir varlık seç.';
            $('gmAiFrames').disabled = $('gmAiKind').value === 'svg';
        }
        async function gmAiNew() {
            if (gmAiBusy) return; if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const what = String($('gmAiText').value || '').trim().slice(0, 300); if (what.length < 3) return gmMsg('Ne çizileceğini yaz (örn: "kırmızı şapkalı sevimli robot").', true);
            const kind = $('gmAiKind').value, n = parseInt($('gmAiSize').value, 10) || 16, frames = kind === 'svg' ? 1 : (parseInt($('gmAiFrames').value, 10) || 1);
            const r = gmReadAssets(); if (r.err) return gmMsg(r.err, true);
            const prompt = '2D oyun için bir varlık çiz: "' + what + '". Boyut: ' + n + '×' + n + '.\n' + gmAiSpec(kind, n, frames);
            gmAiSetBusy(true); gmMsg('AI çiziyor…', false);
            try {
                const p = await gmAiAsk(prompt, kind, n, frames), base = gmUniqueName(what.split(/\s+/).slice(0, 2).join('_'), r.map), cat = 'Benim';
                if (p.defs.length > 1) {
                    const names = p.defs.map((d, i) => { const nm = base + '_' + (i + 1); r.map[nm] = Object.assign(d, { cat, label: what.slice(0, 40) + ' ' + (i + 1) }); return nm; });
                    r.map[base] = { k: 'anim', frames: names, fps: 6, cat, label: what.slice(0, 40) + ' (anim)' };
                } else r.map[base] = Object.assign(p.defs[0], { cat, label: what.slice(0, 40) });
                gmWriteAssets(r.map); gmSel = p.defs.length > 1 ? base + '_1' : base; gmRenderAssets();
                aiQ('oyun_varlik', 'uretildi', true, { kind, n, frames, rid: p.rid });
                gmMsg('✓ Yeni varlık: ' + base + (p.defs.length > 1 ? ' (' + p.defs.length + ' karelik animasyon; oyunda g.sprite("' + base + '") yeter)' : '') + '. Beğenmediysen pikselle düzenleyebilir ya da tekrar üretebilirsin.', false);
            } catch (e) { aiQ('oyun_varlik', 'hata', false, {}); gmMsg('Varlık üretilemedi: ' + e.message, true); }
            finally { gmAiSetBusy(false); }
        }
        async function gmAiEdit() {
            if (gmAiBusy) return; if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const r = gmReadAssets(); if (r.err) return gmMsg(r.err, true); const d = r.map[gmSel]; if (!d || d.k === 'anim') return gmMsg('Önce düzenlenecek bir varlık seç.', true);
            const what = String($('gmAiText').value || '').trim().slice(0, 300); if (what.length < 3) return gmMsg('Ne değişsin? (örn: "şapkayı mavi yap, kılıç ekle")', true);
            gmAiSetBusy(true); gmMsg('AI düzenliyor…', false);
            try {
                let cur = d, note = '';
                if (d.k === 'png') { cur = await gmPngToGrid(d, 32, 12); note = ' (görüntü, AI\'ın düzenleyebilmesi için en çok 32×32 ve 12 renkli piksel çizime çevrildi)'; }
                const kind = cur.k === 'svg' ? 'svg' : 'grid', n = kind === 'svg' ? Math.round(Math.max(cur.w || 32, cur.h || 32)) : cur.rows.length;
                const curTxt = kind === 'svg' ? cur.d : JSON.stringify({ pal: cur.pal, rows: cur.rows });
                const prompt = 'Mevcut 2D oyun varlığı (' + (kind === 'svg' ? 'SVG' : cur.rows[0].length + '×' + cur.rows.length + ' piksel çizim') + '):\n' + curTxt + '\n\nİstenen değişiklik: "' + what + '". Varlığı bu değişikliğe göre güncelle; istenmeyen her şeyi ve boyutu koru.\n' + gmAiSpec(kind, n, 1);
                const p = await gmAiAsk(prompt, kind, n, 1), nd = Object.assign(p.defs[0], { cat: d.cat || 'Benim', label: d.label || gmSel });
                const keep = $('gmKeep').checked || d.k === 'png', name = gmUniqueName(gmSel + '_ai', r.map);
                if (keep) { r.map[name] = nd; gmSel = name; } else r.map[gmSel] = nd;
                gmWriteAssets(r.map); gmRenderAssets(); aiQ('oyun_varlik', 'duzenlendi', true, { kind, rid: p.rid });
                gmMsg('✓ ' + (keep ? 'Yeni varlık: ' + name : 'Varlık güncellendi') + note + '. Geri almak için Sürüm geçmişini kullanabilirsin.', false);
            } catch (e) { aiQ('oyun_varlik', 'duzenleme_hata', false, {}); gmMsg('Düzenlenemedi: ' + e.message, true); }
            finally { gmAiSetBusy(false); }
        }
        // --- PNG/JPG -> piksel çizim (az renkli)
        async function gmPngToGrid(def, maxDim, maxColors) {
            const src = await gmToCanvas(def), s = Math.min(1, maxDim / Math.max(src.width, src.height)), w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s));
            const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(src, 0, 0, w, h); const dt = x.getImageData(0, 0, w, h).data;
            const hist = new Map(); for (let i = 0; i < dt.length; i += 4) { if (dt[i + 3] < 128) continue; const k = (dt[i] >> 3) << 10 | (dt[i + 1] >> 3) << 5 | dt[i + 2] >> 3; hist.set(k, (hist.get(k) || 0) + 1); }
            const ex = k => { const r = k >> 10 & 31, g = k >> 5 & 31, b = k & 31; return [r << 3 | r >> 2, g << 3 | g >> 2, b << 3 | b >> 2]; };
            const sorted = [...hist.entries()].sort((a, b) => b[1] - a[1]).map(e => ex(e[0])); let ch = [];
            for (const thr of [24, 32, 44, 60, 80, 110, 150, 220, 450]) { ch = []; for (const col of sorted) { if (ch.every(p => Math.hypot(p[0] - col[0], p[1] - col[1], p[2] - col[2]) > thr)) ch.push(col); } if (ch.length <= maxColors) break; }
            ch = ch.slice(0, maxColors); const keys = 'abcdefghijklmnop'.slice(0, Math.max(1, ch.length)), pal = {}; ch.forEach((p, i) => { pal[keys[i]] = '#' + p.map(v => ('0' + v.toString(16)).slice(-2)).join(''); });
            const rows = []; for (let y = 0; y < h; y++) { let r = ''; for (let xx = 0; xx < w; xx++) { const i = (y * w + xx) * 4; if (dt[i + 3] < 128 || !ch.length) { r += '.'; continue; } let bi = 0, bd = 1e9; ch.forEach((p, j) => { const dd = (p[0] - dt[i]) ** 2 + (p[1] - dt[i + 1]) ** 2 + (p[2] - dt[i + 2]) ** 2; if (dd < bd) { bd = dd; bi = j; } }); r += keys[bi]; } rows.push(r); }
            return { k: 'grid', pal, rows, cat: def.cat || 'Benim', label: def.label || 'çizim' };
        }
        // --- piksel editörü
        function gmPxDraw() {
            const cv = $('gmPxCv'), d = gmPxD, w = d.rows[0].length, h = d.rows.length, c = gmPxCell; cv.width = w * c; cv.height = h * c; cv.style.width = w * c + 'px'; cv.style.height = h * c + 'px'; const x = cv.getContext('2d');
            for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { x.fillStyle = (xx + y) % 2 ? '#3a3a3a' : '#4a4a4a'; x.fillRect(xx * c, y * c, c, c); const ch = d.rows[y][xx]; if (ch !== '.' && d.pal[ch]) { x.fillStyle = d.pal[ch]; x.fillRect(xx * c, y * c, c, c); } }
            if (c >= 8) { x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1; for (let i = 0; i <= w; i++) { x.beginPath(); x.moveTo(i * c + .5, 0); x.lineTo(i * c + .5, h * c); x.stroke(); } for (let j = 0; j <= h; j++) { x.beginPath(); x.moveTo(0, j * c + .5); x.lineTo(w * c, j * c + .5); x.stroke(); } }
            cv.setAttribute('aria-label', 'Piksel çizim alanı ' + w + '×' + h + '. Dokunarak boya.');
            const pe = $('gmPxPal'); pe.textContent = ''; Object.keys(d.pal).forEach(k => { const b = document.createElement('button'); b.type = 'button'; b.className = 'w-8 h-8 rounded border-2 ' + (k === gmPxCh && gmPxTool !== 'erase' ? 'border-white' : 'border-transparent'); b.style.background = d.pal[k]; b.setAttribute('aria-label', 'Renk ' + d.pal[k]); b.setAttribute('aria-pressed', k === gmPxCh && gmPxTool !== 'erase' ? 'true' : 'false'); b.onclick = () => { gmPxCh = k; if (gmPxTool === 'erase') gmPxTool = 'pen'; $('gmPxColor').value = d.pal[k]; gmPxDraw(); }; pe.appendChild(b); });
            ['pen', 'erase', 'fill'].forEach(t => { const b = $('gmPxT_' + t); b.setAttribute('aria-pressed', gmPxTool === t ? 'true' : 'false'); b.className = 'px-2.5 py-1.5 rounded-lg ' + (gmPxTool === t ? 'bg-emerald-700 text-white' : 'bg-vscode-border text-gray-100'); });
            $('gmPxUndo').disabled = !gmPxUndo.length;
        }
        function gmPxSet(t) { gmPxTool = t; gmPxDraw(); }
        function gmPxPos(e) { const cv = $('gmPxCv'), r = cv.getBoundingClientRect(), d = gmPxD; const x = Math.floor((e.clientX - r.left) / r.width * d.rows[0].length), y = Math.floor((e.clientY - r.top) / r.height * d.rows.length); return (x < 0 || y < 0 || x >= d.rows[0].length || y >= d.rows.length) ? null : [x, y]; }
        function gmPxPut(x, y, ch) { const r = gmPxD.rows[y]; if (r[x] === ch) return false; gmPxD.rows[y] = r.slice(0, x) + ch + r.slice(x + 1); return true; }
        function gmPxPaint(x, y) {
            const ch = gmPxTool === 'erase' ? '.' : gmPxCh;
            if (gmPxTool === 'fill') { const from = gmPxD.rows[y][x]; if (from === ch) return; const st = [[x, y]]; const w = gmPxD.rows[0].length, h = gmPxD.rows.length; while (st.length) { const p = st.pop(), px = p[0], py = p[1]; if (px < 0 || py < 0 || px >= w || py >= h || gmPxD.rows[py][px] !== from) continue; gmPxPut(px, py, ch); st.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]); } }
            else gmPxPut(x, y, ch);
        }
        function gmPxPush() { gmPxUndo.push(JSON.stringify({ rows: gmPxD.rows, pal: gmPxD.pal })); if (gmPxUndo.length > 40) gmPxUndo.shift(); }
        function gmPxPointer(e, down) {
            if (!gmPxD) return; if (down) { e.preventDefault(); gmPxDown = true; gmPxPush(); try { $('gmPxCv').setPointerCapture(e.pointerId); } catch (x) {} } else if (!gmPxDown) return;
            const p = gmPxPos(e); if (!p) return; const before = gmPxD.rows.join(); gmPxPaint(p[0], p[1]); if (gmPxD.rows.join() !== before) gmPxDraw(); else if (down) gmPxUndo.pop();
        }
        function gmPxBack() { if (!gmPxUndo.length) return; const o = JSON.parse(gmPxUndo.pop()); gmPxD.rows = o.rows; gmPxD.pal = o.pal; if (!gmPxD.pal[gmPxCh]) gmPxCh = Object.keys(gmPxD.pal)[0] || 'a'; gmPxDraw(); }
        function gmPxNewKey() { const all = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (const k of all) if (!gmPxD.pal[k]) return k; return null; }
        function gmPxAddColor() { const k = gmPxNewKey(); if (!k) return gmMsg('Renk sınırı doldu.', true); gmPxPush(); gmPxD.pal[k] = gmHex6($('gmPxColor').value) || '#ffffff'; gmPxCh = k; gmPxTool = 'pen'; gmPxDraw(); }
        function gmPxChangeColor() { if (!gmPxD.pal[gmPxCh]) return; gmPxPush(); gmPxD.pal[gmPxCh] = gmHex6($('gmPxColor').value) || gmPxD.pal[gmPxCh]; gmPxDraw(); }
        async function gmPxOpen() {
            const r = gmReadAssets(); if (r.err) return gmMsg(r.err, true); const d = r.map[gmSel]; if (!d || d.k === 'anim') return gmMsg('Önce düzenlenecek bir varlık seç.', true);
            try {
                let g = d, note = ''; if (d.k !== 'grid') { g = await gmPngToGrid(d, 32, 12); note = 'Görüntü, pikselle düzenlenebilmesi için en çok 32×32 ve 12 renkli çizime çevrildi; kaydedince yeni varlık olur.'; }
                gmPxStart(JSON.parse(JSON.stringify(g)), note, d.k !== 'grid');
            } catch (e) { gmMsg('Editör açılamadı: ' + e.message, true); }
        }
        function gmPxStart(g, note, forceNew) {
            gmPxD = g; gmPxUndo = []; gmPxTool = 'pen'; gmPxCh = Object.keys(g.pal)[0] || 'a'; gmPxNote = note || ''; const m = Math.max(g.rows[0].length, g.rows.length); gmPxCell = Math.max(4, Math.min(24, Math.floor(300 / m)));
            $('gmPxNote').textContent = gmPxNote; $('gmPx').dataset.forceNew = forceNew ? '1' : ''; $('gmPx').classList.remove('hidden'); $('gmEdit').classList.add('hidden'); $('gmPxColor').value = g.pal[gmPxCh] || '#ffffff'; $('gmPxOver').disabled = !!forceNew; gmPxDraw(); $('gmPx').scrollIntoView({ block: 'nearest' });
        }
        function gmPxNew() {
            const r = gmReadAssets(); if (r.err) return gmMsg(r.err, true); if (!project.game) return gmMsg('Önce bir oyun başlat.', true);
            const n = 16, rows = []; for (let i = 0; i < n; i++) rows.push('.'.repeat(n)); gmSel = ''; gmPxStart({ k: 'grid', pal: { a: '#111111', b: '#ffffff', c: '#e63946', d: '#2f6fed' }, rows, cat: 'Benim', label: 'çizimim' }, 'Boş 16×16 tuval. Renk seç, dokunarak boya, sonra "Yeni varlık olarak kaydet".', true);
        }
        function gmPxClose() { gmPxD = null; gmPxDown = false; $('gmPx').classList.add('hidden'); gmRenderAssets(); }
        function gmPxSave(asNew) {
            if (!gmPxD) return; const r = gmReadAssets(); if (r.err) return gmMsg(r.err, true); const d = JSON.parse(JSON.stringify(gmPxD)); const used = new Set(d.rows.join('')); Object.keys(d.pal).forEach(k => { if (!used.has(k)) delete d.pal[k]; });
            if (!d.rows.some(x => /[^.]/.test(x))) return gmMsg('Çizim boş; önce bir şeyler boya.', true);
            const force = $('gmPx').dataset.forceNew === '1'; let name;
            if (asNew || force || !gmSel || !r.map[gmSel]) { name = gmUniqueName((gmSel || 'cizim') + (gmSel ? '_cizim' : ''), r.map); r.map[name] = d; } else { name = gmSel; r.map[name] = d; }
            gmWriteAssets(r.map); gmSel = name; gmPxD = null; $('gmPx').classList.add('hidden'); gmRenderAssets(); gmMsg('✓ Kaydedildi: ' + name, false);
        }
        try {
            const hue = $('gmHue'), lt = $('gmLight'); if (hue) hue.addEventListener('input', () => { $('gmHueV').textContent = hue.value + '°'; }); if (lt) lt.addEventListener('input', () => { $('gmLightV').textContent = (lt.value > 0 ? '+' : '') + lt.value; });
            const pc = $('gmPxCv'); if (pc) { pc.addEventListener('pointerdown', e => gmPxPointer(e, true)); pc.addEventListener('pointermove', e => gmPxPointer(e, false)); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => pc.addEventListener(n, () => { gmPxDown = false; })); }
        } catch (e) {}

        /* ---------------- v82: ses efektleri + müzik (game/sounds.js) ---------------- */
        const GM_SND_FILE = 'game/sounds.js';
        let gmSSel = '', gmSPlay = null, gmSBusy = false, gmSPackSel = new Set();
        function gmEng() { if (!window.__gmE) { const r = { AudioContext: window.AudioContext || window.webkitAudioContext, console: console }; csGameLib(r); window.__gmE = r.CSGame; } return window.__gmE; }
        function gmSoundsSource(map) {
            return '// game/sounds.js: oyun sesleri (efekt + müzik). CodeStudio "Oyun stüdyosu > Sesler"den yönetilir. Kullanım: g.sfx("ad"), g.music("ad", {vol: 0.4}), g.stopMusic()\nCSGame.addSounds({\n' + Object.keys(map).map(n => JSON.stringify(n) + ': ' + JSON.stringify(map[n])).join(',\n') + '\n});\n';
        }
        function gmReadSounds() {
            if (!has(project.files, GM_SND_FILE)) return { map: {} };
            const m = /CSGame\.addSounds\((\{[\s\S]*\})\);?\s*$/.exec(String(fileText(GM_SND_FILE)).trim());
            if (!m) return { err: 'game/sounds.js biçimi bozulmuş (CSGame.addSounds({...}); olmalı).' };
            try { const o = JSON.parse(m[1]); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; return { map: o }; } catch (e) { return { err: 'game/sounds.js geçerli JSON değil; Sürüm geçmişinden eski hâline dönebilirsin.' }; }
        }
        function gmSndWire() {
            if (!has(project.files, 'index.html')) return; const h = String(fileText('index.html')); if (/game\/sounds\.js/.test(h)) return;
            if (/<script[^>]*src=["']game\/assets\.js["'][^>]*><\/script>/i.test(h)) putFile('index.html', h.replace(/(<script[^>]*src=["']game\/assets\.js["'][^>]*><\/script>)/i, '$1\n<script src="game/sounds.js"><\/script>'));
            else if (/<script[^>]*src=["']game\.js["']/i.test(h)) putFile('index.html', h.replace(/(<script[^>]*src=["']game\.js["'])/i, '<script src="game/sounds.js"><\/script>\n$1'));
            else putFile('index.html', h.replace(/<\/body>/i, '<script src="game/sounds.js"><\/script>\n</body>'));
        }
        function gmEnsureSndLib() { if (project.game && (!has(project.files, 'cs-game.js') || !/addSounds/.test(fileText('cs-game.js')))) putFile('cs-game.js', gmLibSource()); }
        function gmWriteSounds(map) { putFile(GM_SND_FILE, gmSoundsSource(map)); gmEnsureSndLib(); gmSndWire(); renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {} }
        function gmUsedSoundNames(src) { const out = new Set(); String(src).replace(/['"]([a-z0-9_]+)['"]/g, (m, n) => { if (GM_SPACK[n]) out.add(n); return m; }); return out; }
        function gmSndStop() { try { gmEng().stopMusic(); } catch (e) {} gmSPlay = null; }
        function gmSndPlay(def) { gmSndStop(); try { const c = gmEng().okSound(def); if (!c) return gmMsg('Bu ses çalınamadı (tanım geçersiz).', true); gmSPlay = gmEng().playDef(def); } catch (e) { gmMsg('Ses çalınamadı: ' + e.message, true); } }
        function gmSndKind(d) { return d.k === 'music' ? 'müzik' : 'efekt'; }
        function gmSndDur(d) { if (d.k === 'sfx') return d.notes.reduce((a, n) => a + n[1], 0).toFixed(1) + ' sn'; const st = Math.max.apply(null, d.tracks.map(t => t.seq.length)); return (st * 30 / d.bpm).toFixed(0) + ' sn döngü · ' + d.bpm + ' bpm'; }
        function gmRenderSounds() {
            const box = $('gmSnds'), info = $('gmSndInfo'); box.textContent = '';
            if (!project.game) { info.textContent = 'Önce "Şablonlar" sekmesinden bir oyun başlat ya da Varlıklar sekmesinde bu projeyi oyun yap.'; $('gmSndBtns').classList.add('hidden'); $('gmSndEdit').classList.add('hidden'); $('gmSndAi').classList.add('hidden'); return; }
            $('gmSndBtns').classList.remove('hidden'); $('gmSndAi').classList.remove('hidden'); const r = gmReadSounds();
            if (r.err) { info.textContent = '⚠ ' + r.err; info.className = 'text-red-300'; return; }
            const names = Object.keys(r.map); info.className = 'text-gray-300'; const fx = names.filter(n => r.map[n].k === 'sfx').length;
            info.textContent = names.length ? names.length + ' ses (' + fx + ' efekt, ' + (names.length - fx) + ' müzik). Oyun kodunda g.sfx("ad") veya g.music("ad") ile çalınır; yerleştirmeyi AI\'a yaptırabilirsin.' : 'Henüz ses yok. Hazır paketten ekle ya da AI\'a ürettir. (Yerleşik g.sfx("coin"|"jump"|"hit"|"shoot"|"boom"|"win"|"lose"|"click") her zaman çalışır.)';
            if (gmSSel && !r.map[gmSSel]) gmSSel = '';
            names.forEach(n => {
                const d = r.map[n], row = document.createElement('div'); row.className = 'flex items-center gap-2 p-1.5 rounded-lg border ' + (n === gmSSel ? 'border-emerald-400 bg-emerald-900/20' : 'border-vscode-border');
                const pl = document.createElement('button'); pl.type = 'button'; pl.className = 'shrink-0 w-9 h-9 rounded-lg bg-sky-700 hover:bg-sky-600 text-white'; pl.textContent = '▶'; pl.setAttribute('aria-label', n + ' sesini çal'); pl.onclick = () => gmSndPlay(d);
                const sel = document.createElement('button'); sel.type = 'button'; sel.className = 'flex-1 min-w-0 text-left'; sel.setAttribute('aria-pressed', n === gmSSel ? 'true' : 'false'); sel.setAttribute('aria-label', n + ' sesini seç');
                const a = document.createElement('div'); a.className = 'text-gray-100 truncate'; a.textContent = (d.k === 'music' ? '🎵 ' : '🔊 ') + n; const b = document.createElement('div'); b.className = 'text-gray-400 text-[11px] truncate'; b.textContent = gmSndKind(d) + ' · ' + gmSndDur(d) + (d.label ? ' · ' + d.label : '');
                sel.appendChild(a); sel.appendChild(b); sel.onclick = () => { gmSSel = n; gmRenderSounds(); }; row.appendChild(pl); row.appendChild(sel); box.appendChild(row);
            });
            const ed = $('gmSndEdit'); ed.classList.toggle('hidden', !gmSSel);
            if (gmSSel) { const d = r.map[gmSSel]; $('gmSndName').value = gmSSel; $('gmSndSfxTools').classList.toggle('hidden', d.k !== 'sfx'); $('gmSndMusTools').classList.toggle('hidden', d.k !== 'music'); }
            $('gmSAiEdit').classList.toggle('hidden', !gmSSel);
        }
        function gmSndPackShow() {
            const box = $('gmSPack'); box.textContent = ''; gmSPackSel.clear(); $('gmSPackWrap').classList.remove('hidden'); const cur = gmReadSounds().map || {};
            ['Efekt', 'Müzik'].forEach(cat => {
                const names = Object.keys(GM_SPACK).filter(n => GM_SPACK[n].cat === cat); const h = document.createElement('div'); h.className = 'text-gray-200 font-semibold mt-2'; h.textContent = cat; box.appendChild(h);
                names.forEach(n => {
                    const d = GM_SPACK[n], row = document.createElement('div'); row.className = 'flex items-center gap-2 py-1';
                    const pl = document.createElement('button'); pl.type = 'button'; pl.className = 'shrink-0 w-9 h-9 rounded-lg bg-sky-700 hover:bg-sky-600 text-white'; pl.textContent = '▶'; pl.setAttribute('aria-label', d.label + ' önizleme'); pl.onclick = () => gmSndPlay(d);
                    const lb = document.createElement('label'); lb.className = 'flex-1 min-w-0 flex items-center gap-2 text-gray-100'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.disabled = has(cur, n); cb.onchange = () => { cb.checked ? gmSPackSel.add(n) : gmSPackSel.delete(n); $('gmSPackCount').textContent = gmSPackSel.size + ' seçili'; };
                    const tx = document.createElement('span'); tx.className = 'truncate'; tx.textContent = d.label + ' (' + n + ')' + (has(cur, n) ? ' · ekli' : ''); lb.appendChild(cb); lb.appendChild(tx); row.appendChild(pl); row.appendChild(lb); box.appendChild(row);
                });
            });
            $('gmSPackCount').textContent = '0 seçili';
        }
        function gmSndPackAdd() {
            const r = gmReadSounds(); if (r.err) return gmMsg(r.err, true); let n = 0; gmSPackSel.forEach(k => { if (GM_SPACK[k] && !has(r.map, k)) { r.map[k] = JSON.parse(JSON.stringify(GM_SPACK[k])); n++; } });
            if (!n) return gmMsg('Önce eklenecek sesleri seç.', true); gmWriteSounds(r.map); gmSPackSel.clear(); $('gmSPackWrap').classList.add('hidden'); gmRenderSounds(); gmMsg('✓ ' + n + ' ses eklendi.', false);
        }
        function gmSndSemi(note, st) { const m = /^([A-G])([#b]?)([1-7])$/.exec(note); if (!m) return note; const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); let v = (+m[3] + 1) * 12 + base + st; v = Math.max(24, Math.min(95, v)); const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; return names[v % 12] + (Math.floor(v / 12) - 1); }
        function gmSndOp(d, op) {
            const c = JSON.parse(JSON.stringify(d));
            if (c.k === 'sfx') {
                if (op === 'up' || op === 'down') { const f = op === 'up' ? 1.26 : 1 / 1.26; c.notes.forEach(n => { n[0] = Math.max(20, Math.min(8000, n[0] * f)); if (n[3]) n[3] = Math.max(20, Math.min(8000, n[3] * f)); }); }
                else if (op === 'fast' || op === 'slow') { const f = op === 'fast' ? 0.7 : 1.4; c.notes.forEach(n => { n[1] = Math.max(0.01, Math.min(1.5, n[1] * f)); }); }
                else if (op === 'rev') c.notes.reverse();
                else if (op === 'soft') c.notes.forEach(n => { n[4] = Math.max(0.05, (n[4] == null ? 1 : n[4]) * 0.6); });
                else return null;
                c.notes.forEach(n => { n[0] = Math.round(n[0]); if (n[3]) n[3] = Math.round(n[3]); n[1] = Math.round(n[1] * 1000) / 1000; });
            } else {
                if (op === 'up' || op === 'down') { const st = op === 'up' ? 2 : -2; c.tracks.forEach(t => { if (t.wave !== 'noise') t.seq = t.seq.map(x => x === '-' || x === 'x' ? x : gmSndSemi(x, st)); }); }
                else if (op === 'fast' || op === 'slow') c.bpm = Math.max(60, Math.min(200, Math.round(c.bpm * (op === 'fast' ? 1.15 : 0.87))));
                else if (op === 'soft') c.tracks.forEach(t => { t.vol = Math.max(0.05, Math.round(t.vol * 60) / 100); });
                else return null;
            }
            return c;
        }
        function gmSndTool(op) {
            const r = gmReadSounds(); if (r.err) return gmMsg(r.err, true); const d = r.map[gmSSel]; if (!d) return gmMsg('Önce bir ses seç.', true);
            const nd = gmSndOp(d, op); if (!nd || !gmEng().okSound(nd)) return gmMsg('Bu işlem uygulanamadı.', true);
            const name = gmUniqueName(gmSSel + '_' + ({ up: 'tiz', down: 'pes', fast: 'hizli', slow: 'yavas', rev: 'ters', soft: 'hafif' })[op], r.map), keep = $('gmSKeep').checked;
            if (keep) { r.map[name] = nd; gmSSel = name; } else r.map[gmSSel] = nd;
            gmWriteSounds(r.map); gmRenderSounds(); gmSndPlay(nd); gmMsg('✓ ' + (keep ? 'Yeni ses: ' + name : 'Ses güncellendi') + '.', false);
        }
        function gmSndRename() {
            const r = gmReadSounds(); if (r.err || !gmSSel) return; const n = gmCleanName($('gmSndName').value); if (!n || !/^[a-z_]/.test(n)) return gmMsg('Ad harfle başlamalı (a-z, 0-9, _).', true); if (n === gmSSel) return; if (has(r.map, n)) return gmMsg('Bu ad zaten var.', true);
            const o = gmSSel; r.map[n] = r.map[o]; delete r.map[o]; gmWriteSounds(r.map);
            let cnt = 0; Object.keys(project.files).forEach(f => { if (/\.(js|jsx|ts|tsx|html)$/i.test(f) && !GM_HIDE.test(f) && f !== GM_SND_FILE) { const t = String(fileText(f)), re = new RegExp('([\'"])' + o + '\\1', 'g'); if (re.test(t)) { putFile(f, t.replace(re, '$1' + n + '$1')); cnt++; } } });
            gmSSel = n; renderFiles(); gmRenderSounds(); gmMsg('✓ Ad değişti' + (cnt ? '; ' + cnt + ' dosyadaki kullanım da güncellendi' : '') + '.', false);
        }
        async function gmSndDelete() {
            const r = gmReadSounds(); if (r.err || !gmSSel) return; const used = Object.keys(project.files).filter(f => !GM_HIDE.test(f) && f !== GM_SND_FILE && /\.(js|jsx|html)$/i.test(f) && new RegExp('[\'"]' + gmSSel + '[\'"]').test(String(fileText(f))));
            if (!(await askConfirm('Sesi sil', '"' + gmSSel + '" silinecek.' + (used.length ? ' Kodda kullanılıyor (' + used.join(', ') + '); silersen o çağrı sessiz kalır.' : ''), 'Sil'))) return;
            delete r.map[gmSSel]; gmSSel = ''; gmWriteSounds(r.map); gmRenderSounds(); gmMsg('✓ Silindi.', false);
        }
        // --- AI: ses üret / düzenle
        function gmSndSpec(kind) {
            if (kind === 'music') return 'Biçim: {"k":"music","bpm":120,"tracks":[{"wave":"square","vol":0.4,"seq":["E5","-","G5","-", ...]}, {"wave":"triangle","vol":0.6,"seq":[...]}, {"wave":"noise","vol":0.3,"seq":["x","-","x","-", ...]}]}. Kurallar: her adım bir sekizlik nottur; seq elemanları "C4" gibi nota adı (C,D,E,F,G,A,B + isteğe # veya b + oktav 1-7), "-" (önceki notayı uzat/sus) ya da "x" (yalnızca noise izinde vuruş) olabilir. Tüm izler AYNI uzunlukta olsun (16 veya 32 adım, döngü olarak sorunsuz bitsin). En çok 3 iz: melodi (square/sine), bas (triangle, oktav 2-3), isteğe ritim (noise). wave: sine, square, sawtooth, triangle, noise. bpm 60-200. vol 0.1-1.';
            return 'Biçim: {"k":"sfx","notes":[[frekansHz, süreSn, "square", bitişFrekansı, ses]]}. notes dizisinde 1-8 nota olur ve sırayla çalınır; frekans 20-8000, süre 0.01-1.0 sn (toplam en çok 2 sn), tür sine/square/sawtooth/triangle/noise, bitişFrekansı (isteğe bağlı) kayma/süzülme için, ses (isteğe bağlı) 0.1-1. Örnek zıplama: {"k":"sfx","notes":[[300,0.12,"square",620]]}.';
        }
        async function gmSndAsk(prompt, kind) {
            let err = '';
            for (let a = 0; a < 2; a++) {
                const t = prompt + (a ? '\n\nÖnceki cevabın geçersizdi (' + err + '). Biçime tam uyarak yeniden ver.' : '');
                const r = await gmAiTimeout(aiComplete({ purpose: 'oyun_ses', system: 'Sen deneyimli bir oyun ses tasarımcısı ve besteci olarak çalışıyorsun. Yalnızca istenen JSON\'u ver; kod bloğu, açıklama veya ek metin yazma.', turns: [{ role: 'user', text: t }], temperature: a ? 0.4 : 0.8 }), 60000);
                const j = brJson(r && r.text); if (!j) { err = 'JSON bulunamadı'; continue; } j.k = j.k || kind; const c = gmEng().okSound(j);
                if (!c) { err = 'ses tanımı geçersiz (frekans/süre/nota biçimi)'; continue; } if (c.k !== kind) { err = 'istenen tür ' + kind + ' idi'; continue; } c.rid = r.rid; return c;
            }
            throw new Error('AI geçerli bir ses veremedi (' + err + '). Tarifi sadeleştirip tekrar dene.');
        }
        function gmSndBusy(b) { gmSBusy = b; ['gmSAiNew', 'gmSAiEdit'].forEach(id => { const e = $(id); if (e) e.disabled = b; }); }
        async function gmSndAiNew() {
            if (gmSBusy) return; if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const what = String($('gmSAiText').value || '').trim().slice(0, 300); if (what.length < 3) return gmMsg('Nasıl bir ses istediğini yaz (örn: "kısa yüksek bir hazine sesi" ya da "neşeli uzay müziği").', true);
            const kind = $('gmSAiKind').value, r = gmReadSounds(); if (r.err) return gmMsg(r.err, true);
            gmSndBusy(true); gmMsg('AI ' + (kind === 'music' ? 'besteliyor' : 'tasarlıyor') + '…', false);
            try {
                const c = await gmSndAsk('2D oyun için ' + (kind === 'music' ? 'kısa döngülü bir müzik' : 'bir ses efekti') + ' tasarla: "' + what + '".\n' + gmSndSpec(kind), kind), rid = c.rid; delete c.rid;
                const name = gmUniqueName((kind === 'music' ? 'muzik_' : '') + what.split(/\s+/).slice(0, 2).join('_'), r.map); c.cat = kind === 'music' ? 'Müzik' : 'Efekt'; c.label = what.slice(0, 40); r.map[name] = c;
                gmWriteSounds(r.map); gmSSel = name; gmRenderSounds(); gmSndPlay(c); aiQ('oyun_ses', 'uretildi', true, { kind, rid }); gmMsg('✓ Yeni ses: ' + name + ' (çalıyor). Beğenmediysen aynı tarifle yeniden dene ya da düzenle.', false);
            } catch (e) { aiQ('oyun_ses', 'hata', false, {}); gmMsg('Ses üretilemedi: ' + e.message, true); }
            finally { gmSndBusy(false); }
        }
        async function gmSndAiEdit() {
            if (gmSBusy) return; if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const r = gmReadSounds(); if (r.err) return gmMsg(r.err, true); const d = r.map[gmSSel]; if (!d) return gmMsg('Önce düzenlenecek bir ses seç.', true);
            const what = String($('gmSAiText').value || '').trim().slice(0, 300); if (what.length < 3) return gmMsg('Ne değişsin? (örn: "daha kısa ve tiz yap", "tempoyu hızlandır, bas ekle")', true);
            gmSndBusy(true); gmMsg('AI düzenliyor…', false);
            try {
                const cur = { k: d.k, notes: d.notes, bpm: d.bpm, tracks: d.tracks }; Object.keys(cur).forEach(k => cur[k] === undefined && delete cur[k]);
                const c = await gmSndAsk('Mevcut oyun sesi:\n' + JSON.stringify(cur) + '\n\nİstenen değişiklik: "' + what + '". Sesi buna göre güncelle; istenmeyen her şeyi koru.\n' + gmSndSpec(d.k), d.k), rid = c.rid; delete c.rid; c.cat = d.cat; c.label = d.label;
                const keep = $('gmSKeep').checked, name = gmUniqueName(gmSSel + '_ai', r.map); if (keep) { r.map[name] = c; gmSSel = name; } else r.map[gmSSel] = c;
                gmWriteSounds(r.map); gmRenderSounds(); gmSndPlay(c); aiQ('oyun_ses', 'duzenlendi', true, { kind: d.k, rid }); gmMsg('✓ ' + (keep ? 'Yeni ses: ' + name : 'Ses güncellendi') + ' (çalıyor).', false);
            } catch (e) { aiQ('oyun_ses', 'duzenleme_hata', false, {}); gmMsg('Düzenlenemedi: ' + e.message, true); }
            finally { gmSndBusy(false); }
        }
        // --- AI sohbetine "seslerini uygun yerlere yerleştir" görevi
        function gmSndPlaceText() {
            const r = gmReadSounds(), names = Object.keys(r.map || {}); const list = names.map(n => n + ' (' + gmSndKind(r.map[n]) + (r.map[n].label ? ': ' + r.map[n].label : '') + ')').join(', ');
            return 'Bu oyunun game.js dosyasını oku ve projedeki sesleri uygun yerlere yerleştir. Mevcut sesler (game/sounds.js): ' + (list || '(henüz yok)') + '. Yerleştirme kuralları: efektleri g.sfx("ad") ile olayların hemen yanına koy (zıplama, ateş, toplama, vurulma, patlama, kazanma, kaybetme, menü tıkı); müziği sahne başında g.music("ad", {vol: 0.35}) ile başlat, oyun bitince g.stopMusic() çağır, yeniden başlayınca tekrar başlat. Aynı olay için tekrar tekrar ses çalma (örn. her karede). Var olan çalışan ses çağrılarını bozma. Yeni bir ses gerekiyorsa game.js içinde g.defineSound("ad", {k:"sfx", notes:[[frekans, süre, "square"]]}) ile tanımlayabilirsin (müzik: {k:"music", bpm, tracks:[{wave, vol, seq:["C4","-",...]}]}). game/sounds.js, cs-game.js ve game/assets.js dosyalarını DEĞİŞTİRME. Yalnızca game.js dosyasını tam içerikle ver.';
        }
        function gmSndPlaceAi() {
            if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true); if (!project.game) return gmMsg('Önce bir oyun başlat.', true);
            gmClose(); switchTab('ai'); aiSend(gmSndPlaceText());
        }
