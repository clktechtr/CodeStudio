        /* ---------------- v102: PROJE TÜRÜNE GÖRE ÇALIŞMA ALANI (oyun / donanım / uygulama) ---------------- */
        const WS_KINDS = { game: ['🎮', 'Oyun'], hw: ['🔌', 'Donanım'], app: ['📱', 'Uygulama'] };
        let wsBoard = '', editor2 = null, ed2File = '';
        const wsIno = () => Object.keys(project.files).find(n => /\.(ino|pde)$/i.test(n)) || '';
        function wsAppFile() {
            const l = Object.keys(project.files).filter(n => !/\.(ino|pde|cpp|c|h|hpp)$/i.test(n) && /\.(jsx|tsx|html|js|ts)$/i.test(n) && !/^arduino\//i.test(n) && !/(^|\/)cs-game|cs-assets|cs-sounds/i.test(n));
            return ['App.jsx', 'App.js', 'index.html', 'main.js', 'app.js'].find(p => l.includes(p)) || l[0] || '';
        }
        function wsKind() {
            if (project.kind && WS_KINDS[project.kind]) return project.kind;
            if (project.game) return 'game';
            return wsIno() ? 'hw' : 'app';
        }
        function wsSetKind(k) { project.kind = k || ''; try { wsKindMenu(false); } catch (e) {} wsApply(true); scheduleSave(); }
        function wsKindMenu(on) {
            const m = $('kindMenu'); if (!m) return;
            if (on === undefined) on = m.classList.contains('hidden');
            m.classList.toggle('hidden', !on); if (!on) return;
            m.textContent = '';
            const cur = project.kind || '';
            [['', '🧭 Otomatik (içeriğe göre)'], ['game', '🎮 Oyun'], ['hw', '🔌 Donanım (Arduino/ESP + uygulama)'], ['app', '📱 Uygulama']].forEach(([k, t]) => {
                const b = document.createElement('button'); b.type = 'button'; b.textContent = (cur === k ? '✓ ' : '') + t; b.onclick = () => wsSetKind(k); m.appendChild(b);
            });
        }
        function wsRunGame() { try { runOrCompileCode({ manual: true }); } catch (e) {} if (isMob()) { try { mSet('prev'); } catch (e) {} } }
        function wsFlip() {
            const a = project.active, t = /\.(ino|pde)$/i.test(a) ? wsAppFile() : wsIno();
            if (t) { switchFile(t); if (isMob()) { try { mSet('code'); } catch (e) {} } toast('📄 ' + t); } else toast('Karşı dosya bulunamadı');
        }
        function wsBar() {
            const bar = $('kindBar'); if (!bar) return;
            const k = wsKind(); bar.textContent = '';
            const mk = (txt, title, fn, id, on) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.title = title || txt; if (id) b.id = id; if (on) b.classList.add('on'); b.onclick = fn; bar.appendChild(b); return b; };
            mk(WS_KINDS[k][0] + ' ' + WS_KINDS[k][1] + ' ▾', 'Proje türünü değiştir', () => wsKindMenu(), 'kbKind').classList.add('kb-kind');
            if (k === 'game') {
                mk('🧩 Sahneler', 'Örnek sahneler ve sahne düzenleyici', () => wsGm('sahne'), 'kbScene');
                mk('🖼 Varlıklar', 'Çizimler ve animasyonlar', () => wsGm('varlik'), 'kbAssets');
                mk('🔊 Sesler', 'Ses efektleri ve müzik', () => wsGm('ses'), 'kbSounds');
                mk('🎯 Bölümler', 'Bölümler ve yıldızlar', () => wsGm('bolum'), 'kbStages');
                mk('▶ Oyna', 'Oyunu çalıştır', wsRunGame, 'kbPlay').classList.add('kb-go');
            } else if (k === 'hw') {
                mk('⚙ Derle', 'Arduino/ESP kodunu derle ve karta yükle', () => ckOpen(), 'kbCompile').classList.add('kb-go');
                mk('📈 Seri çizici', 'USB seri porttan gelen değerleri çiz', () => serOpen(), 'kbSerial');
                mk('🔎 Pin denetimi', 'Pin çakışmalarını denetle', () => pinOpen(), 'kbPins');
                if (isMob()) mk('⇄ .ino ↔ Uygulama', 'Arduino kodu ile uygulama kodu arasında geç', wsFlip, 'kbFlip');
                else mk('⫴ Yan yana', 'Arduino kodu ve uygulama kodu yan yana', () => ws2Toggle(), 'kbSplit', !$('ed2Box').classList.contains('hidden'));
                mk('📱 APK görünümü', 'Uygulamanın telefondaki görünümü (çerçeveli)', () => { pvApkToggle(true); if (isMob()) { try { mSet('prev'); } catch (e) {} } switchTab('preview'); }, 'kbPhone');
            } else {
                mk('▶ Çalıştır', 'Uygulamayı çalıştır', wsRunGame, 'kbPlay').classList.add('kb-go');
            }
        }
        function wsApply(force) {
            const k = wsKind(), changed = document.body.dataset.kind !== k;
            document.body.dataset.kind = k;
            if (changed || force) {
                wsBar();
                if (k === 'hw' && !isMob() && window.innerWidth >= 1100 && wsIno() && wsAppFile()) ws2Toggle(true);
                else if (k !== 'hw' && editor2 && !$('ed2Box').classList.contains('hidden')) ws2Toggle(false);
                if (k === 'hw' || k === 'app') { try { setViewport('phone'); } catch (e) {} }
            }
            ws2Refresh();
            if (k !== 'game') { const gx = $('tabContent-gm'); if (gx && !gx.classList.contains('hidden')) { try { gmClose(); } catch (e) {} } }
            if (k !== 'game') { const sc = $('tabContent-scene'); if (sc && !sc.classList.contains('hidden')) { try { switchTab('preview'); } catch (e) {} } }
            if (k !== 'hw') { const bb = $('tabContent-board'); if (bb && !bb.classList.contains('hidden')) { try { switchTab('preview'); } catch (e) {} } }
        }
        // ---- yan yana ikinci editör ----
        function wsOther() { const a = project.active; if (/\.(ino|pde)$/i.test(a)) return wsAppFile(); return wsIno() || Object.keys(project.files).find(n => n !== a) || ''; }
        function ws2Fill() {
            const sel = $('ed2Sel'); if (!sel) return; sel.textContent = '';
            Object.keys(project.files).filter(n => !/\.(png|jpg|jpeg|gif|webp|ico|zip|mp3|wav|ogg)$/i.test(n)).forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
            sel.value = ed2File;
        }
        function ws2Pick(n) { if (project.files[n] === undefined) return; ed2File = n; try { editor2.setSession(getSession(n)); } catch (e) {} }
        function ws2Toggle(on) {
            const box = $('ed2Box'); if (!box) return;
            if (on === undefined) on = box.classList.contains('hidden');
            if (on) {
                if (!editor2) { editor2 = ace.edit('editor2'); editor2.setShowPrintMargin(false); editor2.renderer.setScrollMargin(4, 4); }
                try { editor2.setTheme(editor.getTheme()); editor2.setFontSize(editor.getFontSize()); } catch (e) {}
                box.classList.remove('hidden'); box.classList.add('flex');
                if (!ed2File || project.files[ed2File] === undefined || ed2File === project.active) ed2File = wsOther();
                if (!ed2File) { box.classList.add('hidden'); box.classList.remove('flex'); toast('Yan yana göstermek için ikinci bir dosya gerekli'); return; }
                ws2Fill(); ws2Pick(ed2File);
            } else { box.classList.add('hidden'); box.classList.remove('flex'); }
            setTimeout(() => { try { editor.resize(); if (editor2) editor2.resize(); } catch (e) {} }, 50);
            const b = $('kbSplit'); if (b) b.classList.toggle('on', on);
        }
        function ws2Refresh() {
            const box = $('ed2Box'); if (!editor2 || !box || box.classList.contains('hidden')) return;
            if (project.files[ed2File] === undefined) ed2File = wsOther();
            if (!ed2File) { ws2Toggle(false); return; }
            try { const s = getSession(ed2File); if (editor2.getSession() !== s) editor2.setSession(s); ws2Fill(); editor2.setTheme(editor.getTheme()); } catch (e) {}
        }
        // ---- Kart görünümü ----
        function wsDevre() {
            const f = Object.keys(project.files).find(n => /(^|\/)DEVRE\.md$/i.test(n)), map = {};
            String(f ? fileText(f) : '').split('\n').forEach(l => {
                if (l.indexOf('|') < 0) return; const c = l.split('|').map(x => x.replace(/[*`]/g, '').trim()).filter(x => x !== ''); if (c.length < 2) return;
                const m = /^(?:GPIO\s*)?(D?\d+|A\d+)\b/i.exec(c[0]); if (m) map[m[1].toUpperCase()] = c.slice(1).join(' — ');
            });
            return map;
        }
        function wsBoardSet(v) { if (!PIN_BOARDS[v]) return; wsBoard = v; try { localStorage.setItem('codestudio_pinboard', v); } catch (e) {} wsBoardRender(); }
        function wsGotoLine(line) { const f = wsIno(); try { if (f && f !== project.active) switchFile(f); setTimeout(() => { try { editor.gotoLine(line, 0, true); editor.focus(); } catch (e) {} }, 80); } catch (e) {} if (isMob()) { try { mSet('code'); } catch (e) {} } }
        function wsPinInfo(B, res, devre) {
            // pin -> { state, name, desc, kinds, lines }
            const out = {}, bad = {}; res.items.forEach(i => { if (i.pin != null) bad[i.pin] = bad[i.pin] === 'err' ? 'err' : (i.sev === 'info' ? bad[i.pin] : i.sev); });
            B.pins.forEach(p => {
                const u = res.uses[p.n]; const keys = (String(p.l).match(/\b(?:D\d+|A\d+|GPIO\d+|\d+)\b/gi) || []).concat([String(p.n)]).map(x => x.toUpperCase().replace(/^GPIO/, ''));
                let desc = ''; keys.forEach(k => { if (!desc && devre[k]) desc = devre[k]; });
                const nm = res.names && res.names[p.n] ? Object.keys(res.names[p.n]).join(', ') : '';
                out[p.n] = { p, used: !!u, state: u ? (bad[p.n] === 'err' ? 'err' : bad[p.n] === 'warn' ? 'warn' : 'used') : (p.c.includes('flash') ? 'flash' : 'free'), name: nm, desc, kinds: u ? u.kinds : [], lines: u ? u.lines : [] };
            });
            return out;
        }
        function wsBoardSvg(B, info) {
            const NS = 'http://www.w3.org/2000/svg', pins = B.pins, half = Math.ceil(pins.length / 2), rowH = 26, top = 62, W = 380, H = top + half * rowH + 14;
            const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', '100%'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', B.name + ' pin şeması'); svg.id = 'boardSvg';
            const el = (t, a, x) => { const e = document.createElementNS(NS, t); Object.keys(a || {}).forEach(k => e.setAttribute(k, a[k])); if (x != null) e.textContent = x; svg.appendChild(e); return e; };
            const BX = 130, BW = 120; el('rect', { x: BX, y: 8, width: BW, height: H - 16, rx: 10, fill: '#0f3d2e', stroke: '#1f6f55', 'stroke-width': 2 });
            el('rect', { x: BX + 30, y: 2, width: 40, height: 16, rx: 3, fill: '#9ca3af' }); el('text', { x: BX + 50, y: 15, 'text-anchor': 'middle', 'font-size': 8, fill: '#111' }, 'USB');
            const nm = String(B.name).replace(/ \(.*\)| NodeMCU.*$/, ''); el('text', { x: BX + 50, y: 40, 'text-anchor': 'middle', 'font-size': 10, fill: '#d1fae5', 'font-weight': 700 }, nm.length > 16 ? nm.slice(0, 15) + '…' : nm);
            const COL = { used: '#38bdf8', warn: '#f59e0b', err: '#ef4444', free: '#374151', flash: '#7f1d1d' };
            pins.forEach((p, i) => {
                const left = i < half, y = top + (i % half) * rowH, cx = left ? BX : BX + BW, f = info[p.n];
                const g = el('g', { 'data-pin': p.n, 'data-state': f.state, style: 'cursor:pointer' });
                const c = document.createElementNS(NS, 'circle'); [['cx', cx], ['cy', y], ['r', 7], ['fill', COL[f.state]], ['stroke', f.state === 'free' ? '#6b7280' : '#e5e7eb'], ['stroke-width', 1.2]].forEach(a => c.setAttribute(a[0], a[1])); g.appendChild(c);
                const t = document.createElementNS(NS, 'text'); [['x', left ? BX + 12 : BX + BW - 12], ['y', y + 3], ['text-anchor', left ? 'start' : 'end'], ['font-size', 9.5], ['fill', '#a7f3d0']].forEach(a => t.setAttribute(a[0], a[1])); t.textContent = String(p.l).split(' ')[0].slice(0, 8); g.appendChild(t);
                const what = f.used ? (f.desc || f.name || f.kinds.join('/')) : (f.state === 'flash' ? 'kullanma' : '');
                if (what) { const o = document.createElementNS(NS, 'text'); [['x', left ? BX - 12 : BX + BW + 12], ['y', y + 3.5], ['text-anchor', left ? 'end' : 'start'], ['font-size', 9.5], ['fill', f.state === 'err' ? '#fca5a5' : f.state === 'warn' ? '#fcd34d' : f.state === 'flash' ? '#f87171' : '#7dd3fc']].forEach(a => o.setAttribute(a[0], a[1])); o.textContent = what.length > 20 ? what.slice(0, 19) + '…' : what; g.appendChild(o); }
                g.onclick = () => { const d = $('boardDetail'); if (d) d.textContent = p.l + ' · ' + p.c.map(c => PIN_TAGS[c] || c).join(' · ') + (p.w ? ' · ⚠ ' + p.w : '') + (f.used ? '\n● ' + [f.name, f.desc, f.kinds.join(', ') + ' (satır ' + f.lines.join(', ') + ')'].filter(Boolean).join(' · ') : '\n○ Boş: kodunda kullanılmıyor'); };
            });
            return svg;
        }
        function wsBoardRender() {
            const box = $('boardBody'); if (!box) return; box.textContent = '';
            const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
            const sel = $('boardSel'); if (!sel.options.length) Object.keys(PIN_BOARDS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = PIN_BOARDS[k].name; sel.appendChild(o); });
            if (!wsBoard) { try { wsBoard = pinGuessBoard(); } catch (e) {} } if (!PIN_BOARDS[wsBoard]) wsBoard = 'uno'; sel.value = wsBoard;
            const B = PIN_BOARDS[wsBoard];
            if (!wsIno()) { box.appendChild(el('div', 'text-gray-300 p-2', 'Bu projede Arduino/ESP kodu (.ino) yok. "Devre sihirbazı"yla ya da bir Arduino şablonuyla başla; kart ve pinler burada görünür.')); return; }
            const res = pinProjectReport(wsBoard), info = wsPinInfo(B, res, wsDevre());
            const used = B.pins.filter(p => info[p.n].used), free = B.pins.filter(p => info[p.n].state === 'free'), errs = res.items.filter(i => i.sev === 'err').length, warns = res.items.filter(i => i.sev === 'warn').length;
            const sm = el('div', 'rounded-lg border border-vscode-border bg-vscode-bg/50 p-2 text-[12px] text-gray-200', B.name + ' · ' + B.volt + ' · ' + used.length + ' pin kullanılıyor · ' + free.length + ' boş' + (errs ? ' · ✗ ' + errs + ' hata' : warns ? ' · ⚠ ' + warns + ' uyarı' : ' · ✓ pin sorunu yok'));
            sm.id = 'boardSummary'; box.appendChild(sm);
            const lg = el('div', 'flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-300'); [['#38bdf8', 'kullanılıyor'], ['#f59e0b', 'uyarı'], ['#ef4444', 'hata'], ['#374151', 'boş'], ['#7f1d1d', 'kullanılmaz']].forEach(([c, t]) => { const s = el('span', 'inline-flex items-center gap-1'); const d = el('span', 'inline-block w-2.5 h-2.5 rounded-full'); d.style.background = c; s.appendChild(d); s.appendChild(document.createTextNode(t)); lg.appendChild(s); }); box.appendChild(lg);
            box.appendChild(wsBoardSvg(B, info));
            box.appendChild(Object.assign(el('div', 'text-[12px] text-gray-300 whitespace-pre-wrap min-h-[2.5em]', 'Ayrıntı için bir pine dokun.'), { id: 'boardDetail' }));
            if (used.length) {
                const tb = el('div', 'rounded-lg border border-vscode-border overflow-hidden'); tb.id = 'boardTable';
                used.forEach(p => { const f = info[p.n]; const r = el('button', 'w-full text-left flex gap-2 px-2 py-1.5 border-b border-vscode-border last:border-0 hover:bg-vscode-border text-[12px]'); r.type = 'button';
                    r.appendChild(el('span', 'font-semibold text-sky-300 shrink-0 w-20', p.l)); r.appendChild(el('span', 'flex-1 min-w-0 text-gray-200', [f.desc || f.name || '', f.kinds.join(', ')].filter(Boolean).join(' · '))); r.appendChild(el('span', 'text-gray-500 shrink-0', 'satır ' + f.lines[0])); r.onclick = () => wsGotoLine(f.lines[0]); tb.appendChild(r); });
                box.appendChild(tb);
            }
            if (free.length) { const fr = el('div', 'text-[11px] text-gray-400'); fr.id = 'boardFree'; fr.textContent = 'Boş pinler: ' + free.map(p => p.l).join(', '); box.appendChild(fr); }
            if (res.unresolved.length) box.appendChild(el('div', 'text-[11px] text-amber-300', 'Pin numarası sabit değil, haritaya eklenemedi: ' + res.unresolved.slice(0, 6).map(u => u.name).join(', ')));
            const b = el('button', 'w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs', '🔎 Ayrıntılı pin denetimi'); b.type = 'button'; b.onclick = () => pinOpen(); box.appendChild(b);
        }
        /* ---------------- v103: sahne düzenleyiciyi sağ panele yerleştir (geniş ekranda) ---------------- */
        let wsDocked = false;
        function gsSetDock(on) {
            const p = $('gsPanel'), box = $('tabContent-scene'); if (!p || !box) return;
            if (on === wsDocked && (on ? p.parentElement === box : p.parentElement === document.body)) return;
            const vis = !p.classList.contains('hidden');
            if (on) { box.appendChild(p); p.classList.remove('fixed', 'inset-0', 'z-[67]'); p.classList.add('relative', 'flex-1', 'min-h-0', 'w-full'); }
            else { document.body.appendChild(p); p.classList.add('fixed', 'inset-0', 'z-[67]'); p.classList.remove('relative', 'flex-1', 'min-h-0', 'w-full'); }
            wsDocked = on; p.classList.toggle('flex', vis); p.classList.toggle('hidden', !vis);
        }
        function wsSceneDockPre() { gsSetDock(!isMob() && window.innerWidth >= 900 && wsKind() === 'game'); }
        function wsSceneDockPost() { if (wsDocked) { switchTab('scene'); setTimeout(() => { try { gsFit(); gsDraw(); } catch (e) {} }, 60); } }
        function wsSceneDockClose() { if (wsDocked) { const c = $('tabContent-scene'); if (c && !c.classList.contains('hidden')) switchTab('preview'); } }
        function wsSceneTab() { if (wsDocked && GS.open) { switchTab('scene'); setTimeout(() => { try { gsFit(); gsDraw(); } catch (e) {} }, 60); } else gsOpen(); }
        /* ---------------- v104: alt panel (Testler/Konsol), oyun panelleri, yeni proje türleri ---------------- */
        let bpTab = 'console', gmDocked = false;
        setTimeout(() => { try { bpInit(); } catch (e) { console.warn(e); } }, 0);
        function bpInit() {
            const body = $('bpBody'); if (!body) return;
            ['testRunner', 'console'].forEach(t => { const c = $('tabContent-' + t); if (c && c.parentElement !== body) { body.appendChild(c); c.classList.add('min-h-0'); c.classList.remove('flex-1'); c.style.flex = '1 1 0'; c.classList.add('hidden'); } });
        }
        function bpShow(t) {
            if (t) bpTab = t; const body = $('bpBody'), btn = $('bpToggle'); if (!body) return;
            body.classList.remove('hidden'); body.classList.add('flex'); btn.setAttribute('aria-expanded', 'true'); btn.textContent = '▾';
            if (bpTab === 'net') netEnsure();
            ['testRunner', 'console', 'net'].forEach(x => { const c = $('tabContent-' + x), b = $('bpTab-' + x); if (c) c.classList.toggle('hidden', x !== bpTab); if (b) { b.classList.toggle('on', x === bpTab); b.setAttribute('aria-selected', x === bpTab ? 'true' : 'false'); } });
            setTimeout(() => { try { editor.resize(); nudgePreview(); } catch (e) {} }, 60);
        }
        function bpHide() { const body = $('bpBody'), btn = $('bpToggle'); if (!body) return; body.classList.add('hidden'); body.classList.remove('flex'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = '▴'; setTimeout(() => { try { editor.resize(); nudgePreview(); } catch (e) {} }, 60); }
        function bpToggle() { const body = $('bpBody'); if (body.classList.contains('hidden')) bpShow(); else bpHide(); }
        // ---- oyun stüdyosunu sağ panele yerleştir (Varlıklar / Sesler / Bölümler ayrı paneller) ----
        const gmDockOk = () => !isMob() && window.innerWidth >= 900 && wsKind() === 'game';
        function gmSetDock(on) {
            const p = $('gmPanel'), box = $('tabContent-gm'); if (!p || !box) return;
            const vis = !p.classList.contains('hidden'), inner = p.firstElementChild;
            if (on === gmDocked && (on ? p.parentElement === box : p.parentElement === document.body)) return;
            const A = ['fixed', 'inset-0', 'z-[66]', 'items-center', 'justify-center', 'bg-black/70', 'p-2', 'sm:p-4'], B = ['relative', 'flex-1', 'min-h-0', 'w-full', 'gm-docked'];
            if (on) { box.appendChild(p); p.classList.remove(...A); p.classList.add(...B); inner.classList.remove('max-w-2xl', 'rounded-xl'); inner.classList.add('max-w-none', 'h-full', 'rounded-none'); }
            else { document.body.appendChild(p); p.classList.add(...A); p.classList.remove(...B); inner.classList.add('max-w-2xl', 'rounded-xl'); inner.classList.remove('max-w-none', 'h-full', 'rounded-none'); }
            gmDocked = on; p.classList.toggle('flex', vis); p.classList.toggle('hidden', !vis);
        }
        function wsGm(tab) {
            if (!project.game) { gmSetDock(false); gmOpen(); gmTab('sablon'); return; }
            gmSetDock(gmDockOk()); gmOpen(); gmTab(tab);
            if (gmDocked) { switchTab('gm'); wsGmHi('gm'); }
        }
        function wsGmHi(tabId) {
            document.querySelectorAll('[data-gmtab]').forEach(b => { const on = tabId === 'gm' && gmTabName === b.dataset.gmtab; b.classList.toggle('bg-vscode-bg', on); b.classList.toggle('text-white', on); b.classList.toggle('border-t-2', on); b.classList.toggle('border-sky-500', on); b.classList.toggle('text-gray-400', !on); });
        }
        function wsGmDockClose() { if (gmDocked) { const c = $('tabContent-gm'); if (c && !c.classList.contains('hidden')) switchTab('preview'); } }
        // ---- şablon galerisi: oyun grubu + grup süzgeci ----
        let tplGrp = '';
        function tplGameGroup() {
            return { id: 'oyun', icon: '🎮', title: 'Oyunlar', note: 'Hazır 2D oyunlar: çizimler, sesler ve dokunmatik kontrol dahil. Seç, oyna, AI ile değiştir.', items: GM_TPL.map(t => ['g:' + t.id, t.emoji, t.name, t.desc, ['Oyun', 'Canvas']]) };
        }
        // ---- yeni proje: türüne göre boş başlangıç ----
        const WS_BLANK_GAME = "// YENİ OYUN — Boş sahne. Sağdaki Sahne/Varlıklar/Sesler sekmelerini kullan ya da AI'ya ne istediğini söyle.\nvar g = CSGame.create({ id: 'yeni', width: 360, height: 640, bg: '#0b1020', label: 'Yeni oyun' });\nwindow.game = g;\ng.scene('oyun', {\n  enter: function () {},\n  update: function (g, dt) {},\n  draw: function (g) {\n    g.text('Yeni oyun', 180, 280, { size: 30, align: 'center', color: '#ffffff' });\n    g.text('Başlamak için kodu düzenle', 180, 330, { size: 16, align: 'center', color: '#9fb3c8' });\n  }\n});\ng.start('oyun');\n";
        const WS_BLANK_INO = "// YENİ KART PROJESİ — Arduino / ESP kodu\n// Derlemek için üstten Derle'ye bas, sonra USB ile karta yükle.\nconst int LED_PIN = LED_BUILTIN;\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(LED_PIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_PIN, HIGH);\n  delay(500);\n  digitalWrite(LED_PIN, LOW);\n  delay(500);\n  Serial.println(\"merhaba\");\n}\n";
        const WS_BLANK_DEVRE = "# Devre notları\n\n| Pin | Bağlantı |\n|---|---|\n| LED_BUILTIN | Kart üstündeki LED |\n";
        async function pmNewKind(k) {
            if (k === 'app') return pmBlankProject();
            if (k === 'game') {
                const t = { id: 'bos', name: 'Yeni oyun', js: WS_BLANK_GAME, orient: 'portrait' };
                const files = { 'index.html': gmIndexHtml(t.name), 'cs-game.js': gmLibSource(), 'game/assets.js': gmAssetsSource({}), 'game/sounds.js': gmSoundsSource({}), 'game.js': t.js };
                const ok = await pmNew({ name: 'yeni-oyun', files, active: 'game.js', pristine: true }); if (!ok) return;
                project.game = { orient: t.orient, title: t.name, tpl: 'bos' }; project.kind = ''; scheduleSave(); renderFiles(); switchTab('preview'); toast('Boş oyun hazır: ▶ Oyna ile dene'); return;
            }
            if (k === 'hw') {
                const files = { 'arduino/main.ino': WS_BLANK_INO, 'index.html': '<!doctype html>\n<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kart paneli</title>\n<style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;margin:0;padding:16px}button{padding:12px 18px;border-radius:10px;border:0;background:#0ea5e9;color:#fff;font-size:16px}</style></head>\n<body><h1>Kart paneli</h1><p>Burası telefondaki arayüz. AI\'ya "röleyi açıp kapatan düğme ekle" gibi isteklerle genişlet.</p><button onclick="alert(\'Merhaba\')">Dene</button></body></html>\n', 'DEVRE.md': WS_BLANK_DEVRE };
                const ok = await pmNew({ name: 'yeni-kart', files, active: 'arduino/main.ino', pristine: true }); if (!ok) return;
                project.kind = ''; scheduleSave(); renderFiles(); toast('Boş kart projesi hazır: solda Arduino kodu, yanında uygulama'); return;
            }
        }
        /* ---------------- v104: oyun stüdyosu sayfaları: örnekler + Yükle / Düzenle / Yeni üret / AI ile üret ---------------- */
        const GM_SCENE_SAMPLES = [
            { id: 'menu', emoji: '🏠', name: 'Ana menü', desc: 'Oyun adı ve Başla düğmesi', code: (W, H, T) => "g.scene('menu', {\n  update: function (g, dt) { if (g.tapped({ x: " + Math.round(W / 2 - 90) + ", y: " + Math.round(H / 2) + ", w: 180, h: 56 })) g.go('" + T + "'); },\n  draw: function (g) {\n    g.text('OYUN ADI', " + Math.round(W / 2) + ", " + Math.round(H / 3) + ", { size: 32, align: 'center', color: '#ffffff' });\n    g.rect(" + Math.round(W / 2 - 90) + ", " + Math.round(H / 2) + ", 180, 56, '#2f6fed');\n    g.text('Başla', " + Math.round(W / 2) + ", " + Math.round(H / 2 + 16) + ", { size: 24, align: 'center', color: '#ffffff' });\n  }\n});" },
            { id: 'bitti', emoji: '💀', name: 'Oyun bitti', desc: 'Kaybedince çıkan ekran, Tekrar düğmesi', code: (W, H, T) => "g.scene('bitti', {\n  update: function (g, dt) { if (g.tapped({ x: " + Math.round(W / 2 - 90) + ", y: " + Math.round(H / 2) + ", w: 180, h: 56 })) g.go('" + T + "'); },\n  draw: function (g) {\n    g.text('Oyun bitti', " + Math.round(W / 2) + ", " + Math.round(H / 3) + ", { size: 32, align: 'center', color: '#ff6b6b' });\n    g.rect(" + Math.round(W / 2 - 90) + ", " + Math.round(H / 2) + ", 180, 56, '#e63946');\n    g.text('Tekrar', " + Math.round(W / 2) + ", " + Math.round(H / 2 + 16) + ", { size: 24, align: 'center', color: '#ffffff' });\n  }\n});" },
            { id: 'kazandin', emoji: '🏆', name: 'Kazandın', desc: 'Oyun sonu tebrik ekranı', code: (W, H, T) => "g.scene('kazandin', {\n  update: function (g, dt) { if (g.anyTap()) g.go('" + T + "'); },\n  draw: function (g) {\n    g.text('Tebrikler!', " + Math.round(W / 2) + ", " + Math.round(H / 3) + ", { size: 34, align: 'center', color: '#ffd23f' });\n    g.text('Tekrar oynamak için dokun', " + Math.round(W / 2) + ", " + Math.round(H / 2) + ", { size: 18, align: 'center', color: '#ffffff' });\n  }\n});" },
            { id: 'bos', emoji: '⬜', name: 'Boş sahne', desc: 'Sıfırdan kendin doldur', code: (W, H, T, N) => "g.scene('" + N + "', {\n  enter: function () {},\n  update: function (g, dt) {},\n  draw: function (g) {\n    g.text('" + N + "', " + Math.round(W / 2) + ", " + Math.round(H / 2) + ", { size: 24, align: 'center', color: '#ffffff' });\n  }\n});" }
        ];
        function gmSceneNames() { const js = String(fileText('game.js') || ''), out = []; js.replace(/\b\w+\.scene\(\s*['"]([^'"]+)['"]/g, (m, n) => { if (!out.includes(n)) out.push(n); return m; }); return out; }
        function gmScAdd(smp, nm) {
            let js = String(fileText('game.js') || ''); if (!js) return gmMsg('game.js bulunamadı.', true);
            const names = gmSceneNames(); let name = smp.id === 'bos' ? (nm || 'sahne') : smp.id;
            if (smp.id === 'bos') { let b = String(name).replace(/[^A-Za-z0-9_]/g, '') || 'sahne', n = b, i = 2; while (names.includes(n)) n = b + (i++); name = n; }
            else if (names.includes(name)) return gmMsg('"' + name + '" sahnesi zaten var.', true);
            const mm = /CSGame\.create\(\{[^}]*?width:\s*(\d+)[^}]*?height:\s*(\d+)/.exec(js), W = mm ? +mm[1] : 360, H = mm ? +mm[2] : 640;
            const target = names.find(x => x !== name) || 'oyun', code = smp.code(W, H, target, name);
            const i = js.search(/\n[ \t]*\w+\.start\(/); js = i < 0 ? js.replace(/\s*$/, '\n') + code + '\n' : js.slice(0, i + 1) + code + '\n' + js.slice(i + 1);
            putFile('game.js', js); try { renderFiles(); } catch (e) {} gmRenderScenes(); gmMsg('✓ "' + name + '" sahnesi game.js dosyasına eklendi. "Düzenle" ile sahne düzenleyicide aç.', false); return name;
        }
        function gmRenderScenes() {
            const info = $('gmScInfo'), list = $('gmScList'), ex = $('gmScEx'); if (!info) return; list.textContent = ''; ex.textContent = '';
            if (!project.game) { info.textContent = 'Önce "Başla" sayfasından bir oyun başlat.'; return; }
            const names = gmSceneNames(); info.textContent = names.length ? 'Bu oyunda ' + names.length + ' sahne var: ' + names.join(', ') + '.' : 'Bu oyunda henüz sahne bulunamadı. Aşağıdaki örneklerden ekle.';
            names.forEach(n => {
                const row = document.createElement('div'); row.className = 'flex items-center gap-2 p-2 rounded-lg border border-vscode-border';
                const t = document.createElement('div'); t.className = 'flex-1 min-w-0 text-gray-100 truncate'; t.textContent = '🧩 ' + n;
                const b = document.createElement('button'); b.type = 'button'; b.className = 'px-3 py-1.5 rounded-lg bg-vscode-border text-gray-100'; b.textContent = 'Düzenle'; b.setAttribute('aria-label', n + ' sahnesini düzenle'); b.onclick = () => gmActScene('duzenle', n);
                row.appendChild(t); row.appendChild(b); list.appendChild(row);
            });
            GM_SCENE_SAMPLES.forEach(s => {
                const have = s.id !== 'bos' && names.includes(s.id), row = document.createElement('div'); row.className = 'flex items-center gap-2 p-2 rounded-lg border border-vscode-border';
                const t = document.createElement('div'); t.className = 'flex-1 min-w-0'; const a = document.createElement('div'); a.className = 'text-gray-100 truncate'; a.textContent = s.emoji + ' ' + s.name; const d = document.createElement('div'); d.className = 'text-gray-400 text-[11px]'; d.textContent = s.desc; t.appendChild(a); t.appendChild(d);
                const b = document.createElement('button'); b.type = 'button'; b.className = 'px-3 py-1.5 rounded-lg ' + (have ? 'bg-vscode-border text-gray-300' : 'bg-emerald-700 text-white font-semibold'); b.textContent = have ? 'Var ✓' : 'Ekle'; b.disabled = have; b.setAttribute('aria-label', s.name + ' örnek sahnesini ekle'); b.onclick = () => gmScAdd(s);
                row.appendChild(t); row.appendChild(b); ex.appendChild(row);
            });
        }
        async function gmScAi() {
            const q = ($('gmScAiText').value || '').trim(); if (q.length < 3) return gmMsg('Nasıl bir sahne istediğini yaz.', true);
            if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            gmMsg('AI sahneyi yazıyor…', false);
            const r = await gmAiDo('Bu oyuna yeni bir sahne ekle: "' + q + '". Mevcut sahneleri ve oyunu bozma; gerekirse menüden/oyundan bu sahneye geçiş ekle; yalnızca game.js dosyasını TAM ver.', { auto: false, busyText: '🧩 AI sahne ekliyor… (20–60 sn)' });
            if (!r) return; if (r.skipped) return gmMsg(r.err, true);
            gmMsg(r.ok ? '✓ Sahne eklendi. "Düzenle" ile aç ya da ▶ Oyna ile dene.' : '⚠ ' + (r.err || 'Olmadı'), !r.ok); gmRenderScenes();
        }
        const gmScroll = id => setTimeout(() => { const e = $(id); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
        function gmActScene(a, which) {
            if (a === 'yukle') { $('gmFile').click(); return gmMsg('Görsel seç: varlıklara eklenir, sahne düzenleyicide sahneye sürüklersin.', false); }
            if (a === 'duzenle') { try { gsOpen(); } catch (e) { return gmMsg('Sahne düzenleyici açılamadı: ' + e.message, true); } if (which) setTimeout(() => { try { gsSetScene(which); } catch (e) {} }, 400); return; }
            if (a === 'uret') return gmScAdd(GM_SCENE_SAMPLES.find(s => s.id === 'bos'));
            if (a === 'ai') { const b = $('gmScAiBox'); b.classList.remove('hidden'); $('gmScAiText').focus(); gmScroll('gmScAiBox'); }
        }
        function gmActAsset(a) {
            if (a === 'yukle') return $('gmFile').click();
            if (a === 'duzenle') { const n = Object.keys((gmReadAssets().map) || {}); if (!n.length) return gmMsg('Önce bir varlık ekle (örneklerden seç ya da yükle).', true); if (!gmSel || !n.includes(gmSel)) gmSel = n[0]; gmRenderAssets(); return gmScroll('gmEdit'); }
            if (a === 'uret') { gmPxNew(); return gmScroll('gmPx'); }
            if (a === 'ai') { const b = $('gmAiBox'); b.classList.remove('hidden'); b.open = true; $('gmAiText').focus(); gmScroll('gmAiBox'); }
        }
        async function gmSndImport(ev) {
            const files = [...(ev.target.files || [])]; ev.target.value = ''; if (!files.length) return;
            const r = gmReadSounds(); if (r.err) return gmMsg(r.err, true); let added = 0, bad = 0;
            for (const f of files) {
                if (/^audio\//.test(f.type) || /\.(mp3|wav|ogg|m4a)$/i.test(f.name)) { gmMsg('Oyun motoru şimdilik yalnızca kendi ürettiği sesleri çalıyor; mp3/wav yüklenemez. "Yeni üret" ya da "AI ile üret" kullan, ya da başka bir CodeStudio\'dan aldığın .json ses dosyasını yükle.', true); bad++; continue; }
                try {
                    const j = JSON.parse(await f.text()), defs = j && (j.k ? { [f.name.replace(/\.[^.]*$/, '')]: j } : j);
                    Object.keys(defs || {}).forEach(k => { const c = gmEng().okSound(defs[k]); if (!c) { bad++; return; } c.cat = 'Benim'; r.map[gmUniqueName(k, r.map)] = c; added++; });
                } catch (e) { bad++; }
            }
            if (added) { gmWriteSounds(r.map); gmMsg('✓ ' + added + ' ses eklendi' + (bad ? ' (' + bad + ' dosya geçersizdi)' : '') + '.', false); } else if (!bad) gmMsg('Dosya boş.', true); else if (!files.some(f => /^audio\//.test(f.type))) gmMsg('Ses tanımı okunamadı (geçerli .json değil).', true);
        }
        function gmActSound(a) {
            if (a === 'yukle') return $('gmSFile').click();
            if (a === 'duzenle') { const n = Object.keys((gmReadSounds().map) || {}); if (!n.length) return gmMsg('Önce bir ses ekle (örneklerden seç ya da yeni üret).', true); if (!gmSSel || !n.includes(gmSSel)) gmSSel = n[0]; gmRenderSounds(); return gmScroll('gmSndEdit'); }
            if (a === 'uret') {
                const r = gmReadSounds(); if (r.err) return gmMsg(r.err, true);
                const d = gmEng().okSound({ k: 'sfx', notes: [[660, 0.12, 'square', 0, 0.8], [880, 0.16, 'square', 0, 0.8]], cat: 'Benim', label: 'yeni ses' }); if (!d) return gmMsg('Ses üretilemedi.', true);
                const n = gmUniqueName('yeni_ses', r.map); r.map[n] = d; gmWriteSounds(r.map); gmSSel = n; gmRenderSounds(); gmMsg('✓ "' + n + '" eklendi. ▶ ile dinle, aşağıdaki araçlarla tizleştir/kalınlaştır.', false); return gmScroll('gmSndEdit');
            }
            if (a === 'ai') { const b = $('gmSndAi'); b.classList.remove('hidden'); b.open = true; $('gmSAiText').focus(); gmScroll('gmSndAi'); }
        }
        function gmStImport(ev) {
            const f = (ev.target.files || [])[0]; ev.target.value = ''; if (!f) return;
            f.text().then(t => { const j = JSON.parse(t), rows = gmStClean(Array.isArray(j) ? j : j && j.stages); if (!rows.length) throw new Error('bölüm bulunamadı'); gmStFill = rows; gmRenderStages(); gmMsg('✓ ' + rows.length + ' bölüm yüklendi. Kontrol et, sonra "Kaydet ve uygula" de.', false); }).catch(e => gmMsg('Bölüm dosyası okunamadı: ' + e.message + ' (örnek: [{"title":"Orman","intro":"..."}])', true));
        }
        function gmActStage(a) {
            if (a === 'yukle') return $('gmStFile').click();
            if (a === 'duzenle') { gmRenderStages(); const l = $('gmStList'); const f = l && l.querySelector('input,select,textarea'); if (f) f.focus(); return gmScroll('gmStList'); }
            if (a === 'uret') { gmStAdd(); return gmScroll('gmStList'); }
            if (a === 'ai') { const has = /\.stages\(/.test(String(fileText('game.js') || '')); if (!has) return gmStAi('sys'); return gmStAiNew(); }
        }
        async function gmStAiNew() {
            if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            gmMsg('AI yeni bölüm ekliyor…', false);
            const r = await gmAiDo('Bu oyuna bir yeni bölüm ekle: önceki bölümlerden farklı yerleşim/zorluk ve kendine özgü tema olsun. Mevcut bölümleri ve oyunu bozma; g.stages sayısını artır; yalnızca game.js dosyasını TAM ver.', { auto: false, busyText: '🎯 AI yeni bölüm ekliyor… (20–60 sn)' });
            if (!r) return; if (r.skipped) return gmMsg(r.err, true);
            gmMsg(r.ok ? '✓ Bölüm eklendi. ▶ Oyna ile dene.' : '⚠ ' + (r.err || 'Olmadı'), !r.ok); try { gmRenderStages(); } catch (e) {}
        }
        function gmRenderStageSamples() {
            const box = $('gmStEx'); if (!box) return; box.textContent = '';
            GM_ST_PRESET.forEach((p, i) => { const row = document.createElement('div'); row.className = 'p-2 rounded-lg border border-vscode-border'; const a = document.createElement('div'); a.className = 'text-gray-100'; a.textContent = (i + 1) + '. ' + p.title; const b = document.createElement('div'); b.className = 'text-gray-400 text-[11px]'; b.textContent = p.intro; row.appendChild(a); row.appendChild(b); box.appendChild(row); });
        }
        function gmActBar(t) {
            const pan = $('gmS_' + t); if (!pan || !['sahne', 'varlik', 'ses', 'bolum'].includes(t)) return;
            if ($('gmAct_' + t)) return;
            const bar = document.createElement('div'); bar.id = 'gmAct_' + t; bar.className = 'grid grid-cols-2 sm:grid-cols-4 gap-1.5'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Hızlı işlemler');
            [['yukle', '⬆ Yükle', 'bg-sky-700 hover:bg-sky-600 text-white'], ['duzenle', '✏ Düzenle', 'bg-vscode-border text-gray-100'], ['uret', '➕ Yeni üret', 'bg-emerald-700 hover:bg-emerald-600 text-white'], ['ai', '🤖 AI ile üret', 'bg-purple-700 hover:bg-purple-600 text-white']].forEach(([a, l, c]) => {
                const b = document.createElement('button'); b.type = 'button'; b.id = 'gmAct_' + t + '_' + a; b.className = 'px-2 py-2.5 min-h-[44px] rounded-lg font-semibold ' + c; b.textContent = l; b.onclick = () => gmAct(t, a); bar.appendChild(b);
            });
            pan.insertBefore(bar, pan.firstChild);
        }
        function gmTop(t) { try { if (Date.now() - (window.__gmActTs || 0) < 1500) return; const ae = document.activeElement; if (ae && ae.tagName === 'TEXTAREA' && $('gmS_' + t).contains(ae)) ae.blur(); let sc = $('gmS_' + t).parentElement; while (sc && sc.id !== 'gmPanel') { sc.scrollTop = 0; sc = sc.parentElement; } } catch (e) {} }
        function gmAct(t, a) {
            window.__gmActTs = Date.now();
            if (!project.game) return gmMsg('Önce "Başla" sayfasından bir oyun başlat.', true);
            ({ sahne: gmActScene, varlik: gmActAsset, ses: gmActSound, bolum: gmActStage })[t](a);
        }
        // sayfa açılınca: eylem çubuğu + örnekler
        function gmPageInit(t) {
            try { gmActBar(t); } catch (e) { console.warn(e); }
            try {
                if (!project.game) return;
                if (t === 'varlik') gmPackShow(); else if (t === 'ses') gmSndPackShow(); else if (t === 'bolum') gmRenderStageSamples(); else if (t === 'sahne') gmRenderScenes();
            } catch (e) { console.warn(e); }
        }