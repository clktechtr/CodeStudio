        /* ---------------- YAYIN ÖNCESİ KONTROL: anahtar taraması, gizlilik/şartlar, açılış (duman) testi ---------------- */
        const PREP_HDR = 'CodeStudio tarafından üretildi';
        const SEC_PATTERNS = [
            { k: 'Google API anahtarı', re: /AIza[0-9A-Za-z_\-]{35}/g },
            { k: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/g },
            { k: 'OpenAI / Anthropic / OpenRouter anahtarı', re: /\bsk-(?:proj-|or-v1-|ant-[a-z0-9]+-)?[A-Za-z0-9_\-]{24,}/g, needDigit: true },
            { k: 'Groq anahtarı', re: /\bgsk_[A-Za-z0-9]{20,}/g },
            { k: 'Supabase GİZLİ anahtar (service_role)', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, chk: v => { try { return JSON.parse(atob(v.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; } } },
            { k: 'Supabase gizli anahtar (sb_secret)', re: /\bsb_secret_[A-Za-z0-9_-]{16,}/g },
            { k: 'AWS erişim anahtarı', re: /\bAKIA[0-9A-Z]{16}\b/g },
            { k: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9\-]{10,}/g },
            { k: 'Stripe canlı anahtar', re: /\b[sr]k_live_[0-9a-zA-Z]{20,}/g },
            { k: 'Özel anahtar (PEM)', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, noRedact: true },
            { k: 'Şifreli veritabanı adresi', re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s:@'"`\/]+:([^\s@'"`]{3,})@[^\s'"`]+/g, grp: 1 },
            { k: 'Koda yazılmış şifre / anahtar', re: /\b(?:api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|auth[_-]?token|passw(?:or)?d|parola|şifre)\b['"]?\s*[:=]\s*['"]([^'"\s]{12,})['"]/gi, grp: 1, weak: true }
        ];
        const SEC_PLACEHOLDER = /^(?:x{4,}|\*{3,}|your|senin|buraya|ornek|örnek|example|changeme|change_me|test|demo|placeholder|<.*>|\$\{|\{\{|process\.env|import\.meta|os\.environ|[A-Z_]{6,}$)/i;
        const SEC_SKIP_FILE = /(?:^|\/)(?:node_modules|dist|\.git)\/|(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.min\.(?:js|css)$|^\.github\/workflows\//;
        const secAck = new Set();
        function secMask(v) { v = String(v); return v.length <= 8 ? v.slice(0, 2) + '…' : v.slice(0, 4) + '…' + v.slice(-2); }
        function secEntropyOk(v) { // ≥2 karakter sınıfı ve en az 5 farklı karakter (sıradan kelimeleri ele)
            const cls = (/[a-z]/.test(v) ? 1 : 0) + (/[A-Z]/.test(v) ? 1 : 0) + (/\d/.test(v) ? 1 : 0) + (/[^A-Za-z0-9]/.test(v) ? 1 : 0);
            return cls >= 2 && new Set(v.split('')).size >= 6;
        }
        function secScan(filesObj) {
            const out = [], f = filesObj || project.files;
            Object.keys(f).forEach(n => {
                if (SEC_SKIP_FILE.test(n)) return;
                const txt = filesObj ? String(f[n]) : String(fileText(n) || '');
                if (!txt || txt.length > 600000) return;
                const lines = txt.split('\n');
                lines.forEach((ln, i) => {
                    if (ln.length > 4000) return;
                    SEC_PATTERNS.forEach(p => {
                        p.re.lastIndex = 0;
                        let m;
                        while ((m = p.re.exec(ln))) {
                            const secret = p.grp ? m[p.grp] : m[0];
                            if (!secret) continue;
                            if (p.chk && !p.chk(secret)) continue;
                            if (p.needDigit && !/\d/.test(secret)) continue;
                            if (p.weak && (SEC_PLACEHOLDER.test(secret) || !secEntropyOk(secret))) continue;
                            if (p.grp && !p.weak && (SEC_PLACEHOLDER.test(secret))) continue;
                            const sig = n + ':' + (i + 1) + ':' + secMask(secret);
                            if (!out.some(x => x.sig === sig)) out.push({ file: n, line: i + 1, kind: p.k, secret, mask: secMask(secret), sig, noRedact: !!p.noRedact });
                        }
                    });
                });
            });
            return out;
        }
        function secRedact(list) {
            let n = 0;
            const byFile = {};
            list.filter(x => !x.noRedact).forEach(x => { (byFile[x.file] = byFile[x.file] || []).push(x); });
            Object.keys(byFile).forEach(file => {
                let t = String(fileText(file) || '');
                byFile[file].forEach(x => { if (x.secret && t.indexOf(x.secret) >= 0) { t = t.split(x.secret).join('BURAYA_ANAHTAR_YAZ'); n++; } });
                putFile(file, t);
            });
            renderFiles(); scheduleSave();
            return n;
        }
        function secSummary(list, max) {
            return list.slice(0, max || 6).map(x => '• ' + x.file + ':' + x.line + ' — ' + x.kind + ' (' + x.mask + ')').join('\n') + (list.length > (max || 6) ? '\n• ... ve ' + (list.length - (max || 6)) + ' tane daha' : '');
        }
        async function secGate() { // GitHub'a göndermeden önce; false → gönderme
            const list = secScan().filter(x => !secAck.has(x.sig));
            if (!list.length) return true;
            const r = await modal({ title: 'Kodda gizli anahtar var', msg: 'Bu dosyalar GitHub\'a gidecek ve (depo herkese açıksa) herkes okuyabilir:\n' + secSummary(list) + '\n\nÖnerim: anahtarı koddan çıkar. "Yer tutucuyla değiştir" onları BURAYA_ANAHTAR_YAZ ile değiştirir (anahtarı sonra uygulama ayarına / ortam değişkenine koyarsın).', buttons: [{ label: 'Gönderme' }, { label: 'Yer tutucuyla değiştir', primary: true }, { label: 'Yine de gönder' }] });
            if (r.index === 1) { const n = secRedact(list); const rest = secScan().filter(x => !secAck.has(x.sig)); toast(n + ' anahtar yer tutucuyla değiştirildi'); if (rest.length) { rest.forEach(x => secAck.add(x.sig)); toast('Elle silmen gereken ' + rest.length + ' anahtar daha var; yine de gönderiliyor'); } return true; }
            if (r.index === 2) { list.forEach(x => secAck.add(x.sig)); return true; }
            toast('Gönderim durduruldu'); return false;
        }
        /* --- gizlilik politikası + kullanım şartları --- */
        function legalMail() { try { return (localStorage.getItem('codestudio_legalmail') || '').trim(); } catch (e) { return ''; } }
        function legalAutoOn() { try { return localStorage.getItem('codestudio_legalauto') !== '0'; } catch (e) { return true; } }
        function legalDir() { return has(project.files, 'package.json') && /"vite"/.test(String(fileText('package.json'))) ? 'public/' : ''; }
        function legalDetect() {
            const names = Object.keys(project.files).filter(n => /\.(jsx?|tsx?|html?|py|mjs|ino)$/i.test(n) && !SEC_SKIP_FILE.test(n) && !/(^|\/)(privacy|terms)\.html$/.test(n));
            const txt = names.map(n => String(fileText(n) || '')).join('\n');
            const hosts = new Set(), libs = new Set();
            for (const m of txt.matchAll(/https?:\/\/([a-z0-9][a-z0-9.\-]*\.[a-z]{2,})/gi)) {
                const h = m[1].toLowerCase();
                if (/^(?:www\.w3\.org|schemas\.|localhost|127\.|github\.com|example\.|reactjs\.org|react\.dev|developer\.mozilla\.org|tailwindcss\.com)/.test(h)) continue;
                if (/^(?:cdn\.tailwindcss\.com|unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|esm\.sh|ajax\.googleapis\.com)$/.test(h)) libs.add(h); else hosts.add(h);
            }
            const perms = Array.from(document.querySelectorAll('.apkPerm:checked')).map(x => x.value);
            const ai = /generativelanguage|api\.openai|anthropic|groq\.com|openrouter|mistral|huggingface/i.test(txt);
            return {
                storage: /localStorage|sessionStorage|indexedDB/.test(txt), geo: /geolocation/.test(txt) || perms.indexOf('location') >= 0 || perms.some(p => /location|konum/i.test(p)),
                cam: /getUserMedia|mediaDevices|camera/i.test(txt) || perms.some(p => /camera|kamera|record_audio/i.test(p)), hw: /navigator\.(?:bluetooth|serial|usb)|CS_NATIVE/.test(txt),
                ai, analytics: /gtag\(|google-analytics|plausible|posthog|mixpanel|firebase/i.test(txt), net: /fetch\(|XMLHttpRequest|WebSocket|axios/.test(txt),
                hosts: Array.from(hosts).slice(0, 12), libs: Array.from(libs), perms
            };
        }
        function legalName() { const el = $('apkAppName'); const v = el ? el.value.trim() : ''; return (v && v !== 'ReactMobileApp') ? v : ((project.brand && project.brand.name) || project.name || 'Uygulama'); }
        function legalContact() {
            const m = legalMail();
            if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return escapeHtml(m);
            const r = (($('ghRepo') || {}).value || '').trim();
            return /^[\w.-]+\/[\w.-]+$/.test(r) ? 'GitHub deposundaki Issues bölümü: https://github.com/' + escapeHtml(r) + '/issues' : 'Uygulamayı yayınlayan kişi (iletişim bilgisi henüz yazılmadı)';
        }
        function legalPage(title, body) {
            const css = ':root{color-scheme:light dark;--bg:#fff;--fg:#1f2937;--mu:#6b7280;--ac:#4f46e5}@media(prefers-color-scheme:dark){:root{--bg:#0b1020;--fg:#e5e7eb;--mu:#9ca3af;--ac:#a5b4fc}}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:720px;margin:0 auto;padding:28px 18px 56px}h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.1rem;margin:28px 0 6px}p,li{margin:6px 0}small,.mu{color:var(--mu)}a{color:var(--ac)}';
            return '<' + '!-- ' + PREP_HDR + ' (silip yeniden üretebilirsin; kendin düzenlersen bu satırı sil, bir daha dokunulmaz) --' + '>\n<!DOCTYPE html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="index,follow">\n<title>' + escapeHtml(title) + '</title>\n<style>' + css + '</style>\n</head>\n<body>\n<main>\n' + body + '\n</main>\n</body>\n</html>\n';
        }
        function legalFiles() {
            const d = legalDetect(), name = escapeHtml(legalName()), date = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
            const li = a => a.map(x => '<li>' + x + '</li>').join('\n');
            const data = [], third = [];
            if (d.storage) data.push('<b>Cihazında saklanan bilgiler:</b> Uygulama, ayarlarını ve içeriklerini tarayıcının / telefonun yerel depolamasında (localStorage, IndexedDB) tutar. Bu bilgiler cihazından dışarı çıkmaz; uygulamayı silince ya da tarayıcı verisini temizleyince silinir.');
            if (d.geo) data.push('<b>Konum:</b> Uygulama konum özelliğini kullanabilir; bunun için senden izin istenir. İzni istediğin zaman cihaz ayarlarından kapatabilirsin.');
            if (d.cam) data.push('<b>Kamera / mikrofon:</b> Bu özellikleri kullanabilir; yalnızca senin iznin ve isteğinle çalışır.');
            if (d.hw) data.push('<b>Bluetooth / USB / seri port bağlantısı:</b> Bağladığın donanımla (örn. Arduino kartı) iletişim için kullanılır. Bu iletişim cihazın ile bağlı donanım arasındadır.');
            if (d.perms.length) data.push('<b>İstenen Android izinleri:</b> ' + escapeHtml(d.perms.join(', ')) + '.');
            if (!data.length) data.push('Uygulama kodunda kişisel veri toplayan bir özellik (konum, kamera, hesap, yerel depolama) tespit edilmedi.');
            if (d.ai) third.push('<b>Yapay zekâ hizmetleri:</b> Uygulama, bir yapay zekâ servisine gönderdiğin metinleri o servisin sunucusuna iletebilir. Bu servislerin kendi gizlilik politikaları geçerlidir.');
            if (d.analytics) third.push('<b>Kullanım ölçümü:</b> Uygulama anonim kullanım istatistiği hizmeti kullanıyor olabilir.');
            if (d.hosts.length) third.push('<b>Bağlandığı dış adresler:</b> ' + d.hosts.map(escapeHtml).join(', ') + '. Bu adreslere yapılan isteklerde IP adresin ve istenen içerik karşı sunucu tarafından görülebilir.');
            if (d.libs.length) third.push('<b>Kütüphane / yazı tipi sunucuları:</b> ' + d.libs.map(escapeHtml).join(', ') + ' (sayfa açılırken yüklenir; IP adresin teknik olarak bu sunucular tarafından görülebilir).');
            if (!third.length) third.push('Uygulama kodunda dış bir hizmete bağlanan çağrı tespit edilmedi.');
            const priv = '<h1>Gizlilik Politikası</h1>\n<p class="mu">' + name + ' · Son güncelleme: ' + date + '</p>\n<p>Bu sayfa, <b>' + name + '</b> uygulamasının hangi bilgileri nasıl kullandığını anlatır. Aşağıdaki liste uygulamanın kodu incelenerek hazırlanmıştır.</p>\n<h2>Hangi bilgiler kullanılır?</h2>\n<ul>\n' + li(data) + '\n</ul>\n<h2>Üçüncü taraflar</h2>\n<ul>\n' + li(third) + '\n</ul>\n<h2>Bilgilerin satılması</h2>\n<p>Bilgilerin üçüncü kişilere satılmaz.</p>\n<h2>Çocuklar</h2>\n<p>Uygulama 13 yaş altındaki çocuklardan bilerek kişisel bilgi toplamaz.</p>\n<h2>Hakların</h2>\n<p>Uygulamanın sakladığı verileri istediğin zaman silebilirsin (uygulama verilerini temizleyerek ya da uygulamayı kaldırarak). Bir sunucuda verin varsa silinmesini aşağıdaki adresten isteyebilirsin.</p>\n<h2>Değişiklikler</h2>\n<p>Bu politika güncellenebilir; en güncel hâli bu sayfadadır.</p>\n<h2>İletişim</h2>\n<p>' + legalContact() + '</p>';
            const terms = '<h1>Kullanım Şartları</h1>\n<p class="mu">' + name + ' · Son güncelleme: ' + date + '</p>\n<p><b>' + name + '</b> uygulamasını kullanarak aşağıdaki şartları kabul etmiş olursun.</p>\n<h2>Hizmetin kapsamı</h2>\n<p>Uygulama "olduğu gibi" sunulur. Kesintisiz veya hatasız çalışacağı garanti edilmez.</p>\n<h2>Sorumluluk</h2>\n<p>Uygulamanın kullanımından doğabilecek dolaylı zararlardan, yasaların izin verdiği ölçüde, uygulamayı yayınlayan sorumlu tutulamaz. Elektronik devre ve donanım bağlantılarında güvenlik önlemlerini almak kullanıcının sorumluluğundadır.</p>\n<h2>Kullanım kuralları</h2>\n<p>Uygulamayı yasalara aykırı amaçlarla, başkalarına zarar verecek biçimde ya da uygulamanın işleyişini bozacak şekilde kullanamazsın.</p>\n<h2>Değişiklikler</h2>\n<p>Şartlar güncellenebilir; uygulamayı kullanmaya devam etmen güncel şartları kabul ettiğin anlamına gelir.</p>\n<h2>İletişim</h2>\n<p>' + legalContact() + '</p>\n<p><small>Gizlilik Politikası için <a href="privacy.html">buraya</a> bak.</small></p>';
            return { 'privacy.html': legalPage('Gizlilik Politikası — ' + legalName(), priv), 'terms.html': legalPage('Kullanım Şartları — ' + legalName(), terms) };
        }
        function legalWrite() { // üretilmiş dosyaları yazar; kullanıcının kendi dosyasına dokunmaz. Yazılan yolları döndürür.
            const g = legalFiles(), dir = legalDir(), done = [], skipped = [];
            Object.keys(g).forEach(n => {
                const p = dir + n, cur = project.files[p];
                if (cur !== undefined && cur.indexOf(PREP_HDR) < 0) { skipped.push(p); return; }
                if (cur !== g[n]) putFile(p, g[n]);
                done.push(p);
            });
            return { done, skipped };
        }
        async function legalEnsure() {
            try { if (!legalAutoOn()) return null; const r = legalWrite(); renderFiles(); scheduleSave(); return r; } catch (e) { return null; }
        }
        /* --- açılış (duman) testi: pages.yml içine ikinci iş olarak eklenir --- */
        function prepSmokeOn() { try { return localStorage.getItem('codestudio_smoke') !== '0'; } catch (e) { return true; } }
        const SMOKE_JS = String.raw`import { chromium } from 'playwright-core';
const url = process.env.SITE_URL;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fails = [], warns = [];
let ok = false, code = 0;
for (let i = 0; i < 30; i++) {
  try { const r = await fetch(url, { redirect: 'follow' }); code = r.status; if (r.ok) { ok = true; break; } } catch (e) { code = 0; }
  await sleep(5000);
}
if (!ok) { console.log('SMOKE FAIL: Adres yanıt vermedi (HTTP ' + code + '): ' + url); process.exit(1); }
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage();
const origin = new URL(url).origin, errs = [], bad = [], cons = [];
p.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
p.on('console', m => { if (m.type() === 'error') cons.push(m.text().slice(0, 160)); });
p.on('response', r => { const u = r.url(); if (u.startsWith(origin) && r.status() >= 400 && !/favicon\.ico/.test(u)) bad.push(r.status() + ' ' + u); });
await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => errs.push('Sayfa yüklenemedi: ' + String(e.message).slice(0, 120)));
await p.waitForTimeout(1500);
const info = await p.evaluate(() => { const r = document.getElementById('root'); return { kids: document.body ? document.body.querySelectorAll('*').length : 0, text: ((document.body && document.body.innerText) || '').trim().length, root: r ? r.childElementCount : -1, w: document.documentElement.scrollWidth, vw: innerWidth, vp: !!document.querySelector('meta[name=viewport]'), title: document.title, desc: !!document.querySelector('meta[name=description]'), og: !!document.querySelector('meta[property="og:title"]') }; });
await p.screenshot({ path: 'smoke.png' }).catch(() => {});
if (info.kids < 5 || (info.text === 0 && info.root <= 0)) fails.push('Sayfa boş görünüyor (içerik çizilmedi)');
else if (info.root === 0) fails.push('React kök alanı (#root) boş: uygulama çalışmadı');
errs.forEach(e => fails.push('Çalışma hatası: ' + e));
bad.slice(0, 6).forEach(e => fails.push('Dosya bulunamadı: ' + e));
cons.slice(0, 3).forEach(e => warns.push('Konsol hatası: ' + e));
if (!info.vp) warns.push('Sayfada viewport meta etiketi yok (telefonda küçük görünür)');
if (info.w > info.vw + 4) warns.push('Telefon genişliğinde yatay taşma var');
if (!info.title) warns.push('Sayfa başlığı (title) yok');
if (!info.desc || !info.og) warns.push('Arama/paylaşım etiketleri eksik (description, og:title)');
const mf = await fetch(new URL('manifest.webmanifest', url)).catch(() => null);
if (!mf || !mf.ok) warns.push('manifest.webmanifest bulunamadı (ana ekrana eklenemez)');
const sw = await fetch(new URL('sw.js', url)).catch(() => null);
if (sw && sw.ok) {
  const ready = await p.evaluate(async () => { try { return !!(await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))])); } catch (e) { return false; } });
  if (!ready) warns.push('Service Worker etkinleşmedi (çevrimdışı çalışmaz)');
  else {
    await p.reload({ waitUntil: 'networkidle' }).catch(() => {});
    await ctx.setOffline(true);
    let off = false;
    try { await p.reload({ timeout: 15000 }); await p.waitForTimeout(500); off = await p.evaluate(() => !!document.body && document.body.querySelectorAll('*').length > 4); } catch (e) {}
    await ctx.setOffline(false);
    const cached = await p.evaluate(async () => (await caches.keys()).length).catch(() => 0);
    if (off && cached > 0) console.log('SMOKE OK: çevrimdışı açılış çalışıyor'); else warns.push('İnternet yokken sayfa açılmadı (çevrimdışı önbellek çalışmıyor)');
  }
}
for (const w of warns) console.log('SMOKE WARN: ' + w);
await b.close();
if (fails.length) { for (const f of fails) console.log('SMOKE FAIL: ' + f); process.exit(1); }
console.log('SMOKE OK: ' + url + ' (' + info.kids + ' öğe, başlık: ' + info.title + ')');
`;
        function prepSmokeJob() {
            const body = SMOKE_JS.split('\n').map(l => l ? '          ' + l : l).join('\n');
            return '\n  smoke:\n    needs: deploy\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - name: Yayını açılış testinden geçir\n        env:\n          SITE_URL: ${{ needs.deploy.outputs.page_url }}\n        run: |\n          mkdir -p .smoke && cd .smoke\n          npm init -y > /dev/null\n          npm install playwright-core@1.49.1 > /dev/null 2>&1\n          CH=$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)\n          if [ -z "$CH" ]; then npx playwright-core install --with-deps chromium; fi\n          cat > smoke.mjs <<\'CSEOF\'\n' + body + '          CSEOF\n          CHROME_PATH="$CH" node smoke.mjs\n      - uses: actions/upload-artifact@v4\n        if: always()\n        with:\n          name: acilis-ekran-goruntusu\n          path: .smoke/smoke.png\n          if-no-files-found: ignore\n';
        }
        function prepWithSmoke(yml) {
            if (!prepSmokeOn() || /\n  smoke:\n/.test(yml)) return yml;
            const needle = '    steps:\n      - uses: actions/checkout@v4\n';
            if (yml.split(needle).length !== 2) return yml;
            yml = yml.replace(needle, () => '    outputs:\n      page_url: ${{ steps.deployment.outputs.page_url }}\n' + needle);
            return yml.replace(/\n*$/, '\n') + prepSmokeJob();
        }
        /* --- panel --- */
        function prepChecks() {
            const f = project.files, items = [], add = (lvl, t) => items.push({ lvl, t });
            if (project.i18n && has(f, 'cs-i18n.js')) { const mm = mlMissing(); if (mm && mm.err) add('warn', 'Çeviri dosyası bozuk: ' + mm.err); else if (mm) { const bad = Object.keys(mm.langs).filter(l => mm.langs[l].missing.length || mm.langs[l].badPh.length); if (!mm.keys) add('warn', 'Çok dillilik eklendi ama sözlükte hiç metin yok; uygulama yazıları henüz çevrilmedi.'); else if (bad.length) add('warn', 'Eksik/hatalı çeviri: ' + bad.map(l => ML_LANGS[l] + ' (' + (mm.langs[l].missing.length + mm.langs[l].badPh.length) + ')').join(', ') + '. Çok dillilik panelinden AI ile tamamlatabilirsin.'); else add('ok', 'Çeviriler tam (' + project.i18n.langs.length + ' dil, ' + mm.keys + ' metin).'); } }
            if (project.rel && has(f, 'cs-update.js')) { if (rnStale()) add('warn', 'Sürüm notu eski: ' + project.rel.version + ' sürümünden sonra proje değişti. Kullanıcılar yenilikleri görsün diye Sürüm notları panelinden yeni sürüm hazırla.'); else add('ok', 'Sürüm ' + project.rel.version + ' notları güncel.'); }
            const app = has(f, 'index.html') || ['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x));
            add(app ? 'ok' : 'bad', app ? 'Yayınlanacak uygulama projede var' : 'Projede yayınlanacak uygulama yok (index.html ya da App.jsx gerekir)');
            const sec = secScan();
            add(sec.length ? 'bad' : 'ok', sec.length ? sec.length + ' gizli anahtar / şifre bulundu:\n' + secSummary(sec, 4) : 'Koda yazılmış gizli anahtar bulunamadı');
            const dir = legalDir(), hasLegal = has(f, dir + 'privacy.html') && has(f, dir + 'terms.html');
            add(hasLegal ? 'ok' : 'warn', hasLegal ? 'Gizlilik politikası ve kullanım şartları sayfaları var' : 'Gizlilik politikası / kullanım şartları sayfaları yok (mağazalar ister)');
            if (hasLegal && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(legalMail())) add('warn', 'Gizlilik sayfasında iletişim e-postası yok; aşağıya yazıp sayfaları yeniden üret');
            { const man = has(f, dir + 'manifest.webmanifest'), sw = has(f, dir + 'sw.js');
              add(man && sw ? 'ok' : 'warn', man && sw ? 'Çevrimdışı çalışma ve ana ekrana ekleme hazır (service worker + manifest)' : 'Çevrimdışı çalışma / ana ekrana ekleme eksik (Web paketi ekle ile gelir)');
              const hh = has(f, 'index.html') ? String(fileText('index.html')) : '';
              add(/og:title/.test(hh) && /name=["']description["']/.test(hh) ? 'ok' : 'warn', /og:title/.test(hh) && /name=["']description["']/.test(hh) ? 'Arama ve paylaşım etiketleri (açıklama, og:image) var' : 'Arama / paylaşım etiketleri eksik (açıklama, og:image)');
              const extra = ['robots.txt', '404.html', 'indir.html'].filter(n => !has(f, dir + n));
              add(extra.length ? 'warn' : 'ok', extra.length ? 'Şunlar yok: ' + extra.join(', ') : 'robots.txt, 404 sayfası ve kurulum sayfası (QR) var'); }
            if (has(f, 'index.html')) {
                const h = String(fileText('index.html'));
                if (!/<title[\s>][^<]+/i.test(h)) add('warn', 'index.html içinde sayfa başlığı (<title>) yok');
                if (!/name=["']viewport["']/i.test(h)) add('warn', 'index.html içinde viewport meta etiketi yok (telefonda küçük görünür)');
                const missing = [];
                for (const m of h.matchAll(/(?:src|href)=["']([^"'#?]+)[^"']*["']/gi)) {
                    const u = m[1].trim();
                    if (!u || /^(?:[a-z][a-z0-9+.\-]*:|\/\/)/i.test(u) || /\/$/.test(u)) continue;
                    const p = u.replace(/^\.?\//, '');
                    if (!(has(f, p) || has(project.bins || {}, p) || has(f, 'public/' + p) || has(project.bins || {}, 'public/' + p))) missing.push(u);
                }
                add(missing.length ? 'bad' : 'ok', missing.length ? 'index.html şu dosyalara bağlanıyor ama projede yok: ' + Array.from(new Set(missing)).slice(0, 4).join(', ') : 'index.html içindeki yerel bağlantılar tamam');
            }
            const big = Object.keys(project.bins || {}).filter(n => project.bins[n].length * 0.75 > 8 * 1024 * 1024);
            add(big.length ? 'warn' : 'ok', big.length ? 'Çok büyük görsel/dosya var (8 MB üstü): ' + big.slice(0, 3).join(', ') : 'Dosya boyutları makul');
            const b = project.brand && project.brand.auto !== false ? project.brand : null;
            add('ok', b ? 'Ad ve simge otomatik üretildi: ' + b.name : (has(project.bins || {}, 'assets/icon-only.png') ? 'Kendi simgen kullanılacak' : 'Simge yayın sırasında otomatik üretilecek'));
            add(prepSmokeOn() ? 'ok' : 'warn', prepSmokeOn() ? 'Yayından sonra otomatik açılış testi açık' : 'Otomatik açılış testi kapalı');
            let qa = []; try { qa = qaScan(f, project.bins); qaItems(qa).forEach(x => items.push(x)); } catch (e) {}
            return { items, sec, qa };
        }
        function prepOpen() {
            const p = $('prepPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            $('prepMail').value = legalMail(); $('prepSmoke').checked = prepSmokeOn(); $('prepLegalAuto').checked = legalAutoOn(); $('prepWebAuto').checked = wpAutoOn();
            prepRun();
        }
        function prepClose() { const p = $('prepPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function prepRun() {
            const r = prepChecks(), box = $('prepList'); box.textContent = '';
            r.items.forEach(x => {
                const d = document.createElement('div');
                d.className = 'flex gap-2 ' + (x.lvl === 'ok' ? 'text-emerald-300' : x.lvl === 'warn' ? 'text-amber-300' : 'text-red-300');
                const ic = document.createElement('span'); ic.textContent = x.lvl === 'ok' ? '✓' : x.lvl === 'warn' ? '!' : '✗'; ic.className = 'shrink-0 w-4 text-center font-bold'; ic.setAttribute('aria-hidden', 'true');
                const tx = document.createElement('span'); tx.className = 'whitespace-pre-wrap min-w-0'; tx.textContent = (x.lvl === 'ok' ? 'Tamam: ' : x.lvl === 'warn' ? 'Uyarı: ' : 'Sorun: ') + x.t;
                d.appendChild(ic); d.appendChild(tx); box.appendChild(d);
            });
            $('prepRedactBtn').classList.toggle('hidden', !r.sec.some(x => !x.noRedact));
            $('prepQaFixBtn').classList.toggle('hidden', !(r.qa && r.qa.length)); try { $('prepImgBtn').classList.toggle('hidden', !imgCandidates().length); } catch (e) {}
            const rp = (($('ghRepo') || {}).value || '').trim().split('/');
            $('prepUrl').textContent = rp.length === 2 && rp[0] && rp[1] ? 'Yayınlanınca adresler (GitHub Pages açıkken): https://' + rp[0].toLowerCase() + '.github.io/' + rp[1] + '/privacy.html  ·  …/terms.html. Play Store\'da "Gizlilik politikası" alanına privacy.html adresini yaz.' : 'Depo adını yazınca gizlilik sayfasının adresi burada görünür.';
            return r;
        }
        function prepSetMail(el) { try { localStorage.setItem('codestudio_legalmail', el.value.trim()); } catch (e) {} }
        function prepSetSmoke(el) { try { localStorage.setItem('codestudio_smoke', el.checked ? '1' : '0'); } catch (e) {} const wf = '.github/workflows/pages.yml'; if (has(project.files, wf) && /^name: Web Yayını/.test(project.files[wf])) { putFile(wf, makePagesWorkflow(/"vite"/.test(String(project.files['package.json'] || '')) ? 'vite' : 'plain')); scheduleSave(); } prepRun(); }
        function prepSetWebAuto(el) { try { localStorage.setItem('codestudio_webpack', el.checked ? '1' : '0'); } catch (e) {} }
        async function prepAddWeb() {
            prepSetMail($('prepMail'));
            await brandEnsure({ kind: 'web', force: true });
            legalWrite();
            const r = wpWrite(); renderFiles(); scheduleSave();
            toast('Web paketi hazır: ' + r.done.length + ' dosya eklendi/güncellendi' + (r.site ? '' : ' (site adresi bilinmediği için sitemap yazılmadı)'));
            if (r.skipped.length) toast('Dokunulmadı (kendi dosyan): ' + r.skipped.join(', '));
            prepRun();
        }
        function prepSetLegalAuto(el) { try { localStorage.setItem('codestudio_legalauto', el.checked ? '1' : '0'); } catch (e) {} }
        function prepAddLegal() {
            prepSetMail($('prepMail'));
            const r = legalWrite(); renderFiles(); scheduleSave();
            toast(r.done.length ? 'Gizlilik ve şartlar sayfaları eklendi (' + r.done.join(', ') + ')' : 'Dosyalar senin yazdıkların; dokunulmadı');
            if (r.skipped.length) toast('Dokunulmadı (kendi dosyan): ' + r.skipped.join(', '));
            prepRun();
        }
        function prepRedact() {
            const n = secRedact(secScan());
            toast(n ? n + ' anahtar yer tutucuyla değiştirildi' : 'Otomatik değiştirilebilecek anahtar yok'); prepRun();
        }
