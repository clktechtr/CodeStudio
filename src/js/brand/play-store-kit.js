        /* ---------------- MAĞAZA KİTİ (Google Play) ---------------- */
        const ST_DIR = 'fastlane/metadata/android/tr-TR/', ST_LIM = { title: 30, short: 80, full: 4000 };
        const ST_FILES = { title: ST_DIR + 'title.txt', short: ST_DIR + 'short_description.txt', full: ST_DIR + 'full_description.txt' };
        const ST_ICON = ST_DIR + 'images/icon.png', ST_FEAT = ST_DIR + 'images/featureGraphic.png', ST_WF = '.github/workflows/store-assets.yml', ST_STEPS = 'store/PLAY-ADIMLARI.md';
        const ST_INTRO = {
            elektronik: 'Arduino, ESP32 gibi kartlarını telefonundan kumanda et, sensör verilerini canlı izle.', hava: 'Bulunduğun yerin hava durumunu hızlıca gör.', hesap: 'Günlük hesaplarını hızlı ve net şekilde yap.',
            gorev: 'Yapılacaklarını ve notlarını tek yerde topla, günün işlerini unutma.', oyun: 'Kısa sürede açılan, hemen oynanan bir oyun.', muzik: 'Müzik ve ses dinlemek için sade bir uygulama.', saglik: 'Sağlıkla ilgili günlük takiplerini kolayca kaydet.',
            finans: 'Gelir ve giderlerini takip ederek bütçeni kontrol altında tut.', sohbet: 'Hızlı ve sade bir mesajlaşma deneyimi.', harita: 'Yolunu bulmana ve yerleri görmene yardım eder.', saat: 'Zamanını ölçmene ve yönetmene yardım eder.',
            alisveris: 'Alışveriş listeni hazırla ve alışverişini kolaylaştır.', egitim: 'Her gün biraz daha öğrenmen için hazırlanmış bir uygulama.', kamera: 'Anları yakalamak ve görüntülerle çalışmak için bir uygulama.', genel: 'Telefonunda hızlı açılan, sade bir uygulama.'
        };
        function stCut(s, n, dots) {
            s = String(s || ''); if (n > 200) s = s.replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); else s = s.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s;
            const c = s.slice(0, dots ? n - 1 : n), i = c.lastIndexOf(' ');
            return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,;:\-–]+$/, '') + (dots ? '…' : '');
        }
        function stBrand() { const b0 = project.brand && project.brand.auto !== false ? project.brand : brandInfer(0); return Object.assign({}, b0, { name: legalName() }); }
        function stFeatures(d) {
            const f = [];
            if (d.hw) f.push('Bluetooth, USB ya da seri bağlantıyla cihazlara bağlanır');
            if (d.cam) f.push('Kamerayı kullanır (izin istendiğinde)');
            if (d.geo) f.push('Konum bilgisini kullanır (izin istendiğinde)');
            if (d.ai) f.push('Yapay zekâ desteği sunar');
            if (d.storage) f.push('Ayarların ve verilerin cihazında saklanır');
            if (has(project.files, legalDir() + 'sw.js')) f.push('İnternet olmadan da açılır');
            return f;
        }
        function stDetect() { let d; try { d = legalDetect(); } catch (e) { d = {}; } return d || {}; }
        function stGen() {
            const b = stBrand(), d = stDetect(), name = b.name || 'Uygulama', cat = (BR_CATS.find(c => c.k === b.cat) || BR_CATS[BR_CATS.length - 1]);
            const tag = String(b.tag || cat.tag || '').replace(/[.!?\s]+$/, ''), intro = ST_INTRO[cat.k] || ST_INTRO.genel, feats = stFeatures(d);
            const title = stCut(name, ST_LIM.title);
            const short = stCut((tag ? tag + '. ' : '') + intro, ST_LIM.short);
            const L = [name + (tag ? ' — ' + tag : ''), '', intro];
            if (feats.length) { L.push('', 'Neler sunar:'); feats.forEach(x => L.push('• ' + x)); }
            L.push('', d.net ? 'Gizlilik: Uygulama internete bağlanabilir; ayrıntılar gizlilik politikasında yazılıdır.' : 'Gizlilik: Uygulama internete veri göndermez; verilerin cihazında kalır.');
            const mail = legalMail(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) L.push('', 'İletişim: ' + mail);
            return { title, short, full: stCut(L.join('\n'), ST_LIM.full) };
        }
        function stState() {
            if (!project.store || typeof project.store !== 'object') project.store = { edited: false };
            return project.store;
        }
        function stValues() { const s = stState(), g = stGen(); return { title: s.title || g.title, short: s.short || g.short, full: s.full || g.full }; }
        function stSanitize(o) {
            if (!o || typeof o !== 'object') return null;
            const out = { edited: o.edited === true };
            ['title', 'short', 'full'].forEach(k => { if (typeof o[k] === 'string' && o[k].trim()) out[k] = String(o[k]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, ST_LIM[k]); });
            return out;
        }
        function stLoadFromFiles() { // kullanıcı dosyayı IDE'de elle değiştirdiyse onu kaynak kabul et
            const s = stState();
            ['title', 'short', 'full'].forEach(k => { const p = ST_FILES[k]; if (has(project.files, p)) { const t = String(project.files[p]).replace(/\n+$/, ''); if (t && t !== (s[k] || '')) { if (s[k] || s.edited) { s[k] = t.slice(0, ST_LIM[k]); s.edited = true; } else if (t !== stGen()[k]) { s[k] = t.slice(0, ST_LIM[k]); s.edited = true; } } } });
        }
        function stCheck(v) {
            const w = []; if (!v.title) w.push('Başlık boş'); if (v.title.length > ST_LIM.title) w.push('Başlık 30 karakteri aşıyor');
            if (!v.short) w.push('Kısa açıklama boş'); if (v.short.length > ST_LIM.short) w.push('Kısa açıklama 80 karakteri aşıyor');
            if (!v.full) w.push('Uzun açıklama boş'); if (v.full.length > ST_LIM.full) w.push('Uzun açıklama 4000 karakteri aşıyor');
            return w;
        }
        /* --- görseller --- */
        function stIconPng() {
            const c = document.createElement('canvas'); c.width = 512; c.height = 512;
            const g = c.getContext('2d'); g.drawImage(drawIcon('icon', brOpts(stBrand())), 0, 0, 512, 512);
            return c.toDataURL('image/png').split(',')[1];
        }
        function stFeaturePng() {
            const W = 1024, H = 500, b = stBrand(), o = brOpts(b), c = document.createElement('canvas'); c.width = W; c.height = H;
            const g = c.getContext('2d'), bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, brShade(b.c1, 0.55)); bg.addColorStop(1, brShade(b.c2, 0.75));
            g.fillStyle = bg; g.fillRect(0, 0, W, H);
            const s = 260, x = 90, y = (H - s) / 2, ic = drawIcon('icon', o);
            g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, s, s, 60); else g.rect(x, y, s, s); g.clip(); g.drawImage(ic, x, y, s, s); g.restore();
            g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
            const tx = x + s + 60, maxW = W - tx - 60, nm = b.name || 'Uygulama';
            const fs = brFitText(g, nm, maxW, 84, 40); g.font = '700 ' + fs + 'px system-ui, "Segoe UI", sans-serif'; g.fillText(nm, tx, H / 2 + 8);
            if (b.tag) { const ts = brFitText(g, b.tag, maxW, 38, 22); g.font = '500 ' + ts + 'px system-ui, "Segoe UI", sans-serif'; g.fillStyle = 'rgba(255,255,255,0.78)'; g.fillText(b.tag, tx, H / 2 + 8 + 58); }
            return c.toDataURL('image/png').split(',')[1];
        }
        /* --- ekran görüntüsü iş akışı --- */
        const STORE_SHOT_JS = String.raw`import { chromium } from 'playwright-core';
import fs from 'fs';
import crypto from 'crypto';
const url = process.env.SHOT_URL, out = process.env.OUT_DIR;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const shots = [], seen = new Set();
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3, colorScheme: scheme, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  await p.waitForTimeout(1500);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (const s of [0, 0.5, 1]) {
    await p.evaluate(y => window.scrollTo(0, y), Math.max(0, (h - 720) * s));
    await p.waitForTimeout(500);
    const b = await p.screenshot();
    const k = crypto.createHash('sha1').update(b).digest('hex');
    if (!seen.has(k)) { seen.add(k); shots.push(b); }
    if (h <= 760) break;
  }
  await ctx.close();
}
shots.slice(0, 8).forEach((b, i) => fs.writeFileSync(out + '/' + (i + 1) + '.png', b));
console.log('Ekran goruntusu sayisi: ' + Math.min(shots.length, 8));
if (shots.length < 2) console.log('UYARI: Play en az 2 ekran goruntusu ister; uygulaman tek gorunumlu.');
await browser.close();
`;
        function stShotsWorkflow() {
            const body = STORE_SHOT_JS.split('\n').map(l => l ? '          ' + l : l).join('\n');
            return '# CodeStudio tarafından üretildi. Play Store ekran görüntülerini (1080x2160) gerçek bir tarayıcıda üretir.\nname: Play Store gorselleri\non:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\njobs:\n  shots:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n' +
                '      - name: Uygulamayi derle ve sun\n        run: |\n          DIR=.\n          if [ -f package.json ] && grep -q \'"build"\' package.json; then\n            npm install --no-audit --no-fund\n            npm run build\n            DIR=dist; [ -d dist ] || DIR=build\n          fi\n          python3 -m http.server 4173 --directory "$DIR" > /dev/null 2>&1 &\n          sleep 2\n' +
                '      - name: Ekran goruntulerini al\n        run: |\n          OUT="$PWD/fastlane/metadata/android/tr-TR/images/phoneScreenshots"\n          mkdir -p .shots && cd .shots\n          npm init -y > /dev/null\n          npm install playwright-core@1.49.1 > /dev/null 2>&1\n          CH=$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)\n          if [ -z "$CH" ]; then npx playwright-core install --with-deps chromium; fi\n          cat > shots.mjs <<\'CSEOF\'\n' + body + '          CSEOF\n          SHOT_URL="http://localhost:4173/" OUT_DIR="$OUT" CHROME_PATH="$CH" node shots.mjs\n' +
                '      - uses: actions/upload-artifact@v4\n        with:\n          name: play-magaza-kiti\n          path: |\n            fastlane/\n            store/\n          if-no-files-found: warn\n';
        }
        function stPlaySteps(v) {
            const d = stDetect(), L = [];
            L.push('# Google Play yayın adımları (CodeStudio özeti)', '', 'Bu dosya bir yardımcı listedir. Formları Play Console\'da SEN doldurursun; aşağıdakiler projenden çıkarılan ÖNERİLERDİR, resmi yanıt değildir.', '');
            L.push('## 1. Hazırlık', '- [ ] Play Console geliştirici hesabı (tek seferlik ücretli)', '- [ ] "Uygulama oluştur" → ad: ' + v.title, '- [ ] İmzalı AAB: CodeStudio → İmzalı APK / AAB (anahtar yedeğini sakla!)', '');
            L.push('## 2. Mağaza girişi', '- [ ] Kısa/uzun açıklama: fastlane/metadata/android/tr-TR/ klasöründeki metinler', '- [ ] Simge 512x512: images/icon.png', '- [ ] Öne çıkan görsel 1024x500: images/featureGraphic.png', '- [ ] Telefon ekran görüntüleri (en az 2): CodeStudio → Mağaza kiti → "Ekran görüntülerini üret" sonrası Actions → Artifacts → play-magaza-kiti', '- [ ] Gizlilik politikası adresi: web yayınındaki privacy.html bağlantısı', '');
            L.push('## 3. Veri güvenliği formu için öneriler (kodundan tespit edilenler)');
            L.push('- İnternet kullanımı: ' + (d.net ? 'var (fetch/XHR bulundu)' : 'bulunamadı'));
            L.push('- Konum: ' + (d.geo ? 'kullanılıyor' : 'bulunamadı') + ' · Kamera/mikrofon: ' + (d.cam ? 'kullanılıyor' : 'bulunamadı'));
            L.push('- Yerel depolama: ' + (d.storage ? 'var (cihazda)' : 'bulunamadı') + ' · Analitik: ' + (d.analytics ? 'var (formda belirt)' : 'bulunamadı') + ' · Yapay zekâ servisi: ' + (d.ai ? 'var' : 'bulunamadı'));
            if (d.hosts && d.hosts.length) L.push('- Bağlanılan sunucular: ' + d.hosts.join(', '));
            L.push('- Üçüncü taraf servis veya kütüphane kullanıyorsan onların verilerini de forma yaz.', '');
            L.push('## 4. İçerik derecelendirme', '- Anketi dürüstçe doldur. Şiddet, kumar, kullanıcı içeriği paylaşımı varsa işaretle.', '', '## 5. Yayın', '- [ ] Önce "Dahili test" kanalına yükle, kendi telefonunda dene', '- [ ] Sonra Üretim → Yeni sürüm → AAB yükle → incelemeye gönder', '');
            return L.join('\n');
        }
        /* --- yazma --- */
        function stWrite(opts) {
            opts = opts || {}; const v = stValues(), done = [];
            if (opts.onlyMissing) { /* yalnızca eksikleri tamamla */ }
            const put = (p, t) => { if (opts.onlyMissing && has(project.files, p)) return; if (project.files[p] !== t) { putFile(p, t); } done.push(p); };
            put(ST_FILES.title, v.title + '\n'); put(ST_FILES.short, v.short + '\n'); put(ST_FILES.full, v.full + '\n');
            put(ST_STEPS, stPlaySteps(v)); put(ST_WF, stShotsWorkflow());
            project.bins = project.bins || {};
            if (!(opts.onlyMissing && has(project.bins, ST_ICON))) { project.bins[ST_ICON] = stIconPng(); done.push(ST_ICON); }
            if (!(opts.onlyMissing && has(project.bins, ST_FEAT))) { project.bins[ST_FEAT] = stFeaturePng(); done.push(ST_FEAT); }
            if (done.length) { renderFiles(); scheduleSave(); }
            return done;
        }
        function stEnsure() { try { if (!has(project.files, ST_FILES.title) || !has(project.bins || {}, ST_ICON)) stWrite({ onlyMissing: true }); } catch (e) {} }
        /* --- GitHub'da ekran görüntüsü --- */
        async function startStoreRun(token, base, branch) {
            ghPollSince = Date.now() - 60000;
            ghLog('Ekran görüntüsü iş akışı başlatılıyor...');
            for (let k = 0; k < 8; k++) {
                try { await ghApi(token, 'POST', base + '/actions/workflows/store-assets.yml/dispatches', { ref: branch }); return; }
                catch (e) {
                    if (e.status === 403) throw new Error('Derlemeyi başlatma izni yok: token\'da "Actions: Read and write" (klasik tokenda "workflow") izni gerekir.');
                    if (e.status !== 404 && e.status !== 422) throw e;
                    await ghSleep(window.__GH_POLL_MS || 3000);
                }
            }
            throw new Error('İş akışı başlatılamadı (dosya henüz görünmedi). Birkaç saniye sonra tekrar dene.');
        }
        async function stShots() {
            const token = await loadGhToken();
            if (!token) { stClose(); setBuildStep(2); return toast('Önce GitHub token\'ını kaydet'); }
            const m = /^([\w.-]+)\/([\w.-]+)$/.exec(($('ghRepo').value || '').trim());
            if (!m) { stClose(); setBuildStep(2); $('ghRepo').focus(); return toast('Depo adını "kullanici/depo" biçiminde yaz'); }
            stSaveUi(); const w = stCheck(stValues()); if (w.length) return toast(w[0]);
            stClose(); stWrite(); setBuildStep(3); $('ghLog').textContent = '';
            await pushToGitHub({ store: true });
        }
        /* --- AI ile iyileştirme --- */
        async function stAi() {
            if (!aiHasKeyNow()) return toast('Önce AI anahtarı ekle (AI sekmesi)');
            const b = stBrand(), d = stDetect(), btn = $('stAiBtn'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'Yazılıyor...';
            try {
                const prompt = 'Google Play mağaza metni yaz. SADECE tek bir JSON ver: {"title":"...","short":"...","full":"..."}\nKurallar: Türkçe; title en çok 30, short en çok 80, full en çok 1500 karakter; abartı ve yalan yok, yalnızca uygulamanın gerçekten yaptığı şeyler; "en iyi", "#1" gibi iddialar yok; emoji yok. Uygulama adı: ' + b.name + '. Slogan: ' + (b.tag || '') + '. Özellikler: ' + stFeatures(d).join('; ') + '.\nUygulama özeti:\n' + brDigest().replace(/\s+/g, ' ').slice(0, 2500);
                const r = await Promise.race([aiComplete({ purpose: 'magaza', system: 'Sen bir mağaza metni yazarısın. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.6, noFallback: false }), new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 40000))]);
                const j = brJson(r && r.text); if (!j || typeof j.title !== 'string' || typeof j.short !== 'string' || typeof j.full !== 'string') { aiQ('magaza', 'json_bozuk', false, { rid: r && r.rid }); throw new Error('AI yanıtı anlaşılamadı'); }
                aiQ('magaza', 'ok', true, { rid: r.rid });
                const s = stState(); s.title = stCut(j.title.replace(/[<>]/g, ''), 30); s.short = stCut(j.short.replace(/[<>]/g, ''), 80, true); s.full = stCut(j.full.replace(/[<>]/g, ''), 4000); s.edited = true;
                stFill(); scheduleSave(); toast('Metinler AI ile yenilendi; kontrol et');
            } catch (e) { toast('AI metni yazılamadı: ' + e.message); }
            btn.disabled = false; btn.textContent = old;
        }
        /* --- panel --- */
        function stCounts() { [['stTitle', 'stCntT', 30], ['stShort', 'stCntS', 80], ['stFull', 'stCntF', 4000]].forEach(([i, c, n]) => { const l = $(i).value.length, el = $(c); el.textContent = l + ' / ' + n; el.className = l > n ? 'text-red-300' : 'text-gray-400'; }); }
        function stFill() { const v = stValues(); $('stTitle').value = v.title; $('stShort').value = v.short; $('stFull').value = v.full; stCounts(); }
        function stSaveUi() {
            const s = stState(), v = { title: $('stTitle').value.trim(), short: $('stShort').value.trim(), full: $('stFull').value.trim() }, g = stGen();
            ['title', 'short', 'full'].forEach(k => { if (v[k] && v[k] !== g[k]) { s[k] = v[k]; s.edited = true; } else if (v[k] === g[k]) delete s[k]; });
            scheduleSave();
        }
        function stOpen() {
            stLoadFromFiles(); const p = $('storePanel'); p.classList.remove('hidden'); p.classList.add('flex');
            stFill(); $('stIcon').src = 'data:image/png;base64,' + stIconPng(); $('stFeat').src = 'data:image/png;base64,' + stFeaturePng();
            stStatus();
        }
        function stClose() { const p = $('storePanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function stStatus() {
            const box = $('stStatus'); box.textContent = ''; const w = stCheck({ title: $('stTitle').value.trim(), short: $('stShort').value.trim(), full: $('stFull').value.trim() });
            const add = (c, t) => { const d = document.createElement('div'); d.className = c; d.textContent = t; box.appendChild(d); };
            if (w.length) w.forEach(x => add('text-red-300', 'Sorun: ' + x)); else add('text-emerald-300', 'Tamam: metin uzunlukları Play sınırlarında');
            const have = has(project.files, ST_FILES.title) && has(project.bins || {}, ST_ICON);
            add(have ? 'text-emerald-300' : 'text-amber-300', have ? 'Tamam: mağaza dosyaları projede (fastlane/metadata/android/tr-TR/)' : 'Uyarı: mağaza dosyaları henüz projeye eklenmedi');
        }
        function stReset() { const s = stState(); ['title', 'short', 'full'].forEach(k => delete s[k]); s.edited = false; stFill(); stStatus(); scheduleSave(); toast('Metinler projeden yeniden önerildi'); }
        function stAddUi() { stSaveUi(); const w = stCheck(stValues()); if (w.length) { stStatus(); return toast(w[0]); } const d = stWrite(); stStatus(); toast(d.length ? d.length + ' mağaza dosyası projeye yazıldı' : 'Dosyalar zaten güncel'); }
