        /* ---------------- SERİ ÇİZİCİ (v51): USB seri porttan gelen sayıları canlı çizer ---------------- */
        const SER = { port: null, reader: null, running: false, closing: false, demo: null, paused: false, keys: [], names: [], vis: [], rows: [], max: 5000, buf: '', log: [], view: 'flow', win: 300, cursor: null, seg: null, segAt: -1, rate: 0, rateN: 0, rateT: 0, dirty: true, timer: null, open: false, baud: 0, lastAria: 0 };
        const SER_COL = ['#4EA3FF', '#FF9F40', '#4CD08C', '#E85D75', '#B58CFF', '#F2D13C', '#3EC9D6', '#FF7AB6'];
        const SER_NUM = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?';
        const SER_RE_NUM = new RegExp('^' + SER_NUM + '$'), SER_RE_NAMED = new RegExp('^([A-Za-z_\\u00C0-\\u024F][\\w\\u00C0-\\u024F.\\-]*)[:=](' + SER_NUM + ')$');
        function serParse(line) { // "1,2,3" | "a:1 b:2" | "x=1;y=2" | "Temp: 23.5"  → [{key, name, v}] ya da null (metin satırı)
            let s = String(line || '').trim(); if (!s || s.length > 400) return null;
            s = s.replace(/([A-Za-z_À-ɏ][\wÀ-ɏ.\-]*)\s*([:=])\s+(?=[-+.\d])/g, '$1$2');
            const tk = s.split(/[,;\t ]+/).filter(Boolean); if (!tk.length || tk.length > 16) return null;
            const out = [];
            for (let i = 0; i < tk.length; i++) {
                let m;
                if (SER_RE_NUM.test(tk[i])) out.push({ key: '#' + i, name: 'Kanal ' + (i + 1), v: parseFloat(tk[i]) });
                else if ((m = SER_RE_NAMED.exec(tk[i]))) out.push({ key: 'n:' + m[1], name: m[1], v: parseFloat(m[2]) });
                else return null;
            }
            return out.every(o => isFinite(o.v)) ? out : null;
        }
        function serChan(key, name) {
            let i = SER.keys.indexOf(key);
            if (i < 0) { if (SER.keys.length >= 8) return -1; SER.keys.push(key); SER.names.push(name); SER.vis.push(true); i = SER.keys.length - 1; serLegend(); }
            return i;
        }
        function serPushRow(items) {
            const v = []; let any = false;
            for (const o of items) { const i = serChan(o.key, o.name); if (i >= 0) { v[i] = o.v; any = true; } }
            if (!any) return;
            SER.rows.push({ t: performance.now(), v }); SER.rateN++;
            if (SER.rows.length > SER.max + 500) SER.rows.splice(0, SER.rows.length - SER.max);
            SER.dirty = true;
        }
        function serLine(line) {
            if (SER.paused) return;
            const p = serParse(line);
            if (p) serPushRow(p);
            else { const t = String(line).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 200); if (t.trim()) { SER.log.push(t); if (SER.log.length > 200) SER.log.shift(); serLogDraw(); } }
        }
        function serFeed(text) {
            SER.buf += text;
            const parts = SER.buf.split(/\r\n|\n|\r/); SER.buf = parts.pop(); if (SER.buf.length > 2000) SER.buf = '';   // satır sonu olmayan çöp veri birikmesin
            for (const l of parts) serLine(l);
        }
        function serLogDraw() { const el = document.getElementById('serLog'); if (!el || !SER.open) return; const stick = el.scrollTop + el.clientHeight >= el.scrollHeight - 8; el.textContent = SER.log.join('\n'); if (stick) el.scrollTop = el.scrollHeight; }
        function serStatus(kind, msg) { const el = document.getElementById('serStatus'); if (!el) return; el.textContent = msg; el.className = 'min-h-[1.25rem] ' + (kind === 'err' ? 'text-red-300' : kind === 'ok' ? 'text-emerald-300' : 'text-gray-300'); }
        function serUi() {
            const b = document.getElementById('serConnBtn'); if (b) { b.textContent = SER.running ? '⏹ Bağlantıyı kes' : '🔌 USB\'ye bağlan'; b.className = 'px-3 py-1.5 rounded text-white font-semibold ' + (SER.running ? 'bg-red-700 hover:bg-red-800' : 'bg-sky-700 hover:bg-sky-800'); }
            const d = document.getElementById('serDemoBtn'); if (d) { d.setAttribute('aria-pressed', String(!!SER.demo)); d.className = 'px-3 py-1.5 rounded border text-gray-200 ' + (SER.demo ? 'border-emerald-500 bg-emerald-900/30' : 'border-vscode-border'); }
            const p = document.getElementById('serPauseBtn'); if (p) { p.setAttribute('aria-pressed', String(SER.paused)); p.textContent = SER.paused ? '▶ Devam' : '⏸ Duraklat'; }
            const l = document.getElementById('serLvlBox'); if (l) l.classList.toggle('hidden', SER.view === 'flow');
        }
        async function serConnect() {
            if (SER.running) return serDisconnect();
            if (!platHasSerial()) return serStatus('err', platSerialMsg() + ' Şimdilik "Demo" ile deneyebilirsin.');
            let port;
            try { port = await navigator.serial.requestPort(); } catch (e) { return serStatus('err', /NotFound|No port/i.test(String(e && (e.name + e.message))) ? 'Port seçilmedi.' : 'Port seçilemedi: ' + (e.message || e)); }
            const baud = parseInt(document.getElementById('serBaud').value, 10) || 115200;
            try { await port.open({ baudRate: baud }); } catch (e) { return serStatus('err', 'Port açılamadı: ' + (e.message || e) + '. Başka bir program (Arduino IDE, seri monitör) kullanıyor olabilir.'); }
            serDemoStop(); SER.port = port; SER.running = true; SER.closing = false; SER.baud = baud; SER.buf = '';
            serUi(); serStatus('ok', '✓ Bağlandı · ' + baud + ' baud · veri bekleniyor… (kart satır satır sayı göndermeli)');
            serReadLoop(port);
        }
        async function serReadLoop(port) {
            const dec = new TextDecoder(); let reader;
            try {
                reader = port.readable.getReader(); SER.reader = reader;
                for (;;) { const r = await reader.read(); if (r.done) break; if (r.value) serFeed(dec.decode(r.value, { stream: true })); }
            } catch (e) { if (!SER.closing) serStatus('err', '✗ Bağlantı koptu: ' + (e.message || e) + ' (kablo çıkmış ya da kart yeniden başlamış olabilir)'); }
            finally {
                try { if (reader) reader.releaseLock(); } catch (e) {}
                try { await port.close(); } catch (e) {}
                if (SER.port === port) { SER.port = null; SER.reader = null; SER.running = false; if (SER.closing) serStatus('info', 'Bağlantı kesildi. Veriler duruyor; CSV/PNG alabilirsin.'); serUi(); }
            }
        }
        async function serDisconnect() { SER.closing = true; try { if (SER.reader) await SER.reader.cancel(); } catch (e) {} }
        function serDemoToggle() { if (SER.demo) { serDemoStop(); serStatus('info', 'Demo durdu.'); } else { if (SER.running) return serStatus('err', 'Önce USB bağlantısını kes.'); serDemoStart(); } serUi(); }
        function serDemoStart() { let k = 0; SER.demo = setInterval(() => { k++; serLine('sin:' + (Math.sin(k / 8) * 100).toFixed(1) + ',cos:' + (Math.cos(k / 8) * 60).toFixed(1) + ',kare:' + (Math.sin(k / 15) > 0 ? 80 : -80) + ',gürültü:' + (Math.random() * 20 - 10).toFixed(1)); }, 40); serStatus('ok', '🧪 Demo çalışıyor (sahte veri).'); }
        function serDemoStop() { if (SER.demo) { clearInterval(SER.demo); SER.demo = null; } }
        function serPause() { SER.paused = !SER.paused; serUi(); serStatus('info', SER.paused ? '⏸ Duraklatıldı (gelen veri kaydedilmiyor).' : '▶ Devam ediyor.'); }
        function serClear() { SER.rows = []; SER.keys = []; SER.names = []; SER.vis = []; SER.log = []; SER.seg = null; SER.segAt = -1; serLegend(); serLogDraw(); serDirty(); serStatus('info', 'Temizlendi.'); }
        function serSetView(v) { SER.view = v; SER.seg = null; SER.segAt = -1; serUi(); serDirty(); }
        function serSetWin(v) { SER.win = parseInt(v, 10) || 300; SER.seg = null; SER.segAt = -1; serDirty(); }
        function serDirty() { SER.dirty = true; }
        function serLvlVal() { const e = document.getElementById('serLvl'); const v = e && e.value !== '' ? parseFloat(e.value) : NaN; return isFinite(v) ? v : null; }
        function serStats(i, rows) {
            let n = 0, sum = 0, sq = 0, mn = Infinity, mx = -Infinity, last = NaN;
            for (const r of rows) { const v = r.v[i]; if (typeof v !== 'number') continue; n++; sum += v; sq += v * v; if (v < mn) mn = v; if (v > mx) mx = v; last = v; }
            const mean = n ? sum / n : NaN; return { n, min: n ? mn : NaN, max: n ? mx : NaN, mean, std: n ? Math.sqrt(Math.max(0, sq / n - mean * mean)) : NaN, last };
        }
        function serFmt(v) { if (!isFinite(v)) return '–'; const a = Math.abs(v); return a >= 1000 ? v.toFixed(0) : a >= 100 ? v.toFixed(1) : a >= 10 ? v.toFixed(2) : v.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''); }
        function serLegend() {
            const box = document.getElementById('serLegend'); if (!box) return; box.textContent = '';
            SER.names.forEach((nm, i) => {
                const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(SER.vis[i])); b.dataset.i = i;
                b.className = 'px-2 py-1 rounded border text-[11px] flex items-center gap-1.5 ' + (SER.vis[i] ? 'border-gray-500 text-gray-100' : 'border-vscode-border text-gray-500 line-through');
                const dot = document.createElement('span'); dot.className = 'inline-block w-2.5 h-2.5 rounded-sm'; dot.style.background = SER_COL[i % 8]; dot.setAttribute('aria-hidden', 'true');
                const t = document.createElement('span'); t.className = 'ser-lg'; t.textContent = nm;
                b.appendChild(dot); b.appendChild(t); b.onclick = () => { SER.vis[i] = !SER.vis[i]; serLegend(); serDirty(); }; box.appendChild(b);
            });
        }
        function serLegendVals(rows) {
            document.querySelectorAll('#serLegend button').forEach(b => { const i = +b.dataset.i, st = serStats(i, rows); b.querySelector('.ser-lg').textContent = SER.names[i] + ' ' + serFmt(st.last) + ' (' + serFmt(st.min) + '…' + serFmt(st.max) + ')'; });
        }
        function serView() { // gösterilecek satırlar
            const R = SER.rows, w = SER.win;
            if (SER.view !== 'scope') return R.slice(-w);
            const vi = SER.vis.findIndex(x => x); if (vi < 0 || R.length < 2) return R.slice(-w);
            const tail = R.slice(-Math.max(w * 3, 600)); const base = R.length - tail.length;
            let lvl = serLvlVal(); if (lvl === null) { const st = serStats(vi, tail); lvl = (st.min + st.max) / 2; }
            for (let i = tail.length - 1; i > 0; i--) {
                const a = tail[i - 1].v[vi], b = tail[i].v[vi];
                if (typeof a === 'number' && typeof b === 'number' && a < lvl && b >= lvl && R.length - (base + i) >= w) { const at = base + i; if (at !== SER.segAt) { SER.segAt = at; SER.seg = R.slice(at, at + w); SER.segLvl = lvl; } break; }
            }
            return SER.seg || [];
        }
        function serDraw() {
            const cv = document.getElementById('serCanvas'); if (!cv || !cv.clientWidth) return;
            const dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
            if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
            const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); const w = cv.clientWidth, h = cv.clientHeight;
            g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.font = '10px Arial, sans-serif';
            const rows = serView(), vis = SER.vis.map((v, i) => v ? i : -1).filter(i => i >= 0);
            serLegendVals(rows);
            if (!rows.length || !vis.length) { g.fillStyle = '#9ca3af'; g.textAlign = 'center'; g.fillText(SER.view === 'scope' && SER.rows.length ? 'Tetik bekleniyor… (eşiği değiştirmeyi dene)' : 'Veri bekleniyor…', w / 2, h / 2); return; }
            const padL = 40, padR = 6, padT = 6, padB = 14, pw = w - padL - padR, ph = h - padT - padB, n = rows.length, win = SER.view === 'scope' ? SER.win : Math.max(SER.win, n);
            const xOf = k => padL + (SER.view === 'flow' ? (k + (win - n)) : k) * pw / Math.max(1, win - 1);
            g.textAlign = 'right'; g.strokeStyle = '#2a2a2a'; g.fillStyle = '#9ca3af'; g.lineWidth = 1;
            if (SER.view === 'logic') {
                const lane = ph / vis.length, thr = serLvlVal();
                vis.forEach((ci, li) => {
                    const st = serStats(ci, rows), th = thr !== null ? thr : (st.min + st.max) / 2, top = padT + li * lane + 3, bot = padT + (li + 1) * lane - 3;
                    g.strokeStyle = '#2a2a2a'; g.beginPath(); g.moveTo(padL, padT + (li + 1) * lane); g.lineTo(w - padR, padT + (li + 1) * lane); g.stroke();
                    g.fillStyle = SER_COL[ci % 8]; g.textAlign = 'right'; g.fillText(SER.names[ci].slice(0, 7), padL - 4, (top + bot) / 2 + 3);
                    g.strokeStyle = SER_COL[ci % 8]; g.lineWidth = 1.6; g.beginPath(); let prevY = null;
                    rows.forEach((r, k) => { const v = r.v[ci]; if (typeof v !== 'number') { prevY = null; return; } const y = v > th ? top : bot, x = xOf(k); if (prevY === null) g.moveTo(x, y); else { g.lineTo(x, prevY); g.lineTo(x, y); } prevY = y; });
                    g.stroke();
                });
            } else {
                let mn = Infinity, mx = -Infinity; vis.forEach(ci => { const st = serStats(ci, rows); if (st.n) { mn = Math.min(mn, st.min); mx = Math.max(mx, st.max); } });
                if (!isFinite(mn)) { mn = 0; mx = 1; } if (mx - mn < 1e-9) { mn -= 1; mx += 1; } const pad = (mx - mn) * 0.08; mn -= pad; mx += pad;
                const yOf = v => padT + (1 - (v - mn) / (mx - mn)) * ph;
                for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4, y = yOf(v); g.strokeStyle = '#2a2a2a'; g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke(); g.fillStyle = '#9ca3af'; g.textAlign = 'right'; g.fillText(serFmt(v), padL - 4, y + 3); }
                vis.forEach(ci => { g.strokeStyle = SER_COL[ci % 8]; g.lineWidth = 1.6; g.beginPath(); let pen = false; rows.forEach((r, k) => { const v = r.v[ci]; if (typeof v !== 'number') { pen = false; return; } const x = xOf(k), y = yOf(v); if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); }); g.stroke(); });
                if (SER.view === 'scope' && SER.segLvl !== undefined) { const y = yOf(SER.segLvl); g.setLineDash([4, 4]); g.strokeStyle = '#6b7280'; g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke(); g.setLineDash([]); }
            }
            g.fillStyle = '#9ca3af'; g.textAlign = 'left'; g.fillText(n + ' örnek' + (SER.rate ? ' · ≈' + SER.rate + ' örnek/sn' : ''), padL, h - 3);
            if (SER.cursor !== null && SER.view !== 'logic') {
                const k = Math.max(0, Math.min(n - 1, Math.round((SER.cursor * w - padL) / pw * (win - 1)) - (SER.view === 'flow' ? (win - n) : 0))), x = xOf(k); g.strokeStyle = '#e5e7eb'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ph); g.stroke();
                const txt = vis.map(ci => SER.names[ci] + ' ' + serFmt(rows[k].v[ci])).join('  '); g.textAlign = x > w / 2 ? 'right' : 'left'; g.fillStyle = '#fff'; g.fillText(txt, x > w / 2 ? x - 4 : x + 4, padT + 10);
            }
        }
        function serTick() {
            const now = performance.now(); if (!SER.rateT) SER.rateT = now;
            if (now - SER.rateT >= 1000) { SER.rate = Math.round(SER.rateN * 1000 / (now - SER.rateT)); SER.rateN = 0; SER.rateT = now; SER.dirty = true; }
            if (SER.dirty && SER.open) { SER.dirty = false; try { serDraw(); } catch (e) { console.warn('serDraw', e); } }
            if (SER.open && now - SER.lastAria > 1500) { SER.lastAria = now; const cv = document.getElementById('serCanvas'); if (cv) cv.setAttribute('aria-label', 'Seri çizici grafiği: ' + (SER.names.length ? SER.names.map((nm, i) => nm + ' son değer ' + serFmt(serStats(i, SER.rows.slice(-5)).last)).join(', ') : 'henüz veri yok')); }
            if (SER.open && SER.running && !SER.paused && SER.rows.length === 0 && now - (SER.t0 || now) > 4000) { SER.t0 = 0; serStatus('info', 'Bağlı ama sayı gelmiyor. Doğru baud hızını seç ve kartın Serial.begin(' + SER.baud + ') ile satır satır sayı yazdığından emin ol.'); }
            else if (SER.open && SER.running && SER.rows.length && SER.rate !== SER._rs) { SER._rs = SER.rate; serStatus('ok', '✓ Bağlı · ' + SER.baud + ' baud · ' + SER.keys.length + ' kanal · ≈' + SER.rate + ' örnek/sn' + (SER.paused ? ' · duraklatıldı' : '')); }
        }
        function serOpen() {
            const p = document.getElementById('serPanel'); p.classList.remove('hidden'); p.classList.add('flex'); SER.open = true; SER.t0 = performance.now(); SER.dirty = true;
            if (!SER.timer) SER.timer = setInterval(serTick, 66);
            const cv = document.getElementById('serCanvas');
            if (cv && !cv._ser) { cv._ser = 1; const mv = e => { const r = cv.getBoundingClientRect(); SER.cursor = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); SER.dirty = true; }; cv.addEventListener('pointermove', mv); cv.addEventListener('pointerdown', mv); cv.addEventListener('pointerleave', () => { SER.cursor = null; SER.dirty = true; }); }
            serUi(); serLegend(); serLogDraw();
        }
        function serClose() { const p = document.getElementById('serPanel'); p.classList.add('hidden'); p.classList.remove('flex'); SER.open = false; }
        try { if ('serial' in navigator && navigator.serial) navigator.serial.addEventListener('disconnect', () => { if (SER.running && !SER.closing) serStatus('err', '✗ USB kablosu çıkarıldı.'); }); } catch (e) {}
        async function serSend() {
            const el = document.getElementById('serSendTxt'), t = el.value; if (!t) return;
            if (!SER.running || !SER.port || !SER.port.writable) return serStatus('err', 'Göndermek için önce USB\'ye bağlan.');
            try { const w = SER.port.writable.getWriter(); try { await w.write(new TextEncoder().encode(t + '\n')); } finally { w.releaseLock(); } el.value = ''; serStatus('ok', 'Gönderildi: ' + t.slice(0, 60)); } catch (e) { serStatus('err', 'Gönderilemedi: ' + (e.message || e)); }
        }
        function serCsv() {
            const R = SER.rows; if (!R.length) return '';
            const t0 = R[0].t; let out = 't_ms,' + SER.names.map(n => '"' + n.replace(/"/g, '""') + '"').join(',') + '\n';
            for (const r of R) { const c = []; for (let i = 0; i < SER.names.length; i++) c.push(typeof r.v[i] === 'number' ? r.v[i] : ''); out += Math.round(r.t - t0) + ',' + c.join(',') + '\n'; }
            return out;
        }
        function serSave(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
        function serDownloadCsv() { const c = serCsv(); if (!c) return serStatus('err', 'Kaydedilecek veri yok.'); serSave(new Blob([c], { type: 'text/csv;charset=utf-8' }), 'seri-veri-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.csv'); serStatus('ok', '⬇ CSV hazır (' + SER.rows.length + ' satır).'); }
        function serDownloadPng() { const cv = document.getElementById('serCanvas'); if (!SER.rows.length) return serStatus('err', 'Çizilecek veri yok.'); serDraw(); cv.toBlob(b => { if (b) { serSave(b, 'seri-grafik.png'); serStatus('ok', '🖼 PNG hazır.'); } }, 'image/png'); }
        function serAskAi() {
            if (!SER.rows.length) return serStatus('err', 'Önce biraz veri topla (bağlan ya da Demo).');
            const R = SER.rows, tail = R.slice(-20); let t = 'Seri çizici verim (' + (SER.demo ? 'DEMO sahte veri' : SER.baud + ' baud') + ', ≈' + (SER.rate || '?') + ' örnek/sn, ' + R.length + ' örnek):\n';
            SER.names.forEach((nm, i) => { const s = serStats(i, R); t += '- ' + nm + ': son ' + serFmt(s.last) + ', min ' + serFmt(s.min) + ', maks ' + serFmt(s.max) + ', ort ' + serFmt(s.mean) + ', sapma ' + serFmt(s.std) + '\n'; });
            t += 'Son 20 örnek: ' + tail.map(r => SER.names.map((_, i) => typeof r.v[i] === 'number' ? serFmt(r.v[i]) : '–').join('/')).join(' ') + '\n';
            const lg = SER.log.slice(-8).join(' | '); if (lg) t += 'Sayı olmayan satırlar: ' + lg + '\n';
            for (const re of SECRET_RES) t = t.replace(new RegExp(re.source, 'g'), '[gizli]');
            t += '\nBu veriyi yorumla: sensör düzgün çalışıyor mu, gürültü ya da kopukluk var mı, kodumda/bağlantıda ne kontrol etmeliyim?';
            serClose(); openAiDock(); const i = document.getElementById('aiInput'); if (i) { i.value = t; try { i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); } catch (e) {} } toast('Veri özeti AI kutusuna yazıldı; istersen düzenleyip gönder');
        }
