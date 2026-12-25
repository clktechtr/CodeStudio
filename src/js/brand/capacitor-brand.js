        /* ---------------- CAPACITOR ÜRETİCİLERİ ---------------- */
        function getApkInputs(silent) {
            const name = ($('apkAppName') ? $('apkAppName').value : 'ReactMobileApp').trim();
            const appId = ($('apkAppId') ? $('apkAppId').value : 'com.codestudio.reactapp').trim();
            const okId = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(appId);
            if (!name || !okId) {
                if (!silent) { toast(!name ? 'Uygulama adı boş olamaz' : 'Geçersiz Uygulama ID (örn: com.firma.uygulama)'); return null; }
                return { name: 'ReactMobileApp', appId: 'com.codestudio.reactapp', pkg: 'react-mobile-app', verName: '1.0.0', verCode: 1, perms: [], orient: gmOrient(), full: gmFull() };
            }
            const pkg = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-app';
            const verName = ($('apkVerName') ? $('apkVerName').value : '1.0.0').trim() || '1.0.0';
            const verCode = parseInt($('apkVerCode') ? $('apkVerCode').value : '1', 10);
            if (!/^[\w.\-]+$/.test(verName) && !silent) { toast('Sürüm adı yalnızca harf, rakam, nokta ve tire içerebilir'); return null; }
            if (!(verCode > 0) && !silent) { toast('Sürüm kodu 1 veya daha büyük bir sayı olmalı'); return null; }
            const perms = Array.from(document.querySelectorAll('.apkPerm:checked')).map(x => x.value);
            return { name, appId, pkg, verName: /^[\w.\-]+$/.test(verName) ? verName : '1.0.0', verCode: verCode > 0 ? verCode : 1, perms, orient: gmOrient(), full: gmFull() };
        }

        function showGenerated(filename, content) {
            lastGenerated = { filename, content };
            $('apkGeneratedName').innerText = filename;
            $('apkGeneratedConfig').innerText = content;
        }

        function generateCapacitorConfig() {
            const i = getApkInputs(); if (!i) return;
            showGenerated('capacitor.config.json', makeCapConfig(i));
        }

        function generatePackageJson() {
            const i = getApkInputs(); if (!i) return;
            showGenerated('package.json', makePackageJson(i));
        }

        function generateReleaseWorkflow() {
            const i = getApkInputs(); if (!i) return;
            showGenerated('.github/workflows/release.yml', makeReleaseWorkflow(i));
        }

        function generateGithubWorkflow() {
            const i = getApkInputs(); if (!i) return;
            showGenerated('.github/workflows/android.yml', makeWorkflow(i));
        }

        async function addGeneratedToProject() {
            if (!lastGenerated) return toast('Önce bir dosya üret');
            const n = lastGenerated.filename;
            if (pathConflict(project.files, n, n)) return toast('Bu yol projede bir klasörle çakışıyor');
            if (has(project.files, n) && !(await askConfirm('Dosyanın üzerine yaz', n + ' projede zaten var. Üzerine yazılsın mı?', 'Üzerine yaz'))) return;
            setFileContent(n, lastGenerated.content);
            switchFile(n);
            toast(n + ' projeye eklendi');
        }

        /* ---------------- SİMGE / AÇILIŞ EKRANI ÜRETİCİ ---------------- */
        function iconOpts() {
            return { text: ($('icText').value || 'A').trim() || 'A', fg: $('icFg').value, c1: $('icC1').value, c2: $('icC2').value, splash: $('icSplash').value };
        }
        function drawIcon(kind, o) {
            const L = o.modern ? null : icLogo;
            const S = kind === 'splash' ? 2732 : 1024;
            const c = document.createElement('canvas');
            c.width = c.height = S;
            const g = c.getContext('2d');
            const grad = (x, y, w, h) => { const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, o.c1); q.addColorStop(1, o.c2); return q; };
            const glyph = (cx, cy, size) => {
                if (o.pict && brDrawPict(g, o.pict, cx, cy, size * 1.05, o.fg)) return;
                g.fillStyle = o.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
                g.font = '700 ' + size + 'px system-ui, "Segoe UI", sans-serif';
                g.fillText(o.text, cx, cy + size * 0.04);
            };
            // Kullanıcı görseli: contain (logo) ya da cover (fotoğraf, tüm alanı kaplar)
            const logo = (cx, cy, box, cover) => {
                const w = L.naturalWidth || 512, h = L.naturalHeight || 512;
                const k = cover ? Math.max(box / w, box / h) : Math.min(box / w, box / h);
                g.save();
                if (cover) { g.beginPath(); g.rect(cx - box / 2, cy - box / 2, box, box); g.clip(); }
                g.drawImage(L, cx - w * k / 2, cy - h * k / 2, w * k, h * k);
                g.restore();
            };
            const full = !!(document.getElementById('icFull') && document.getElementById('icFull').checked);
            if (kind === 'icon') {
                if (L && full) logo(S / 2, S / 2, S, true);
                else { g.fillStyle = grad(0, 0, S, S); g.fillRect(0, 0, S, S); if (o.modern) brGloss(g, S); if (L) logo(S / 2, S / 2, S * 0.62, false); else glyph(S / 2, S / 2, S * 0.55); }
            }
            else if (kind === 'fg') { if (L) logo(S / 2, S / 2, full ? S * 0.66 : S * 0.5, full); else glyph(S / 2, S / 2, S * 0.38); }
            else if (kind === 'bg') { g.fillStyle = grad(0, 0, S, S); g.fillRect(0, 0, S, S); if (o.modern) brGloss(g, S); }
            else {
                if (o.modern) { const bgG = g.createLinearGradient(0, 0, 0, S); bgG.addColorStop(0, o.splash); bgG.addColorStop(1, brShade(o.c2, 0.8)); g.fillStyle = bgG; }
                else g.fillStyle = o.splash;
                g.fillRect(0, 0, S, S);
                const sz = 720, x = (S - sz) / 2, y = (S - sz) / 2 - (o.modern && o.name ? 110 : 0), r = 160;
                g.fillStyle = grad(x, y, sz, sz);
                g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + sz, y, x + sz, y + sz, r); g.arcTo(x + sz, y + sz, x, y + sz, r);
                g.arcTo(x, y + sz, x, y, r); g.arcTo(x, y, x + sz, y, r); g.closePath(); g.fill();
                if (L && full) { g.save(); g.clip(); logo(S / 2, S / 2, sz, true); g.restore(); }
                else if (L) logo(S / 2, S / 2, sz * 0.7, false);
                else glyph(S / 2, y + sz / 2, sz * 0.55);
                if (o.modern && o.name) {
                    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
                    const fs = brFitText(g, o.name, 1000, 170, 70); g.font = '700 ' + fs + 'px system-ui, "Segoe UI", sans-serif';
                    g.fillText(o.name, S / 2, y + sz + 190);
                    if (o.tag) { const ts = brFitText(g, o.tag, 1000, 72, 40); g.font = '500 ' + ts + 'px system-ui, "Segoe UI", sans-serif'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText(o.tag, S / 2, y + sz + 190 + fs * 0.9); }
                }
            }
            return c;
        }
        let icLogo = null;
        function icLoadFile(ev) {
            const f = ev.target.files && ev.target.files[0];
            ev.target.value = '';
            if (!f) return;
            if (!/^image\//.test(f.type)) return toast('Bir görsel dosyası seç (PNG, JPG, WebP, SVG)');
            if (f.size > 6000000) return toast('Görsel en fazla 6 MB olabilir');
            const url = URL.createObjectURL(f), img = new Image();
            img.onload = () => {
                icLogo = img;
                document.getElementById('icFileName').textContent = '✓ ' + f.name + ' kullanılacak (kare alana sığdırılır)';
                document.getElementById('icClear').classList.remove('hidden');
                updateIconPreview();
            };
            img.onerror = () => { URL.revokeObjectURL(url); toast('Görsel okunamadı'); };
            img.src = url;
        }
        function icLogoClear() {
            icLogo = null;
            document.getElementById('icFileName').textContent = 'Yüklemezsen yukarıdaki harf ve renklerle üretilir.';
            document.getElementById('icClear').classList.add('hidden');
            updateIconPreview();
        }
        function updateIconPreview() {
            try {
                const p = $('iconPreview'), g = p.getContext('2d');
                g.clearRect(0, 0, 96, 96);
                g.drawImage(drawIcon('icon', iconOpts()), 0, 0, 96, 96);
            } catch (e) {}
        }
        function addIconsToProject() {
            try {
                const o = iconOpts(), want = { 'assets/icon-only.png': 'icon', 'assets/icon-foreground.png': 'fg', 'assets/icon-background.png': 'bg', 'assets/splash.png': 'splash' };
                project.brand = null; brPending = null;
                project.bins = project.bins || {};
                Object.keys(want).forEach(n => { project.bins[n] = drawIcon(want[n], o).toDataURL('image/png').split(',')[1]; });
                if (!has(project.files, 'package.json') || !has(project.files, '.github/workflows/android.yml')) toast('Simgeler eklendi. "Eksik APK dosyalarını ekle" ile workflow da ekle.');
                else toast('4 görsel assets/ klasörüne eklendi');
                renderFiles();
                scheduleSave();
                try { brRefresh(); } catch (e) {}
            } catch (e) { toast('Simge üretilemedi: ' + e.message); }
        }
        ['icText', 'icFg', 'icC1', 'icC2', 'icSplash'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('input', updateIconPreview); });
        setTimeout(updateIconPreview, 0);

        /* ---------------- OTOMATİK MARKA: isim + simge + açılış ekranı ---------------- */
        const BR_HEX = /^#[0-9a-fA-F]{6}$/;
        const BR_PICT = {
            chip: 'M9 9h6v6H9z M9 2v2 M15 2v2 M9 20v2 M15 20v2 M2 9h2 M2 15h2 M20 9h2 M20 15h2 M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
            cloud: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12.5 3.5 3.5 0 0 0 6 19z',
            calc: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 7h8 M8 12h.01 M12 12h.01 M16 12h.01 M8 16h.01 M12 16h.01 M16 16h.01',
            check: 'M4 12l5 5L20 6',
            game: 'M6 12h4 M8 10v4 M15 13h.01 M18 11h.01 M17.3 5H6.7a4 4 0 0 0-3.9 3.2L2 17a2 2 0 0 0 3.4 1.5L8 16h8l2.6 2.5A2 2 0 0 0 22 17l-.8-8.8A4 4 0 0 0 17.3 5z',
            music: 'M9 18V5l12-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
            heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z',
            coin: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v10 M15 9.5c0-1-1.3-1.7-3-1.7s-3 .8-3 2 1.3 1.6 3 2 3 .8 3 2-1.3 2-3 2-3-.7-3-1.7',
            chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z',
            pin: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
            clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
            cart: 'M3 4h2l2.4 11h10.2L20 8H6 M9 20h.01 M17 20h.01',
            book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
            camera: 'M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
            spark: 'M12 3l2.2 5.6L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.4z'
        };
        const BR_CATS = [
            { k: 'elektronik', re: /arduino|esp32|esp8266|\.ino\b|sensör|sensor|\bled\b|röle|\brole\b|servo|devre|serial|seri port|bluetooth|\bble\b|mikrodenetleyici|dht\d|ultrason|navigator\.serial/gi, pict: 'chip', pal: [['#10b981', '#0ea5e9'], ['#22d3ee', '#6366f1']], names: ['Devre Paneli', 'Sensör Merkezi', 'Kart Kumanda'], tag: 'Kartını telefondan yönet' },
            { k: 'hava', re: /hava durumu|weather|sıcaklık|temperature|yağmur|forecast|rüzgar/gi, pict: 'cloud', pal: [['#38bdf8', '#6366f1'], ['#f59e0b', '#ef4444']], names: ['Hava Penceresi'], tag: 'Bugün hava nasıl?' },
            { k: 'hesap', re: /hesap makinesi|calculator|hesapla|\bbmi\b|\bvki\b|dönüştür|converter|toplama|çarpma/gi, pict: 'calc', pal: [['#8b5cf6', '#ec4899'], ['#334155', '#0ea5e9']], names: ['Hızlı Hesap'], tag: 'Hızlı ve net hesaplar' },
            { k: 'gorev', re: /todo|yapılacak|görev|\btask|not defteri|\bnotes?\b|checklist|liste/gi, pict: 'check', pal: [['#22c55e', '#14b8a6'], ['#6366f1', '#8b5cf6']], names: ['Yapılacaklar', 'Günlük Notlar'], tag: 'Günün işleri tek yerde' },
            { k: 'oyun', re: /oyun|\bgame\b|\bskor|\bscore|puan|snake|tetris|\bxox\b|enemy|player/gi, pict: 'game', pal: [['#f43f5e', '#f59e0b'], ['#8b5cf6', '#06b6d4']], names: ['Mini Oyun'], tag: 'Hemen oyna' },
            { k: 'muzik', re: /müzik|music|şarkı|\bplayer\b|audio|ses kaydı|melodi/gi, pict: 'music', pal: [['#ec4899', '#8b5cf6'], ['#f97316', '#ec4899']], names: ['Ses Durağı'], tag: 'Müziğin cebinde' },
            { k: 'saglik', re: /sağlık|health|\bspor\b|fitness|su içme|kalori|adım sayar|nabız|meditasyon|egzersiz/gi, pict: 'heart', pal: [['#ef4444', '#f97316'], ['#14b8a6', '#22c55e']], names: ['Sağlık Günlüğü'], tag: 'Kendini takip et' },
            { k: 'finans', re: /bütçe|budget|gider|gelir|harcama|finans|döviz|\bpara\b|\bcoin\b|borç/gi, pict: 'coin', pal: [['#10b981', '#84cc16'], ['#0ea5e9', '#10b981']], names: ['Cebim Bütçe'], tag: 'Paranı kontrol et' },
            { k: 'sohbet', re: /sohbet|\bchat\b|mesaj|message|mesajlaş/gi, pict: 'chat', pal: [['#3b82f6', '#06b6d4'], ['#8b5cf6', '#3b82f6']], names: ['Sohbet Odası'], tag: 'Hemen yaz' },
            { k: 'harita', re: /harita|\bmap\b|konum|location|\bgps\b|rota|leaflet/gi, pict: 'pin', pal: [['#10b981', '#3b82f6'], ['#f97316', '#eab308']], names: ['Yol Arkadaşı'], tag: 'Yolunu bul' },
            { k: 'saat', re: /zamanlayıcı|\btimer\b|kronometre|stopwatch|\bsaat\b|alarm|pomodoro|clock|geri sayım/gi, pict: 'clock', pal: [['#f59e0b', '#ef4444'], ['#6366f1', '#0ea5e9']], names: ['Zaman Tutucu'], tag: 'Zamanı yönet' },
            { k: 'alisveris', re: /alışveriş|\bmarket\b|sepet|\bcart\b|ürün|\bshop|sipariş|fiyat/gi, pict: 'cart', pal: [['#f97316', '#ec4899'], ['#14b8a6', '#3b82f6']], names: ['Sepetim'], tag: 'Alışverişin kolay' },
            { k: 'egitim', re: /quiz|sınav|kelime|flashcard|öğren|\bders\b|learn|\bsoru\b/gi, pict: 'book', pal: [['#6366f1', '#0ea5e9'], ['#f59e0b', '#22c55e']], names: ['Öğren Cebinde'], tag: 'Her gün biraz öğren' },
            { k: 'kamera', re: /kamera|camera|fotoğraf|galeri|\bphoto\b/gi, pict: 'camera', pal: [['#64748b', '#0ea5e9'], ['#ec4899', '#f59e0b']], names: ['Kare Kare'], tag: 'Anı yakala' },
            { k: 'genel', re: null, pict: 'spark', pal: [['#0ea5e9', '#6366f1'], ['#a855f7', '#ec4899']], names: ['Mini Uygulama'], tag: 'Cebinde hazır' }
        ];
        const BR_GENERIC = /^(proje|project|untitled|app|react[ -_]?mobile[ -_]?app|reactmobileapp|index|test|deneme|yeni|yeni[ -_]?proje|my[ -_]?app|react[ -_]?mobil[ -_]?uygulama|codestudio.*|vite.*|document|sayfa)$/i;

        function brSanBrand(b) {
            if (!b || typeof b !== 'object') return null;
            const cat = BR_CATS.find(c => c.k === b.cat);
            const name = String(b.name || '').replace(/[\u0000-\u001f<>"'`\\&]/g, '').trim().slice(0, 24);
            if (!name || !cat || !BR_HEX.test(b.c1 || '') || !BR_HEX.test(b.c2 || '')) return null;
            const appId = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(b.appId || '') && String(b.appId).length <= 60 ? b.appId : '';
            return { auto: b.auto !== false, name, cat: cat.k, pict: BR_PICT[b.pict] ? b.pict : cat.pict, c1: b.c1, c2: b.c2, tag: String(b.tag || '').replace(/[\u0000-\u001f<>"'`\\&]/g, '').slice(0, 40), src: b.src === 'ai' ? 'ai' : 'oto', appId, pal: (b.pal | 0) % 8 };
        }
        function brShade(hex, mix) { // siyaha doğru karıştır (0..1)
            const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, k = 1 - mix;
            return '#' + [r, g, b].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('');
        }
        function brTitle(s) {
            return s.split(/\s+/).filter(Boolean).map(w => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)).join(' ');
        }
        function brClean(s) {
            s = String(s || '').replace(/<[^>]*>/g, ' ').replace(/[{}$`\\]/g, ' ').replace(/[\u{1F000}-\u{1FFFF}☀-➿️]/gu, ' ').replace(/[_\-.]+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
            if (!s) return '';
            const words = s.split(' ').slice(0, 3);
            let out = '';
            for (const w of words) { if ((out + ' ' + w).trim().length > 22) break; out = (out + ' ' + w).trim(); }
            if (!out) out = words[0].slice(0, 22);
            if (BR_GENERIC.test(out.replace(/ /g, '')) || BR_GENERIC.test(out) || out.length < 2) return '';
            return brTitle(out);
        }
        function brSlug(name) {
            const map = { ğ: 'g', ü: 'u', ş: 's', ı: 'i', ö: 'o', ç: 'c', Ğ: 'g', Ü: 'u', Ş: 's', İ: 'i', I: 'i', Ö: 'o', Ç: 'c' };
            let s = String(name).replace(/[ğüşıöçĞÜŞİIÖÇ]/g, ch => map[ch] || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
            if (!/^[a-z]/.test(s)) s = 'app' + s;
            return s.slice(0, 20) || 'app';
        }
        function brDigest() { // projeden kısa metin özeti (kategori + isim için)
            const f = project.files, parts = [];
            const names = Object.keys(f);
            parts.push(names.join(' '));
            ['README.md', 'readme.md', 'index.html', 'src/App.jsx', 'App.jsx', 'src/App.tsx', 'App.tsx', 'package.json'].forEach(n => { if (has(f, n)) parts.push(String(fileText(n) || '').slice(0, 5000)); });
            names.filter(n => /\.ino$/i.test(n)).slice(0, 2).forEach(n => parts.push(String(fileText(n) || '').slice(0, 2500)));
            names.filter(n => /\.(jsx?|tsx?|py|html)$/i.test(n)).slice(0, 4).forEach(n => { if (!/node_modules/.test(n)) parts.push(String(fileText(n) || '').slice(0, 1500)); });
            return parts.join('\n');
        }
        function brandInfer(variant) {
            const f = project.files, txt = brDigest();
            let best = null, bestN = 0;
            BR_CATS.forEach(c => {
                if (!c.re) return;
                const m = txt.match(c.re), n = m ? m.length : 0;
                if (n > bestN) { bestN = n; best = c; }
            });
            if (Object.keys(f).some(n => /\.ino$/i.test(n))) best = BR_CATS[0];
            const cat = best || BR_CATS[BR_CATS.length - 1];
            // İsim adayları: <title>, ilk başlık, README başlığı, package adı, proje adı
            const cands = [];
            const htm = has(f, 'index.html') ? String(fileText('index.html')) : '';
            let m = /<title[^>]*>([^<]{2,60})<\/title>/i.exec(htm); if (m) cands.push(m[1]);
            const jsx = ['src/App.jsx', 'App.jsx', 'src/App.tsx', 'App.tsx'].map(n => has(f, n) ? String(fileText(n)) : '').join('\n');
            m = /<h1[^>]*>([^<{]{2,50})<\/h1>/i.exec(htm + '\n' + jsx); if (m) cands.push(m[1]);
            m = /^#\s+(.{2,50})$/m.exec(has(f, 'README.md') ? String(fileText('README.md')) : ''); if (m) cands.push(m[1]);
            try { if (has(f, 'package.json')) { const pj = JSON.parse(fileText('package.json')); if (pj.name) cands.push(pj.name); } } catch (e) {}
            if (project.name) cands.push(project.name);
            let name = '';
            for (const c of cands) { name = brClean(c); if (name) break; }
            const v = (variant | 0);
            if (!name) name = cat.names[v % cat.names.length];
            const pal = cat.pal[v % cat.pal.length];
            return { auto: true, name, cat: cat.k, pict: cat.pict, c1: pal[0], c2: pal[1], tag: cat.tag, src: 'oto', appId: 'com.codestudio.' + brSlug(name), pal: v };
        }
        function brJson(t) {   // v105: ilk DENGELİ {...} nesnesini bulur (cevapta fazladan { } olsa da bozulmaz)
            t = String(t || '').replace(/```[a-zA-Z]*/g, ' ');
            for (let st = t.indexOf('{'); st >= 0; st = t.indexOf('{', st + 1)) {
                let d = 0, inS = false, esc = false;
                for (let i = st; i < t.length; i++) {
                    const c = t[i];
                    if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
                    if (c === '"') inS = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { try { const o = JSON.parse(t.slice(st, i + 1)); if (o && typeof o === 'object') return o; } catch (e) {} break; } }
                }
            }
            return null;
        }
        async function brandAi(base) {
            if (!aiHasKeyNow()) return null;
            const cats = BR_CATS.map(c => c.k).join(', ');
            const digest = brDigest().replace(/\s+/g, ' ').slice(0, 3000);
            const prompt = 'Aşağıdaki uygulamanın özetine bakıp mobil uygulama markası öner. SADECE tek bir JSON ver, başka metin yazma.\n' +
                'Biçim: {"name":"...","category":"...","c1":"#rrggbb","c2":"#rrggbb","tagline":"..."}\n' +
                'Kurallar: name en çok 22 karakter, 1-3 kelime, akılda kalıcı, emoji ve noktalama yok, uygulamanın ne yaptığını çağrıştırsın. ' +
                'category şunlardan biri olsun: ' + cats + '. c1 ve c2 modern bir gradyan için uyumlu, canlı iki renk (beyaz glif okunacak kadar koyu/orta ton). tagline en çok 40 karakter Türkçe.\n' +
                'Uygulama özeti:\n' + digest;
            try {
                const r = await Promise.race([
                    aiComplete({ purpose: 'marka', system: 'Sen bir uygulama markalama uzmanısın. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.7, noFallback: false }),
                    new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 30000))
                ]);
                const j = brJson(r && r.text); if (!j) { aiQ('marka', 'json_bozuk', false, { rid: r && r.rid }); return null; }
                const cat = BR_CATS.find(c => c.k === String(j.category || '').toLowerCase()) || BR_CATS.find(c => c.k === base.cat);
                const name = brClean(String(j.name || ''));
                if (!name || !BR_HEX.test(j.c1 || '') || !BR_HEX.test(j.c2 || '')) return null;
                aiQ('marka', 'ok', true, { rid: r.rid });
                const out = brSanBrand({ auto: true, name, cat: cat.k, pict: cat.pict, c1: j.c1, c2: j.c2, tag: j.tagline || cat.tag, src: 'ai', appId: 'com.codestudio.' + brSlug(name), pal: base.pal });
                return out;
            } catch (e) { return null; }
        }
        async function brandSuggest(useAi, variant) {
            const base = brandInfer(variant);
            if (useAi !== false && aiHasKeyNow()) { const a = await brandAi(base); if (a) return a; }
            return base;
        }
        /* --- çizim --- */
        function brDrawPict(g, key, cx, cy, size, color) {
            const d = BR_PICT[key]; if (!d) return false;
            g.save();
            g.translate(cx - size / 2, cy - size / 2); g.scale(size / 24, size / 24);
            g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1.7; g.strokeStyle = color || '#fff';
            g.shadowColor = 'rgba(0,0,0,0.28)'; g.shadowBlur = size * 0.05; g.shadowOffsetY = size * 0.025;
            const p = new Path2D(d);
            g.stroke(p);
            g.restore();
            return true;
        }
        function brGloss(g, S, radius) { // üstten ışık + alt gölge: modern düz-derinlikli görünüm
            const r = g.createRadialGradient(S * 0.28, S * 0.2, 0, S * 0.28, S * 0.2, S * 0.95);
            r.addColorStop(0, 'rgba(255,255,255,0.28)'); r.addColorStop(0.55, 'rgba(255,255,255,0.04)'); r.addColorStop(1, 'rgba(0,0,0,0.18)');
            g.fillStyle = r; g.fillRect(0, 0, S, S);
        }
        function brOpts(b) {
            return { text: (b.name.charAt(0) || 'A').toLocaleUpperCase('tr'), fg: '#ffffff', c1: b.c1, c2: b.c2, splash: brShade(b.c1, 0.86), pict: b.pict, name: b.name, tag: b.tag, modern: true };
        }
        function brFitText(g, text, maxW, size, min) {
            let s = size;
            while (s > min) { g.font = '700 ' + s + 'px system-ui, "Segoe UI", sans-serif'; if (g.measureText(text).width <= maxW) break; s -= 4; }
            return s;
        }
        function brState() { return project.brand && project.brand.auto !== false ? project.brand : null; }
        function brIconsAreUser() { return has(project.bins || {}, 'assets/icon-only.png') && !brState(); }
        const brAutoVals = new Set();
        function brNameIsUser() {
            const el = $('apkAppName'); if (!el) return false;
            const v = el.value.trim(), b = project.brand;
            return !!v && v !== 'ReactMobileApp' && !brAutoVals.has(v) && !(b && b.auto !== false && v === b.name);
        }
        function brIdIsUser() {
            const el = $('apkAppId'); if (!el) return false;
            const v = el.value.trim(), b = project.brand;
            return !!v && v !== 'com.codestudio.reactapp' && !brAutoVals.has(v) && !(b && b.auto !== false && v === b.appId);
        }
        function brSetName(b) {
            if ($('apkAppName')) { $('apkAppName').value = b.name; brAutoVals.add(b.name); }
            if (!brIdIsUser() && $('apkAppId') && b.appId) { $('apkAppId').value = b.appId; brAutoVals.add(b.appId); }
        }
        function brAutoOn() { try { return localStorage.getItem('codestudio_brauto') !== '0'; } catch (e) { return true; } }
        function brWriteIcons(b) {
            const o = brOpts(b), want = { 'assets/icon-only.png': 'icon', 'assets/icon-foreground.png': 'fg', 'assets/icon-background.png': 'bg', 'assets/splash.png': 'splash' };
            project.bins = project.bins || {};
            Object.keys(want).forEach(n => { project.bins[n] = drawIcon(want[n], o).toDataURL('image/png').split(',')[1]; });
        }
        function brPng(b, px, maskable) { // web simgesi (kare PNG, base64)
            const src = drawIcon('icon', icLogo ? iconOpts() : brOpts(b)), c = document.createElement('canvas'); c.width = c.height = px;
            c.getContext('2d').drawImage(src, 0, 0, px, px);
            return c.toDataURL('image/png').split(',')[1];
        }
        function brWebFiles(b, vite) {
            const dir = vite ? 'public/' : '', f = project.files, notes = [];
            const man = dir + 'manifest.webmanifest';
            const ownMan = has(f, man) && !/"generator":\s*"CodeStudio"/.test(f[man]);
            const ownIcon = n => has(project.bins || {}, n) && !brState();
            if (!ownMan) {
                const manifest = { name: b.name, short_name: b.name.slice(0, 12), description: b.tag || b.name, lang: 'tr', start_url: './', scope: './', display: 'standalone', background_color: brShade(b.c1, 0.86), theme_color: b.c1, icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }], generator: 'CodeStudio' };
                putFile(man, JSON.stringify(manifest, null, 2)); notes.push(man);
            }
            project.bins = project.bins || {};
            [[192, 'icon-192.png'], [512, 'icon-512.png']].forEach(x => { const n = dir + x[1]; if (!ownIcon(n)) { project.bins[n] = brPng(b, x[0]); notes.push(n); } });
            const hn = vite ? 'index.html' : 'index.html';
            if (has(f, hn)) {
                let h = String(fileText(hn)), add = '';
                if (!/rel=["']manifest["']/i.test(h)) add += '<link rel="manifest" href="manifest.webmanifest">\n';
                if (!/rel=["'](shortcut )?icon["']/i.test(h)) add += '<link rel="icon" type="image/png" href="icon-192.png">\n';
                if (!/rel=["']apple-touch-icon["']/i.test(h)) add += '<link rel="apple-touch-icon" href="icon-192.png">\n';
                if (!/name=["']theme-color["']/i.test(h)) add += '<meta name="theme-color" content="' + b.c1 + '">\n';
                if (!/<title[\s>]/i.test(h)) add += '<title>' + escapeHtml(b.name) + '</title>\n';
                if (add && /<\/head>/i.test(h)) { putFile(hn, h.replace(/<\/head>/i, () => add + '</head>')); notes.push(hn); }
            }
            return notes;
        }
        /* Derlemeden/yayından önce çağrılır: kullanıcı kendi adını/simgesini vermediyse otomatik üretir */
        async function brandEnsure(opts) {
            opts = opts || {};
            try {
                if (!brAutoOn() && !opts.force) return null;
                const nameUser = brNameIsUser(), iconUser = brIconsAreUser();
                const web = opts.kind === 'web';
                if (nameUser && iconUser && !web) return null;
                let b = brState();
                if (!b || opts.fresh) { toast('Uygulamaya uygun isim ve simge hazırlanıyor...'); b = await brandSuggest(true, opts.variant || 0); }
                if (nameUser) b = Object.assign({}, b, { name: $('apkAppName').value.trim().slice(0, 24), appId: '' });
                else brSetName(b);
                const rec = Object.assign({}, b, { auto: true });
                const doIcons = !iconUser;
                if (doIcons) {
                    if (icLogo) { addIconsToProject(); }   // kullanıcı logo yüklediyse onu kullan (marka kaydı tutulmaz)
                    else { brWriteIcons(b); project.brand = rec; }
                }   // kullanıcının simgesi varsa marka kaydı tutulmaz (simgesine dokunulmaz)
                let webNotes = [];
                if (web && !iconUser) {
                    const vite = has(project.files, 'package.json') && /"vite"/.test(fileText('package.json'));
                    webNotes = brWebFiles(b, vite);
                }
                renderFiles(); scheduleSave(); brRefresh();
                return { brand: b, icons: doIcons, name: !nameUser, web: webNotes };
            } catch (e) { try { console.warn('brandEnsure', e); } catch (x) {} return null; }
        }
        /* --- panel --- */
        function brDrawPreview(b) {
            try {
                const o = brOpts(b), a = $('brPIcon'), s = $('brPSplash');
                if (a) { const g = a.getContext('2d'); g.clearRect(0, 0, a.width, a.height); g.save(); g.beginPath(); const r = a.width * 0.22; if (g.roundRect) g.roundRect(0, 0, a.width, a.height, r); else g.rect(0, 0, a.width, a.height); g.clip(); g.drawImage(drawIcon('icon', o), 0, 0, a.width, a.height); g.restore(); }
                if (s) { const g = s.getContext('2d'), sp = drawIcon('splash', o), w = s.width, h = s.height; g.clearRect(0, 0, w, h); const side = 2732, cw = Math.round(side * (w / h)); g.drawImage(sp, (side - cw) / 2, 0, cw, side, 0, 0, w, h); }
            } catch (e) {}
        }
        let brPending = null;
        function brRefresh() {
            const box = $('brInfo'); if (!box) return;
            const cur = brPending || brState();
            const user = brIconsAreUser();
            if (cur) {
                brDrawPreview(cur);
                box.textContent = '';
                const l1 = document.createElement('div'); l1.className = 'text-white font-semibold'; l1.textContent = cur.name; box.appendChild(l1);
                const l2 = document.createElement('div'); l2.className = 'text-gray-400 text-[11px]'; l2.textContent = cur.tag; box.appendChild(l2);
                const l3 = document.createElement('div'); l3.className = 'text-[11px] ' + (brPending ? 'text-amber-300' : 'text-emerald-300'); l3.textContent = (cur.src === 'ai' ? '✨ AI önerisi' : '🎨 Uygulama türüne göre otomatik') + (brPending ? ' · henüz projeye eklenmedi' : ' · projede'); box.appendChild(l3);
            } else {
                box.textContent = user ? 'Projede senin simgen var; ona dokunulmaz.' : 'Henüz öneri yok. "Öner" düğmesine bas.';
            }
        }
        async function brSuggestUi() {
            const b = $('brSugBtn'); if (b) b.disabled = true;
            try { toast(aiHasKeyNow() ? 'AI isim ve simge öneriyor...' : 'Uygulamana göre öneri hazırlanıyor...'); brPending = await brandSuggest(true, 0); brPal = 0; brRefresh(); }
            finally { if (b) b.disabled = false; }
        }
        let brPal = 0;
        function brVariantUi() {
            const base = brPending || brState() || brandInfer(0);
            brPal++;
            const cat = BR_CATS.find(c => c.k === base.cat) || BR_CATS[BR_CATS.length - 1];
            const pals = BR_CATS.filter(c => c.k !== 'genel').flatMap(c => c.pal);
            const pick = brPal % 3 === 0 ? cat.pal[brPal % cat.pal.length] : pals[(brPal * 5 + 3) % pals.length];
            brPending = Object.assign({}, base, { c1: pick[0], c2: pick[1], auto: true });
            brRefresh();
        }
        async function brApplyUi() {
            const b = brPending || brState() || brandInfer(0);
            if (brIconsAreUser() && !(await askConfirm('Simgeyi değiştir', 'Projede senin simgen var. Otomatik üretilenle değiştirilsin mi?', 'Değiştir'))) return;
            if (!brNameIsUser() || await askConfirm('Uygulama adı', 'Uygulama adı "' + b.name + '" olarak değiştirilsin mi?', 'Değiştir')) { brSetName(b); }
            project.brand = Object.assign({}, b, { auto: true });
            brWriteIcons(project.brand); brPending = null;
            renderFiles(); scheduleSave(); brRefresh(); updateIconPreview();
            toast('Ad, simge ve açılış ekranı projeye eklendi');
        }
        function brAutoToggle(el) { try { localStorage.setItem('codestudio_brauto', el.checked ? '1' : '0'); } catch (e) {} }
        setTimeout(() => { try { const c = $('brAuto'); if (c) c.checked = brAutoOn(); brRefresh(); } catch (e) {} }, 0);
