        /* ================= PİN REHBERİ ve KOD DENETİMİ (v47) =================
           Kart pin verisi, üreticilerin belgelerindeki bilinen özelliklere dayanır (Uno/Nano/Mega, ESP32 DevKit, ESP8266 NodeMCU, Raspberry Pi Pico).
           Kod denetimi basit metin taramasıdır: yalnızca sayı ya da sabit (#define / const int) olarak yazılmış pinler çözülür. */
        const PIN_TAGS = { dig: 'Dijital', pwm: 'PWM', adc: 'Analog giriş', dac: 'DAC', touch: 'Dokunmatik', int: 'Kesme', sda: 'I2C SDA', scl: 'I2C SCL', sck: 'SPI SCK', miso: 'SPI MISO', mosi: 'SPI MOSI', ss: 'SPI SS', tx: 'UART TX', rx: 'UART RX', inonly: 'Yalnız giriş', flash: 'Flash (kullanma)', strap: 'Açılış pini', led: 'Dahili LED' };
        const PIN_FILTERS = [['', 'Hepsi'], ['pwm', 'PWM'], ['adc', 'Analog'], ['int', 'Kesme'], ['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART'], ['touch', 'Dokunmatik'], ['dac', 'DAC']];
        function pinMk(n, l, c, w, t) { return { n, l, c: c.split(' ').filter(Boolean), w: w || '', t: t || '' }; }
        function pinAvr(kind) {
            const P = [], pwm = kind === 'mega' ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46] : [3, 5, 6, 9, 10, 11];
            const intr = kind === 'mega' ? [2, 3, 18, 19, 20, 21] : [2, 3];
            const nd = kind === 'mega' ? 54 : 14;
            for (let i = 0; i < nd; i++) {
                let c = 'dig', w = '', l = 'D' + i;
                if (pwm.includes(i)) c += ' pwm';
                if (intr.includes(i)) c += ' int';
                if (i === 0) { c += ' rx'; w = 'USB seri bağlantıyla ortak (Serial). Program yüklerken bu pine bir şey bağlı olmasın; Serial kullanıyorsan boş bırak.'; }
                if (i === 1) { c += ' tx'; w = 'USB seri bağlantıyla ortak (Serial). Program yüklerken bu pine bir şey bağlı olmasın; Serial kullanıyorsan boş bırak.'; }
                if (kind !== 'mega') { if (i === 10) c += ' ss'; if (i === 11) c += ' mosi'; if (i === 12) c += ' miso'; if (i === 13) c += ' sck led'; }
                else { if (i === 50) c += ' miso'; if (i === 51) c += ' mosi'; if (i === 52) c += ' sck'; if (i === 53) c += ' ss'; if (i === 13) c += ' led'; if (i === 14) c += ' tx'; if (i === 15) c += ' rx'; if (i === 16) c += ' tx'; if (i === 17) c += ' rx'; if (i === 18) c += ' tx'; if (i === 19) c += ' rx'; if (i === 20) c += ' sda'; if (i === 21) c += ' scl'; }
                P.push(pinMk(i, l, c, w));
            }
            const na = kind === 'mega' ? 16 : kind === 'nano' ? 8 : 6;
            for (let a = 0; a < na; a++) {
                const n = nd + a; let c = 'adc', w = '';
                if (a < 6 || kind === 'mega') c = 'dig adc';
                else w = 'Yalnızca analog okur; dijital giriş/çıkış olarak kullanılamaz.';
                if (kind !== 'mega' && a === 4) c += ' sda'; if (kind !== 'mega' && a === 5) c += ' scl';
                P.push(pinMk(n, 'A' + a, c, w));
            }
            return P;
        }
        function pinEsp32() {
            const ok = [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39].concat([]);
            const all = [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 37, 38, 39];
            const adc1 = [32, 33, 34, 35, 36, 37, 38, 39], adc2 = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27], touch = [0, 2, 4, 12, 13, 14, 15, 27, 32, 33], strap = [0, 2, 5, 12, 15], inonly = [34, 35, 36, 37, 38, 39];
            const P = all.map(n => {
                let c = inonly.includes(n) ? 'dig inonly' : 'dig pwm int', w = '';
                if (inonly.includes(n)) c = 'dig inonly int';
                if (adc1.includes(n) || adc2.includes(n)) c += ' adc';
                if (touch.includes(n)) c += ' touch';
                if (n === 25 || n === 26) c += ' dac';
                if (n === 1) { c += ' tx'; w = 'USB seri bağlantıyla ortak (Serial). Serial kullanıyorsan boş bırak.'; }
                if (n === 3) { c += ' rx'; w = 'USB seri bağlantıyla ortak (Serial). Serial kullanıyorsan boş bırak.'; }
                if (n === 21) c += ' sda'; if (n === 22) c += ' scl'; if (n === 18) c += ' sck'; if (n === 19) c += ' miso'; if (n === 23) c += ' mosi'; if (n === 5) c += ' ss';
                if (n === 2) c += ' led';
                if (strap.includes(n)) { c += ' strap'; w = (w ? w + ' ' : '') + 'Açılışta durumu önemli (strapping pini): açılırken yanlış seviyeye çekilirse kart başlamayabilir.'; }
                if (inonly.includes(n)) w = 'Yalnızca giriş: çıkış (LED, röle) olamaz ve dahili pull-up/pull-down yoktur.';
                if (adc2.includes(n)) w = (w ? w + ' ' : '') + 'Bu pinin analog okuması (ADC2) WiFi açıkken çalışmaz.';
                return pinMk(n, 'GPIO' + n, c, w);
            });
            for (let n = 6; n <= 11; n++) P.push(pinMk(n, 'GPIO' + n, 'flash', 'Kartın flash belleğine bağlı. Hiçbir şey bağlama, kodda kullanma.'));
            return P.sort((a, b) => a.n - b.n);
        }
        function pinEsp8266() {
            const M = [[16, 'D0'], [5, 'D1'], [4, 'D2'], [0, 'D3'], [2, 'D4'], [14, 'D5'], [12, 'D6'], [13, 'D7'], [15, 'D8'], [3, 'RX'], [1, 'TX']];
            const P = M.map(([n, d]) => {
                let c = 'dig pwm int', w = '';
                if (n === 16) { c = 'dig'; w = 'PWM, kesme ve I2C desteklemez; uyku modundan uyandırma pinidir.'; }
                if (n === 5) c += ' scl'; if (n === 4) c += ' sda'; if (n === 14) c += ' sck'; if (n === 12) c += ' miso'; if (n === 13) c += ' mosi'; if (n === 15) c += ' ss';
                if (n === 0 || n === 2 || n === 15) { c += ' strap'; w = (n === 15 ? 'Açılışta DÜŞÜK (GND\'ye bağlı) olmalı.' : 'Açılışta YÜKSEK olmalı; buton/sensör bu seviyeyi bozarsa kart başlamaz.'); }
                if (n === 2) { c += ' led'; w += ' Dahili LED bu pindedir ve ters çalışır (LOW = yanar).'; }
                if (n === 1) { c += ' tx'; w = 'USB seri bağlantıyla ortak (Serial).'; }
                if (n === 3) { c += ' rx'; w = 'USB seri bağlantıyla ortak (Serial).'; }
                return pinMk(n, d + ' · GPIO' + n, c, w.trim());
            });
            P.push(pinMk(17, 'A0', 'adc', 'Tek analog giriş. Çoğu kartta 0–3,3 V okur (bazı çıplak çiplerde yalnızca 0–1 V!).'));
            for (let n = 6; n <= 11; n++) if (n !== 9 && n !== 10) P.push(pinMk(n, 'GPIO' + n, 'flash', 'Kartın flash belleğine bağlı. Kullanma.'));
            return P.sort((a, b) => a.n - b.n);
        }
        function pinPico() {
            const P = [];
            for (let n = 0; n <= 22; n++) { let c = 'dig pwm int', w = ''; if (n === 0) c += ' tx'; if (n === 1) c += ' rx'; if (n === 4) c += ' sda'; if (n === 5) c += ' scl'; if (n === 16) c += ' miso'; if (n === 17) c += ' ss'; if (n === 18) c += ' sck'; if (n === 19) c += ' mosi'; P.push(pinMk(n, 'GP' + n, c, w)); }
            P.push(pinMk(25, 'GP25', 'dig pwm int led', 'Dahili LED bu pindedir.'));
            [26, 27, 28].forEach((n, i) => P.push(pinMk(n, 'GP' + n + ' · A' + i, 'dig pwm int adc', '')));
            return P;
        }
        const PIN_BOARDS = {
            uno: { name: 'Arduino Uno', volt: '5 V', adc: '10 bit (0–1023)', led: 13, aBase: 14, aN: 6, pins: pinAvr('uno'), uart: [0, 1], i2c: [18, 19], spi: [11, 12, 13], tips: ['Pin başına en çok 40 mA (20 mA önerilir); tüm pinler toplam ~200 mA.', 'Servo kütüphanesi 9 ve 10 numaralı pinlerde PWM\'i bozar; tone() 3 ve 11\'deki PWM\'i bozar.', 'A4/A5 pinleri I2C ile ortaktır.'] },
            nano: { name: 'Arduino Nano', volt: '5 V', adc: '10 bit (0–1023)', led: 13, aBase: 14, aN: 8, pins: pinAvr('nano'), uart: [0, 1], i2c: [18, 19], spi: [11, 12, 13], tips: ['A6 ve A7 yalnızca analog okur.', 'Pin başına en çok 40 mA (20 mA önerilir).', 'Servo kütüphanesi 9 ve 10\'da PWM\'i bozar; tone() 3 ve 11\'de PWM\'i bozar.'] },
            mega: { name: 'Arduino Mega 2560', volt: '5 V', adc: '10 bit (0–1023)', led: 13, aBase: 54, aN: 16, pins: pinAvr('mega'), uart: [0, 1], i2c: [20, 21], spi: [50, 51, 52], tips: ['Dört donanım seri portu vardır: Serial (0/1), Serial1 (19/18), Serial2 (17/16), Serial3 (15/14).', 'I2C pinleri 20 (SDA) ve 21 (SCL).', 'Pin başına en çok 40 mA (20 mA önerilir).'] },
            esp32: { name: 'ESP32 DevKit', volt: '3,3 V', adc: '12 bit (0–4095)', led: 2, pins: pinEsp32(), uart: [1, 3], i2c: [21, 22], spi: [18, 19, 23], tips: ['Pinler 3,3 V\'tur; 5 V sinyali doğrudan bağlama.', 'GPIO 34–39 yalnızca giriştir. GPIO 6–11 flash\'a bağlıdır, kullanma.', 'WiFi açıkken ADC2 pinleri (0,2,4,12–15,25–27) analog okuyamaz; analog için ADC1 pinlerini (32–39) seç.', 'Pin başına ~12 mA\'i aşma; röle/motor için transistör kullan.'] },
            esp8266: { name: 'ESP8266 NodeMCU / D1 mini', volt: '3,3 V', adc: '10 bit, tek pin (A0)', led: 2, pins: pinEsp8266(), uart: [1, 3], i2c: [4, 5], spi: [12, 13, 14], tips: ['Pinler 3,3 V\'tur; 5 V sinyali doğrudan bağlama.', 'D3 (GPIO0), D4 (GPIO2) ve D8 (GPIO15) açılış pinleridir; bu pinlere bağlı parça kartın açılmasını engelleyebilir.', 'Yalnızca bir analog giriş (A0) vardır.'] },
            pico: { name: 'Raspberry Pi Pico (RP2040)', volt: '3,3 V', adc: '12 bit (0–4095), 3 pin', led: 25, aBase: 26, aN: 3, pins: pinPico(), uart: [], i2c: [4, 5], spi: [16, 18, 19], tips: ['Pinler 3,3 V\'tur; 5 V sinyali doğrudan bağlama.', 'Analog giriş yalnızca GP26, GP27, GP28 pinlerindedir.', 'Her pin PWM yapabilir.'] }
        };
        function pinBoardFromFqbn(f) {
            f = String(f || '');
            if (/esp32/i.test(f)) return 'esp32'; if (/esp8266/i.test(f)) return 'esp8266'; if (/rp2040|pico/i.test(f)) return 'pico';
            if (/mega/i.test(f)) return 'mega'; if (/nano/i.test(f)) return 'nano'; if (/uno|leonardo|micro/i.test(f)) return 'uno';
            return '';
        }
        function pinGuessBoard() {
            const src = arduinoFiles().map(n => fileText(n)).join('\n');
            if (/#include\s*<(ESP8266WiFi|ESP8266HTTPClient|ESP8266WebServer)/.test(src)) return 'esp8266';
            if (/#include\s*<(WiFi|WebServer|BluetoothSerial|BLEDevice|esp_)/.test(src) || /\bledcSetup\b|\btouchRead\b|\bdacWrite\b|ESP\.getFreeHeap/.test(src)) return 'esp32';
            if (/#include\s*<(hardware\/|pico\/)/.test(src)) return 'pico';
            let saved = ''; try { saved = pinBoardFromFqbn((JSON.parse(localStorage.getItem(CK_KEY) || '{}') || {}).fqbn); } catch (e) {}
            return saved || 'uno';
        }
        // ---- kod taraması ----
        function pinStrip(src) {   // yorumları sil, satır numaraları bozulmasın
            return src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '').replace(/"(?:\\.|[^"\\\n])*"/g, m => '"' + ' '.repeat(Math.max(0, m.length - 2)) + '"');
        }
        function pinAnalyze(src, boardId) {
            const B = PIN_BOARDS[boardId]; const res = { board: boardId, uses: {}, items: [], unresolved: [] };
            const code = pinStrip(src), lineAt = i => code.slice(0, i).split('\n').length;
            const byN = {}; B.pins.forEach(p => { byN[p.n] = p; });
            // sabitler
            const sym = {};
            const raw = {}; let m;
            const reDef = /^[ \t]*#define[ \t]+([A-Za-z_]\w*)[ \t]+(\(?[A-Za-z_0-9]+\)?)[ \t]*$/gm;
            while ((m = reDef.exec(code))) raw[m[1]] = m[2].replace(/[()]/g, '');
            const reVar = /(?<!\(\s*)\b(?:const\s+|static\s+|constexpr\s+)*(?:unsigned\s+)?(?:int|byte|uint8_t|uint16_t|short|long|char|gpio_num_t)\s+([A-Za-z_]\w*)\s*=\s*([A-Za-z_0-9]+)\s*;/g;
            while ((m = reVar.exec(code))) if (!(m[1] in raw)) raw[m[1]] = m[2];
            const builtin = name => {
                if (name === 'LED_BUILTIN') return B.led;
                let a = /^A(\d+)$/.exec(name); if (a && B.aBase != null && +a[1] < B.aN) return B.aBase + +a[1];
                if (boardId === 'esp8266') { if (name === 'A0') return 17; const d = /^D(\d)$/.exec(name); if (d) { const f = B.pins.find(p => p.l.startsWith('D' + d[1] + ' ')); if (f) return f.n; } }
                return null;
            };
            const resolve = (tok, depth) => {
                tok = String(tok || '').trim(); depth = depth || 0; if (depth > 6) return null;
                if (/^\d+$/.test(tok)) return parseInt(tok, 10);
                if (/^0x[0-9a-f]+$/i.test(tok)) return parseInt(tok, 16);
                const b = builtin(tok); if (b != null) return b;
                if (tok in raw) return resolve(raw[tok], depth + 1);
                return null;
            };
            const names = {};   // pin -> kullanılan adlar
            const add = (n, kind, line, label, via) => {
                if (!res.uses[n]) res.uses[n] = { kinds: [], lines: [] };
                if (!res.uses[n].kinds.includes(kind)) res.uses[n].kinds.push(kind);
                if (!res.uses[n].lines.includes(line)) res.uses[n].lines.push(line);
                if (via && /^[A-Za-z_]/.test(via) && !builtin(via) && raw[via] && /^(0x[0-9a-f]+|\d+)$/i.test(raw[via])) { names[n] = names[n] || {}; names[n][via] = true; }
            };
            const issue = (sev, id, pin, line, msg) => res.items.push({ sev, id, pin, line, msg });
            // özellikler
            const hasWire = /#include\s*<Wire\.h>|\bWire\.begin\b|LiquidCrystal_I2C|Adafruit_SSD1306|Adafruit_BMP|MPU6050|RTClib|SSD1306|Adafruit_ADS1X15|Adafruit_BME/.test(src);
            const hasSPI = /#include\s*<SPI\.h>|\bSPI\.begin\b|MFRC522|\bSD\.begin\b|Adafruit_ST77|TFT_eSPI|LoRa\.h/.test(src);
            const hasSerial = /\bSerial\.begin\s*\(/.test(src);
            const hasWifi = /#include\s*<(WiFi|ESP8266WiFi|WiFiClient|WebServer|HTTPClient|esp_now|ESPAsyncWebServer)/.test(src) || /\bWiFi\.begin\b/.test(src);
            const hasServo = /#include\s*<Servo\.h>|\bServo\s+\w+/.test(src);
            const hasTone = /\btone\s*\(/.test(src);
            // pin çağrıları
            const unres = {};
            const note = (tok, line) => {
                if (unres[tok]) return;
                const an = /^A(\d+)$/.exec(tok);
                if (an && B.aBase != null) { unres[tok] = line; issue('err', 'nopin', B.aBase + +an[1], line, 'Bu kartta ' + tok + ' pini yok (en çok A' + (B.aN - 1) + ').'); return; }
                unres[tok] = line; res.unresolved.push({ name: tok, line });
            };
            const re = /\b(pinMode|digitalWrite|digitalRead|analogWrite|analogRead|tone|noTone|pulseIn|pulseInLong|dacWrite|touchRead|ledcAttachPin|ledcAttach|shiftOut|shiftIn)\s*\(\s*([A-Za-z_]\w*|\d+)\s*(?:,\s*([^;]*))?\)/g;
            while ((m = re.exec(code))) {
                const fn = m[1], tok = m[2], arg2 = (m[3] || '').trim(), line = lineAt(m.index);
                let n = resolve(tok);
                if (n == null) { if (/^[A-Za-z_]/.test(tok)) note(tok, line); continue; }
                let kind = ({ pinMode: /OUTPUT/.test(arg2) ? 'çıkış' : /PULLUP/.test(arg2) ? 'giriş (pull-up)' : /PULLDOWN/.test(arg2) ? 'giriş (pull-down)' : 'giriş', digitalWrite: 'çıkış', digitalRead: 'giriş', analogWrite: 'PWM', analogRead: 'analog giriş', tone: 'tone', noTone: 'tone', pulseIn: 'pulseIn', pulseInLong: 'pulseIn', dacWrite: 'DAC', touchRead: 'dokunmatik', ledcAttachPin: 'PWM', ledcAttach: 'PWM', shiftOut: 'çıkış', shiftIn: 'giriş' })[fn];
                if (fn === 'analogRead' && (boardId === 'uno' || boardId === 'nano' || boardId === 'mega') && /^\d+$/.test(tok) && n < B.aN) n = B.aBase + n;
                if (fn === 'analogRead' && boardId === 'esp8266' && n === 0) n = 17;
                if (fn === 'analogRead' && boardId === 'pico' && n >= 0 && n <= 2) n = 26 + n;
                const p = byN[n];
                add(n, kind, line, '', tok);
                if (!p) { issue('err', 'nopin', n, line, 'Bu kartta ' + n + ' numaralı pin yok (' + fn + ').'); continue; }
                const has = c => p.c.includes(c);
                if (has('flash')) issue('err', 'flash', n, line, p.l + ' kartın flash belleğine bağlı; kullanılamaz.');
                if (fn === 'analogWrite' || fn === 'ledcAttachPin' || fn === 'ledcAttach') {
                    if (boardId === 'uno' || boardId === 'nano' || boardId === 'mega') { if (!has('pwm')) issue('warn', 'nopwm', n, line, p.l + ' PWM pini değil; analogWrite yalnızca tam açık/kapalı yapar. PWM pinleri: ' + B.pins.filter(x => x.c.includes('pwm')).map(x => x.n).join(', ') + '.'); }
                    else if (boardId === 'esp8266' && n === 16) issue('err', 'nopwm', n, line, 'GPIO16 (D0) PWM desteklemez.');
                }
                if (fn === 'analogRead' && !has('adc')) issue('err', 'noadc', n, line, p.l + ' analog giriş değil; analogRead çalışmaz.' + (boardId === 'esp32' ? ' Analog pinler: 32–39 (ADC1) ve 0,2,4,12–15,25–27 (ADC2).' : boardId === 'esp8266' ? ' Tek analog pin A0\'dır.' : boardId === 'pico' ? ' Analog pinler: GP26, GP27, GP28.' : ''));
                if (fn === 'dacWrite' && !has('dac')) issue('err', 'nodac', n, line, p.l + ' DAC pini değil (yalnızca GPIO25 ve GPIO26).');
                if (fn === 'touchRead' && !has('touch')) issue('err', 'notouch', n, line, p.l + ' dokunmatik pin değil.');
                if (!has('dig') && !has('flash') && /^(pinMode|digitalWrite|digitalRead)$/.test(fn)) issue('err', 'nodig', n, line, p.l + ' yalnızca analog giriştir; ' + fn + ' ile dijital kullanılamaz.');
                if (has('inonly') && /çıkış|PWM|tone/.test(kind)) issue('err', 'inonly', n, line, p.l + ' yalnızca giriş pini; çıkış (' + fn + ') çalışmaz.');
                if (has('inonly') && /pull-up|pull-down/.test(kind) && boardId === 'esp32') issue('warn', 'nopull', n, line, p.l + ' dahili pull-up/pull-down desteklemez; dışarıdan direnç bağla.');
                if (has('strap') && fn === 'pinMode') issue('warn', 'strap', n, line, p.l + ' açılış (strapping) pinidir: açılırken yanlış seviyede kalırsa kart başlamayabilir.' + (p.w ? ' ' + p.w : ''));
                if (has('adc') && boardId === 'esp32' && fn === 'analogRead' && hasWifi && [0, 2, 4, 12, 13, 14, 15, 25, 26, 27].includes(n)) issue('err', 'adc2', n, line, p.l + ' ADC2 pinidir; WiFi kullanırken analogRead çalışmaz. 32–39 arası bir pin seç.');
            }
            // servo
            const sv = {}; const reSv = /\bServo\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*[;=\[]/g;
            while ((m = reSv.exec(code))) m[1].split(',').forEach(x => { sv[x.trim()] = 1; });
            const reAt = /\b([A-Za-z_]\w*)\s*\.\s*attach\s*\(\s*([A-Za-z_]\w*|\d+)/g;
            while ((m = reAt.exec(code))) {
                if (!sv[m[1]]) continue;
                const line = lineAt(m.index), n = resolve(m[2]);
                if (n == null) { if (/^[A-Za-z_]/.test(m[2])) note(m[2], line); continue; }
                add(n, 'servo', line, '', m[2]);
                if (!byN[n]) issue('err', 'nopin', n, line, 'Bu kartta ' + n + ' numaralı pin yok (servo.attach).');
                else if (byN[n].c.includes('flash')) issue('err', 'flash', n, line, byN[n].l + ' flash pini; kullanılamaz.');
                else if (byN[n].c.includes('inonly')) issue('err', 'inonly', n, line, byN[n].l + ' yalnızca giriş pini; servo sürülemez.');
            }
            // kesmeler
            const reInt = /\battachInterrupt\s*\(\s*(?:digitalPinToInterrupt\s*\(\s*([A-Za-z_]\w*|\d+)\s*\)|(\d+))/g;
            while ((m = reInt.exec(code))) {
                const line = lineAt(m.index), tok = m[1] || m[2]; let n = resolve(tok);
                if (m[2] && (boardId === 'uno' || boardId === 'nano')) n = m[2] === '0' ? 2 : m[2] === '1' ? 3 : n;
                if (n == null) { if (/^[A-Za-z_]/.test(tok)) note(tok, line); continue; }
                add(n, 'kesme', line, '', tok);
                const p = byN[n]; if (!p) { issue('err', 'nopin', n, line, 'Bu kartta ' + n + ' numaralı pin yok (attachInterrupt).'); continue; }
                if (!p.c.includes('int')) issue('err', 'noint', n, line, p.l + ' kesme (interrupt) desteklemez.' + (B.pins.some(x => x.c.includes('int')) && B.pins.filter(x => x.c.includes('int')).length < 10 ? ' Kesme pinleri: ' + B.pins.filter(x => x.c.includes('int')).map(x => x.n).join(', ') + '.' : ''));
            }
            // genel kurallar
            const uses = res.uses, num = k => +k;
            Object.keys(uses).map(num).forEach(n => {
                const p = byN[n]; if (!p) return; const u = uses[n], line = u.lines[0];
                if (hasSerial && B.uart.includes(n) && /Serial\.begin/.test(src) && (boardId !== 'pico')) issue('warn', 'serial', n, line, p.l + ' USB seri bağlantıyla ortak; Serial kullanırken bu pini LED/sensör için kullanma (yükleme de bozulabilir).');
                if (hasWire && B.i2c.includes(n) && u.kinds.some(k => /çıkış|giriş|PWM|servo/.test(k))) issue('warn', 'i2c', n, line, p.l + ' I2C hattıdır; bu projede I2C (Wire) kullanılıyor, aynı pini normal giriş/çıkış olarak kullanma.');
                if (hasSPI && B.spi.includes(n) && u.kinds.some(k => /çıkış|giriş|PWM|servo/.test(k))) issue('warn', 'spi', n, line, p.l + ' SPI hattıdır; bu projede SPI kullanılıyor, aynı pini normal giriş/çıkış olarak kullanma.');
                if ((boardId === 'uno' || boardId === 'nano') && hasServo && (n === 9 || n === 10) && u.kinds.includes('PWM')) issue('warn', 'timer', n, line, 'Servo kütüphanesi kullanılırken ' + n + ' numaralı pinde analogWrite (PWM) çalışmaz (Timer1 çakışması).');
                if ((boardId === 'uno' || boardId === 'nano') && hasTone && (n === 3 || n === 11) && u.kinds.includes('PWM')) issue('warn', 'timer', n, line, 'tone() kullanılırken ' + n + ' numaralı pinde analogWrite (PWM) çalışmaz (Timer2 çakışması).');
                const nm = names[n] ? Object.keys(names[n]) : [];
                if (nm.length > 1) issue('warn', 'dup', n, line, p.l + ' pinine ' + nm.join(' ve ') + ' adlarıyla ikinci kez bağlanılmış; iki farklı parça aynı pinde olamaz.');
            });
            if (B.volt !== '5 V' && /\bpulseIn(Long)?\s*\(/.test(code)) issue('info', 'volt', null, null, 'Bu kart 3,3 V\'tur. HC-SR04 gibi 5 V çıkışlı sensörün Echo/çıkış ucunu iki dirençli bölücü ya da seviye çevirici olmadan doğrudan bağlama.');
            if (B.volt !== '5 V' && /\b(Servo|digitalWrite)\b/.test(code) && Object.keys(uses).length > 6) issue('info', 'load', null, null, 'Çok sayıda çıkış var. 3,3 V kartlarda pin başına akım düşüktür; röle, motor, uzun LED şeritleri için transistör/sürücü kullan.');
            res.names = names;
            const order = { err: 0, warn: 1, info: 2 }; res.items.sort((a, b) => order[a.sev] - order[b.sev] || (a.line || 0) - (b.line || 0));
            return res;
        }
        function pinProjectReport(boardId) {
            const files = arduinoFiles().filter(n => /\.(ino|pde|cpp|c|h|hpp)$/i.test(n));
            const all = files.map(n => '// @@FILE ' + n + '\n' + fileText(n)).join('\n');
            const res = pinAnalyze(files.map(n => fileText(n)).join('\n'), boardId);
            res.files = files; return res;
        }
        function pinReportText(res) {
            const B = PIN_BOARDS[res.board]; const out = [];
            const ks = Object.keys(res.uses).map(Number).sort((a, b) => a - b);
            out.push('Kart: ' + B.name + ' · ' + ks.length + ' pin kullanılıyor' + (ks.length ? ': ' + ks.map(n => { const p = B.pins.find(x => x.n === n); return (p ? p.l : n) + ' (' + res.uses[n].kinds.join('/') + ')'; }).join(', ') : ''));
            if (!res.items.length) out.push('Pin denetimi temiz: bilinen bir çakışma ya da uyumsuzluk bulunamadı.');
            res.items.forEach(i => out.push((i.sev === 'err' ? '✗ ' : i.sev === 'warn' ? '⚠ ' : 'ℹ ') + (i.line ? 'satır ' + i.line + ': ' : '') + i.msg));
            if (res.unresolved.length) out.push('Çözülemeyen pinler (sayı/sabit değil): ' + res.unresolved.slice(0, 6).map(u => u.name).join(', '));
            return out.join('\n');
        }
        // ---- arayüz ----
        let pinBoard = '', pinFilter = '', pinSel = null, pinTab = 'map';
        function pinOpen() {
            if (!pinBoard) { let sv = ''; try { sv = localStorage.getItem('codestudio_pinboard') || ''; } catch (e) {} pinBoard = PIN_BOARDS[sv] && !arduinoFiles().length ? sv : (arduinoFiles().length ? pinGuessBoard() : (PIN_BOARDS[sv] ? sv : 'uno')); }
            const sel = document.getElementById('pinBoard');
            if (!sel.options.length) Object.keys(PIN_BOARDS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = PIN_BOARDS[k].name; sel.appendChild(o); });
            sel.value = pinBoard; pinSel = null;
            pinTab = arduinoFiles().length ? 'code' : 'map';
            const p = document.getElementById('pinPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            pinRender();
        }
        function pinClose() { const p = document.getElementById('pinPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function pinSetBoard(v) { if (!PIN_BOARDS[v]) return; pinBoard = v; pinSel = null; try { localStorage.setItem('codestudio_pinboard', v); } catch (e) {} pinRender(); }
        function pinSetTab(t) { pinTab = t; pinRender(); }
        function pinSetFilter(f) { pinFilter = f; pinRender(); }
        function pinPick(n) { pinSel = n; pinRender(); }
        function pinMatch(p, f) { return !f || (f === 'i2c' ? p.c.includes('sda') || p.c.includes('scl') : f === 'spi' ? ['sck', 'miso', 'mosi', 'ss'].some(x => p.c.includes(x)) : f === 'uart' ? p.c.includes('tx') || p.c.includes('rx') : p.c.includes(f)); }
        function pinExample(B, p) {
            const n = /^\d+$/.test(String(p.n)) ? p.n : p.n, L = [];
            if (p.c.includes('flash')) return 'Bu pini kullanma.';
            if (p.c.includes('inonly') && !p.c.includes('dig')) return 'int ham = analogRead(' + p.l.split(' ')[0] + ');';
            if (p.c.includes('adc') && !p.c.includes('dig')) return 'int deger = analogRead(' + p.l.split(' ')[0] + ');';
            if (p.c.includes('inonly')) L.push('pinMode(' + n + ', INPUT);   // yalnızca giriş', 'int d = digitalRead(' + n + ');');
            else L.push('pinMode(' + n + ', OUTPUT);', 'digitalWrite(' + n + ', HIGH);');
            if (p.c.includes('pwm') && !p.c.includes('inonly') && /uno|nano|mega|pico/.test(pinBoard)) L.push('analogWrite(' + n + ', 128);   // PWM (0–255)');
            if (p.c.includes('adc')) L.push('int deger = analogRead(' + n + ');');
            return L.join('\n');
        }
        function pinRender() {
            const B = PIN_BOARDS[pinBoard]; const box = document.getElementById('pinBody'); box.textContent = '';
            const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
            document.getElementById('pinBoard').value = pinBoard;
            const res = arduinoFiles().length ? pinProjectReport(pinBoard) : null;
            ['map', 'code'].forEach(t => { const b = document.getElementById('pinTab-' + t); b.classList.toggle('bg-sky-700', pinTab === t); b.classList.toggle('text-white', pinTab === t); b.setAttribute('aria-selected', String(pinTab === t)); });
            const badge = document.getElementById('pinBadge'); const errs = res ? res.items.filter(i => i.sev === 'err').length : 0, warns = res ? res.items.filter(i => i.sev === 'warn').length : 0;
            badge.textContent = res ? (errs ? errs + ' hata' : warns ? warns + ' uyarı' : '✓') : ''; badge.className = 'ml-1 text-[10px] px-1.5 rounded-full ' + (errs ? 'bg-red-700 text-white' : warns ? 'bg-amber-600 text-white' : 'bg-emerald-700 text-white');
            if (pinTab === 'map') {
                const info = el('div', 'rounded-lg border border-vscode-border bg-vscode-bg/50 p-2 space-y-1');
                info.appendChild(el('div', 'text-white font-semibold', B.name + ' · ' + B.volt + ' · analog ' + B.adc));
                B.tips.forEach(t => info.appendChild(el('div', 'text-[11px] text-gray-300', '• ' + t)));
                box.appendChild(info);
                const fr = el('div', 'flex flex-wrap gap-1.5'); fr.setAttribute('role', 'group'); fr.setAttribute('aria-label', 'Pin süzgeci');
                PIN_FILTERS.filter(f => !f[0] || B.pins.some(p => pinMatch(p, f[0]))).forEach(f => { const b = el('button', 'px-2 py-1 rounded-full border text-[11px] ' + (pinFilter === f[0] ? 'bg-sky-700 border-sky-500 text-white' : 'border-vscode-border text-gray-300'), f[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(pinFilter === f[0])); b.onclick = () => pinSetFilter(f[0]); fr.appendChild(b); });
                box.appendChild(fr);
                const grid = el('div', 'grid grid-cols-3 sm:grid-cols-4 gap-1.5');
                const used = res ? res.uses : {}, bad = {}; (res ? res.items : []).forEach(i => { if (i.pin != null) bad[i.pin] = bad[i.pin] === 'err' ? 'err' : i.sev; });
                B.pins.filter(p => pinMatch(p, pinFilter)).forEach(p => {
                    const b = el('button', 'text-left rounded-lg border px-2 py-1.5 ' + (pinSel === p.n ? 'border-sky-400 bg-sky-900/40' : 'border-vscode-border bg-vscode-header hover:bg-vscode-border') + (bad[p.n] === 'err' ? ' ring-1 ring-red-500' : bad[p.n] === 'warn' ? ' ring-1 ring-amber-500' : ''));
                    b.type = 'button'; b.setAttribute('data-pin', p.n); b.onclick = () => pinPick(p.n);
                    const t = el('div', 'font-semibold text-gray-100 flex items-center gap-1', p.l);
                    if (used[p.n]) { const d = el('span', 'text-sky-300', '●'); d.setAttribute('aria-hidden', 'true'); t.appendChild(d); t.appendChild(el('span', 'sr-only', ' (kodunda kullanılıyor)')); }
                    if (p.w) { const d = el('span', 'text-amber-400', '⚠'); d.setAttribute('aria-hidden', 'true'); t.appendChild(d); t.appendChild(el('span', 'sr-only', ' (dikkat: ' + p.w + ')')); }
                    b.appendChild(t); b.appendChild(el('div', 'text-[10px] text-gray-400 leading-tight', p.c.filter(c => !['dig', 'led'].includes(c) || p.c.length === 1).map(c => PIN_TAGS[c]).join(' · ') || 'Dijital'));
                    grid.appendChild(b);
                });
                box.appendChild(grid);
                const dp = B.pins.find(p => p.n === pinSel);
                if (dp) {
                    const d = el('div', 'rounded-lg border border-sky-500/40 bg-sky-900/20 p-2 space-y-1.5'); d.setAttribute('role', 'region'); d.setAttribute('aria-label', dp.l + ' ayrıntısı');
                    d.appendChild(el('div', 'text-white font-semibold', dp.l)); d.appendChild(el('div', 'text-gray-300', dp.c.map(c => PIN_TAGS[c]).join(' · ')));
                    if (dp.w) d.appendChild(el('div', 'text-amber-300', '⚠ ' + dp.w));
                    if (used[dp.n]) d.appendChild(el('div', 'text-sky-200', '● Kodunda: ' + used[dp.n].kinds.join(', ') + ' (satır ' + used[dp.n].lines.join(', ') + ')'));
                    const pre = el('pre', 'bg-vscode-bg rounded p-2 text-[11px] text-emerald-200 whitespace-pre-wrap', pinExample(B, dp)); d.appendChild(pre);
                    box.appendChild(d);
                } else box.appendChild(el('div', 'text-[11px] text-gray-400', 'Ayrıntı ve örnek kod için bir pine dokun. ● = kodunda kullanılıyor, ⚠ = dikkat edilmesi gereken pin.'));
            } else {
                if (!res) { box.appendChild(el('div', 'text-gray-300', 'Bu projede Arduino (.ino) dosyası yok. Bir Arduino şablonu aç; pinler burada denetlenir.')); return; }
                const sm = el('div', 'rounded-lg border p-2 ' + (errs ? 'border-red-500/50 bg-red-900/20 text-red-100' : warns ? 'border-amber-500/50 bg-amber-900/20 text-amber-100' : 'border-emerald-500/50 bg-emerald-900/20 text-emerald-100'));
                const ks = Object.keys(res.uses).map(Number).sort((a, b) => a - b);
                sm.textContent = (errs ? '✗ ' + errs + ' hata' : '') + (errs && warns ? ', ' : '') + (warns ? '⚠ ' + warns + ' uyarı' : '') + (!errs && !warns ? '✓ Bilinen bir pin sorunu bulunamadı' : '') + ' · ' + ks.length + ' pin kullanılıyor · kart: ' + B.name;
                box.appendChild(sm);
                res.items.forEach(i => {
                    const r = el('div', 'rounded border px-2 py-1.5 flex gap-2 items-start ' + (i.sev === 'err' ? 'border-red-500/40' : i.sev === 'warn' ? 'border-amber-500/40' : 'border-vscode-border'));
                    r.appendChild(el('span', '', i.sev === 'err' ? '✗' : i.sev === 'warn' ? '⚠' : 'ℹ'));
                    const t = el('div', 'flex-1 min-w-0 text-gray-200', i.msg); r.appendChild(t);
                    if (i.line) { const g = el('button', 'shrink-0 text-sky-300 underline', 'satır ' + i.line); g.type = 'button'; g.onclick = () => pinGoto(i.line); r.appendChild(g); }
                    box.appendChild(r);
                });
                if (ks.length) {
                    const tb = el('div', 'rounded-lg border border-vscode-border overflow-hidden');
                    ks.forEach(n => { const p = B.pins.find(x => x.n === n); const row = el('button', 'w-full text-left flex gap-2 px-2 py-1 border-b border-vscode-border last:border-0 hover:bg-vscode-border', ''); row.type = 'button'; row.onclick = () => { pinTab = 'map'; pinSel = n; pinFilter = ''; pinRender(); }; row.appendChild(el('span', 'w-24 shrink-0 text-gray-100 font-medium', p ? p.l : String(n))); row.appendChild(el('span', 'text-gray-400', res.uses[n].kinds.join(' · ') + ' · satır ' + res.uses[n].lines.join(', '))); tb.appendChild(row); });
                    box.appendChild(tb);
                }
                if (res.unresolved.length) box.appendChild(el('div', 'text-[11px] text-gray-400', 'Denetlenemeyen pinler (sayı ya da sabit olarak yazılmamış): ' + res.unresolved.slice(0, 8).map(u => u.name).join(', ')));
                if (res.items.some(i => i.sev !== 'info')) { const fx = el('button', 'w-full py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold', '🤖 AI ile düzelt'); fx.type = 'button'; fx.onclick = pinAiFix; box.appendChild(fx); }
            }
        }
        function pinGoto(line) {
            const f = arduinoFiles().find(n => /\.(ino|pde)$/i.test(n)) || arduinoFiles()[0]; pinClose();
            try { if (f && f !== project.active) switchFile(f); setTimeout(() => { try { editor.gotoLine(line, 0, true); editor.focus(); } catch (e) {} }, 80); } catch (e) {}
        }
        function pinAiFix() {
            const res = pinProjectReport(pinBoard); pinClose(); openAiDock();
            aiSend('Arduino kodumun pin denetimi şunları buldu (kart: ' + PIN_BOARDS[pinBoard].name + '). Sorunları düzelt, çalışan pin düzenini koru; yalnızca değişen dosyaları ver ve kablolamada neyi değiştirmem gerektiğini söyle.\n\n' + pinReportText(res));
        }
