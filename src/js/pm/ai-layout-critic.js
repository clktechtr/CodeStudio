        /* ---------------- ÖNİZLEME HATA ŞERİDİ (v42) ---------------- */
        let psCount = 0, psLast = '';
        function prevStripShow(msg) {
            const el = document.getElementById('prevStrip'); if (!el) return;
            const t = String(msg == null ? '' : msg).trim(); if (!t || /^\[Uyarı\]/.test(t)) return;
            if (!document.getElementById('errOverlay').classList.contains('hidden')) return;   // tam ekran hata zaten gösteriliyor
            psCount++; psLast = t;
            document.getElementById('prevStripText').textContent = '⚠ ' + (psCount > 1 ? psCount + ' hata · son: ' : '') + t.split('\n')[0].slice(0, 140);
            el.style.display = 'flex'; el.classList.remove('hidden');
        }
        function prevStripHide() { psCount = 0; psLast = ''; const el = document.getElementById('prevStrip'); if (el) { el.style.display = 'none'; el.classList.add('hidden'); } }
        function prevStripFix() { const m = psLast; prevStripHide(); if (m) aiAskError(m); }


        /* ---------------- AI ALANI DÜZENİ (v46): bağlantı tek satır + katlı ayarlar, seçenekler gruplu ---------------- */
        function aiLayoutBuild() {
            const q = id => document.getElementById(id);
            if (q('aiConnMore') || !q('aiProvider') || !q('aiModel')) return;
            aiBuildProviderSelect();
            const provSel = q('aiProvider'), provRow = provSel.parentNode, modelSel = q('aiModel'), modelRow = modelSel.parentNode;
            const forget = Array.from(modelRow.querySelectorAll('button')).find(b => /aiForgetKey/.test(b.getAttribute('onclick') || ''));
            const tryLbl = q('aiAutoTry').closest('label');
            provSel.className = 'flex-1 min-w-0 bg-vscode-bg border border-vscode-border rounded px-2 py-1.5 text-white';
            provSel.setAttribute('aria-label', 'AI sağlayıcısı'); modelSel.setAttribute('aria-label', 'AI modeli');
            provRow.appendChild(modelSel);
            const gear = document.createElement('button'); gear.id = 'aiGear'; gear.type = 'button'; gear.textContent = '⚙'; gear.title = 'Bağlantı ayarları'; gear.setAttribute('aria-label', 'Bağlantı ayarları'); gear.setAttribute('aria-expanded', 'false');
            gear.className = 'shrink-0 px-2 py-1.5 rounded border border-vscode-border text-gray-300 hover:text-white'; gear.onclick = aiToggleMore; provRow.appendChild(gear);
            const more = document.createElement('div'); more.id = 'aiConnMore'; more.className = 'space-y-2 rounded-lg border border-vscode-border bg-vscode-bg/40 p-2';
            provRow.parentNode.insertBefore(more, provRow.nextSibling);
            more.appendChild(q('aiHelp')); more.appendChild(q('aiKeyBox'));
            const br = document.createElement('div'); br.id = 'aiBaseRow'; br.className = 'hidden space-y-1';
            br.innerHTML = '<label for="aiBase" class="block text-gray-300">Adres (OpenAI uyumlu, genelde …/v1 ile biter)</label><div class="flex gap-2"><input id="aiBase" type="url" autocomplete="off" spellcheck="false" class="flex-1 min-w-0 bg-vscode-bg border border-vscode-border rounded px-2 py-1.5 text-white"><button type="button" class="bg-vscode-border hover:bg-gray-600 text-gray-200 px-3 rounded" onclick="aiBaseSave()">Kaydet</button></div>';
            more.appendChild(br);
            if (tryLbl) more.appendChild(tryLbl);
            const fb = document.createElement('label'); fb.className = 'flex items-start gap-2 text-gray-300'; fb.title = 'Seçili sağlayıcı hiç cevap vermezse, bağlı olan diğer ücretsiz sağlayıcılara geçilir';
            fb.innerHTML = '<input type="checkbox" id="aiFallback" class="mt-0.5" checked onchange="aiFallbackChanged()"><span>Yedek sağlayıcı: seçili sağlayıcı cevap vermezse bağlı diğer ücretsiz sağlayıcıyı dene<span class="block text-[11px] text-gray-400">Kodların o sağlayıcıya da gider. Kendi sunucu adresleri yedek olarak kullanılmaz.</span></span>';
            more.appendChild(fb);
            if (forget) { forget.className = 'text-gray-400 hover:text-red-400'; more.appendChild(forget); }
            if (modelRow.children.length === 0) modelRow.remove();
            // seçenekler: iki gruplu satır
            const ctxRow = q('aiCtxFiles') && q('aiCtxFiles').closest('div');
            if (ctxRow && !q('aiOptsModes')) {
                const lab = id => q(id) && q(id).closest('label');
                const mk = (id, title, ids) => {
                    const d = document.createElement('div'); d.id = id; d.className = 'flex flex-wrap items-center gap-x-4 gap-y-1';
                    const c = document.createElement('span'); c.className = 'text-[11px] text-gray-400 w-full sm:w-auto sm:mr-1'; c.textContent = title; d.appendChild(c);
                    ids.forEach(i => { const l = lab(i); if (l) d.appendChild(l); }); return d;
                };
                const modes = mk('aiOptsModes', 'Çalışma biçimi', ['aiAgent', 'aiAutopilot', 'aiSelfHeal', 'aiCritic', 'aiPlan', 'aiUnderstand', 'aiAutoBuild']);
                const send = mk('aiOptsSend', 'AI\'ya gönderilenler', ['aiCtxFiles', 'aiCtxErr']);
                ctxRow.textContent = ''; ctxRow.className = 'space-y-1.5 text-gray-300'; ctxRow.appendChild(modes); ctxRow.appendChild(send);
                // ajan kayıtları tek başlık altında
                const ws = q('csaWs'), mem = q('csaMem');
                if (ws && mem && !q('aiAgentLogs')) {
                    const w = document.createElement('div'); w.id = 'aiAgentLogs'; w.className = 'space-y-1.5';
                    const c = document.createElement('div'); c.className = 'text-[11px] text-gray-400'; c.textContent = 'Ajan kayıtları'; w.appendChild(c);
                    ws.parentNode.insertBefore(w, ws); w.appendChild(ws); w.appendChild(mem);
                }
            }
            aiRefreshUi();
        }



        /* ---------------- ELEŞTİRMEN (v49): yazmadan önce kural tabanlı denetim; AI kotası harcamaz ---------------- */
        function criticOn() { const c = document.getElementById('aiCritic'); return !c || c.checked; }
        function planOn() { const c = document.getElementById('aiPlan'); return !c || c.checked; }
        function csaOptChanged() { try { localStorage.setItem('codestudio_critic', criticOn() ? '1' : '0'); localStorage.setItem('codestudio_plan', planOn() ? '1' : '0'); } catch (e) {} }
        try { ['critic', 'plan'].forEach(k => { if (localStorage.getItem('codestudio_' + k) === '0') { const e = document.getElementById(k === 'critic' ? 'aiCritic' : 'aiPlan'); if (e) e.checked = false; } }); } catch (e) {}
        function csBalance(code) { // C/C++: yorum, metin ve karakterleri atlayıp parantez dengesini sınar
            const st = []; const pair = { ')': '(', ']': '[', '}': '{' }; let line = 1;
            for (let i = 0; i < code.length; i++) {
                const c = code[i], n = code[i + 1];
                if (c === '\n') { line++; continue; }
                if (c === '/' && n === '/') { while (i < code.length && code[i] !== '\n') i++; line++; continue; }
                if (c === '/' && n === '*') { i += 2; while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) { if (code[i] === '\n') line++; i++; } i++; continue; }
                if (c === '"' || c === "'") { const q = c; i++; while (i < code.length && code[i] !== q && code[i] !== '\n') { if (code[i] === '\\') i++; i++; } continue; }
                if ('([{'.includes(c)) st.push([c, line]);
                else if (')]}'.includes(c)) { const t = st.pop(); if (!t || t[0] !== pair[c]) return 'Parantez uyumsuz: "' + c + '" (satır ' + line + ')' + (t ? ', "' + t[0] + '" (satır ' + t[1] + ') ile eşleşmiyor' : ' için açılış yok'); }
            }
            return st.length ? 'Kapatılmamış "' + st[st.length - 1][0] + '" (satır ' + st[st.length - 1][1] + ')' : '';
        }
        function csJsSyntax(src) {
            if (/^\s*(import|export)\b/m.test(src)) return '';   // modül söz dizimi burada sınanamaz
            try { const AF = Object.getPrototypeOf(async function () {}).constructor; new AF(src); return ''; } catch (e) { return e && e.name === 'SyntaxError' ? e.message : ''; }
        }
        function csCritic(p, content, old) {
            const block = [], warn = []; let hard = false; const ext = (p.split('.').pop() || '').toLowerCase();
            for (const r of SECRET_RES) { if (new RegExp(r.source).test(content)) { block.push('İçerikte API anahtarı/token gibi bir metin var; proje dosyasına yazılmaz (GitHub\'a gidebilir). Anahtarı koda gömme.'); hard = true; break; } }
            if (/^\s*(\/\/|#|\/\*|<\!--)\s*\.{3}|^\s*\.{3}\s*$|\b(rest of (the )?(code|file)|remaining code|geri kalan(ı)? (aynı|değişmedi)|önceki kod aynı)\b/im.test(content)) block.push('Yarım bırakılmış kod var ("..." ya da "geri kalanı aynı" gibi). Dosyanın TAM içeriğini ver, ya da küçük değişiklik için patchFile kullan.');
            if (old !== null && old.length > 1500 && content.length < old.length * 0.4) block.push('Dosya birden ' + Math.round(100 - content.length * 100 / old.length) + '% küçülüyor (' + old.length + ' → ' + content.length + ' karakter). Yarım çıktı olabilir; kasıtlıysa aynı içeriği tekrar yaz, değilse patchFile kullan.');
            if (ext === 'json') { try { JSON.parse(content); } catch (e) { block.push('Geçersiz JSON: ' + e.message); } }
            else if (ext === 'js' || ext === 'mjs' || ext === 'cjs') { const m = csJsSyntax(content); if (m) block.push('JavaScript söz dizimi hatası: ' + m); }
            else if (ext === 'html' || ext === 'htm') {
                const re = /<s(?:cript)\b([^>]*)>([\s\S]*?)<\/s(?:cript)>/gi; let m, k = 0;
                while ((m = re.exec(content))) { k++; const a = m[1] || ''; if (/\bsrc\s*=/i.test(a)) continue; const ty = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(a) || [])[1]; if (ty && !/^(text|application)\/javascript$|^module$/i.test(ty)) continue; const e = csJsSyntax(m[2]); if (e) { block.push('HTML içindeki ' + k + '. <scr' + 'ipt> söz dizimi hatası: ' + e); break; } }
                if ((content.match(/<s(?:cript)\b/gi) || []).length !== (content.match(/<\/s(?:cript)>/gi) || []).length) block.push('<scr' + 'ipt> etiketleri eşleşmiyor (açılış ve kapanış sayısı farklı).');
            }
            else if (/^(ino|cpp|c|h|hpp|pde)$/.test(ext)) {
                const b = csBalance(content); if (b) block.push('Arduino/C++ ' + b);
                if (ext === 'ino' && !/\bvoid\s+setup\s*\(/.test(content) && !/\bvoid\s+setup\s*\(/.test(Object.keys(project.files).filter(n => /\.ino$/.test(n) && n !== p).map(n => fileText(n)).join('\n'))) warn.push('.ino dosyasında void setup() yok');
                if (ext === 'ino' && /\bvoid\s+setup\s*\(/.test(content) && !/\bvoid\s+loop\s*\(/.test(content) && !Object.keys(project.files).some(n => n !== p && /\.ino$/.test(n) && /\bvoid\s+loop\s*\(/.test(fileText(n)))) warn.push('void loop() yok');
            }
            return { block, warn, hard };
        }
        function csHash(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return h; }
        function csPlanWanted(goal) { const g = String(goal || '').trim(); return g.length >= 60 || g.split(/\s+/).length >= 8; }


        /* ---------------- KÜTÜPHANE BELGESİ (v50): ajan API'yi uydurmasın, GitHub'dan okusun ---------------- */
        const LIB_DOCS = [
            { r: 'adafruit/Adafruit_NeoPixel', b: 'master', t: 'NeoPixel / WS2812 LED şerit', a: ['neopixel', 'adafruit_neopixel', 'ws2812', 'ws2812b', 'led şerit', 'led strip', 'rgb şerit'] },
            { r: 'FastLED/FastLED', b: 'master', t: 'FastLED (LED şerit animasyonları)', a: ['fastled'] },
            { r: 'adafruit/DHT-sensor-library', b: 'master', t: 'DHT11/DHT22 sıcaklık-nem', a: ['dht', 'dht11', 'dht22', 'nem sensörü'] },
            { r: 'PaulStoffregen/OneWire', b: 'master', t: 'OneWire (DS18B20 yolu)', a: ['onewire', 'one wire'] },
            { r: 'milesburton/Arduino-Temperature-Control-Library', b: 'master', t: 'DallasTemperature (DS18B20)', a: ['dallastemperature', 'dallas', 'ds18b20'] },
            { r: 'adafruit/Adafruit_BMP280_Library', b: 'master', t: 'BMP280 basınç/sıcaklık', a: ['bmp280', 'adafruit_bmp280'] },
            { r: 'adafruit/Adafruit_BME280_Library', b: 'master', t: 'BME280 basınç/nem/sıcaklık', a: ['bme280', 'adafruit_bme280'] },
            { r: 'adafruit/Adafruit_SSD1306', b: 'master', t: 'SSD1306 OLED ekran', a: ['ssd1306', 'adafruit_ssd1306', 'oled'] },
            { r: 'adafruit/Adafruit-GFX-Library', b: 'master', t: 'Adafruit GFX (çizim)', a: ['adafruit_gfx', 'gfx'] },
            { r: 'olikraus/u8g2', b: 'master', t: 'U8g2 (çok ekranlı grafik)', a: ['u8g2'] },
            { r: 'marcoschwartz/LiquidCrystal_I2C', b: 'master', t: 'I2C LCD (16x2)', a: ['liquidcrystal_i2c', 'i2c lcd', 'lcd i2c'] },
            { r: 'arduino-libraries/LiquidCrystal', b: 'master', t: 'LiquidCrystal (paralel LCD)', a: ['liquidcrystal', 'lcd'] },
            { r: 'arduino-libraries/Servo', b: 'master', t: 'Servo', a: ['servo'] },
            { r: 'madhephaestus/ESP32Servo', b: 'master', t: 'ESP32Servo', a: ['esp32servo'] },
            { r: 'arduino-libraries/Stepper', b: 'master', t: 'Stepper (step motor)', a: ['stepper'] },
            { r: 'waspinator/AccelStepper', b: 'master', t: 'AccelStepper (ivmeli step motor)', a: ['accelstepper'] },
            { r: 'knolleary/pubsubclient', b: 'master', t: 'PubSubClient (MQTT)', a: ['pubsubclient', 'mqtt'] },
            { r: 'bblanchon/ArduinoJson', b: '7.x', t: 'ArduinoJson', a: ['arduinojson', 'json'] },
            { r: 'Arduino-IRremote/Arduino-IRremote', b: 'master', t: 'IRremote (kızılötesi kumanda)', a: ['irremote', 'kızılötesi', 'ir kumanda'] },
            { r: 'adafruit/Adafruit_MPU6050', b: 'master', t: 'MPU6050 ivme/jiroskop', a: ['mpu6050', 'adafruit_mpu6050'] },
            { r: 'adafruit/Adafruit_Sensor', b: 'master', t: 'Adafruit Unified Sensor', a: ['adafruit_sensor'] },
            { r: 'miguelbalboa/rfid', b: 'master', t: 'MFRC522 RFID okuyucu', a: ['mfrc522', 'rfid'] },
            { r: 'Chris--A/Keypad', b: 'master', t: 'Keypad (tuş takımı)', a: ['keypad', 'tuş takımı'] },
            { r: 'bogde/HX711', b: 'master', t: 'HX711 yük hücresi', a: ['hx711', 'load cell', 'yük hücresi'] },
            { r: 'mikalhart/TinyGPSPlus', b: 'master', t: 'TinyGPS++ (GPS)', a: ['tinygps', 'tinygpsplus', 'gps'] },
            { r: 'adafruit/RTClib', b: 'master', t: 'RTClib (DS3231/DS1307 saat)', a: ['rtclib', 'rtc', 'ds3231', 'ds1307'] },
            { r: 'tzapu/WiFiManager', b: 'master', t: 'WiFiManager (Wi-Fi kurulum portalı)', a: ['wifimanager'] },
            { r: 'mathertel/OneButton', b: 'master', t: 'OneButton (tek/çift tık, uzun basma)', a: ['onebutton', 'buton kütüphanesi'] },
            { r: 'arduino-libraries/SD', b: 'master', t: 'SD kart', a: ['sd', 'sd kart'] }
        ];
        const LIB_CACHE = new Map();
        function libResolve(q) {
            const x = String(q || '').trim().toLowerCase().replace(/\.h$/, ''); if (!x) return null;
            return LIB_DOCS.find(l => l.a.includes(x)) || LIB_DOCS.find(l => l.a.some(a => a.length > 3 && (x.includes(a) || a.includes(x)))) || null;
        }
        function libClean(md) {
            return String(md).replace(/<\!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[\]\([^)]*\)/g, '').replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        }
        function libKeywords(t) { // keywords.txt: sınıflar (KEYWORD1) ve fonksiyonlar (KEYWORD2) — gerçek API adları
            const cls = [], fn = [];
            String(t).split('\n').forEach(l => { if (/^\s*#/.test(l)) return; const p = l.split('\t').map(x => x.trim()).filter(Boolean); if (p.length < 2) return; if (p[1] === 'KEYWORD1') cls.push(p[0]); else if (p[1] === 'KEYWORD2') fn.push(p[0]); });
            return (cls.length ? 'Sınıflar: ' + cls.slice(0, 25).join(', ') + '\n' : '') + (fn.length ? 'Fonksiyonlar: ' + fn.slice(0, 70).join(', ') : '');
        }
        async function libFetch(repo, br, file) {
            const key = repo + '@' + br + '/' + file; if (LIB_CACHE.has(key)) return LIB_CACHE.get(key);
            const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000);
            try {
                for (const b of [br, br === 'master' ? 'main' : 'master']) {
                    const r = await fetch('https://raw.githubusercontent.com/' + repo + '/' + b + '/' + file, { signal: ctl.signal });
                    if (r.ok) { const t = (await r.text()).slice(0, 60000); LIB_CACHE.set(key, t); return t; }
                    if (r.status !== 404) throw new Error('GitHub ' + r.status);
                }
                return null;
            } finally { clearTimeout(to); }
        }
