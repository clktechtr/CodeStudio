        /* ---------------- ZIP (bağımlılıksız, depolamalı yazma / okuma) ---------------- */
        function makeZip(entries) {
            const enc = new TextEncoder();
            const chunks = [], central = [];
            let offset = 0;
            const now = new Date();
            const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
            const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
            for (const e of entries) {
                const nameB = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
                const lh = new DataView(new ArrayBuffer(30));
                lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
                lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
                lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
                chunks.push(new Uint8Array(lh.buffer), nameB, e.data);
                const ch = new DataView(new ArrayBuffer(46));
                ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
                ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
                ch.setUint32(20, size, true); ch.setUint32(24, size, true); ch.setUint16(28, nameB.length, true);
                ch.setUint32(42, offset, true);
                central.push(new Uint8Array(ch.buffer), nameB);
                offset += 30 + nameB.length + size;
            }
            let cdSize = 0;
            central.forEach(c => { cdSize += c.length; });
            const end = new DataView(new ArrayBuffer(22));
            end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
            end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
            return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
        }

        /* ZIP güvenliği: boyut/sayı sınırları, CRC doğrulama, ZIP64/şifreli reddi, tehlikeli yol ayıklama, açılan veriyi akış sırasında sınırlama (ZIP bombası) */
        const ZIP_LIM = { inBytes: 60e6, entries: 3000, fileBytes: 25e6, totalBytes: 160e6, ratio: 250 };
        let __crcT = null;
        function crc32(u8) {
            if (!__crcT) { __crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; __crcT[n] = c >>> 0; } }
            let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = __crcT[(c ^ u8[i]) & 255] ^ (c >>> 8);
            return (c ^ 0xFFFFFFFF) >>> 0;
        }
        async function inflateLimited(raw, limit, signal) {
            const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
            const chunks = []; let total = 0;
            for (;;) {
                if (signal && signal.aborted) { try { await reader.cancel(); } catch (e) {} throw new Error('İptal edildi'); }
                const r = await reader.read();
                if (r.done) break;
                total += r.value.length;
                if (total > limit) { try { await reader.cancel(); } catch (e) {} throw new Error('Açılan veri bildirilen boyutu aşıyor (ZIP bombası ya da bozuk dosya)'); }
                chunks.push(r.value);
            }
            const out = new Uint8Array(total); let o = 0; chunks.forEach(c => { out.set(c, o); o += c.length; });
            return out;
        }
        async function readZip(buf, opts) {
            opts = opts || {};
            const L = ZIP_LIM, len = buf.byteLength;
            if (len > L.inBytes) throw new Error('ZIP dosyası çok büyük (en fazla ' + Math.round(L.inBytes / 1e6) + ' MB)');
            if (len < 22) throw new Error('Geçerli bir ZIP dosyası değil');
            const dv = new DataView(buf), u8 = new Uint8Array(buf);
            let eocd = -1;
            for (let i = len - 22; i >= Math.max(0, len - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
            if (eocd < 0) throw new Error('Geçerli bir ZIP dosyası değil');
            const count = dv.getUint16(eocd + 10, true), cdSize = dv.getUint32(eocd + 12, true), cdOff = dv.getUint32(eocd + 16, true);
            if (count === 0xFFFF || cdOff === 0xFFFFFFFF || cdSize === 0xFFFFFFFF) throw new Error('ZIP64 biçimi desteklenmiyor');
            if (count > L.entries) throw new Error('ZIP içinde çok fazla dosya var (en fazla ' + L.entries + ')');
            if (cdOff + cdSize > eocd || cdOff > len) throw new Error('ZIP dizini bozuk');
            const cdEnd = cdOff + cdSize, dec = new TextDecoder(), out = [], seen = new Set();
            const unsafe = [], dups = [], big = [];
            let p = cdOff, totalDecl = 0;
            for (let n = 0; n < count; n++) {
                if (opts.signal && opts.signal.aborted) throw new Error('İptal edildi');
                if (p + 46 > cdEnd || dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP dizini bozuk');
                const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
                const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
                const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
                const lho = dv.getUint32(p + 42, true);
                if (p + 46 + nlen + elen + clen > cdEnd) throw new Error('ZIP dizini bozuk');
                const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
                p += 46 + nlen + elen + clen;
                if (flags & 1) throw new Error('Şifreli ZIP desteklenmiyor');
                if (csize === 0xFFFFFFFF || usize === 0xFFFFFFFF || lho === 0xFFFFFFFF) throw new Error('ZIP64 biçimi desteklenmiyor');
                if (name.endsWith('/')) continue;
                if (/^[\/\\]|^[a-zA-Z]:|(^|[\/\\])\.\.([\/\\]|$)|[\u0000-\u001f]/.test(name) || name.length > 300) { unsafe.push(name.slice(0, 80)); continue; }
                const key = name.replace(/\\/g, '/').toLowerCase();
                if (seen.has(key)) { dups.push(name); continue; }
                seen.add(key);
                if (usize > L.fileBytes) { big.push(name); continue; }
                totalDecl += usize;
                if (totalDecl > L.totalBytes) throw new Error('ZIP açılınca çok büyük olacak (en fazla ' + Math.round(L.totalBytes / 1e6) + ' MB)');
                if (usize > 1e6 && csize > 0 && usize / csize > L.ratio) throw new Error('Aşırı sıkıştırılmış dosya (ZIP bombası şüphesi): ' + name.slice(0, 60));
                if (lho + 30 > len || dv.getUint32(lho, true) !== 0x04034b50) throw new Error('ZIP bozuk: ' + name.slice(0, 60));
                const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
                if (start + csize > len) throw new Error('ZIP eksik ya da bozuk: ' + name.slice(0, 60));
                const raw = u8.subarray(start, start + csize);
                let data;
                if (method === 0) { if (csize !== usize) throw new Error('ZIP bozuk (boyut tutmuyor): ' + name.slice(0, 60)); data = raw.slice(); }
                else if (method === 8) {
                    if (typeof DecompressionStream === 'undefined') throw new Error('Bu tarayıcı sıkıştırılmış ZIP açmayı desteklemiyor');
                    data = await inflateLimited(raw, usize, opts.signal);
                } else throw new Error('Desteklenmeyen sıkıştırma yöntemi: ' + name.slice(0, 60));
                if (data.length !== usize) throw new Error('ZIP bozuk (boyut tutmuyor): ' + name.slice(0, 60));
                if (crc32(data) !== (crc >>> 0)) throw new Error('ZIP bozuk (CRC hatası): ' + name.slice(0, 60));
                out.push({ name, data });
                if (opts.onProgress) opts.onProgress(n + 1, count);
                if (n % 8 === 7) await new Promise(r => setTimeout(r, 0));
            }
            out.unsafe = unsafe; out.dups = dups; out.big = big;
            return out;
        }

        // Metin değilse (ikili dosya) null döner.
        function decodeText(data) {
            const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
            for (let i = 0; i < Math.min(u8.length, 4096); i++) if (u8[i] === 0) return null;
            try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return null; }
        }

        const BIN_EXT = /\.(png|jpe?g|webp|gif|ico)$/i;
        function u8ToB64(u8) {
            let s = '';
            for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
            return btoa(s);
        }
        function b64ToU8(b) {
            const s = atob(b), u = new Uint8Array(s.length);
            for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
            return u;
        }

        // ZIP girdilerinden proje dosya haritası çıkarır (gereksiz klasörleri ve ikili dosyaları atlar).
        function zipEntriesToFiles(entries) {
            const skipDir = /(^|\/)(node_modules|\.git|dist|build|android|ios|__MACOSX)\//;
            let list = entries.filter(e => !skipDir.test(e.name) && !/(^|\/)\.DS_Store$/.test(e.name));
            if (list.length && list.every(e => e.name.includes('/')) && new Set(list.map(e => e.name.split('/')[0])).size === 1) {
                list = list.map(e => ({ name: e.name.split('/').slice(1).join('/'), data: e.data }));
            }
            const files = {}, bins = {};
            let skipped = entries.length - list.length + ((entries.unsafe || []).length + (entries.dups || []).length + (entries.big || []).length);
            list.forEach(e => {
                const n = cleanPath(e.name);
                if (n && BIN_EXT.test(n) && e.data.length <= 3000000) { bins[n] = u8ToB64(e.data); return; }
                const text = e.data.length > 1500000 ? null : decodeText(e.data);
                if (!n || text === null) { skipped++; return; }
                files[n] = text;
            });
            return { files, bins, skipped, unsafe: (entries.unsafe || []).length };
        }


        /* ---------------- KÜTÜPHANE ÖNBELLEĞİ (IndexedDB) ----------------
           Önizleme iframe'i izole (sandbox, blob: yükleyemez) olduğu için önbelleği ana sayfa
           tutar ve kütüphane metnini postMessage ile iframe'e verir. İndirme başarısız olursa CDN'e düşer. */
        function idbOpen() {
            return new Promise((res, rej) => {
                try {
                    const r = indexedDB.open('codestudio_cache', 3);
                    r.onupgradeneeded = () => { ['libs', 'secure', 'projects'].forEach(n => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); };
                    r.onsuccess = () => { try { r.result.onversionchange = () => { try { r.result.close(); } catch (e) {} }; } catch (e) {} res(r.result); };   // v105: sürüm geçişini bloklamaz
                    r.onerror = () => rej(r.error);
                } catch (e) { rej(e); }
            });
        }
        async function idbGet(key, store) {
            store = store || 'libs';
            try {
                const db = await idbOpen();
                return await new Promise(res => { const q = db.transaction(store).objectStore(store).get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
            } catch (e) { return null; }
        }
        async function idbPut(key, val, store) {
            store = store || 'libs';
            try {
                const db = await idbOpen();
                return await new Promise(res => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(val, key); t.oncomplete = () => res(true); t.onerror = () => res(false); });
            } catch (e) { return false; }
        }
        async function idbDel(key, store) {
            store = store || 'libs';
            try {
                const db = await idbOpen();
                return await new Promise(res => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = () => res(true); t.onerror = () => res(false); });
            } catch (e) { return false; }
        }
        async function idbClear() {
            try {
                const db = await idbOpen();
                return await new Promise(res => { const t = db.transaction('libs', 'readwrite'); t.objectStore('libs').clear(); t.oncomplete = () => res(true); t.onerror = () => res(false); });
            } catch (e) { return false; }
        }

        function setLibBlob(lib, text) { libTexts[lib.urls[0]] = text; }

        async function initLibCache() {
            for (const k of Object.keys(CDN)) {
                const text = await idbGet(CDN[k].urls[0]);
                if (typeof text === 'string' && text.length > 1000) setLibBlob(CDN[k], text);
            }
            updateCacheStatus();
        }

        // Eksik kütüphaneleri indirip saklar. force=true hepsini yeniden indirir.
        async function prefetchLibs(force) {
            let got = 0, failed = 0;
            for (const k of Object.keys(CDN)) {
                const lib = CDN[k];
                if (!force && libTexts[lib.urls[0]]) continue;
                let done = false;
                for (const url of lib.urls) {
                    try {
                        const r = await fetch(url);
                        if (!r.ok) continue;
                        const text = await r.text();
                        if (text.length < 1000) continue;
                        await idbPut(lib.urls[0], text);
                        setLibBlob(lib, text);
                        done = true; got++;
                        break;
                    } catch (e) { /* sıradaki adres */ }
                }
                if (!done && !libTexts[lib.urls[0]]) failed++;
            }
            updateCacheStatus();
            return { got, failed };
        }

        function updateCacheStatus() {
            const el = $('cacheStatus');
            if (!el) return;
            el.textContent = '';
            Object.keys(CDN).forEach(k => {
                const on = !!libTexts[CDN[k].urls[0]];
                const s = document.createElement('span');
                s.className = 'inline-flex items-center space-x-1 mr-3 ' + (on ? 'text-emerald-400' : 'text-gray-500');
                s.appendChild(iconEl(on ? 'check' : 'x'));
                s.appendChild(document.createTextNode(CDN[k].name.replace(' (derleyici)', '')));
                el.appendChild(s);
            });
        }

        async function downloadLibsNow() {
            toast('Kütüphaneler indiriliyor...');
            const r = await prefetchLibs(true);
            try { if (!(await fmtPrefetch())) r.failed++; } catch (e) {}
            toast(r.failed ? 'Bazı kütüphaneler indirilemedi (' + r.failed + '). Bağlantını kontrol et.' : 'Kütüphaneler önbelleğe alındı');
        }
        async function clearLibCache() {
            await idbClear();
            Object.keys(libTexts).forEach(k => { delete libTexts[k]; });
            updateCacheStatus();
            toast('Önbellek temizlendi');
        }
