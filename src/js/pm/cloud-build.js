        /* ================= ARDUINO BULUT DERLEME (v41) =================
           Kullanıcının kendi derleme sunucusuna (arduino-cli, Render vb.) POST /compile gönderir; HEX döner.
           Kod yalnızca kullanıcının yazdığı sunucu adresine gider. Karta yükleme yapılmaz: HEX indirilir. */
        const CK_KEY = 'codestudio_clk';
        const CK_DEFAULT_URL = 'https://codestudio-sunucu.onrender.com';
        const CK_OLD_URLS = ['https://clkcompileserver-1.onrender.com', 'http://clkcompileserver-1.onrender.com'];
        const ckUrlInit = c => (c && c.url && !CK_OLD_URLS.includes(String(c.url).replace(/\/+$/, '')) ? c.url : CK_DEFAULT_URL);
        const CK_BOARDS = [['arduino:avr:uno', 'Arduino Uno'], ['arduino:avr:nano', 'Arduino Nano (yeni bootloader)'], ['arduino:avr:nano:cpu=atmega328old', 'Arduino Nano (eski bootloader / klon)'], ['arduino:avr:mega:cpu=atmega2560', 'Arduino Mega 2560'], ['arduino:avr:leonardo', 'Arduino Leonardo'], ['arduino:avr:micro', 'Arduino Micro'], ['esp8266:esp8266:generic:eesz=1M', 'ESP-01 / ESP-01S (ESP8266, 1 MB)'], ['esp8266:esp8266:nodemcuv2', 'NodeMCU 1.0 / ESP-12E (ESP8266)'], ['esp8266:esp8266:d1_mini', 'Wemos D1 mini (ESP8266)'], ['esp32:esp32:esp32', 'ESP32 Dev Module'], ['esp32:esp32:esp32s3', 'ESP32-S3 Dev Module'], ['esp32:esp32:esp32c3', 'ESP32-C3 Dev Module']];
        const CK_LIBS = { 'Servo.h': 'Servo', 'LiquidCrystal.h': 'LiquidCrystal', 'LiquidCrystal_I2C.h': 'LiquidCrystal I2C', 'Stepper.h': 'Stepper', 'OneWire.h': 'OneWire', 'DallasTemperature.h': 'DallasTemperature', 'DHT.h': 'DHT sensor library', 'Adafruit_Sensor.h': 'Adafruit Unified Sensor', 'Adafruit_BMP280.h': 'Adafruit BMP280 Library', 'Adafruit_GFX.h': 'Adafruit GFX Library', 'Adafruit_SSD1306.h': 'Adafruit SSD1306', 'Adafruit_NeoPixel.h': 'Adafruit NeoPixel', 'IRremote.h': 'IRremote', 'PubSubClient.h': 'PubSubClient', 'ArduinoJson.h': 'ArduinoJson', 'MPU6050.h': 'MPU6050', 'Adafruit_MPU6050.h': 'Adafruit MPU6050', 'NewPing.h': 'NewPing' };
        let ckCtl = null, ckLast = null, ckBusy = false, ckTokMem = null, ckErrText = '';
        function ckCfg() { try { return JSON.parse(localStorage.getItem(CK_KEY) || '{}') || {}; } catch (e) { return {}; } }
        function ckSaveCfg() { try { localStorage.setItem(CK_KEY, JSON.stringify({ url: $('ckUrl').value.trim(), fqbn: $('ckBoard').value })); } catch (e) {} }
        function ckUrlNorm(u) {
            try {
                const x = new URL(String(u || '').trim());
                if (x.protocol === 'https:' || (x.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(x.hostname))) return x.origin;
            } catch (e) {}
            return null;
        }
        async function ckTokSave(t) { const key = await secureKey(true), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(t)); return idbPut('clkToken', { iv, ct }, 'secure'); }
        async function ckTokLoad() {
            if (ckTokMem) return ckTokMem;
            try { const rec = await idbGet('clkToken', 'secure'), key = await secureKey(false); if (!rec || !key) return ''; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, rec.ct)); } catch (e) { return ''; }
        }
        async function ckTokSet() {
            const inp = $('ckToken'), v = inp.value.trim();
            if (!v) { await idbDel('clkToken', 'secure'); ckTokMem = null; $('ckTokState').textContent = 'Token kayıtlı değil'; return toast('Token silindi'); }
            if (/\s/.test(v)) return toast('Token boşluk içeremez');
            let ok = false; try { ok = await ckTokSave(v); } catch (e) {}
            if (!ok) { ckTokMem = v; toast('Güvenli saklama yok; token yalnızca bu oturumda tutulacak'); } else ckTokMem = null;
            inp.value = ''; $('ckTokState').textContent = 'Token kayıtlı (şifreli)';
        }
        function ckSay(kind, text) {
            const s = $('ckStatus'); s.textContent = text; s.dataset.kind = kind;
            s.className = 'rounded-lg px-2.5 py-2 whitespace-pre-wrap break-words ' + (kind === 'err' ? 'bg-red-900/40 text-red-200 border border-red-500/40' : kind === 'ok' ? 'bg-emerald-900/40 text-emerald-200 border border-emerald-500/40' : 'bg-vscode-bg text-gray-300 border border-vscode-border');
        }
        // Panel kapalıyken de (ajan aracı) kayıtlı sunucu adresi ve kart seçimini hazırlar
        function ckPrepare() {
            const c = ckCfg();
            if (!$('ckUrl').value) $('ckUrl').value = ckUrlInit(c);
            const sel = $('ckBoard'); if (!sel.options.length) CK_BOARDS.forEach(b => { const o = document.createElement('option'); o.value = b[0]; o.textContent = b[1]; sel.appendChild(o); });
            if (c.fqbn && CK_BOARDS.some(b => b[0] === c.fqbn)) sel.value = c.fqbn;
        }
        function ckOpen() {
            const p = $('ckPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            const c = ckCfg();
            $('ckUrl').value = ckUrlInit(c);
            ckPrepare();
            ckTokLoad().then(t => { $('ckTokState').textContent = t ? 'Token kayıtlı (şifreli)' : 'Token kayıtlı değil (sunucu token istemiyorsa gerekmez)'; });
            const sks = arduinoSketches(), sel = $('ckSketch'), row = $('ckSketchRow');
            if (sel) { sel.textContent = ''; sks.forEach(x => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.label + (x.inos.length > 1 ? ' (+' + (x.inos.length - 1) + ' sekme)' : ''); sel.appendChild(o); }); const cur = sks.find(x => x.inos.includes(project.active)); if (cur) sel.value = cur.id; if (row) row.classList.toggle('hidden', sks.length < 2); }
            $('ckInfo').textContent = (sks.length ? (sks.length > 1 ? 'Projede ' + sks.length + ' ayrı cihaz kodu var; aşağıdan hangisini derleyeceğini seç (hepsi birlikte derlenmez).' : 'Derlenecek: ' + sks[0].inos.join(', ')) : '⚠ Projede .ino dosyası yok. Önce Arduino şablonu aç (ör. USB sensör paneli).') + (sks.length ? (function () { const t = ckLibText(ckLibScan()); return t ? '\n' + t : ''; })() : '');
            $('ckHexBtn').classList.toggle('hidden', !ckLast); $('ckFlashBtn').classList.toggle('hidden', !ckLast); $('ckFlasherBtn').classList.toggle('hidden', !ckLast || !!ckLast.bin); $('ckFixBtn').classList.add('hidden');
        }
        function ckClose() { if (ckCtl) { try { ckCtl.abort(); } catch (e) {} } const p = $('ckPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function ckCollect(sketchId) {
            const sks = arduinoSketches();
            if (!sks.length) return { err: 'Projede .ino dosyası yok.' };
            const sk = sks.find(x => x.id === sketchId) || sks.find(x => x.inos.includes(project.active)) || sks[0];
            const names = arduinoFiles().filter(n => !/\.(ino|pde)$/i.test(n) || sk.inos.includes(n)), inos = sk.inos.slice();
            const main = sk.main;
            const order = [main].concat(inos.filter(n => n !== main).sort());
            let code = '', acc = 1; const segs = [];
            order.forEach(n => {
                let t = fileText(n).replace(/\r\n?/g, '\n'); if (!t.endsWith('\n')) t += '\n';
                const c = t.split('\n').length - 1;
                segs.push({ name: n, from: acc, to: acc + c - 1 }); code += t; acc += c;
            });
            const files = {}, flat = [];
            names.filter(n => !/\.(ino|pde)$/i.test(n)).forEach(n => { const b = n.split('/').pop(); if (files[b] !== undefined) flat.push('"' + b + '" birden fazla klasörde var'); files[b] = fileText(n); if (n.includes('/')) flat.push(n + ' → ' + b); });
            const sc = ckLibScan(names);
            return { sk, sc, code, files, libs: sc.libs, segs, main, flat, bytes: code.length + Object.keys(files).reduce((a, k) => a + files[k].length, 0) };
        }
        function ckSleep(ms, sig) { return new Promise((res, rej) => { const t = setTimeout(res, ms); if (sig) sig.addEventListener('abort', () => { clearTimeout(t); rej(new Error('İptal edildi')); }, { once: true }); }); }
        async function ckFetch(url, opt, ms, sig) {
            const c = new AbortController(), t = setTimeout(() => c.abort(), ms), on = () => c.abort();
            if (sig) sig.addEventListener('abort', on, { once: true });
            try { return await fetch(url, Object.assign({}, opt, { signal: c.signal })); }
            catch (e) { if (sig && sig.aborted) throw new Error('İptal edildi'); if (e.name === 'AbortError') throw new Error('Sunucu zamanında cevap vermedi'); throw e; }
            finally { clearTimeout(t); if (sig) sig.removeEventListener('abort', on); }
        }
        // Ücretsiz Render planı 15 dk sonra uyur; uyanana kadar /health ile bekler.
        async function ckWake(url, sig) {
            const t0 = Date.now(); let last = '';
            for (;;) {
                const sec = Math.round((Date.now() - t0) / 1000);
                try {
                    const r = await ckFetch(url + '/health', {}, 12000, sig);
                    if (r.ok) { const j = await r.json().catch(() => ({})); if (j && j.status === 'ok') return { files: (j.features || []).includes('files'), libs: (j.features || []).includes('libs'), esp: (j.features || []).includes('esp'), libAllow: Array.isArray(j.libAllow) ? j.libAllow : null, cores: Array.isArray(j.cores) ? j.cores : null, auth: !!j.authRequired, version: j.version || 1 }; last = 'Sunucu beklenmeyen cevap verdi'; }
                    else last = 'Sunucu ' + r.status + ' döndürdü (uyanıyor olabilir)';
                } catch (e) { if (/İptal/.test(e.message)) throw e; last = e.message === 'Failed to fetch' ? 'Sunucuya ulaşılamıyor (uyanıyor olabilir)' : e.message; }
                if (sec > (window.__CK_WAKE_MAX || 110)) throw new Error('Sunucu ' + sec + ' sn içinde hazır olmadı: ' + last + '. Adresi kontrol et ya da Render panelinden servisin çalıştığına bak.');
                ckSay('info', '⏳ Sunucu uyanıyor… ' + sec + ' sn\n(Ücretsiz planda ilk istek ~50 sn sürebilir) ' + last);
                await ckSleep(window.__CK_WAKE_STEP || 3000, sig);
            }
        }
        function ckHexOk(h) {
            if (typeof h !== 'string' || h.length < 20 || h.length > 3e6) return false;
            const L = h.trim().split(/\r?\n/);
            return L.every(l => /^:[0-9A-Fa-f]{10,}$/.test(l)) && /^:00000001FF$/i.test(L[L.length - 1]);
        }
        function ckParseErrors(details, segs) {
            const out = [], re = /(?:^|\n)\S*sketch_\d+_\d+\.ino:(\d+):(?:(\d+):)?\s*(fatal error|error):\s*([^\n]*)/g; let m;
            while ((m = re.exec(details)) && out.length < 8) {
                const ln = +m[1], s = segs.find(x => ln >= x.from && ln <= x.to);
                out.push((s ? s.name + ' satır ' + (ln - s.from + 1) : 'satır ' + ln) + ': ' + m[4]);
            }
            const re2 = /(?:^|\n)\S*?([\w.-]+\.(?:h|hpp|cpp|c)):(\d+):(?:\d+:)?\s*(fatal error|error):\s*([^\n]*)/g;
            while ((m = re2.exec(details)) && out.length < 8) out.push(m[1] + ' satır ' + m[2] + ': ' + m[4]);
            return out;
        }
        function ckHint(details) {
            const m = /fatal error:\s*([\w.\/-]+\.h): No such file or directory/.exec(details);
            if (m) return 'Kütüphane yok: "' + m[1] + '". Sunucuda yalnızca Arduino çekirdek kütüphaneleri (SPI, Wire, EEPROM, SoftwareSerial…) kurulu. Sunucuyu gelişmiş server.js (v2) ile güncellersen sık kullanılan kütüphaneler (Servo, DHT, LiquidCrystal…) kendiliğinden kurulur.';
            if (/was not declared in this scope/.test(details)) return 'İpucu: "was not declared" genelde yanlış yazılmış değişken/fonksiyon adı ya da eksik #include demektir.';
            if (/expected .* before/.test(details)) return 'İpucu: genelde eksik ; ya da parantez var.';
            return '';
        }
        async function ckRun() {
            if (ckBusy) return;
            const url = ckUrlNorm($('ckUrl').value);
            if (!url) return ckSay('err', 'Sunucu adresi https://… ile başlamalı (yerelde http://localhost de olur).');
            ckSaveCfg();
            const c = ckCollect($('ckSketch') ? $('ckSketch').value : ''); if (c.err) return ckSay('err', c.err);
            if (CK_ESP_RE.test(c.code) && /^arduino:avr:/.test($('ckBoard').value)) {
                const g = ckGuessEsp(c.code); $('ckBoard').value = g; toast('Kod ESP kartına ait; kart otomatik seçildi: ' + $('ckBoard').selectedOptions[0].textContent);
            }
            const lint = arduinoLint({ sketch: c.sk.id });
            if (lint.errs.length) return ckSay('err', 'Derlemeden önce şunları düzelt (sunucuyu boşuna uyandırmamak için):\n• ' + lint.errs.slice(0, 8).join('\n• '));
            if (c.bytes > 900000) return ckSay('err', 'Proje çok büyük (en çok ~900 KB kod gönderilebilir).');
            ckBusy = true; ckCtl = new AbortController(); ckLast = null; $('ckOut').textContent = ''; $('ckHexBtn').classList.add('hidden'); $('ckFlashBtn').classList.add('hidden'); $('ckFlasherBtn').classList.add('hidden'); $('ckFixBtn').classList.add('hidden');
            $('ckRunBtn').disabled = true; $('ckStopBtn').classList.remove('hidden');
            try {
                ckSay('info', '⏳ Sunucuya bağlanılıyor…');
                const feat = await ckWake(url, ckCtl.signal);
                const body = { code: c.code, fqbn: $('ckBoard').value }; const notes = [];
                const isEsp = /^esp(8266|32):/.test(body.fqbn), coreId = body.fqbn.split(':').slice(0, 2).join(':');
                if (isEsp && !feat.esp) throw new Error('Bu sunucu ESP8266/ESP32 derlemiyor (sunucu sürümü v' + feat.version + ', ESP için v5 gerekir). Ayarlar → "Sunucu paketi"ni indirip GitHub\'a yükle; Render yeniden dağıtır (ilk dağıtım uzun sürer).');
                if (isEsp && feat.cores && !feat.cores.includes(coreId)) throw new Error('Sunucuda ' + coreId + ' çekirdeği kurulu değil (kurulu: ' + feat.cores.join(', ') + '). Render günlüğünde çekirdek kurulumunun başarısız olup olmadığına bak; güncel Dockerfile ile yeniden dağıt.');
                const nf = Object.keys(c.files).length;
                if (nf) { if (feat.files) body.files = c.files; else throw new Error('Projede ' + nf + ' ek dosya (.h/.cpp) var ama sunucu bunları desteklemiyor. Sunucuyu gelişmiş server.js (v2) ile güncelle ya da kodu tek .ino dosyasında topla.'); }
                if (c.sc.unknown.length) notes.push('Tanınmayan kütüphane başlığı: ' + c.sc.unknown.join(', ') + ' (derleme "No such file" derse bu kütüphane kurulamıyor).');
                if (feat.libAllow) { const no = c.libs.filter(l => !feat.libAllow.includes(l)); if (no.length) throw new Error('Sunucu şu kütüphaneleri kurmuyor: ' + no.join(', ') + '. Sunucu paketini (v5, güncel) yeniden dağıtırsan listeye eklenir; ya da AI\'ya "bunu yerleşik kütüphanelerle yaz" de.'); }
                if (c.libs.length) { if (feat.libs) body.libs = c.libs; else notes.push('Sunucu kütüphane kurmuyor; kullanılan: ' + c.libs.join(', ') + ' (derleme "No such file" derse sunucuda kurulu değildir)'); }
                const headers = { 'Content-Type': 'application/json' };
                const tok = await ckTokLoad(); if (tok) headers['Authorization'] = 'Bearer ' + tok;
                else if (feat.auth) throw new Error('Bu sunucu token istiyor. "Sunucu token istiyorsa" bölümüne token\'ı yazıp "Token kaydet"e bas.');
                ckSay('info', '⚙ Derleniyor… (' + (nf ? nf + ' ek dosya, ' : '') + (c.libs.length ? c.libs.length + ' kütüphane, ' : '') + 'kart: ' + $('ckBoard').selectedOptions[0].textContent + ')\nKütüphane kurulumu varsa ilk derleme birkaç dakika sürebilir.');
                const r = await ckFetch(url + '/compile', { method: 'POST', headers, body: JSON.stringify(body) }, 240000, ckCtl.signal);
                let j = null; try { j = await r.json(); } catch (e) {}
                if (r.status === 401) throw new Error('Token yanlış ya da eksik (401).');
                if (!j) throw new Error('Sunucudan anlaşılmayan cevap geldi (HTTP ' + r.status + ').');
                (j.notes || []).forEach(n => notes.push(String(n).slice(0, 300)));
                if (!r.ok || !j.success) {
                    const det = String(j.details || j.error || ('HTTP ' + r.status)).slice(0, 20000);
                    const errs = ckParseErrors(det, c.segs), hint = ckHint(det);
                    ckErrText = (errs.length ? errs.join('\n') : det.slice(0, 1500));
                    ckSay('err', '✗ ' + (j.error || 'Derleme başarısız') + (errs.length ? '\n\n• ' + errs.join('\n• ') : '') + (hint ? '\n\n' + hint : '') + (notes.length ? '\n\n' + notes.join('\n') : ''));
                    $('ckOut').textContent = det; $('ckFixBtn').classList.remove('hidden');
                    return;
                }
                if (j.bin) {
                    if (!/^[A-Za-z0-9+/]+=*$/.test(String(j.bin)) || String(j.bin).length < 200) throw new Error('Sunucunun gönderdiği .bin dosyası geçerli görünmüyor; indirme engellendi.');
                    ckLast = { hex: '', bin: j.bin, binName: String(j.binName || 'sketch.bin'), offset: String(j.offset || '0x0'), chip: String(j.chip || ''), board: $('ckBoard').value, t: Date.now() };
                    const kb = Math.round((j.size || j.bin.length * 0.75) / 1024);
                    ckSay('ok', '✓ Derlendi — ' + kb + ' KB (.bin)\n⬇ ".bin indir" ile al. Karta yazma adresi: ' + ckLast.offset + '.\n⚡ Kartı USB ile bağla, "Karta yükle (USB)"e bas (masaüstü Chrome/Edge). İstersen .bin dosyasını indirip Arduino IDE / esptool ile de yükleyebilirsin.' + (notes.length ? '\n\n' + notes.join('\n') : ''));
                    $('ckOut').textContent = String(j.output || '').slice(0, 4000);
                    $('ckHexBtn').textContent = '⬇ .bin indir'; $('ckHexBtn').classList.remove('hidden'); $('ckFlashBtn').classList.remove('hidden'); $('ckFlasherBtn').classList.add('hidden');
                    return;
                }
                $('ckHexBtn').textContent = '⬇ HEX indir';
                if (!ckHexOk(j.hex)) throw new Error('Sunucunun gönderdiği HEX dosyası geçerli görünmüyor; indirme engellendi.');
                ckLast = { hex: j.hex, board: $('ckBoard').value, t: Date.now() };
                const sz = /Sketch uses (\d+) bytes \((\d+)%\)/.exec(j.output || ''), ram = /Global variables use (\d+) bytes \((\d+)%\)/.exec(j.output || '');
                ckSay('ok', '✓ Derlendi' + (sz ? ' — program ' + sz[1] + ' bayt (%' + sz[2] + ')' : '') + (ram ? ', bellek ' + ram[1] + ' bayt (%' + ram[2] + ')' : '') + '\nHEX hazır: aşağıdan indir. Uno/Nano için "⚡ Karta yükle (USB)" ile doğrudan yükleyebilirsin; diğer kartlar için HEX dosyasını indirip Arduino IDE/avrdude kullan.' + (notes.length ? '\n\n' + notes.join('\n') : ''));
                $('ckOut').textContent = String(j.output || '').slice(0, 4000);
                $('ckHexBtn').classList.remove('hidden'); $('ckFlashBtn').classList.remove('hidden'); $('ckFlasherBtn').classList.remove('hidden');
            } catch (e) { ckSay('err', '✗ ' + (e.message || e)); }
            finally { ckBusy = false; ckCtl = null; $('ckRunBtn').disabled = false; $('ckStopBtn').classList.add('hidden'); }
        }
        function ckStop() { if (ckCtl) ckCtl.abort(); }
        function ckDownload() {
            if (!ckLast) return;
            const short = ckLast.board.split(':')[2] || 'avr';
            let blob; if (ckLast.bin) { const raw = atob(ckLast.bin), u = new Uint8Array(raw.length); for (let q = 0; q < raw.length; q++) u[q] = raw.charCodeAt(q); blob = new Blob([u], { type: 'application/octet-stream' }); } else blob = new Blob([ckLast.hex], { type: 'text/plain' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = (project.name || 'sketch') + '-' + short + (ckLast.bin ? '.bin' : '.hex'); document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        function ckAiFix() {
            if (!ckErrText) return;
            ckClose(); openAiDock();
            aiSend('Arduino derlemesi şu hatalarla başarısız oldu (kart: ' + $('ckBoard').value + '). Kodu düzelt; yalnızca değişen dosyaları ver.\n\n' + aiRedact(ckErrText.slice(0, 3000)).text);
        }

