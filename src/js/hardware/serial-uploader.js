        /* ================= KARTA YÜKLEME: Web Serial + STK500v1 (Optiboot) (v42) =================
           Yalnızca ATmega328P kartlar: Uno, Nano. (Mega: STK500v2, Leonardo/Micro: AVR109 → desteklenmez.)
           Gerçek karta karşı denenmedi; sahte bir bootloader ile protokol testi yapıldı. */
        const FL_TARGETS = {
            'arduino:avr:uno': { baud: 115200, page: 128, flash: 32256, sig: [0x1e, 0x95, 0x0f], name: 'Arduino Uno' },
            'arduino:avr:nano': { baud: 115200, page: 128, flash: 32256, sig: [0x1e, 0x95, 0x0f], name: 'Arduino Nano (yeni bootloader)' },
            'arduino:avr:nano:cpu=atmega328old': { baud: 57600, page: 128, flash: 30720, sig: [0x1e, 0x95, 0x0f], name: 'Arduino Nano (eski bootloader)' }
        };
        function flHexParse(text) {
            const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            let base = 0, max = 0, eof = false; const chunks = [];
            for (const l of lines) {
                if (!/^:[0-9A-Fa-f]{10,}$/.test(l) || l.length % 2 === 0) throw new Error('HEX satırı geçersiz: ' + l.slice(0, 20));
                const b = []; for (let i = 1; i < l.length; i += 2) b.push(parseInt(l.substr(i, 2), 16));
                const len = b[0], addr = (b[1] << 8) | b[2], type = b[3];
                if (b.length !== len + 5) throw new Error('HEX satır uzunluğu tutmuyor');
                if (b.reduce((a, x) => a + x, 0) & 0xff) throw new Error('HEX sağlama toplamı (checksum) hatalı');
                if (type === 0) { const a0 = base + addr; if (a0 + len > 262144) throw new Error('HEX adresi çok büyük'); chunks.push([a0, b.slice(4, 4 + len)]); max = Math.max(max, a0 + len); }
                else if (type === 1) { eof = true; break; }
                else if (type === 2) base = ((b[4] << 8) | b[5]) << 4;
                else if (type === 4) base = ((b[4] << 8) | b[5]) * 65536;
                else if (type !== 3 && type !== 5) throw new Error('Desteklenmeyen HEX kaydı: ' + type);
            }
            if (!eof) throw new Error('HEX dosyası eksik (bitiş satırı yok)');
            const data = new Uint8Array(max).fill(0xff); chunks.forEach(([a, bytes]) => data.set(bytes, a));
            return data;
        }
        const flSleep = ms => new Promise(r => setTimeout(r, ms));
        async function flUpload(port, data, tgt, onProgress, sig) {
            if (data.length > tgt.flash) throw new Error('Program (' + data.length + ' bayt) kartın belleğine (' + tgt.flash + ' bayt) sığmıyor.');
            await port.open({ baudRate: tgt.baud });
            const reader = port.readable.getReader(), writer = port.writable.getWriter(); let q = [], dead = false, waiter = null, rerr = null;
            const pump = (async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) break; if (value) { for (const x of value) q.push(x); if (waiter) waiter(); } } } catch (e) { rerr = e; } dead = true; if (waiter) waiter(); })();
            const chk = () => { if (sig && sig.aborted) throw new Error('İptal edildi'); };
            const recv = async (n, ms) => { const t0 = Date.now(); while (q.length < n) { chk(); if (dead) throw new Error('Port kapandı' + (rerr ? ': ' + rerr.message : '')); const left = ms - (Date.now() - t0); if (left <= 0) throw new Error('Karttan cevap gelmedi (zaman aşımı)'); await new Promise(r => { waiter = r; setTimeout(r, Math.min(left, 50)); }); } return q.splice(0, n); };
            const send = async (arr) => { await writer.write(new Uint8Array(arr)); };
            const cmd = async (arr, extra, ms) => { await send(arr); const r = await recv(2 + (extra || 0), ms || 2000); if (r[0] !== 0x14 || r[r.length - 1] !== 0x10) throw new Error('Bootloader beklenmeyen cevap verdi'); return r.slice(1, r.length - 1); };
            try {
                // kartı sıfırla (DTR darbesi) → bootloader başlar
                try { await port.setSignals({ dataTerminalReady: false, requestToSend: false }); await flSleep(250); await port.setSignals({ dataTerminalReady: true, requestToSend: true }); await flSleep(80); } catch (e) {}
                let synced = false;
                for (let i = 0; i < 12 && !synced; i++) {
                    chk(); q.length = 0; await send([0x30, 0x20]);
                    try { const r = await recv(2, 300); synced = r[0] === 0x14 && r[1] === 0x10; } catch (e) { if (/İptal|Port kapandı/.test(e.message)) throw e; }
                }
                if (!synced) throw new Error('Bootloader cevap vermedi. Kart doğru mu seçili? USB kablosu veri kablosu mu? (Nano için "eski bootloader" seçeneğini dene.)');
                const s = await cmd([0x75, 0x20], 3);
                if (s.join() !== tgt.sig.join()) throw new Error('Kart tipi uyuşmuyor: okunan imza ' + s.map(x => x.toString(16)).join(' ') + ', beklenen ' + tgt.sig.map(x => x.toString(16)).join(' ') + ' (yanlış kart seçilmiş olabilir). Hiçbir şey yazılmadı.');
                await cmd([0x50, 0x20]);
                const pages = Math.ceil(data.length / tgt.page);
                for (let p = 0; p < pages; p++) {
                    const off = p * tgt.page, chunk = new Uint8Array(tgt.page).fill(0xff); chunk.set(data.subarray(off, Math.min(off + tgt.page, data.length)));
                    const w = off >> 1;
                    await cmd([0x55, w & 0xff, (w >> 8) & 0xff, 0x20]);
                    await cmd([0x64, (tgt.page >> 8) & 0xff, tgt.page & 0xff, 0x46].concat(Array.from(chunk), [0x20]), 0, 3000);
                    onProgress && onProgress('yaz', (p + 1) / pages);
                }
                for (let p = 0; p < pages; p++) {
                    const off = p * tgt.page, w = off >> 1;
                    await cmd([0x55, w & 0xff, (w >> 8) & 0xff, 0x20]);
                    const got = await cmd([0x74, (tgt.page >> 8) & 0xff, tgt.page & 0xff, 0x46, 0x20], tgt.page, 3000);
                    for (let i = 0; i < tgt.page && off + i < data.length; i++) if (got[i] !== data[off + i]) throw new Error('Doğrulama hatası: bellek ' + (off + i) + '. bayt yanlış okundu. Yükleme güvenilir değil; tekrar dene.');
                    onProgress && onProgress('doğrula', (p + 1) / pages);
                }
                await cmd([0x51, 0x20]);
            } finally {
                try { reader.cancel().catch(() => {}); } catch (e) {} try { await Promise.race([pump, flSleep(300)]); } catch (e) {}
                try { reader.releaseLock(); } catch (e) {} try { writer.releaseLock(); } catch (e) {} try { await port.close(); } catch (e) {}
            }
        }
        // Derlenen HEX'i gömülü, tek dosyalık bir "yükleyici" HTML'ine çevirir (Web Serial destekleyen Chrome/Edge'de USB ile karta yükler).
        function ckFlasherHtml() {
            if (!ckLast) return '';
            const esc = x => JSON.stringify(x).replace(/</g, '\\u003c');
            const ui = "const $=i=>document.getElementById(i);const sel=$('b');Object.keys(FL_TARGETS).forEach(k=>{const o=document.createElement('option');o.value=k;o.textContent=FL_TARGETS[k].name;sel.appendChild(o)});if(FL_TARGETS[BOARD])sel.value=BOARD;"
                + "let ctl=null;function say(t,c){const m=$('m');m.textContent=t;m.style.color=c||'#e5e7eb'}"
                + "if(!navigator.serial){say('Bu tarayıcı Web Serial desteklemiyor. Masaüstünde Chrome/Edge, telefonda güncel Chrome kullan. (Uygulama/APK içindeki WebView çalışmaz.)','#fca5a5');$('go').disabled=true}"
                + "$('go').onclick=async()=>{let port;try{port=await navigator.serial.requestPort()}catch(e){return say('Port seçilmedi.','#fca5a5')}"
                + "ctl=new AbortController();$('go').disabled=true;$('stop').hidden=false;try{const data=flHexParse(HEX);say('Yükleniyor… ('+data.length+' bayt)');"
                + "await flUpload(port,data,FL_TARGETS[sel.value],(ph,f)=>{$('p').value=f;say((ph==='yaz'?'Yazılıyor':'Doğrulanıyor')+' %'+Math.round(f*100)+' — kabloyu çıkarma')},ctl.signal);say('✓ Yüklendi ve doğrulandı. Kart yeni programla başladı.','#86efac')}"
                + "catch(e){say('✗ Yükleme başarısız: '+(e.message||e),'#fca5a5')}finally{$('go').disabled=false;$('stop').hidden=true;ctl=null}};"
                + "$('stop').onclick=()=>{if(ctl)ctl.abort()};";
            const js = 'const FL_TARGETS=' + esc(FL_TARGETS) + ';\nconst HEX=' + esc(String(ckLast.hex)) + ';\nconst BOARD=' + esc(ckLast.board) + ';\n' + flHexParse.toString() + '\nconst flSleep=ms=>new Promise(r=>setTimeout(r,ms));\n' + flUpload.toString() + '\n' + ui;
            const title = (project.name || 'Arduino') + ' · Yükleyici';
            return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title.replace(/[<>&]/g, '') + '</title></head><body style="font-family:system-ui,sans-serif;background:#0f1115;color:#e5e7eb;max-width:30rem;margin:0 auto;padding:1.2rem"><h1 style="font-size:1.2rem">⚡ ' + title.replace(/[<>&]/g, '') + '</h1><p style="color:#9ca3af;font-size:.9rem">Arduino kartını USB ile bağla, kart tipini seç, <b>Karta yükle</b>\'ye bas ve açılan listeden portu seç. Bu sayfa CodeStudio ile derlenmiş programı içinde taşır; internet gerekmez.</p><label>Kart <select id="b" style="width:100%;padding:.5rem;margin:.3rem 0 .8rem;background:#1b1f27;color:#fff;border:1px solid #374151;border-radius:.5rem"></select></label><button id="go" style="width:100%;padding:.8rem;border:0;border-radius:.6rem;background:#d97706;color:#fff;font-size:1rem;font-weight:600">⚡ Karta yükle (USB)</button><button id="stop" hidden style="width:100%;margin-top:.5rem;padding:.6rem;border:0;border-radius:.6rem;background:#374151;color:#fff">Durdur</button><progress id="p" value="0" max="1" style="width:100%;margin-top:.8rem"></progress><p id="m" role="status" aria-live="polite" style="white-space:pre-line;min-height:3rem"></p><p style="color:#6b7280;font-size:.8rem">Derlenme: ' + new Date().toLocaleString('tr-TR') + ' · Kart: ' + String(ckLast.board).replace(/[<>&]/g, '') + '</p><script>' + js.replace(/<\/script/gi, '<\\/script') + '<\/script></body></html>';
        }
        function ckFlasherDownload() {
            if (!ckLast) return toast('Önce başarılı bir derleme yap');
            if (ckLast.bin) return toast('ESP için ayrı yükleyici dosyası yok: "Karta yükle" düğmesini kullan');
            const short = String(ckLast.board).split(':')[2] || 'avr'; downloadBlob(ckFlasherHtml(), (project.name || 'sketch') + '-' + short + '-yukleyici.html');
            toast('Yükleyici HTML indirildi: Chrome/Edge ile açıp USB ile yükle');
        }
        let flBusy = false;
        async function ckFlashEsp() {
            if (!platHasSerial()) return ckSay('err', platSerialMsg() + ' ESP için: masaüstü Chrome/Edge\'de bu uygulamayı aç; ya da ".bin indir" ile alıp Arduino IDE / esptool ile yükle.');
            let port;
            try { port = await navigator.serial.requestPort(); }
            catch (e) { return ckSay('err', /NotFound|No port/i.test(String(e && (e.name + e.message))) ? 'Port seçilmedi.' : 'Port açılamadı: ' + (e.message || e)); }
            flBusy = true; $('ckFlashBtn').disabled = true;
            try {
                const chip = await espFlash(port, ckLast.bin, ckLast.offset, ckLast.chip, m => ckSay('info', '⚡ ' + m));
                ckSay('ok', '✓ Yüklendi (' + chip + '). Kart yeni programla yeniden başlatıldı. Başlamazsa kartın RESET düğmesine bas.' + (/^0x1/i.test(ckLast.offset) ? '\nNot: bu yalnız uygulama kısmıdır; kart daha önce hiç programlanmadıysa ve açılmazsa bir kez Arduino IDE ile yükleme yap.' : ''));
            } catch (e) { ckSay('err', '✗ ESP yükleme başarısız: ' + (e && e.message || e) + '\nKabloyu (veri kablosu olmalı), portu ve kart seçimini kontrol et; BOOT/FLASH düğmesine basılı tutarak tekrar dene.'); }
            finally { flBusy = false; $('ckFlashBtn').disabled = false; }
        }
        async function ckFlash() {
            if (flBusy) return;
            if (!ckLast) return ckSay('err', 'Önce başarılı bir derleme yap.');
            if (ckLast.bin) return ckFlashEsp();
            const tgt = FL_TARGETS[ckLast.board];
            if (!tgt) return ckSay('err', 'Bu kart için tarayıcıdan yükleme yok (' + ckLast.board.split(':')[2] + '). Şimdilik yalnızca Uno ve Nano desteklenir; HEX\'i indirip Arduino IDE/avrdude ile yükleyebilirsin.');
            if (!platHasSerial()) return ckSay('err', platSerialMsg() + ' Çözüm: "📥 Yükleyici (HTML)" dosyasını indirip Web Serial destekleyen Chrome/Edge\'de aç; ya da HEX\'i Arduino IDE/avrdude ile yükle.');
            let port;
            try { port = await navigator.serial.requestPort(); }   // kullanıcı hareketi içinde, ilk iş olarak
            catch (e) { return ckSay('err', /NotFound|No port/i.test(String(e && (e.name + e.message))) ? 'Port seçilmedi.' : 'Port açılamadı: ' + (e.message || e)); }
            flBusy = true; ckCtl = new AbortController();
            $('ckFlashBtn').disabled = true; $('ckStopBtn').classList.remove('hidden');
            try {
                const data = flHexParse(ckLast.hex);
                ckSay('info', '⚡ ' + tgt.name + ' kartına yükleniyor… (' + data.length + ' bayt)');
                await flUpload(port, data, tgt, (ph, f) => ckSay('info', '⚡ ' + (ph === 'yaz' ? 'Yazılıyor' : 'Doğrulanıyor') + ' %' + Math.round(f * 100) + '\nKabloyu çıkarma.'), ckCtl.signal);
                ckSay('ok', '✓ Yüklendi ve doğrulandı (' + data.length + ' bayt). Kart yeni programla yeniden başladı.');
            } catch (e) { ckSay('err', '✗ Yükleme başarısız: ' + (e.message || e) + '\nKart eski programıyla kalmış olabilir; tekrar deneyebilirsin.'); }
            finally { flBusy = false; ckCtl = null; $('ckFlashBtn').disabled = false; $('ckStopBtn').classList.add('hidden'); }
        }

