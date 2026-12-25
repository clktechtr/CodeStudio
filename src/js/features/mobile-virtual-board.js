        /* ---------------- MOBİL KLAVYE: alt araç çubuğu ekranı kapatmasın ---------------- */
        (function () {
            const vv = window.visualViewport;
            let base = window.innerHeight;
            const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
            function apply() {
                const h = vv ? vv.height : window.innerHeight;
                if (!typing() && (!vv || Math.abs(vv.height - window.innerHeight) < 2)) base = Math.max(window.innerHeight, 1);
                document.body.style.height = h + 'px';
                const kb = typing() && base - h > 140;
                document.body.classList.toggle('kb-open', kb);
                try { editor.resize(); } catch (e) {}
                if (kb) { try { const a = document.activeElement; a.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
                window.scrollTo(0, 0);
            }
            if (vv) { vv.addEventListener('resize', apply); vv.addEventListener('scroll', () => window.scrollTo(0, 0)); }
            window.addEventListener('resize', apply);
            window.addEventListener('orientationchange', () => { base = 0; setTimeout(apply, 300); });
            document.addEventListener('focusin', () => setTimeout(apply, 50));
            document.addEventListener('focusout', () => setTimeout(apply, 150));
            window.__kbApply = apply;
        })();

        wzInit();
        setPlatform(platform, true);
        setSimple(simple, true);

        function aiEmbedOpen() {
            const inp = document.getElementById('aiEmbedUrl');
            let u = inp.value.trim();
            if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
            if (!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(u)) return toast('Geçerli bir https:// adresi yaz');
            try { localStorage.setItem('codestudio_aiurl', u); } catch (e) {}
            inp.value = u;
            const f = document.getElementById('aiEmbedFrame');
            f.src = u;
            f.classList.remove('hidden');
        }
        function aiEmbedClose() {
            const f = document.getElementById('aiEmbedFrame');
            f.removeAttribute('src');
            f.classList.add('hidden');
        }
        try { const u = localStorage.getItem('codestudio_aiurl'); if (u) document.getElementById('aiEmbedUrl').value = u; } catch (e) {}
        renderAiPrompts();

        /* ---------------- MOBİL KLAVYE: otomatik düzeltmeyi kapat ---------------- */
        function noAutocorrect(el) {
            if (!el) return;
            el.setAttribute('autocorrect', 'off');
            el.setAttribute('autocapitalize', 'off');
            el.setAttribute('spellcheck', 'false');
            el.setAttribute('autocomplete', 'off');
        }
        window.addEventListener('DOMContentLoaded', () => {
            document.querySelectorAll('input:not([type=checkbox]):not([type=color]):not([type=file]):not([type=number]), textarea').forEach(el => { if (!['aiIdea', 'aiAnswer', 'sdInput', 'wizIdea'].includes(el.id)) noAutocorrect(el); });
            try { noAutocorrect(editor.textInput.getElement()); } catch (e) {}
        });

        function toggleSidebar() {
            document.getElementById('sidebar').classList.toggle('sidebar-open');
        }

        /* v54: şerit + durum çubuğu */
        function railGo(k) {
            if (k !== 'settings') hdrMenu(false);
            if (k === 'files') { sbTab('files'); document.getElementById('sidebar').classList.add('sidebar-open'); }
            else if (k === 'search') { sbTab('files'); const b = document.getElementById('searchBox'); if (b) b.focus(); }
            else if (k === 'git') { switchTab('apkBuilder'); try { setBuildStep(2); } catch (e) {} }
            railSync(k);
        }
        function railSync(k) {
            document.querySelectorAll('#actRail button').forEach(b => { const on = b.id === 'rail-' + k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        }
        function gsUpdate() {
            const on = navigator.onLine !== false, g = document.getElementById('gStatus'); if (!g) return;
            g.classList.toggle('off', !on);
            const n = document.getElementById('gsNet'); if (n) n.textContent = on ? 'Çevrimiçi' : 'Çevrimdışı';
            const l = document.getElementById('langLabel'), gl = document.getElementById('gsLang'); if (l && gl) gl.textContent = (l.textContent || '').trim() || '—';
            const v = document.getElementById('gsVer'); if (v) v.textContent = APP_VERSION;
        }
        function gsSave(txt) { const e = document.getElementById('gsSave'); if (e) e.textContent = txt || ''; }
        (function () {
            const init = () => {
                gsUpdate(); window.addEventListener('online', gsUpdate); window.addEventListener('offline', gsUpdate);
                const l = document.getElementById('langLabel'); if (l) new MutationObserver(gsUpdate).observe(l, { childList: true, characterData: true, subtree: true });
                setInterval(gsUpdate, 3000);
                railSync('files');
            };
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
        })();

        /* v55: ayarlar menüsü seçicileri */
        function mnSync() {
            const set = (id, on) => { const b = document.getElementById(id); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
            set('mn-night', uiThemeGet() === 'night'); set('mn-simple', document.body.classList.contains('simple')); set('mn-zen', !!zenMode);
            const fr = document.getElementById('previewFrameContainer'), m = fr ? (fr.className.match(/viewport-(phone|tablet|desktop)/) || [])[1] : '';
            ['phone', 'tablet', 'desktop'].forEach(d => set('mn-dev-' + d, d === m));
        }
        function mnSet(k) {
            if (k === 'night') uiThemeToggle();
            else if (k === 'simple') setSimple(!document.body.classList.contains('simple'));
            else if (k === 'zen') setZen(zenMode ? '' : 'editor');
            else { try { setViewport(k); } catch (e) {} }
            mnSync();
        }

        /* ================= SANAL KART (v56) =================
           Önizlemedeki sayfaya SAHTE bir USB (Web Serial) ve Bluetooth (BLE UART) kart enjekte eder.
           Gerçek kart değildir: .ino kodunu ÇALIŞTIRMAZ; sabit bir sensör verisi üretir ve R1:1 / R1:0 komutlarını yanıtlar. */
        function mockHwRuntime() {
            if (window.__sanalKart) return;
            const enc = new TextEncoder(), dec = new TextDecoder();
            const K = window.__sanalKart = { rolesr: { 1: 0, 2: 0, 3: 0, 4: 0 }, log: [], tick: 0 };
            function veri() {
                const t = K.tick++;
                const sic = 24 + 4 * Math.sin(t / 9) + (Math.random() - .5) * .4;
                const nem = 50 + 8 * Math.sin(t / 15 + 1) + (Math.random() - .5);
                const isik = 400 + 250 * Math.sin(t / 25) + Math.round((Math.random() - .5) * 20);
                return 'sicaklik:' + sic.toFixed(1) + ',nem:' + nem.toFixed(0) + ',isik:' + Math.round(isik) + '\n';
            }
            function komut(satir) {
                satir = String(satir).trim(); if (!satir) return;
                K.log.push(satir); if (K.log.length > 50) K.log.shift();
                const m = /^R(\d)\s*[:=]\s*([01])$/i.exec(satir);
                if (m) K.rolesr[+m[1]] = +m[2];
                rozet();
            }
            let rz = null;
            function rozet() {
                if (!document.body) return;
                if (!rz) { rz = document.createElement('div'); rz.setAttribute('aria-hidden', 'true'); rz.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:2147483647;font:11px/1.2 sans-serif;background:rgba(15,23,42,.88);color:#fff;padding:3px 8px;border-radius:999px;pointer-events:none;border:1px solid #38bdf8'; document.body.appendChild(rz); }
                rz.textContent = '🔌 Sanal kart · ' + [1, 2, 3, 4].map(function (i) { return 'R' + i + (K.rolesr[i] ? '●' : '○'); }).join(' ');
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rozet); else rozet();
            // ---- Web Serial ----
            function yeniPort() {
                let zaman = null, acik = false;
                const port = {
                    getInfo: function () { return { usbVendorId: 0x2341, usbProductId: 0x0043 }; },
                    open: async function (o) {
                        if (acik) throw new DOMException('Port zaten açık', 'InvalidStateError'); acik = true;
                        let ctl;
                        port.readable = new ReadableStream({ start: function (c) { ctl = c; zaman = setInterval(function () { try { ctl.enqueue(enc.encode(veri())); } catch (e) {} }, 1000); setTimeout(function () { try { ctl.enqueue(enc.encode(veri())); } catch (e) {} }, 150); }, cancel: function () { clearInterval(zaman); } });
                        let tampon = '';
                        port.writable = new WritableStream({ write: function (chunk) { tampon += dec.decode(chunk, { stream: true }); let i; while ((i = tampon.indexOf('\n')) >= 0) { komut(tampon.slice(0, i)); tampon = tampon.slice(i + 1); } } });
                    },
                    close: async function () { clearInterval(zaman); acik = false; port.readable = null; port.writable = null; },
                    forget: async function () {}, addEventListener: function () {}, removeEventListener: function () {}
                };
                return port;
            }
            const portlar = [];
            const serial = { requestPort: async function () { const p = yeniPort(); portlar.push(p); return p; }, getPorts: async function () { return portlar.slice(); }, addEventListener: function () {}, removeEventListener: function () {} };
            try { Object.defineProperty(navigator, 'serial', { value: serial, configurable: true }); } catch (e) {}
            // ---- Bluetooth (Nordic UART) ----
            const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e', TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
            const bt = {
                requestDevice: async function () {
                    const dev = new EventTarget(); dev.name = 'Sanal Kart (BLE)'; dev.id = 'sanal-kart';
                    let zaman = null, bagli = false;
                    const tx = new EventTarget(); tx.uuid = TX;
                    tx.startNotifications = async function () { clearInterval(zaman); zaman = setInterval(function () { if (!bagli) return; tx.value = new DataView(enc.encode(veri()).buffer); tx.dispatchEvent(new Event('characteristicvaluechanged')); }, 1000); return tx; };
                    tx.stopNotifications = async function () { clearInterval(zaman); return tx; };
                    const rx = new EventTarget(); rx.uuid = RX; let tampon = '';
                    rx.writeValue = async function (b) { tampon += dec.decode(b); let i; while ((i = tampon.indexOf('\n')) >= 0) { komut(tampon.slice(0, i)); tampon = tampon.slice(i + 1); } };
                    rx.writeValueWithoutResponse = rx.writeValue;
                    const svc = { uuid: NUS, getCharacteristic: async function (u) { u = String(u).toLowerCase(); if (u === TX) return tx; if (u === RX) return rx; throw new DOMException('Özellik yok', 'NotFoundError'); } };
                    dev.gatt = { connected: false, connect: async function () { bagli = true; dev.gatt.connected = true; return dev.gatt; }, disconnect: function () { bagli = false; dev.gatt.connected = false; clearInterval(zaman); dev.dispatchEvent(new Event('gattserverdisconnected')); }, getPrimaryService: async function (u) { if (String(u).toLowerCase() === NUS) return svc; throw new DOMException('Servis yok', 'NotFoundError'); } };
                    return dev;
                },
                getAvailability: async function () { return true; }
            };
            try { Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true }); } catch (e) {}
        }
        function mockHwGet() { try { return localStorage.getItem('codestudio_mockhw') === '1'; } catch (e) { return false; } }
        function mockHwSet(on) {
            try { localStorage.setItem('codestudio_mockhw', on ? '1' : '0'); } catch (e) {}
            mockHwLbl();
            toast(on ? '🔌 Sanal kart AÇIK: önizlemede USB/Bluetooth sahte bir karta bağlanır (gerçek kart değildir). Önizlemeyi yeniden çalıştır.' : 'Sanal kart kapalı.');
            try { if (typeof runOrCompileCode === 'function') runOrCompileCode(); } catch (e) {}
        }
        function mockHwToggle() { mockHwSet(!mockHwGet()); }
        function mockHwLbl() { document.querySelectorAll('.mockHwLbl').forEach(e => { e.textContent = mockHwGet() ? 'açık' : 'kapalı'; }); const b = document.getElementById('mn-mock'); if (b) b.setAttribute('aria-pressed', mockHwGet() ? 'true' : 'false'); }
