        /* ---------------- PLATFORM KATMANI (v52): IDE hangi ortamda çalışıyor, neler var? ---------------- */
        const PLAT = { kind: 'web', os: '?', label: '', standalone: false, prompt: null, persisted: null, quota: null, usage: null };
        function platDetect() {
            const ua = navigator.userAgent || '';
            PLAT.os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux|X11|CrOS/.test(ua) ? 'Linux' : '?';
            let cap = false; try { cap = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()); } catch (e) {}
            if (!cap && PLAT.os === 'Android' && /; wv\)/.test(ua)) cap = true;
            try { PLAT.standalone = !!((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone); } catch (e) {}
            PLAT.kind = /Electron\//.test(ua) ? 'desktop' : cap ? 'apk' : PLAT.standalone ? 'pwa' : 'web';
            PLAT.label = ({ desktop: 'Masaüstü uygulaması', apk: 'Telefon uygulaması (WebView)', pwa: 'Kurulu web uygulaması', web: 'Tarayıcı' })[PLAT.kind] + ' · ' + PLAT.os;
            return PLAT;
        }
        function platHasSerial() { try { return 'serial' in navigator && !!navigator.serial; } catch (e) { return false; } }
        function platSerialMsg() { // Web Serial yoksa neden ve ne yapılacağı
            const why = PLAT.kind === 'apk' ? 'Bu uygulamanın WebView\'unda Web Serial yok (APK içinde çalışmaz). USB için telefonda Chrome\'u (USB-OTG kablosuyla) ya da bilgisayarı kullan.'
                : PLAT.os === 'iOS' ? 'iPhone/iPad tarayıcıları Web Serial\'i desteklemez; bilgisayarda Chrome/Edge kullan.'
                : 'Chrome ya da Edge gerekir (telefonda USB-OTG kablosu ve güncel Chrome). APK içinde çalışmaz.';
            return 'Bu ortam Web Serial desteklemiyor. ' + why;
        }
        function platLine() { if (!PLAT.label) platDetect(); return PLAT.label + (platHasSerial() ? ', USB (Web Serial) var' : ', USB (Web Serial) yok → karta tarayıcıdan yükleme ve seri çizici yapılamaz') + (navigator.onLine === false ? ', internet yok' : ''); }
        function platRows() {
            const R = [], add = (ico, title, st, msg, act) => R.push({ ico, title, st, msg, act });
            const secure = !!(window.isSecureContext && window.crypto && window.crypto.subtle);
            add('🔐', 'AI/GitHub anahtarlarını şifreli saklama', secure ? 'ok' : 'no', secure ? 'Çalışır (anahtarlar cihazında şifreli tutulur).' : 'Güvenli bağlantı yok (https ya da localhost gerekir); anahtarlar kaydedilemez. IDE\'yi https bir adresten aç.');
            add('🔌', 'USB ile karta yükleme ve Seri çizici', platHasSerial() ? 'ok' : 'no', platHasSerial() ? 'Web Serial var. Bağlanmak için USB kablosu ve izin gerekir (gerçek cihazla ayrıca denemen gerekir).' : platSerialMsg());
            const bt = (() => { try { return !!navigator.bluetooth; } catch (e) { return false; } })();
            add('📡', 'Bluetooth (Web Bluetooth)', bt ? 'ok' : 'warn', bt ? 'Var. BLE cihazlarına bağlanan önizlemeler çalışabilir.' : 'Yok (iPhone/iPad, Firefox ve çoğu WebView desteklemez). Bluetooth gereken denemeler için Chrome/Edge kullan.');
            const sw = 'serviceWorker' in navigator, fileMode = location.protocol === 'file:';
            const offOk = offState === 'ready';
            add('📶', 'Çevrimdışı çalışma', offOk ? 'ok' : (!sw || fileMode) ? 'no' : 'warn', offOk ? 'Açık: IDE internet olmadan da açılır.' : fileMode ? 'Sayfa dosya olarak açılmış (file://); çevrimdışı mod ve kurulum çalışmaz. IDE\'yi bir siteden (https) aç.' : !sw ? 'Bu tarayıcı Service Worker desteklemiyor.' : 'Henüz hazır değil. Ayarlar → Çevrimdışı mod bölümünden hazırla (sw.js gerekir).');
            add('📲', 'Uygulama olarak kurulum', PLAT.standalone ? 'ok' : PLAT.prompt ? 'warn' : 'warn', PLAT.standalone ? 'Zaten kurulu uygulama olarak çalışıyor.' : PLAT.prompt ? 'Kurulabilir: aşağıdaki "Şimdi kur" düğmesini kullan.' : PLAT.kind === 'desktop' || PLAT.kind === 'apk' ? 'Bu zaten bir uygulama; ayrıca kurmaya gerek yok.' : 'Şu an kurulum önerisi yok. Aşağıdaki PWA dosyalarıyla siteye yüklersen tarayıcı "Yükle" önerir.', null);
            const per = PLAT.persisted;
            add('💾', 'Projeler silinmeden kalsın (kalıcı depolama)', per === true ? 'ok' : per === false ? 'warn' : 'warn', per === true ? 'Kalıcı: tarayıcı depo dolsa bile projelerini silmez.' : per === false ? 'Kalıcı değil: depo dolarsa tarayıcı projelerini silebilir. İste ya da düzenli ZIP yedeği al.' : 'Durum bilinmiyor.', per === false ? { label: 'Kalıcı depolama iste', fn: platPersist } : null);
            if (PLAT.quota) add('🗄', 'Depolama alanı', PLAT.usage / PLAT.quota > 0.8 ? 'warn' : 'ok', Math.round(PLAT.usage / 1048576) + ' MB kullanılıyor / ' + Math.round(PLAT.quota / 1048576) + ' MB kota.');
            add('🐍', 'Python (WebAssembly)', typeof WebAssembly === 'object' ? 'ok' : 'no', typeof WebAssembly === 'object' ? 'Çalışır (ilk kullanımda yaklaşık 10 MB indirilir).' : 'WebAssembly yok; Python çalıştırılamaz.');
            add('🌐', 'İnternet', navigator.onLine === false ? 'warn' : 'ok', navigator.onLine === false ? 'Şu an çevrimdışı: AI, bulut derleme ve GitHub kullanılamaz. Editör ve önizleme (önbellekteyse) çalışır.' : 'Bağlı (AI, bulut derleme, GitHub kullanılabilir).');
            const cl = !!(navigator.clipboard && window.isSecureContext), sh = typeof navigator.share === 'function';
            add('📋', 'Kopyala ve paylaş', cl ? 'ok' : 'warn', (cl ? 'Panoya kopyalama var. ' : 'Panoya kopyalama için güvenli bağlantı gerekir. ') + (sh ? 'Paylaş menüsü var.' : 'Paylaş menüsü yok (dosya indirerek paylaşılır).'));
            return R;
        }
        function platRender() {
            platDetect();
            const who = document.getElementById('platWho'); if (who) who.textContent = '📍 ' + PLAT.label + (PLAT.kind === 'desktop' ? ' — USB ve dosya erişimi bilgisayarda en kolay burada.' : PLAT.kind === 'apk' ? ' — telefon ekranı için uygun; USB gerektiren işler için Chrome kullan.' : '');
            const ul = document.getElementById('platList'); if (!ul) return; ul.textContent = '';
            platRows().forEach(r => {
                const li = document.createElement('li'); li.className = 'flex gap-2 items-start rounded border border-vscode-border p-2';
                const ic = document.createElement('span'); ic.className = 'text-base shrink-0'; ic.textContent = r.ico; ic.setAttribute('aria-hidden', 'true');
                const tx = document.createElement('div'); tx.className = 'min-w-0';
                const t = document.createElement('div'); t.className = 'font-semibold ' + (r.st === 'ok' ? 'text-emerald-300' : r.st === 'no' ? 'text-red-300' : 'text-amber-300');
                t.textContent = (r.st === 'ok' ? '✓ ' : r.st === 'no' ? '✗ ' : '⚠ ') + r.title; const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = r.st === 'ok' ? ' (çalışıyor)' : r.st === 'no' ? ' (çalışmıyor)' : ' (dikkat)'; t.appendChild(sr);
                const m = document.createElement('div'); m.className = 'text-gray-300'; m.textContent = r.msg;
                tx.appendChild(t); tx.appendChild(m);
                if (r.act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-1 px-2 py-1 rounded border border-vscode-border text-gray-100'; b.textContent = r.act.label; b.onclick = () => r.act.fn(); tx.appendChild(b); }
                li.appendChild(ic); li.appendChild(tx); ul.appendChild(li);
            });
            const ib = document.getElementById('platInstallBtn'); if (ib) ib.classList.toggle('hidden', !PLAT.prompt);
        }
        async function platStorage() {
            try { if (navigator.storage && navigator.storage.persisted) PLAT.persisted = await navigator.storage.persisted(); } catch (e) {}
            try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); PLAT.quota = e.quota || null; PLAT.usage = e.usage || 0; } } catch (e) {}
        }
        async function platPersist() {
            try { const ok = await navigator.storage.persist(); PLAT.persisted = !!ok; toast(ok ? '💾 Kalıcı depolama verildi' : 'Tarayıcı kalıcı depolamayı şimdilik vermedi (siteyi sık kullanınca ya da uygulama olarak kurunca verebilir). Düzenli ZIP yedeği al.'); } catch (e) { toast('Bu tarayıcı kalıcı depolama istemeyi desteklemiyor'); }
            platRender();
        }
        async function platOpen() {
            platRender(); const p = document.getElementById('platPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            await platStorage(); platRender();
        }
        function platClose() { const p = document.getElementById('platPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        async function platInstall() { const e = PLAT.prompt; if (!e) return; try { e.prompt(); const r = await e.userChoice; toast(r && r.outcome === 'accepted' ? '📲 Kuruluyor…' : 'Kurulum iptal edildi'); } catch (er) {} PLAT.prompt = null; platRender(); }
        window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); PLAT.prompt = e; });
        window.addEventListener('appinstalled', () => { PLAT.prompt = null; PLAT.standalone = true; });
        function platIcon(size) {
            return new Promise(res => {
                const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
                g.fillStyle = '#060e1d'; g.fillRect(0, 0, size, size);
                g.fillStyle = '#2b7cff'; const m = size * 0.16; g.beginPath(); g.moveTo(m, size * 0.5); g.lineTo(size * 0.5, m); g.lineTo(size - m, size * 0.5); g.lineTo(size * 0.5, size - m); g.closePath(); g.fill();
                g.fillStyle = '#ffffff'; g.font = 'bold ' + Math.round(size * 0.3) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('</>', size / 2, size / 2 + size * 0.02);
                c.toBlob(b => res(b), 'image/png');
            });
        }
        async function platPwaDownload() {
            try {
                const enc = new TextEncoder();
                const [i192, i512] = await Promise.all([platIcon(192), platIcon(512)]);
                const man = { name: 'CodeStudio Mobile IDE', short_name: 'CodeStudio', description: 'Telefonda kod, Arduino ve uygulama geliştirme', lang: 'tr', start_url: './index.html', scope: './', display: 'standalone', orientation: 'any', background_color: '#060e1d', theme_color: '#050c18', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] };
                const readme = 'CodeStudio IDE - PWA (uygulama olarak kurma) dosyaları\n\n1) CodeStudio HTML dosyasının adını index.html yap.\n2) Bu ZIP\'in içindekileri (manifest.webmanifest, icon-192.png, icon-512.png, sw.js) index.html ile AYNI klasöre koy.\n3) Klasörü https destekleyen bir siteye yükle (örn. GitHub Pages).\n4) Siteyi Chrome/Edge ile aç. Birkaç saniye sonra adres çubuğunda ya da menüde "Yükle / Uygulamayı yükle" çıkar; telefonda "Ana ekrana ekle".\n5) IDE içinde Ayarlar -> Çevrimdışı mod -> "Çevrimdışı için hazırla" de; internet olmadan da açılır.\n\nNot: Kurulum önerisini tarayıcı verir; hangi koşulda göstereceğine kendisi karar verir. Dosyalar tek bir klasörde ve aynı adreste olmalıdır.\n';
                const entries = [{ name: 'manifest.webmanifest', data: enc.encode(JSON.stringify(man, null, 2)) }, { name: 'icon-192.png', data: new Uint8Array(await i192.arrayBuffer()) }, { name: 'icon-512.png', data: new Uint8Array(await i512.arrayBuffer()) }, { name: 'sw.js', data: enc.encode(OFF_SW) }, { name: 'OKU-BENI.txt', data: enc.encode(readme) }];
                downloadBlob(makeZip(entries), 'CodeStudio-PWA-dosyalari.zip'); toast('PWA dosyaları indirildi (OKU-BENI.txt\'yi izle)');
            } catch (e) { toast('PWA dosyaları hazırlanamadı: ' + (e.message || e)); }
        }
        async function platInit() { // yanında manifest varsa bağla (tarayıcı kurulum önerebilsin)
            platDetect(); platStorage();
            try {
                if (!/^https?:$/.test(location.protocol) || document.querySelector('link[rel="manifest"]')) return;
                const r = await fetch('manifest.webmanifest', { cache: 'no-store' }); if (!r.ok) return;
                const j = await r.json(); if (!j || !j.name || !Array.isArray(j.icons)) return;
                const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l);
            } catch (e) {}
        }


        /* ---------------- GÖRÜNÜM TEMASI (v53) ---------------- */
        function uiThemeGet() { return document.documentElement.getAttribute('data-ui') === 'classic' ? 'classic' : 'night'; }
        function uiThemeSet(t) {
            t = t === 'classic' ? 'classic' : 'night';
            document.documentElement.setAttribute('data-ui', t);
            try { localStorage.setItem('codestudio_ui', t); } catch (e) {}
            const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'classic' ? '#333333' : '#050c18';
            document.querySelectorAll('.uiThemeLbl').forEach(e => { e.textContent = t === 'classic' ? 'Klasik' : 'Gece mavisi'; });
            try { if (window.editor && editor.renderer) editor.renderer.updateFull(true); } catch (e) {}
        }
        function uiThemeToggle() { uiThemeSet(uiThemeGet() === 'night' ? 'classic' : 'night'); try { mnSync(); } catch (e) {} toast('🎨 Görünüm: ' + (uiThemeGet() === 'classic' ? 'Klasik' : 'Gece mavisi')); }
        try { uiThemeSet(uiThemeGet()); } catch (e) {}

        /* ---------------- KALICILIK ---------------- */
        function saveState() {
            let lsOk = true;
            try {
                localStorage.setItem(STORE_KEY, JSON.stringify({ project, fontSize, autoRun, theme: activeTheme }));
            } catch (e) { lsOk = false; }
            if (pmActive) { if (lsOk) pmSaveSoon(); else pmSaveNow().then(ok => { if (ok) pmStatus('warn', '✓ Kaydedildi (proje listesine; tarayıcı yedeği dolu)'); }); }
        }
        function loadState() {
            try {
                const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
                if (s && s.project) return s;
                const o = JSON.parse(localStorage.getItem(OLD_STORE_KEY) || 'null');   // v2'den taşı
                if (o && typeof o.code === 'string') {
                    const f = (String(o.name || 'App').replace(/[^\w\-.]/g, '_') || 'App') + '.' + (o.ext || 'jsx');
                    return { project: { name: 'proje', files: { [f]: o.code }, active: f }, fontSize: o.fontSize, autoRun: o.autoRun, theme: o.theme };
                }
            } catch (e) {}
            return null;
        }
        function scheduleSave() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(saveState, 500);
        }

        /* ---------------- OTURUMLAR (her dosyanın kendi editör oturumu ve geri alma geçmişi) ---------------- */
        function modeFor(name) { return 'ace/mode/' + (MODE_MAP[extOf(name)] || 'text'); }

        function getSession(name) {
            if (!sessions[name]) {
                const s = ace.createEditSession(project.files[name], modeFor(name));
                s.setUseWrapMode(true);
                s.setTabSize(2);
                s.setUseSoftTabs(true);
                s.__name = name;
                s.on('change', () => onFileChange(s));
                sessions[name] = s;
            }
            return sessions[name];
        }

        function onFileChange(s) {
            project.files[s.__name] = s.getValue();
            updateEditorStats();
            scheduleSave();
            if (autoRun) {
                clearTimeout(autoRunTimer);
                autoRunTimer = setTimeout(() => {
                    if (['html', 'css', 'module'].includes(pickRunTarget(project.files, project.active).kind)) runOrCompileCode({ manual: false });
                }, 900);
            }
        }

        let lastPreviewLabel = '';
        function updatePreviewFileBar(label) {
            if (typeof label === 'string' && label) lastPreviewLabel = label;
            const cur = lastPreviewLabel || (project && project.active) || '';
            const lbl = document.getElementById('pvFileLabel');
            const sel = document.getElementById('pvFileSelect');
            const wrap = document.getElementById('pvFileWrap');
            const htmls = project && project.files ? Object.keys(project.files).filter(n => extOf(n) === 'html').sort() : [];
            if (wrap) wrap.title = cur ? 'Önizlemede açık: ' + cur : 'Önizlemede açık dosya';
            if (sel && htmls.length > 1) {
                sel.classList.remove('hidden');
                if (lbl) lbl.classList.add('hidden');
                const sig = htmls.join('\n');
                if (sel.dataset.sig !== sig) {
                    sel.dataset.sig = sig;
                    sel.textContent = '';
                    htmls.forEach(n => {
                        const o = document.createElement('option');
                        o.value = n;
                        o.textContent = n;
                        sel.appendChild(o);
                    });
                }
                if (htmls.indexOf(cur) >= 0) sel.value = cur;
                else if (project && htmls.indexOf(project.active) >= 0) sel.value = project.active;
                else sel.value = htmls[0];
            } else {
                if (sel) sel.classList.add('hidden');
                if (lbl) {
                    lbl.classList.remove('hidden');
                    lbl.textContent = cur || '—';
                }
            }
        }
        function pvSelectFile(name) {
            if (!name || !has(project.files, name)) return;
            switchFile(name);
            runOrCompileCode({ manual: false });
        }

        function switchFile(name) {
            if (!has(project.files, name)) return;
            project.active = name;
            editor.setSession(getSession(name));
            renderFiles();
            updateEditorStats();
            updateCursorStats();
            $('langLabel').textContent = MODE_MAP[extOf(name)] || 'metin';
            scheduleSave();
            if (extOf(name) === 'html' && lastPreviewLabel !== name) {
                try { runOrCompileCode({ manual: false }); } catch (e) {}
            } else {
                updatePreviewFileBar();
            }
        }

        // Tüm projeyi değiştirir (şablon, ZIP "yerine koy").
        function setProject(p) {
            try { permApproved.clear(); permDenied.clear(); } catch (e) {}
            const old = Object.keys(sessions).map(k => sessions[k]);
            Object.keys(sessions).forEach(k => delete sessions[k]);
            project = p;
            if (!project.bins) project.bins = {};
            try { planClose(); } catch (e) {}
            try { pvPlaceholder('⏳ Proje açılıyor…'); } catch (e) {}
            $('projectName').value = project.name;
            switchFile(project.active);
            old.forEach(s => { try { s.destroy(); } catch (e) {} });
            runOrCompileCode({ manual: false });
        }

        function setFileContent(name, text) {
            if (sessions[name]) sessions[name].setValue(text, -1);
            else project.files[name] = text;
        }

        function handleProjectName() {
            const input = $('projectName');
            const clean = input.value.replace(/[^\w\-.]/g, '_');
            if (clean !== input.value) input.value = clean;
            project.name = clean || 'proje';
            scheduleSave();
        }

        /* ---------------- DOSYA SEKMELERİ VE GEZGİN ---------------- */
        function iconEl(name, cls) {
            const NS = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(NS, 'svg');
            svg.setAttribute('class', 'ic ' + (cls || '')); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
            const u = document.createElementNS(NS, 'use');
            u.setAttribute('href', '#i-' + name);
            svg.appendChild(u);
            return svg;
        }
        function fileColor(n) {
            return ({ jsx: 'text-sky-400', tsx: 'text-sky-400', js: 'text-yellow-300', ts: 'text-blue-400', html: 'text-orange-400',
                css: 'text-pink-400', json: 'text-amber-300', py: 'text-yellow-400', md: 'text-gray-300', yml: 'text-purple-300' })[extOf(n)] || 'text-gray-400';
        }

        function renderFiles() {
            try { wsApply(); } catch (e) {}
            const names = Object.keys(project.files);
            const counts = {};
            names.forEach(n => { counts[baseOf(n)] = (counts[baseOf(n)] || 0) + 1; });
            const tabs = $('fileTabs'), ex = $('fileExplorer');
            tabs.textContent = '';
            ex.textContent = '';
            names.forEach(n => {
                const act = n === project.active;
                const b = document.createElement('button');
                b.className = 'px-3 py-2 flex items-center space-x-1.5 font-mono whitespace-nowrap border-t-2 ' +
                    (act ? 'border-sky-500 bg-vscode-bg text-sky-400' : 'border-transparent text-gray-400 hover:text-white');
                b.title = n;
                b.onclick = () => switchFile(n);
                b.appendChild(iconEl('file-code', fileColor(n)));
                const sp = document.createElement('span');
                sp.textContent = counts[baseOf(n)] > 1 ? n : baseOf(n);
                b.appendChild(sp);
                tabs.appendChild(b);
                if (act) setTimeout(() => { try { b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (e) {} }, 0);
            });
            if (!names.length) { const e = document.createElement('div'); e.className = 'sb-empty'; e.textContent = 'Henüz dosya yok. Üstteki “Yeni” ile ekle ya da “Yeni proje” sekmesinden şablon seç.'; ex.appendChild(e); }
            let lastDir = null;
            names.slice().sort((x, y) => (dirOf(x) ? 1 : 0) - (dirOf(y) ? 1 : 0) || dirOf(x).localeCompare(dirOf(y)) || baseOf(x).localeCompare(baseOf(y))).forEach(n => {
                const act = n === project.active, d = dirOf(n);
                if (d && d !== lastDir) {
                    const h = document.createElement('button'); h.className = 'sb-folder'; h.type = 'button';
                    h.textContent = (sbFold[d] ? '▸ 📁 ' : '▾ 📂 ') + d;
                    h.onclick = () => { sbFold[d] = !sbFold[d]; renderFiles(); };
                    ex.appendChild(h);
                }
                lastDir = d;
                if (d && sbFold[d] && !act) return;
                const r = document.createElement('button');
                r.className = 'w-full text-left px-2 py-1.5 rounded flex items-center space-x-1.5 text-xs font-mono ' + (d ? 'sb-indent ' : '') +
                    (act ? 'bg-sky-500/20 text-sky-300' : 'text-gray-300 hover:bg-vscode-border/50');
                r.title = n;
                r.onclick = () => { switchFile(n); $('sidebar').classList.remove('sidebar-open'); };
                r.appendChild(iconEl('file-code', fileColor(n)));
                const label = document.createElement('span');
                label.className = 'truncate';
                label.textContent = baseOf(n);
                r.appendChild(label);
                ex.appendChild(r);
            });
            Object.keys(project.bins || {}).sort().forEach(n => {
                const r = document.createElement('button');
                r.className = 'w-full text-left px-2 py-1 rounded flex items-center space-x-1.5 text-xs font-mono text-gray-400 hover:bg-vscode-border/50';
                r.title = n + ' (görsel) - silmek için dokun';
                r.appendChild(iconEl('file-code', '#94a3b8'));
                const label = document.createElement('span');
                label.className = 'truncate';
                label.textContent = n + ' • görsel';
                r.appendChild(label);
                r.onclick = async () => {
                    if (!(await askConfirm('Görseli sil', n + ' projeden silinsin mi?', 'Sil'))) return;
                    delete project.bins[n];
                    renderFiles();
                    scheduleSave();
                };
                ex.appendChild(r);
            });
            try { updatePreviewFileBar(); } catch (e) {}
        }

        /* ---------------- DİYALOG (prompt/confirm yerine; sandbox'lı ortamlarda da çalışır) ---------------- */
        function modal(o) {
            return new Promise(resolve => {
                const m = $('modal'), inp = $('modalInput'), bw = $('modalBtns'), msg = $('modalMsg');
                $('modalTitle').textContent = o.title || '';
                msg.textContent = o.msg || '';
                msg.classList.toggle('hidden', !o.msg);
                inp.classList.toggle('hidden', !o.input);
                inp.value = o.def || '';
                bw.textContent = '';
                function done(index) {
                    m.classList.add('hidden');
                    m.classList.remove('flex');
                    document.removeEventListener('keydown', onKey, true);
                    resolve({ index, value: inp.value });
                }
                function onKey(e) {
                    if (e.key === 'Escape') { e.preventDefault(); done(-1); }
                    else if (e.key === 'Enter' && o.input) { e.preventDefault(); done(o.buttons.length - 1); }
                }
                o.buttons.forEach((b, i) => {
                    const btn = document.createElement('button');
                    btn.textContent = b.label;
                    btn.className = 'px-3 py-1.5 rounded text-xs font-semibold ' + (b.primary ? 'bg-sky-600 hover:bg-sky-500 text-white' : 'bg-vscode-border hover:bg-gray-600 text-gray-200');
                    btn.onclick = () => done(i);
                    bw.appendChild(btn);
                });
                m.onclick = (e) => { if (e.target === m) done(-1); };
                m.classList.remove('hidden');
                m.classList.add('flex');
                document.addEventListener('keydown', onKey, true);
                if (o.input) setTimeout(() => { inp.focus(); inp.select(); }, 30);
            });
        }
        function askText(title, def, msg) {
            return modal({ title, msg, input: true, def, buttons: [{ label: 'İptal' }, { label: 'Tamam', primary: true }] })
                .then(r => (r.index === 1 ? r.value : null));
        }
        function askConfirm(title, msg, okLabel) {
            return modal({ title, msg, buttons: [{ label: 'İptal' }, { label: okLabel || 'Tamam', primary: true }] }).then(r => r.index === 1);
        }

        /* ---------------- DOSYA İŞLEMLERİ ---------------- */
        function defaultContent(name) {
            const ext = extOf(name);
            const base = baseOf(name).replace(/\.[^.]+$/, '');
            const comp = (base.replace(/\.(test|spec)$/, '').replace(/[^\w]/g, '').replace(/^\w/, c => c.toUpperCase()).replace(/^\d/, 'C$&')) || 'Component';
            if (TEST_RE.test(name)) return `// "Test Et" ile çalışır. Yardımcılar: suite, test, expect, click, tick, waitFor\nsuite("${comp}", () => {\n  test("örnek test", () => {\n    expect(1 + 1).toBe(2);\n  });\n});\n`;
            if (ext === 'jsx' || ext === 'tsx') return `import React from 'react';\n\nexport default function ${comp}() {\n  return <div>${comp}</div>;\n}\n`;
            if (ext === 'html') return `<!DOCTYPE html>\n<html lang="tr">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>${comp}</title>\n</head>\n<body>\n\n</body>\n</html>\n`;
            if (ext === 'json') return '{}\n';
            return '';
        }

        async function addFile() {
            const raw = await askText('Yeni dosya', 'src/Yeni.jsx', 'Klasör için / kullan. Örnek: src/components/Buton.jsx');
            if (raw === null) return;
            const n = cleanPath(raw);
            if (!n) return toast('Geçersiz dosya adı (harf, rakam, - _ . / kullan)');
            if (pathConflict(project.files, n)) return toast('Bu ad zaten kullanımda');
            project.files[n] = defaultContent(n);
            switchFile(n);
            toast('Dosya eklendi: ' + n);
        }

        async function addFolder() {
            const raw = await askText('Yeni klasör', 'src/components', 'Klasör adını yaz. İçine dosya eklemek için "Dosya" düğmesinde klasör/dosya.js yaz.');
            if (raw === null) return;
            const d = String(raw).trim().replace(/^\/+|\/+$/g, '');
            if (!d || !/^[\w.\-]+(\/[\w.\-]+)*$/.test(d)) return toast('Geçersiz klasör adı (harf, rakam, - _ . / kullan)');
            if (project.files[d] !== undefined) return toast('Bu ad zaten bir dosya');
            if (Object.keys(project.files).some(k => k.indexOf(d + '/') === 0)) return toast('Bu klasör zaten var');
            project.files[d + '/.gitkeep'] = '';
            try { renderFiles(); } catch (e) {}
            toast('Klasör eklendi: ' + d);
        }
        function sbNewFile() { return addFile(); }

        async function renameFile() {
            const old = project.active;
            const raw = await askText('Dosyayı yeniden adlandır', old, 'Klasör yolunu değiştirerek dosyayı taşıyabilirsin.');
            if (raw === null) return;
            const n = cleanPath(raw);
            if (!n) return toast('Geçersiz dosya adı');
            if (n === old) return;
            if (pathConflict(project.files, n, old)) return toast('Bu ad zaten kullanımda');
            const out = {};
            Object.keys(project.files).forEach(k => { out[k === old ? n : k] = project.files[k]; });
            project.files = out;
            if (sessions[old]) {
                const s = sessions[old];
                delete sessions[old];
                s.__name = n;
                sessions[n] = s;
                s.setMode(modeFor(n));
            }
            switchFile(n);
            toast('Yeniden adlandırıldı');
        }

        async function deleteFile() {
            const n = project.active;
            const names = Object.keys(project.files);
            if (names.length <= 1) return toast('Son dosya silinemez');
            if (!(await askConfirm('Dosyayı sil', n + ' silinsin mi? Bu işlem geri alınamaz.', 'Sil'))) return;
            const i = names.indexOf(n);
            const next = names[i + 1] || names[i - 1];
            delete project.files[n];
            if (sessions[n]) { const s = sessions[n]; delete sessions[n]; try { s.destroy(); } catch (e) {} }
            switchFile(next);
            toast('Dosya silindi');
        }

        function exportZip() {
            const enc = new TextEncoder();
            const entries = Object.keys(project.files).map(n => ({ name: n, data: enc.encode(project.files[n]) }));
            Object.keys(project.bins || {}).forEach(n => entries.push({ name: n, data: b64ToU8(project.bins[n]) }));
            downloadBlob(makeZip(entries), (project.name || 'proje') + '.zip');
            toast(entries.length + ' dosya ZIP olarak indirildi');
        }

        function saveFileToDevice() {
            downloadBlob(project.files[project.active], baseOf(project.active));
            toast('Dosya dışa aktarıldı');
        }

        /* küçük ilerleme çubuğu (iptal düğmeli) */
        function busyShow(text, onCancel) {
            let el = document.getElementById('busyBar');
            if (!el) {
                el = document.createElement('div'); el.id = 'busyBar'; el.setAttribute('role', 'status');
                el.style.cssText = 'position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:90;background:rgb(var(--vs-sidebar));border:1px solid rgb(var(--vs-border));border-radius:12px;padding:8px 12px;display:flex;gap:10px;align-items:center;font-size:12px;color:#e5e7eb;box-shadow:0 8px 24px rgba(0,0,0,.5)';
                const t = document.createElement('span'); t.id = 'busyText'; const b = document.createElement('button'); b.id = 'busyCancel'; b.textContent = 'İptal';
                b.style.cssText = 'background:rgb(var(--vs-hover));border:0;color:#fff;border-radius:8px;padding:4px 10px;cursor:pointer';
                el.appendChild(t); el.appendChild(b); document.body.appendChild(el);
            }
            el.style.display = 'flex'; document.getElementById('busyText').textContent = text;
            document.getElementById('busyCancel').onclick = () => { try { onCancel && onCancel(); } catch (e) {} };
            return { set: x => { const t = document.getElementById('busyText'); if (t) t.textContent = x; } };
        }
        function busyHide() { const el = document.getElementById('busyBar'); if (el) el.style.display = 'none'; }

        async function importZipFile(f) {
            const ctl = new AbortController(), bar = busyShow('ZIP okunuyor…', () => ctl.abort());
            let parsed;
            try { parsed = await readZip(await f.arrayBuffer(), { signal: ctl.signal, onProgress: (i, n) => bar.set('ZIP okunuyor… ' + i + '/' + n) }); }
            catch (e) { busyHide(); toast('ZIP içe aktarılamadı: ' + (e.message || e) + ' (projen değişmedi)'); return; }
            busyHide();
            const { files, bins, skipped, unsafe } = zipEntriesToFiles(parsed);
            if (unsafe) toast(unsafe + ' tehlikeli yollu dosya (../ ya da mutlak yol) güvenlik için atlandı');
            const names = Object.keys(files);
            if (!names.length) return toast('ZIP içinde içe aktarılabilir metin dosyası yok');
            const info = names.length + ' dosya' + (Object.keys(bins).length ? ' + ' + Object.keys(bins).length + ' görsel' : '') + ' bulundu' + (skipped ? ' (' + skipped + ' dosya atlandı: ikili, node_modules, dist vb.)' : '') + '.';
            const r = await modal({
                title: 'ZIP içe aktar', msg: info,
                buttons: [{ label: 'İptal' }, { label: 'Birleştir' }, { label: 'Yeni proje olarak aç', primary: true }]
            });
            if (r.index < 1) return;
            if (r.index === 1) {
                names.forEach(n => {
                    if (pathConflict(project.files, n, n)) return;
                    setFileContent(n, files[n]);
                });
                Object.keys(bins).forEach(n => { if (!has(project.files, n)) project.bins[n] = bins[n]; });
                renderFiles();
                scheduleSave();
                toast('ZIP projeyle birleştirildi');
            } else {
                const active = ['src/App.jsx', 'src/App.tsx', 'App.jsx', 'index.html', 'src/main.jsx'].find(x => has(files, x)) || names[0];
                if (await pmNew({ name: f.name.replace(/\.zip$/i, '').replace(/[^\w\-.]/g, '_') || 'proje', files, bins, active, pristine: false })) toast('ZIP yeni proje olarak açıldı');
            }
        }

        async function openFilesFromDevice(ev) {
            const list = Array.from(ev.target.files || []);
            ev.target.value = '';
            if (window.__flNew) { window.__flNew = false; if (list.length) await flBuildProject(list.map(f => ({ f, h: null }))); return; }   // açılış ekranından "Dosya / HTML": yeni proje aç
            let added = 0, skipped = 0, last = null;
            for (const f of list) {
                try {
                    if (/\.zip$/i.test(f.name)) { await importZipFile(f); continue; }
                    const text = decodeText(await f.arrayBuffer());
                    const n = cleanPath(f.name);
                    if (text === null || !n || pathConflict(project.files, n, n)) { skipped++; continue; }
                    setFileContent(n, text);
                    added++; last = n;
                } catch (e) { toast('Hata: ' + (e.message || e)); }
            }
            if (last) switchFile(last);
            if (added || skipped) toast(added + ' dosya eklendi' + (skipped ? ', ' + skipped + ' atlandı' : ''));
        }

        /* ---------------- v37: kenar menü sekmeleri ve üst menü ---------------- */
        function sbTab(n) {
            ['files', 'new', 'tools'].forEach(k => {
                const t = document.getElementById('sbTab-' + k), p = document.getElementById('sbPane-' + k);
                if (t) { t.classList.toggle('on', k === n); t.setAttribute('aria-selected', k === n ? 'true' : 'false'); }
                if (p) p.classList.toggle('on', k === n);
            });
            try { localStorage.setItem('codestudio_sbtab', n); } catch (e) {}
        }
        function sbGo(fn) { const sb = document.getElementById('sidebar'); if (sb) sb.classList.remove('sidebar-open'); try { fn(); } catch (e) { toast('İşlem açılamadı: ' + (e && e.message || e)); } }
        function hdrMenu(force) {
            const m = document.getElementById('hdrMenu'), b = document.getElementById('hdrMoreBtn'); if (!m) return;
            const on = force === undefined ? m.classList.contains('hidden') : !!force;
            m.classList.toggle('hidden', !on); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { try { mnSync(); mockHwLbl(); } catch (e) {} }
        }
        document.addEventListener('click', e => { if (!e.target.closest('#hdrMenu, #hdrMoreBtn, #rail-settings, #mobMenuBtn')) hdrMenu(false); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') hdrMenu(false); });
        const sbFold = {};
        async function loadTemplate(key) {
            if (key !== 'vite' && !templates[key] && !TPL_NEW[key]) return;
            $('sidebar').classList.remove('sidebar-open');
            const p = templateProject(key);
            if (await pmNew({ name: p.name, files: p.files, bins: p.bins, active: p.active })) { sbTab('files'); switchTab('preview'); }
        }

        /* ---------------- EDİTÖR YARDIMCILARI ---------------- */
        function updateEditorStats() {
            document.getElementById('codeLength').innerText = editor.getValue().length + " karakter";
        }
        function updateCursorStats() {
            const pos = editor.getCursorPosition();
            document.getElementById('cursorPos').innerText = `Sat ${pos.row + 1}, Süt ${pos.column + 1}`;
        }
        function insertText(text) { editor.insert(text); editor.focus(); }
        function editorCmd(cmd) { editor[cmd](); editor.focus(); }
        function changeFontSize(d) {
            fontSize = Math.min(28, Math.max(10, fontSize + d));
            editor.setFontSize(fontSize);
            scheduleSave();
        }
        function toggleAutoRun() { autoRun = !autoRun; updateAutoRunBtn(); toast('Otomatik çalıştırma: ' + (autoRun ? 'açık' : 'kapalı')); scheduleSave(); }
        function updateAutoRunBtn() {
            const b = document.getElementById('autoRunBtn');
            b.className = 'm-hide px-2.5 py-1.5 rounded-md text-xs transition ' + (autoRun ? 'bg-amber-500 text-black' : 'bg-vscode-border hover:bg-gray-600 text-white');
        }

        function toast(msg) {
            const t = document.getElementById('toast');
            t.innerText = msg;
            t.style.opacity = '1';
            clearTimeout(toast._t);
            toast._t = setTimeout(() => { t.style.opacity = '0'; }, 2000);
        }

        /* ---------------- ÇALIŞTIRMA ---------------- */
        var runGen = 0;
        function runOrCompileCode(options) {
            const { tests = false, manual = true } = options || {};
            const files = project.files, active = project.active;
            clearError(); runGen++; try { netClear(); } catch (e) {} try { prevStripHide(); } catch (e) {}
            editor.session.clearAnnotations();
            const plan = planRun(files, active, tests);

            if (plan.kind === 'web') {
                if (pickedEl || pickMode) { pickedEl = null; pickMode = false; updatePickUi(); }   // önizleme yenilenince seçim geçersiz
                lastSource = plan.html;
                updatePreviewFileBar(plan.label);
                previewPermit(lastSource);
                $('appPreviewFrame').srcdoc = lastSource;
                // Tam ekran açıksa onu da güncelle (kapalıyken ikinci kopya çalıştırılmaz)
                if (!$('fullScreenPreviewModal').classList.contains('hidden')) {
                    $('fullScreenPreviewFrame').srcdoc = lastSource;
                }
                logToConsole('[Sistem] Önizleme güncellendi (' + plan.label + ').', 'system');
                (plan.warnings || []).forEach(w => logToConsole('[Uyarı] ' + w, 'error'));
                if (manual && !tests) switchTab(plan.consoleOnly ? 'console' : 'preview');
                return;
            }

            if (tests) {
                switchTab('testRunner');
                displayTestMessage('Testler yalnızca web projeleri (JSX, TSX, HTML, JS, TS) için çalışır.', 'warn');
                return;
            }

            try { pvPlaceholder(plan.kind === 'py' ? '🐍 Bu bir Python projesi.<br><small style="color:#94a3b8">Çıktısı alttaki <b>Konsol</b> panelinde görünür. Çalıştır\'a bas.</small>' : '📄 Bu dosya tarayıcıda çalışmaz.<br><small style="color:#94a3b8">Önizleme için bir HTML dosyası aç.</small>'); } catch (e) {}
            switchTab('console');
            if (plan.kind === 'py') return runPython(files, active);
            if (plan.kind === 'json') {
                try { JSON.parse(files[active]); logToConsole('[JSON] Geçerli JSON ✓', 'success'); }
                catch (e) { logToConsole('[JSON] Hata: ' + e.message, 'error'); }
                return;
            }
            logToConsole(`[${(plan.ext || '?').toUpperCase()}] Bu dil tarayıcıda çalıştırılamaz; yalnızca sözdizimi renklendirme ve dışa aktarma desteklenir.`, 'info');
        }

        function runReactTests() {
            switchTab('testRunner');
            const plan = planRun(project.files, project.active, true);
            if (plan.kind !== 'web') return displayTestMessage('Testler yalnızca web projeleri (JSX, TSX, HTML, JS, TS) için çalışır.', 'warn');
            displayTestMessage('Testler çalışıyor...', 'info');
            clearTimeout(testTimeout);
            testTimeout = setTimeout(() => {
                displayTestMessage('Test sonucu alınamadı. Kodda derleme hatası olabilir; Konsol sekmesine bak.', 'warn');
            }, 15000);
            runOrCompileCode({ tests: true, manual: false });
        }

        /* Python (Pyodide) */
        let pyodidePromise = null;
        function loadPyodideOnce() {
            if (!pyodidePromise) {
                pyodidePromise = new Promise((res, rej) => {
                    const s = document.createElement('script');
                    s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
                    s.onload = async () => { try { res(await loadPyodide()); } catch (e) { rej(e); } };
                    s.onerror = () => rej(new Error('Pyodide yüklenemedi (internet bağlantısını kontrol et)'));
                    document.head.appendChild(s);
                }).catch(e => { pyodidePromise = null; throw e; });
            }
            return pyodidePromise;
        }
        async function runPython(files, active) {
            logToConsole('[Python] Çalıştırılıyor (ilk seferde Pyodide indirilir)...', 'system');
            try {
                const py = await loadPyodideOnce();
                py.setStdout({ batched: m => logToConsole(m) });
                py.setStderr({ batched: m => logToConsole(m, 'error') });
                // Projedeki tüm .py dosyalarını sanal dosya sistemine yaz; böylece "import yardimci" çalışır.
                const root = '/home/pyodide';
                Object.keys(files).filter(n => extOf(n) === 'py').forEach(n => {
                    const full = root + '/' + n;
                    try { py.FS.mkdirTree(full.slice(0, full.lastIndexOf('/'))); } catch (e) {}
                    py.FS.writeFile(full, files[n]);
                });
                py.runPython("import sys\nif '/home/pyodide' not in sys.path: sys.path.insert(0, '/home/pyodide')\nfor _m in [m for m, v in list(sys.modules.items()) if str(getattr(v, '__file__', '') or '').startswith('/home/pyodide/')]: sys.modules.pop(_m, None)");
                const result = await py.runPythonAsync(files[active]);
                if (result !== undefined && result !== null) logToConsole('=> ' + String(result), 'success');
                logToConsole('[Python] Tamamlandı.', 'success');
            } catch (e) {
                logToConsole(String(e.message || e), 'error');
            }
        }

        /* ---------------- İFRAME MESAJLARI ---------------- */
        try { document.getElementById('appVer').textContent = APP_VERSION; const hv = document.getElementById('appVerHdr'); if (hv) hv.textContent = APP_VERSION; } catch (e) {}
        const PREVIEW_MSG = new Set(['CONSOLE_LOG', 'CONSOLE_ERROR', 'ELEMENT_PICKED', 'FATAL_ERROR', 'BLANK_SCREEN', 'ERROR_INFO', 'TEST_RESULTS', 'LIB_REQUEST', 'NET']);
        window.addEventListener('message', (event) => {
            const a = document.getElementById('appPreviewFrame').contentWindow;
            const b = document.getElementById('fullScreenPreviewFrame').contentWindow, c = (document.getElementById('gsTestFrame') || {}).contentWindow;
            if (event.source !== a && event.source !== b && event.source !== c) return;
            if (c && event.source === c && event.data && /^(CONSOLE_ERROR|ERROR_INFO|FATAL_ERROR)$/.test(event.data.type)) { try { gsTestOnErr(String(event.data.data || event.data.message || '')); } catch (e) {} }   // yalnızca kendi iframe'lerimiz
            const d = event.data;
            if (!d || typeof d.type !== 'string' || !PREVIEW_MSG.has(d.type)) return;   // yalnızca bilinen mesaj türleri
            if (typeof d.data === 'string' && d.data.length > 20000) d.data = d.data.slice(0, 20000);
            if (d.type === 'TEST_RESULTS' && !Array.isArray(d.results)) return;
            if (d.type === 'LIB_REQUEST' && typeof d.key !== 'string') return;
            if (d.type === 'NET') { if (event.source !== c && (d.gen === undefined || d.gen === runGen)) { try { netAdd(d); } catch (e) {} } return; }
            if (d.gen !== undefined && d.gen !== runGen && /^(CONSOLE_ERROR|ERROR_INFO|BLANK_SCREEN|FATAL_ERROR)$/.test(d.type)) return;   // eski önizlemeden gecikmeli hata
            if (d.type === 'LIB_REQUEST') {
                const text = libTexts[d.key];
                if (typeof text === 'string') event.source.postMessage({ type: 'LIB', key: d.key, text }, '*');
                return;
            }
            if (d.type === 'CONSOLE_LOG') logToConsole("[Önizleme] " + d.data, "normal");
            else if (d.type === 'CONSOLE_ERROR') { logToConsole("[Önizleme Hata] " + d.data, "error"); try { prevStripShow(d.data); } catch (e) {} }
            else if (d.type === 'ELEMENT_PICKED') onElementPicked(d.info);
            else if (d.type === 'FATAL_ERROR') showErrOverlay(d.data);
            else if (d.type === 'BLANK_SCREEN') { logToConsole('[Önizleme] Ekran boş görünüyor: #root içine hiçbir şey çizilmedi.', 'info'); markError('__BLANK__'); showErrOverlay('__BLANK__'); }
            else if (d.type === 'ERROR_INFO') { try { CSA.selfHeal.onError(d.info); } catch (e) {} }
            else if (d.type === 'TEST_RESULTS') { clearTimeout(testTimeout); displayTestResults(d.results, d.duration); try { CSA.onTestResults(d.results, d.duration); } catch (e) {} }
        });

        function escapeHtml(s) {
            return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        }

        function displayTestMessage(text, kind) {
            document.getElementById('testSummaryCard').classList.add('hidden');
            const color = kind === 'warn' ? 'text-yellow-400' : 'text-sky-300';
            document.getElementById('testResultsList').innerHTML =
                `<div class="p-3 bg-vscode-sidebar border border-vscode-border rounded-lg ${color}">${escapeHtml(text)}</div>`;
        }

        function displayTestResults(results, duration) {
            const summaryCard = document.getElementById('testSummaryCard');
            const resultsList = document.getElementById('testResultsList');

            if (!results || results.length === 0) {
                displayTestMessage('Kodda hiç test bloğu (suite / test) bulunamadı.', 'warn');
                return;
            }
            summaryCard.classList.remove('hidden');

            let passed = 0, failed = 0;
            resultsList.innerHTML = '';
            results.forEach((r, idx) => {
                const isPass = r.status === 'PASSED';
                if (isPass) passed++; else failed++;
                const card = document.createElement('div');
                card.className = `p-3 rounded-lg border ${isPass ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200' : 'bg-red-950/30 border-red-500/40 text-red-200'}`;
                card.innerHTML = `
                    <div class="flex justify-between items-center gap-2">
                        <span class="font-bold flex items-center">
                            <svg class="ic ${isPass ? 'text-emerald-400' : 'text-red-400'} mr-2"><use href="#i-${isPass ? 'check' : 'x'}"/></svg>
                            ${idx + 1}. ${escapeHtml(r.title)}
                        </span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded ${isPass ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}">
                            ${isPass ? 'GEÇTİ' : 'KALDI'}
                        </span>
                    </div>
                    ${r.error ? `<div class="mt-2 text-[11px] text-red-300 bg-black/40 p-2 rounded border border-red-500/30 font-mono">${escapeHtml(r.error)}</div>` : ''}
                `;
                resultsList.appendChild(card);
            });

            document.getElementById('testPassCount').innerText = `${passed} Geçti`;
            document.getElementById('testFailCount').innerText = `${failed} Kaldı`;
            document.getElementById('testTimeTaken').innerText = `${duration || 0}ms`;
            const badge = document.getElementById('testStatusBadge');
            if (failed > 0) {
                badge.className = "px-2 py-1 rounded text-xs font-bold bg-red-500/20 text-red-400";
                badge.innerText = "BAŞARISIZ";
            } else {
                badge.className = "px-2 py-1 rounded text-xs font-bold bg-emerald-500/20 text-emerald-400";
                badge.innerText = "GEÇTİ";
            }
        }

        /* ---------------- ÖNİZLEME KONTROLLERİ ---------------- */
        function toggleFullScreenPreview() {
            const modal = document.getElementById('fullScreenPreviewModal');
            const opening = modal.classList.contains('hidden');
            modal.classList.toggle('hidden');
            modal.classList.toggle('flex');
            document.getElementById('fullScreenPreviewFrame').srcdoc = opening ? lastSource : '';
        }

        function openPreviewInNewTab() {
            if (!lastSource) return toast('Önizlenecek içerik yok');
            // Kullanıcı kodu doğrudan blob: sayfasında çalışsaydı IDE'nin origin'ini (kayıtlı veriler, şifreli anahtar) paylaşırdı.
            // Bu yüzden yeni sekmede kod, sandbox'lı (opak origin) bir iframe'in içinde çalışır; çevreleyen sayfa yalnızca bu güvenilir kabuktur.
            const esc = x => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
            const allow = $('appPreviewFrame').getAttribute('allow') || '';
            const page = '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Önizleme</title><style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe sandbox="allow-scripts allow-modals allow-forms allow-popups" allow="' + esc(allow) + '" srcdoc="' + esc(lastSource) + '"></iframe></body></html>';
            const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
            window.open(url, '_blank', 'noopener');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            toast('Önizleme yeni sekmede, güvenli kutu içinde açıldı. USB/Bluetooth gerekiyorsa "Web olarak yayınla" kullan.');
        }

        /* ---- Önizlemeye cihaz izni: yalnızca kodun gerçekten kullandığı özellikler ve kullanıcı onaylarsa ---- */
        var permApproved = new Set(), permDenied = new Set(), permAsked = '';
        const PERM_NAMES = { serial: 'USB seri port', bluetooth: 'Bluetooth', usb: 'USB', camera: 'kamera', microphone: 'mikrofon', geolocation: 'konum' };
        function permNeeds(src) {
            const n = new Set(); src = String(src || '');
            if (/navigator\.serial|requestPort\s*\(|UsbSerial/.test(src)) n.add('serial');
            if (/navigator\.bluetooth|BleClient|requestDevice\s*\(/.test(src)) n.add('bluetooth');
            if (/navigator\.usb\b/.test(src)) n.add('usb');
            if (/getUserMedia\s*\(/.test(src)) { n.add('camera'); n.add('microphone'); }
            if (/geolocation/.test(src)) n.add('geolocation');
            return Array.from(n);
        }
        function previewPermit(src) {
            const need = permNeeds(src), ok = need.filter(x => permApproved.has(x));
            const allow = ['clipboard-write'].concat(ok).join('; ');
            ['appPreviewFrame', 'fullScreenPreviewFrame'].forEach(id => { const f = document.getElementById(id); if (f && f.getAttribute('allow') !== allow) f.setAttribute('allow', allow); });
            const miss = need.filter(x => !permApproved.has(x) && !permDenied.has(x));
            const bar = document.getElementById('permBar'); if (!bar) return;
            if (!miss.length) { bar.classList.add('hidden'); return; }
            permAsked = miss.join(',');
            document.getElementById('permText').textContent = 'Bu uygulama ' + miss.map(x => PERM_NAMES[x]).join(', ') + ' kullanmak istiyor. Önizlemede izin verilsin mi? (Tarayıcı ayrıca soracak.)';
            bar.classList.remove('hidden');
        }
        function permAnswer(yes) {
            const miss = permAsked ? permAsked.split(',') : [];
            miss.forEach(x => (yes ? permApproved : permDenied).add(x));
            document.getElementById('permBar').classList.add('hidden'); permAsked = '';
            if (yes) runOrCompileCode({ manual: false });
        }
        let pvMode = 'phone', pvApk = false;
        function setViewport(mode) {
            pvMode = mode;
            const frame = document.getElementById('previewFrameContainer');
            frame.className = `viewport-${mode} relative flex flex-col bg-white overflow-hidden transition-all duration-300 shadow-2xl`;
            ['phone', 'tablet', 'desktop'].forEach(m => {
                document.getElementById('vpBtn-' + m).classList.toggle('vp-active', m === mode);
            });
            pvFit();
        }
        // v104: telefonda önizleme cihaz boyutuna göre ölçeklenir (tablet 768x1024, geniş 1100x700 sayfa gibi çalışır)
        function pvFit() {
            const f = document.getElementById('previewFrameContainer'), box = document.getElementById('tabContent-preview'); if (!f || !box) return;
            ['width', 'height', 'zoom', 'max-width', 'max-height', 'border', 'border-radius'].forEach(p => f.style.removeProperty(p));
            document.body.classList.toggle('pv-apk', !!pvApk);
            const ab = document.getElementById('pvApkBtn'); if (ab) { ab.classList.toggle('vp-active', !!pvApk); ab.setAttribute('aria-pressed', pvApk ? 'true' : 'false'); }
            if (!isMob() || pvMode === 'phone') return;
            const W = pvMode === 'tablet' ? 768 : 1100, availW = box.clientWidth || window.innerWidth, availH = box.clientHeight || 600, z = Math.max(0.2, Math.min(1, availW / W));
            f.style.setProperty('width', W + 'px', 'important'); f.style.setProperty('max-width', 'none', 'important');
            f.style.setProperty('height', Math.floor(availH / z) + 'px', 'important'); f.style.setProperty('max-height', 'none', 'important'); f.style.setProperty('zoom', String(z), 'important');
        }
        function pvApkToggle(on) { pvApk = on === undefined ? !pvApk : !!on; if (pvApk) pvMode = 'phone'; setViewport('phone'); if (pvApk) toast('📱 APK görünümü: uygulaman telefonda böyle görünür'); }
        function pvPlaceholder(msg) {
            const f = document.getElementById('appPreviewFrame'); if (!f) return; lastSource = '';
            f.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1220;color:#cbd5e1;font:16px system-ui;text-align:center;padding:24px"><div>' + msg + '</div>';
        }
        window.addEventListener('resize', () => { try { pvFit(); } catch (e) {} });

        /* ---------------- KONSOL ---------------- */
        let errGroup = null;
        function logToConsole(text, type = 'normal') {
            const container = document.getElementById('consoleLogContainer');
            const el = document.createElement('div');
            const colors = {
                system: 'text-sky-400 font-semibold',
                info: 'text-yellow-400',
                success: 'text-emerald-400 font-semibold',
                error: 'text-red-400 font-semibold',
                normal: 'text-gray-300'
            };
            el.className = colors[type] || 'text-gray-300';
            const span = document.createElement('span');
            span.textContent = text;
            el.appendChild(span);
            if (type === 'error') {
                if (!/^\[Uyarı\]/.test(text)) markError(text);
                const now = Date.now();
                if (errGroup && now - errGroup.last < 800) { errGroup.texts.push(text); errGroup.last = now; }
                else {
                    const grp = { texts: [text], last: now };
                    errGroup = grp;
                    const b = document.createElement('button');
                    b.className = 'block mt-1 px-2 py-1 rounded bg-pink-600 hover:bg-pink-500 text-white text-[11px] font-sans font-medium';
                    b.textContent = "Hatayı Kopyala & AI'a Sor";
                    b.onclick = () => aiAskError(grp.texts.join('\n'));
                    el.appendChild(b);
                }
            }
            container.appendChild(el);
            while (container.children.length > 500) container.removeChild(container.firstChild);
            container.scrollTop = container.scrollHeight;
        }
        function clearConsole() {
            document.getElementById('consoleLogContainer').innerHTML = '<div class="text-gray-500">[Sistem] Konsol temizlendi.</div>';
        }

        function nudgePreview() {
            const f = document.getElementById('appPreviewFrame');
            if (!f || !f.offsetParent) return;
            f.style.display = 'none'; void f.offsetHeight; f.style.display = '';
        }
        /* ---------------- v38: telefon düzeni ---------------- */
        function isMob() { try { return window.matchMedia('(max-width: 767px)').matches; } catch (e) { return false; } }
        let mLast = 'prev';
        function mSet(m) {
            const sb = document.getElementById('sidebar'); if (sb) sb.classList.remove('sidebar-open');
            if (m === 'ai') openAiDock();
            else {
                document.body.dataset.m = m;
                if (m === 'code') document.body.dataset.pub = '0';
                if (document.body.classList.contains('aidock-open')) closeAiDock();
                if (m === 'prev') { const pv = document.getElementById('tabContent-preview'); if (pv && pv.classList.contains('hidden') && !(window.__inSwitch)) switchTab('preview'); }
                try { localStorage.setItem('codestudio_mmode', m); } catch (e) {}
            }
            setTimeout(() => { try { editor.resize(); } catch (e) {} try { nudgePreview(); } catch (e) {} }, 80);
        }
        function mAfterRun() { if (isMob() && document.body.dataset.m === 'code') mSet('prev'); }
        try { const sm = localStorage.getItem('codestudio_mmode'); document.body.dataset.m = (sm === 'code' || sm === 'prev') ? sm : 'prev'; } catch (e) { document.body.dataset.m = 'prev'; }
        function switchTab(tabId) {
            window.__inSwitch = true; try { switchTab0(tabId); } finally { window.__inSwitch = false; }
            document.body.dataset.pub = tabId === 'apkBuilder' ? '1' : '0';
        }
        function switchTab0(tabId) {
            if (tabId === 'ai') { openAiDock(); return; }
            if (tabId === 'testRunner' || tabId === 'console' || tabId === 'net') { bpShow(tabId); return; }
            if (isMob()) { const m = document.body.dataset.m; if (m === 'code' || (m === 'ai' && tabId !== 'preview')) mSet('prev'); }
            if (tabId === 'preview') {
                if (extOf(project.active) === 'html' && lastPreviewLabel !== project.active) {
                    try { runOrCompileCode({ manual: false }); } catch (e) {}
                } else {
                    try { updatePreviewFileBar(); } catch (e) {}
                }
                setTimeout(nudgePreview, 60);
            }
            if (tabId === 'board') { try { wsBoardRender(); } catch (e) { console.warn(e); } }
            try { wsGmHi(tabId); } catch (e) {}
            ['preview', 'scene', 'gm', 'board', 'apkBuilder'].forEach(t => {
                const btn = document.getElementById(`tabBtn-${t}`);
                const content = document.getElementById(`tabContent-${t}`);
                if (!content) return;
                if (!btn) { content.classList.toggle('hidden', t !== tabId); return; }
                if (t === tabId) {
                    btn.classList.add('bg-vscode-bg', 'text-white', 'border-t-2', 'border-sky-500');
                    btn.classList.remove('text-gray-400');
                    content.classList.remove('hidden');
                } else {
                    btn.classList.remove('bg-vscode-bg', 'text-white', 'border-t-2', 'border-sky-500');
                    btn.classList.add('text-gray-400');
                    content.classList.add('hidden');
                }
            });
        }

        /* ---------------- ŞABLON / PARÇACIK ---------------- */

        function insertSnippet(type) {
            const snippets = {
                useState: `const [state, setState] = React.useState(initialValue);`,
                useEffect: `React.useEffect(() => {\n  // Efekt mantığı\n  return () => {};\n}, []);`,
                testBlock: `test("Bileşen doğru render olmalı", async () => {\n  await click(document.getElementById("elem-id"));\n  expect(document.getElementById("elem-id").textContent).toBe("Beklenen Değer");\n});`,
                expectBlock: `expect(actualValue).toBe("expectedValue");`
            };
            if (snippets[type]) { editor.insert(snippets[type]); editor.focus(); }
        }
