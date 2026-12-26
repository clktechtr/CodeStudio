        /* ---------------- TEK CÜMLEYLE UYGULAMA (SİHİRBAZ) ---------------- */
        function wizChip(t) { document.getElementById('wizIdea').value = t; }
        function wizStatus(t) { document.getElementById('wizStatus').textContent = t; }
        const PLATFORMS = {
            apk: { hint: 'Telefona kurulabilen APK. Üretince "APK\'ya dönüştür" ile derleyebilirsin.', type: 'react', next: "📱 APK'ya dönüştür →" },
            web: { hint: 'Herkese açık bir internet adresi ve QR kod. APK\'dan çok daha hızlı ve kolay.', type: 'html', next: '🌐 Web olarak yayınla →' },
            sensor: { hint: 'Arduino/ESP32 sensör paneli. Sol menüdeki 🔌 hazır şablonlardan başla; kart bağlantısı web\'de Chrome ile, APK\'da ise Bluetooth ve USB (OTG) için otomatik eklenen eklentilerle çalışır.', type: 'html', next: '🌐 Web olarak yayınla →' },
            game: { hint: '2D oyun: menü, bölümler, skor tablosu ve ses hazır gelir. Web olarak ya da APK olarak yayınlanır; sahne düzenleyiciden elinle ayarlanır.', type: 'html', next: '🎮 Oyunu yayınla →' },
            desktop: { hint: 'Windows / Mac / Linux programı. Üretince "Masaüstü programı derle" ile bulutta paketlenir; Windows için tek tıkla açılan .exe çıkar.', type: 'html', next: '🖥️ Masaüstü programı yap →' }
        };
        let platform = 'apk';
        try { const p = localStorage.getItem('codestudio_platform'); if (p && PLATFORMS[p]) platform = p; } catch (e) {}
        function setPlatform(p, init) {
            if (!PLATFORMS[p]) return;
            platform = p;
            try { localStorage.setItem('codestudio_platform', p); } catch (e) {}
            Object.keys(PLATFORMS).forEach(k => {
                const b = document.getElementById('platBtn-' + k);
                if (b) b.className = 'py-2 rounded-lg border ' + (k === p ? 'bg-pink-600 border-pink-400 text-white font-semibold' : 'bg-vscode-bg border-vscode-border text-gray-300');
            });
            document.getElementById('platHint').textContent = PLATFORMS[p].hint;
            const wt = document.getElementById('wizType'); if (wt && !init) wt.value = PLATFORMS[p].type;
            const nx = document.getElementById('wizNext'); if (nx) nx.textContent = PLATFORMS[p].next;
            const bb = document.getElementById('bwBtns');
            if (bb) { const ord = { apk: 0, web: 1, desktop: 2 }, first = p === 'desktop' ? 'desktop' : p === 'apk' ? 'apk' : 'web'; ['apk', 'web', 'desktop'].forEach(k => { document.getElementById({ apk: 'ghOneClick', web: 'ghWebBtn', desktop: 'ghDesktopBtn' }[k]).style.order = k === first ? 0 : ord[k] + 1; }); }
        }
        function goPublish() {
            switchTab('apkBuilder');
            if (!wzTarget) wzSetTarget(({ apk: 'apk', web: 'web', desktop: 'desktop', sensor: 'web', game: 'web' })[platform] || 'web', true);
            setBuildStep(wzSteps()[1]);
        }
        function ensureWebReactFiles() { ensureApkFiles(true); }

        /* APK içinde Bluetooth/USB: uygulama window.CS_NATIVE kullanıyorsa eklentileri projeye ekler */
        const NATIVE_HW_JS = "// Telefonda (APK) Bluetooth LE ve USB (OTG) için Capacitor eklentilerini web koduna açar.\n// Web / masaüstünde isNative false olur ve tarayıcı API'leri kullanılır.\nimport { Capacitor } from '@capacitor/core';\nimport { BleClient } from '@capacitor-community/bluetooth-le';\nimport { UsbSerial } from 'capacitor-plugin-usb-serial';\n\nwindow.CS_NATIVE = { isNative: Capacitor.isNativePlatform(), BleClient, UsbSerial };\n";
        const NATIVE_HW_DEPS = { '@capacitor/core': '^7.0.0', '@capacitor-community/bluetooth-le': '^7.3.2', 'capacitor-plugin-usb-serial': '^0.0.6' };
        function appUsesNativeHw() {
            return Object.keys(project.files).some(n => /\.(jsx?|tsx?)$/.test(n) && /CS_NATIVE/.test(fileText(n) || ''));
        }
        function ensureNativeHw() {
            if (!has(project.files, 'package.json') || !/"vite"/.test(fileText('package.json')) || !appUsesNativeHw()) return false;
            if (!has(project.files, 'src/native-hw.js')) putFile('src/native-hw.js', NATIVE_HW_JS);
            const mainName = ['src/main.jsx', 'src/main.tsx'].find(n => has(project.files, n));
            if (mainName && !/native-hw/.test(fileText(mainName))) putFile(mainName, "import './native-hw.js';\n" + fileText(mainName));
            try {
                const pj = JSON.parse(fileText('package.json'));
                pj.dependencies = pj.dependencies || {};
                let ch = false;
                Object.keys(NATIVE_HW_DEPS).forEach(k => { if (!pj.dependencies[k]) { pj.dependencies[k] = NATIVE_HW_DEPS[k]; ch = true; } });
                if (ch) putFile('package.json', JSON.stringify(pj, null, 2));
            } catch (e) {}
            return true;
        }
        function makePagesWorkflow(mode) { return prepWithSmoke(makePagesWorkflowBase(mode)); }
        function makePagesWorkflowBase(mode) {
            { const dc = depCfg(); if (dc && dc.front && dc.front !== 'none' && dc.kind !== 'front' && has(project.files, 'cs-build.sh')) return depPagesWorkflow(mode); }
            const build = mode === 'vite' ? `      - uses: actions/setup-node@v4
        with:
          node-version: 22
${tsStep()}      - name: Bağımlılıkları kur ve siteyi derle
        run: |
          npm install
          npm run build
` : `${tsFiles().length ? '      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n' + tsStep() : ''}      - name: Site dosyalarını hazırla
        run: |
          mkdir _site
          tar --exclude=./_site --exclude=./.git --exclude=./.github --exclude=./node_modules -cf - . | tar -xf - -C _site
          touch _site/.nojekyll
`;
            return `name: Web Yayını (GitHub Pages)
on:
  push:
    branches: [ main ]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
${build}      - uses: actions/upload-pages-artifact@v3
        with:
          path: ${mode === 'vite' ? 'dist' : '_site'}
      - id: deployment
        uses: actions/deploy-pages@v4
`;
        }
        async function publishWeb(btnId) {
            if (ghBusy) { toast('⏳ Şu an bir GitHub işlemi devam ediyor…'); return; }
            const token = await loadGhToken();
            if (!token) { setBuildStep(2); return toast('Önce GitHub token\'ını kaydet'); }
            if (!/^[\w.-]+\/[\w.-]+$/.test((document.getElementById('ghRepo').value || '').trim())) { setBuildStep(2); document.getElementById('ghRepo').focus(); return toast('Depo adını "kullanici/depo" biçiminde yaz'); }
            const f = project.files;
            const hasPkg = has(f, 'package.json');
            const reactApp = ['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x));
            let mode;
            if (hasPkg && /"vite"/.test(f['package.json'])) mode = 'vite';
            else if (!hasPkg && reactApp) { ensureWebReactFiles(); mode = 'vite'; }
            else if (has(f, 'index.html')) mode = 'plain';
            else { setBuildStep(1); return toast('Projede yayınlanacak bir uygulama yok. Önce AI ile bir uygulama üret.'); }
            try { ensureDataImports(); ufEnsureImports(); rnEnsureImports(); mlEnsureImports(); thEnsureImports(); } catch (e) {}
            setBuildStep(3);
            const activeBtn = btnId || 'ghWebBtn';
            try { ghSetBusy(true, activeBtn, 'Yayın dosyaları hazırlanıyor…'); ghStatus('running', 'Yayın dosyaları hazırlanıyor…'); } catch (e) {}
            try {
                await brandEnsure({ kind: 'web' });
                await legalEnsure();
                await wpEnsure();
                const wf = '.github/workflows/pages.yml';
                if (!has(f, wf) || /^name: Web Yayını/.test(f[wf])) putFile(wf, makePagesWorkflow(mode));
                renderFiles(); scheduleSave();
            } finally {
                try { ghSetBusy(false); } catch (e) {}
            }
            await pushToGitHub({ web: true, btnId: activeBtn });
        }

        function wizSystem(type, vite, target) {
            return 'Sen CodeStudio mobil IDE\'sinin uygulama üreticisisin. Kullanıcının tek cümlelik isteğinden EKSİKSİZ, çalışan, şık görünümlü, telefon ekranına uygun bir mobil uygulama yaz.\n' +
                'KURALLAR:\n' + (wizHw ? HW_APP_RULE : '') + '- Cevabın SADECE tek bir kod bloğu olsun, başka açıklama yazma. Bloğun açılış satırı: ' + AI_FENCE + (type === 'html' && !vite ? 'html' : 'jsx') + ' file:' + target + '\n' +
                (vite ? '- Normal React: "import React from \'react\';" ile başla, "export default function App()" kullan. Tailwind CSS sınıfları kullanabilirsin. Harici paket kullanma.\n'
                      : type === 'html' ? '- Tek bir HTML dosyası: <!DOCTYPE html> ile başla; CSS ve JavaScript dosyanın içinde olsun. Tailwind için <script src="https://cdn.tailwindcss.com"><\/script> kullanabilirsin.\n'
                      : '- Tek dosya React: "import"/"export" KULLANMA; React\'i global kullan (React.useState, React.useEffect). Stil için Tailwind CSS sınıfları kullan. Dosyanın sonunda ReactDOM.createRoot(document.getElementById("root")).render(<App />); satırı olsun. Harici paket ya da CDN kütüphanesi kullanma.\n') +
                (platform === 'web' ? '- Bu bir WEB SİTESİ/uygulaması: hem telefonda hem bilgisayar ekranında düzgün görünsün (responsive).\n' : '') +
                (platform === 'sensor' ? '- Bu bir SENSÖR PANELİ: canlı değer kartları, geçmiş grafiği (canvas/SVG), "Bağlan" düğmesi (Web Serial navigator.serial veya Web Bluetooth varsa dene; yoksa ya da bağlanılamazsa SANAL/rastgele veriyle çalış ve bunu ekranda belirt). Hata fırlatma.\n' : '') +
                '- Arayüz Türkçe, koyu tema, büyük dokunma alanları, sade ve şık olsun.\n- Performans: durumu onu kullanan bileşende tut, büyük ekranı küçük bileşenlere böl (liste elemanlarında React.memo + benzersiz key, pahalı hesapta React.useMemo); aynı veriyi tekrar tekrar çekme.\n- Veri saklaman gerekirse localStorage\'ı try/catch içinde kullan (erişilemezse bellekte tut).\n- Tarayıcıda bulunmayan donanım özelliği gerekirse (fener gibi) güvenli bir alternatif yap (ör. ekranı ışık olarak kullan); hata fırlatma.\n- Kodun içine Türkçe açıklama satırları ekle. Kodun TAMAMINI ver, parça verme.';
        }
        async function aiWizard(fresh) {
            const idea = document.getElementById('wizIdea').value.trim();
            if (!idea) return toast('Ne yapmak istediğini yaz');
            if (platform === 'game') return gmFromIdea(idea);
            if (!aiHasKeyNow()) {
                wizStatus('Önce aşağıdan ücretsiz AI anahtarını bağla (3 adım, bir kez).');
                document.getElementById('aiHelp').open = true;
                document.getElementById('aiProvider').scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            if (aiBusy || fixBusy) return;
            const planNow = wizPlanPending; wizPlanPending = null;
            if (fresh !== true) {
                const b0 = pmBlank(idea, document.getElementById('wizType').value === 'html' ? 'html' : 'jsx');
                if (!(await pmNew({ name: b0.name, files: b0.files, active: b0.active, ph: b0.ph }))) return;
            }
            if (planNow) { project.plan = planNow; scheduleSave(); planShowSync(); }
            const btn = document.getElementById('wizBtn');
            const type = document.getElementById('wizType').value;
            const vite = has(project.files, 'package.json') && has(project.files, 'src/App.jsx');
            const target = vite ? 'src/App.jsx' : type === 'html' ? 'index.html' : (has(project.files, 'src/App.jsx') ? 'src/App.jsx' : 'App.jsx');
            wizHw = hwWanted(idea) && platform !== 'game';
            const NS = wizHw ? 4 : 3;
            aiBusy = true; btn.disabled = true; btn.textContent = 'AI yazıyor...';
            wizStatus('1/3  AI uygulamanın kodunu yazıyor (10-40 sn sürebilir)...');
            try {
                const r = await aiComplete({ purpose: 'sihirbaz', system: wizSystem(type, vite, target), turns: [{ role: 'user', text: idea + (project.plan && project.plan.onay ? '\n\n' + planPrompt(project.plan) : '') }], temperature: 0.6 });
                const codes = aiParse(r.text).filter(p => p.t === 'code').sort((a, b) => b.v.length - a.v.length);
                if (!codes.length) throw new Error('AI kod vermedi. Cümleni biraz daha açıklayıp tekrar dene.');
                wizStatus('2/3  Kod ' + target + ' dosyasına yazılıyor...');
                aiMsgs.push({ role: 'user', text: 'Tek cümleyle uygulama: ' + idea });
                aiMsgs.push({ role: 'model', text: 'Uygulamayı ' + target + ' dosyasına yazdım (' + r.model + ').' });
                aiSaveChat(); aiRenderChat();
                aiBusy = false;
                aiApplyFiles(await FILE_POLICY.gate([{ path: target, v: codes[0].v }]));
                pmPrunePlaceholder();
                wizWatch = { until: Date.now() + 25000, left: 1 };
                switchTab('preview');
                let hwNote = '';
                if (wizHw) {
                    wizStatus('4/4  Arduino kodu ve bağlantı şeması (DEVRE.md) hazırlanıyor… (20-60 sn)');
                    try {
                        aiBusy = true; const h = await hwGenerate(idea, codes[0].v, target); aiBusy = false;
                        if (h.files.length) { aiApplyFiles(await FILE_POLICY.gate(h.files)); hwNote = ' Cihaz kodu ve devre şeması: ' + h.files.map(f => f.path).join(', ') + '.'; aiMsgs.push({ role: 'model', text: 'Cihaz yazılımı ve bağlantı şemasını ayrı dosyalara yazdım: ' + h.files.map(f => f.path).join(', ') + ' (' + h.model + ').' }); aiSaveChat(); aiRenderChat(); }
                        else hwNote = ' (Cihaz kodu üretilemedi; AI sohbetine "Arduino kodunu ve pin bağlantılarını ayrı dosya olarak yaz" yazabilirsin.)';
                    } catch (e) { aiBusy = false; hwNote = ' (Cihaz kodu yazılamadı: ' + String(e.message || e).slice(0, 100) + '. AI sohbetine "Arduino kodunu ve pin bağlantılarını ayrı dosya olarak yaz" yaz.)'; }
                    renderFiles();
                }
                wizStatus((NS) + '/' + NS + '  ✓ Hazır! Önizleme açıldı.' + hwNote + ' ' + ' Beğenmezsen "Son AI değişikliğini geri al" ile eski hâline dön.');
            } catch (e) {
                wizStatus('✗ ' + (e.message || e));
            } finally { aiBusy = false; btn.disabled = false; btn.textContent = 'Uygulamayı Üret ve Çalıştır'; }
        }

        /* ---------------- SÜRÜM GEÇMİŞİ ---------------- */
        const VER_KEY = 'codestudio_versions';
        let versions = [];
        try { const v = JSON.parse(localStorage.getItem(VER_KEY) || '[]'); if (Array.isArray(v)) versions = v.filter(x => x && x.files && typeof x.files === 'object'); } catch (e) {}
        function saveVersions() {
            while (versions.length > 40) versions.shift();
            for (;;) {
                try { localStorage.setItem(VER_KEY, JSON.stringify(versions)); return; }
                catch (e) { if (versions.length <= 1) return; versions.shift(); }
            }
        }
        function snapshotVersion(label, force) {
            try {
                const files = {};
                Object.keys(project.files).forEach(n => { files[n] = fileText(n); });
                const last = versions[versions.length - 1];
                if (!force && last && last.name === project.name && JSON.stringify(last.files) === JSON.stringify(files)) return;
                let bins = null; try { const bk = Object.keys(project.bins || {}); if (bk.length && bk.reduce((a, k) => a + project.bins[k].length, 0) < 300000) { bins = {}; bk.forEach(k => { bins[k] = project.bins[k]; }); } } catch (e) {}
                versions.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), label: String(label || '').slice(0, 80), name: project.name, pid: project.id || null, files, bins, binNames: Object.keys(project.bins || {}), active: project.active });
                saveVersions();
            } catch (e) {}
        }
        function openVersions() {
            const p = document.getElementById('verPanel');
            p.classList.remove('hidden'); p.classList.add('flex');
            renderVersions();
        }
        function closeVersions() {
            const p = document.getElementById('verPanel');
            p.classList.add('hidden'); p.classList.remove('flex');
        }
        function renderVersions() {
            const box = document.getElementById('verList');
            box.textContent = '';
            if (!versions.length) {
                const d = document.createElement('div'); d.className = 'text-gray-500 py-4 text-center';
                d.textContent = 'Henüz kayıtlı sürüm yok. AI bir değişiklik yapınca ya da "Şimdi kaydet" deyince burada görünür.';
                box.appendChild(d); return;
            }
            const mine = versions.filter(v => v.pid ? v.pid === project.id : v.name === project.name);
            if (!mine.length) { const d = document.createElement('div'); d.className = 'text-gray-500 py-4 text-center'; d.textContent = 'Bu projenin henüz kayıtlı sürümü yok.'; box.appendChild(d); return; }
            mine.slice().reverse().forEach(v => {
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-2 bg-vscode-bg border border-vscode-border rounded-lg px-2.5 py-2';
                const info = document.createElement('div'); info.className = 'min-w-0';
                const t = document.createElement('div'); t.className = 'text-gray-200 truncate';
                t.textContent = v.label || 'Kayıt';
                const m = document.createElement('div'); m.className = 'text-gray-500 text-[10px]';
                m.textContent = new Date(v.t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · ' + v.name + ' · ' + Object.keys(v.files).length + ' dosya';
                info.appendChild(t); info.appendChild(m);
                const b = document.createElement('button'); b.className = 'shrink-0 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium';
                b.textContent = 'Geri yükle'; b.onclick = () => restoreVersion(v.id);
                const fb = document.createElement('button'); fb.className = 'shrink-0 px-2 py-1.5 rounded bg-vscode-border text-gray-200'; fb.textContent = 'Fark'; fb.title = 'Şimdiki hâlle farkı gör'; fb.onclick = () => pmVersionDiff(v.id);
                row.appendChild(info); row.appendChild(fb); row.appendChild(b); box.appendChild(row);
            });
        }
        function saveVersionManual() {
            const inp = document.getElementById('verLabelInput');
            snapshotVersion(inp.value.trim() || 'Elle kaydedildi', true);
            inp.value = ''; renderVersions(); toast('Sürüm kaydedildi');
        }
        async function restoreVersion(id) {
            const v = versions.find(x => x.id === id);
            if (!v) return;
            if (!(await askConfirm('Bu sürüme dön', '"' + (v.label || 'Kayıt') + '" sürümüne dönülecek. Şu anki hâlin önce kaydedilir, istersen ona da geri dönebilirsin.', 'Geri yükle'))) return;
            snapshotVersion('Geri yüklemeden önce');
            Object.keys(project.files).forEach(n => {
                if (!has(v.files, n)) {
                    delete project.files[n];
                    if (sessions[n]) { try { sessions[n].destroy(); } catch (e) {} delete sessions[n]; }
                }
            });
            Object.keys(v.files).forEach(n => putFile(n, v.files[n]));
            if (v.bins) { project.bins = {}; Object.keys(v.bins).forEach(k => { project.bins[k] = v.bins[k]; }); }
            else if (Array.isArray(v.binNames) && !v.binNames.length) project.bins = {};
            else if (v.binNames && v.binNames.length) toast('Not: görseller bu sürümde saklanmamıştı (boyut sınırı); yalnızca metin dosyaları geri yüklendi');
            if (v.name && v.name !== project.name) { project.name = v.name; $('projectName').value = v.name; }
            project.active = has(v.files, v.active) ? v.active : Object.keys(v.files)[0];
            renderFiles(); switchFile(project.active); scheduleSave();
            runOrCompileCode({ manual: false });
            renderVersions(); closeVersions();
            toast('Sürüm geri yüklendi');
        }

        /* ---------------- ÖĞE SEÇ ("bunu değiştir") ---------------- */
        let pickedEl = null, pickMode = false;
        function postToPreview(msg) { try { document.getElementById('appPreviewFrame').contentWindow.postMessage(msg, '*'); } catch (e) {} }
        function pickLabel(p) { if (p.tag === 'canvas') { const g = p.g; if (!g) return '🎮 oyun alanı (' + p.gx + ',' + p.gy + ')'; return '🎮 ' + (g.k === 'sprite' ? 'nesne "' + g.a + '"' + (g.id ? ' [' + g.id + ']' : '') : g.k === 'text' ? 'yazı "' + g.s + '"' : g.k === 'button' ? 'düğme "' + g.s + '"' : 'şekil') + ' @' + g.x + ',' + g.y; } return '‹' + p.tag + '›' + (p.text ? ' "' + p.text.slice(0, 40) + '"' : (p.cls ? ' .' + p.cls.split(' ')[0] : '')); }
        function pickText(p) {
            if (p.tag === 'canvas') { const g = p.g; return '[SEÇİLİ OYUN NESNESİ: kullanıcı oyun ekranında şuraya dokundu]\nOyun koordinatı: (' + p.gx + ', ' + p.gy + '), sahne: ' + (p.scene || '?') + (g ? '\nTür: ' + (g.k === 'sprite' ? 'görsel (varlık adı "' + g.a + '"' + (g.id ? ', game/layout.js id "' + g.id + '"' : '') + ')' : g.k === 'text' ? 'yazı "' + g.s + '"' : g.k === 'button' ? 'düğme "' + g.s + '"' : 'dikdörtgen') + '\nMerkez: (' + g.x + ', ' + g.y + '), boyut: ' + g.w + '×' + g.h : '\n(Orada çizilmiş bir nesne bulunamadı; kullanıcı o noktayı ya da arka planı kastediyor olabilir.)') + '\nBu isteği YALNIZCA bu nesneye uygula. Kodda bu nesneyi varlık adı/yazısı ve koordinatıyla bul (g.sprite("ad", …) çağrısı ya da game/layout.js kaydı); konum değişecekse layout.js kullan. Değiştirdiğin dosyanın TAM yeni içeriğini ver.'; }
            return '[SEÇİLİ ÖĞE: kullanıcı önizlemede şu öğeye dokundu]\nEtiket: ' + p.tag + (p.type ? ' (type=' + p.type + ')' : '') +
                (p.text ? '\nGörünen yazı: "' + p.text + '"' : '') + (p.cls ? '\nCSS sınıfları: ' + p.cls : '') + '\nHTML: ' + p.html + '\nKonum: ' + (p.path || p.tag) +
                '\nBu isteği YALNIZCA bu öğeye uygula; sayfadaki diğer her şeyi olduğu gibi bırak. Kodda bu öğeyi yazısı, sınıfları ya da HTML\'i ile bul. Değiştirdiğin dosyanın TAM yeni içeriğini ver.';
        }
        function togglePick() {
            if (!lastSource) return toast('Önce bir uygulama çalıştır');
            if (!simple) switchTab('preview');
            pickMode = !pickMode;
            if (pickMode && pickedEl) clearPick();
            postToPreview({ type: 'PICK_MODE', on: pickMode });
            updatePickUi();
            if (pickMode) toast('Önizlemede değiştirmek istediğin şeye dokun');
        }
        function onElementPicked(info) {
            if (!info || typeof info !== 'object') return;
            const S = (v, n) => String(v == null ? '' : v).slice(0, n);
            pickedEl = { tag: S(info.tag, 20).toLowerCase().replace(/[^a-z0-9-]/g, '') || 'div', type: S(info.type, 20), text: S(info.text, 80), cls: S(info.cls, 140), id: S(info.id, 40), html: S(info.html, 320), path: S(info.path, 200), w: +info.w || 0, h: +info.h || 0, g: info.game && typeof info.game === 'object' ? { k: S(info.game.k, 10), a: S(info.game.a, 40), s: S(info.game.s, 40), id: S(info.game.id, 30), x: Math.round(+info.game.x || 0), y: Math.round(+info.game.y || 0), w: Math.round(+info.game.w || 0), h: Math.round(+info.game.h || 0) } : null, gx: Math.round(+info.gx || 0), gy: Math.round(+info.gy || 0), scene: S(info.scene, 30) };
            pickMode = false;
            updatePickUi();
            const i = document.getElementById(simple ? 'sdInput' : 'aiInput');
            if (simple) i.focus();
            else { switchTab('ai'); i.focus(); }
        }
        function clearPick() {
            const had = !!pickedEl || pickMode;
            pickedEl = null; pickMode = false;
            if (had) postToPreview({ type: 'PICK_CLEAR' });
            updatePickUi();
        }
        function updatePickUi() {
            const lab = pickedEl ? pickLabel(pickedEl) : '';
            const sd = document.getElementById('sdPick'), sa = document.getElementById('sdPickActions'), ac = document.getElementById('aiPickChip');
            if (sd) { sd.style.display = pickedEl ? 'flex' : 'none'; document.getElementById('sdPickText').textContent = '👆 Seçili: ' + lab; }
            if (sa) sa.style.display = pickedEl ? 'flex' : 'none';
            if (ac) { ac.style.display = pickedEl ? 'flex' : 'none'; document.getElementById('aiPickText').textContent = '👆 Seçili: ' + lab + ' (isteğin bu öğeye uygulanır)'; }
            const b = document.getElementById('sdPickBtn');
            if (b) b.textContent = pickMode ? '👆 Dokun… (iptal)' : pickedEl ? '👆 Başka öğe seç' : '👆 Öğe seç';
            const pb = document.getElementById('pickBtn');
            if (pb) pb.className = 'px-2 py-1 rounded text-xs hover:bg-vscode-border ' + (pickMode ? 'bg-pink-600 text-white' : 'text-pink-300');
            const si = document.getElementById('sdInput');
            if (si) si.placeholder = pickedEl ? 'Bu öğeyi nasıl değiştirelim?' : 'Ne yapalım? (örn. rengi mavi yap)';
        }

        /* ---------------- SADE MOD (sohbetle uygulama yap) ---------------- */
        let simple = false;
        // Yeni kullanıcı (kayıtlı proje/tercih yok) sade modla açılır; otomatik test tarayıcıları (webdriver) klasik düzende kalır.
        try { const sv = localStorage.getItem('codestudio_simple'); if (sv === '1' || (sv === null && !localStorage.getItem(STORE_KEY) && !navigator.webdriver)) simple = true; } catch (e) {}
        let guideFresh = false;
        try { guideFresh = !localStorage.getItem('codestudio_guide') && !localStorage.getItem(STORE_KEY) && !navigator.webdriver; } catch (e) {}
        if (guideFresh) setTimeout(() => openGuide(0), 700);
        function sdSay(t, keyBtn) {
            document.getElementById('sdReply').textContent = t || '';
            document.getElementById('sdKeyRow').classList.toggle('hidden', !keyBtn);
        }
        function sdChip(t) { const i = document.getElementById('sdInput'); i.value = t; i.focus(); }
        function setSimple(on, init) {
            simple = !!on;
            try { localStorage.setItem('codestudio_simple', simple ? '1' : '0'); } catch (e) {}
            document.body.classList.toggle('simple', simple);
            if (simple) { try { aiSuggestMaybe(); } catch (e) {} }
            if (simple) {
                if (zenMode) setZen('');
                switchTab('preview');
                if (!document.getElementById('sdReply').textContent) sdSay('Merhaba! Ne yapmak istediğini yaz, ben yaparım. Örn: "Bana fener uygulaması yap". Sonra "rengini kırmızı yap" gibi değişiklik isteyebilirsin. Beğenmezsen ↩ Geri al.');
            }
            setTimeout(() => { try { editor.resize(); } catch (e) {} try { nudgePreview(); } catch (e) {} }, 80);
        }
        function simpleToKey() {
            setSimple(false); switchTab('ai');
            const h = document.getElementById('aiHelp'); if (h) h.open = true;
        }
        function simplePublish() {
            if (pubGet()) return simpleUpdate();
            setSimple(false); goPublish();
        }
        function pmLooksNew(t) {
            if (/(rengi|rengini|değiştir|degistir|büyüt|küçült|kucult|ekle|kaldır|kaldir|sil\b|düzelt|duzelt|hata|buton|yazıyı|yazisi|arka plan)/i.test(t)) return false;
            return /(uygulama|oyun|site|sayfa|program|panel|araç|arac|fener|hesap makine|zamanlayıcı|zamanlayici|saat|oyunu)/i.test(t) && /(yap|oluştur|olustur|hazırla|hazirla|tasarla|geliştir|gelistir|yaz)\w*[\s.!?]*$/i.test(t);
        }
        async function simpleSend(text, fresh) {
            if (aiBusy || fixBusy) return;
            const inp = document.getElementById('sdInput');
            const t = (typeof text === 'string' ? text : inp.value).trim();
            if (!t) return toast('Bir şey yaz');
            if (!aiHasKeyNow()) return sdSay('Önce ücretsiz AI anahtarını bağlamalısın (bir kez, 3 adım).', true);
            if (fresh !== true && pmActive && pmLooksNew(t)) {
                const i = await pmChoice('Yeni uygulama mı?', '"' + project.name + '" projesi açık. Bu isteği yeni bir uygulama olarak mı başlatayım (mevcut proje kaydedilip kapanır, dosyalar karışmaz), yoksa mevcut projeyi mi değiştireyim?', ['İptal', 'Mevcut projeyi değiştir', 'Yeni proje olarak başla']);
                if (i === 2) { const b0 = pmBlank(t, 'html'); if (!(await pmNew({ name: b0.name, files: b0.files, active: b0.active, ph: b0.ph }))) return; }
                else if (i !== 1) return;
            }
            inp.value = '';
            const btn = document.getElementById('sdSend');
            btn.disabled = true; sdSay('⏳ AI düşünüyor ve uygulamayı güncelliyor...');
            window.__verLabel = t;
            try {
                await aiSend(t);
                const last = aiMsgs[aiMsgs.length - 1];
                if (!last || last.role === 'error') { sdSay('✗ ' + (last ? last.text : 'Bilinmeyen hata') + '\nBirkaç saniye sonra tekrar dene.'); return; }
                const parts = aiParse(last.text);
                let files = parts.filter(p => p.t === 'code' && p.path);
                if (!files.length) { const codes = parts.filter(p => p.t === 'code'); if (codes.length === 1) files = [{ path: project.active, v: codes[0].v }]; }
                files = files.filter(f => !AI_PROT.test(f.path));
                const said = parts.filter(p => p.t === 'text').map(p => p.v.trim()).filter(Boolean).join('\n').slice(0, 500);
                if (files.length) files = await FILE_POLICY.gate(files);
                if (files.length) {
                    aiApplyFiles(files);
                    pmPrunePlaceholder();
                    wizWatch = { until: Date.now() + 25000, left: 2 };
                    sdSay('✓ Uygulandı: ' + files.map(f => f.path).join(', ') + (said ? '\n' + said : '') + '\n(Beğenmediysen ↩ Geri al ya da 📜 Sürümler)' + pubHint());
                } else sdSay(said || 'AI kod değişikliği önermedi.');
            } finally { btn.disabled = false; window.__verLabel = ''; }
        }
        (function () {
            const i = document.getElementById('sdInput');
            i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); simpleSend(); } });
            i.addEventListener('input', () => { i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 96) + 'px'; });
        })();

        /* ---------------- YAYIN SONRASI GÜNCELLEME ---------------- */
        function projHash() {
            let h = 5381;
            Object.keys(project.files).filter(n => !/^\.github\//.test(n)).sort().forEach(n => {
                const t = n + '\0' + (fileText(n) || '');
                for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
            });
            return h;
        }
        function pubGet() {
            try {
                const lp = JSON.parse(localStorage.getItem('codestudio_lastpub') || 'null');
                const repo = (document.getElementById('ghRepo').value || '').trim();
                return lp && lp.url && lp.repo === repo ? lp : null;
            } catch (e) { return null; }
        }
        function pubDirty() { const lp = pubGet(); return !!lp && lp.hash !== projHash(); }
        function pubHint() { return pubDirty() ? '\n🔄 Yayındaki sürüm eskide kaldı; "Güncelle"ye basınca yenilenir.' : ''; }
        const PUB_NAMES = { web: 'Web sitesi', apk: 'Telefon uygulaması (APK)', desktop: 'Masaüstü programı' };
        function updatePubUi() {
            const lp = pubGet(), dirty = pubDirty();
            const bn = document.getElementById('pubBanner');
            if (bn) {
                bn.classList.toggle('hidden', !lp);
                if (lp) {
                    document.getElementById('pubBannerText').textContent = (dirty ? '● Değişiklik var: ' : '✓ Yayın güncel: ') + PUB_NAMES[lp.kind] + ' · ' + lp.url;
                    bn.className = 'rounded-xl border p-3 space-y-2 ' + (dirty ? 'border-amber-500/50 bg-amber-900/20' : 'border-emerald-500/40 bg-emerald-900/20');
                    document.getElementById('pubBannerText').className = dirty ? 'text-amber-200' : 'text-emerald-200';
                }
            }
            const sb = document.getElementById('sdPubBtn'), lb = document.getElementById('sdLinkBtn');
            if (sb) { sb.textContent = lp ? (dirty ? '🔄 Güncelle ●' : '🔄 Güncelle') : '🚀 Yayınla'; sb.className = 'px-2 py-1 rounded text-white ' + (dirty ? 'bg-amber-700' : 'bg-emerald-700'); }
            if (lb) lb.style.display = lp ? '' : 'none';
        }
        async function runUpdate() {
            const lp = pubGet();
            if (!lp) return goPublish();
            if (lp.platform && lp.platform !== platform) setPlatform(lp.platform);
            setBuildStep(3);
            if (lp.kind === 'web') return publishWeb();
            if (lp.kind === 'desktop') return publishDesktop();
            return oneClickBuild();
        }
        async function simpleUpdate() {
            const lp = pubGet();
            if (!lp || !(await loadGhToken())) { setSimple(false); return goPublish(); }
            if (!pubDirty()) { sdSay('✓ Yayın zaten güncel.\n' + lp.url); return; }
            window.__simplePub = true;
            sdSay('⏳ Yayın güncelleniyor... (web 1-2 dk, APK 5-10 dk sürebilir). Bitince bağlantı burada görünür.');
            try { await runUpdate(); } catch (e) { sdSay('✗ ' + (e.message || e)); }
        }
        function pubShowQr() { const lp = pubGet(); if (lp) showApkQr(lp.url, lp.kind); }
        async function pubCopy() { const lp = pubGet(); if (lp) toast((await copyText(lp.url)) ? 'Yayın bağlantısı kopyalandı' : 'Kopyalanamadı'); }
        (function () {
            const _push = pushToGitHub;
            pushToGitHub = async function () { window.__pushHash = projHash(); return _push.apply(this, arguments); };
            const _qr = showApkQr;
            showApkQr = function (url, kind) {
                _qr.apply(this, arguments);
                try {
                    localStorage.setItem('codestudio_lastpub', JSON.stringify({ kind: apkKind, url, ts: Date.now(), hash: window.__pushHash != null ? window.__pushHash : projHash(), repo: (document.getElementById('ghRepo').value || '').trim(), platform }));
                } catch (e) {}
                updatePubUi();
                if (simple && window.__simplePub) { window.__simplePub = false; sdSay('✓ Yayın güncellendi: ' + url + '\n(🔗 ile bağlantıyı kopyala; QR için Gelişmiş mod → Build)'); }
            };
            const _fail = showBuildFailure;
            showBuildFailure = async function () {
                const r = await _fail.apply(this, arguments);
                if (simple && window.__simplePub) { window.__simplePub = false; sdSay('✗ Yayın güncellenemedi. ⚙️ Gelişmiş → Capacitor / Build sekmesinde nedeni ve "AI ile düzelt" düğmesi var.'); }
                return r;
            };
            const _ss = scheduleSave; let pt = null;
            scheduleSave = function () { _ss.apply(this, arguments); clearTimeout(pt); pt = setTimeout(updatePubUi, 800); };
        })();
        setTimeout(updatePubUi, 300);

        /* ---------------- QR KOD + PAYLAŞ ---------------- */
        let apkLink = '', apkKind = 'apk';
        function qrSvg(text) {
            const q = qrcode(0, 'M');
            q.addData(text); q.make();
            const n = q.getModuleCount(), m = 4;
            let d = '';
            for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ',' + (r + m) + 'h1v1h-1z';
            const size = n + m * 2;
            return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="220" height="220" shape-rendering="crispEdges"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
        }
        function showApkQr(url, kind) {
            apkLink = url; apkKind = kind === 'web' ? 'web' : kind === 'desktop' ? 'desktop' : 'apk';
            const web = apkKind === 'web';
            const desk = kind === 'desktop';
            document.getElementById('apkQrTitle').textContent = desk ? '✓ Masaüstü programı hazır: indirme sayfası için QR kodu okut' : web ? '✓ Site yayında: telefonunun kamerasıyla QR kodu okut' : '✓ APK hazır: telefonunun kamerasıyla QR kodu okut';
            document.getElementById('apkQrNote').textContent = desk
                ? 'Bu sayfadan Windows (.exe: çift tıkla aç; "Windows korumalı" uyarısında Ek bilgi → Yine de çalıştır), Mac (.zip: aç, uygulamaya sağ tık → Aç; "hasarlı" derse Terminal\'de xattr -cr ile temizle) ve Linux (.AppImage: çalıştırılabilir yapıp aç) paketini indir. Özel depoda indirmek için GitHub girişi gerekir.'
                : web
                ? 'Bu adres herkese açıktır; istediğin kişiyle paylaşabilirsin. Güncelleyip tekrar yayınlarsan aynı adres yenilenir (1-2 dakika sürebilir). Telefonda tarayıcı menüsünden "Ana ekrana ekle" dersen uygulama gibi açılır.'
                : 'Özel depodaki dosyayı indirmek için telefonda GitHub\'a giriş yapmış olmalısın; herkese açık depoda giriş gerekmez. Kurarken "Bilinmeyen kaynaklardan yükle" iznini ver.';
            document.getElementById('apkQr').innerHTML = qrSvg(url);
            document.getElementById('apkQrUrl').textContent = url;
            document.getElementById('apkQrBox').classList.remove('hidden');
            document.getElementById('apkQrBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        async function shareApk() {
            if (!apkLink) return toast('Önce derleme/yayın tamamlanmalı');
            const data = { title: ($('apkAppName') ? $('apkAppName').value : 'Uygulama') + (apkKind === 'web' ? '' : apkKind === 'desktop' ? ' masaüstü' : ' APK'), text: apkKind === 'web' ? 'Uygulamamı buradan açabilirsin:' : apkKind === 'desktop' ? 'Masaüstü programımı buradan indirebilirsin:' : 'Uygulamamı buradan indirip kurabilirsin:', url: apkLink };
            if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
            toast((await copyText(apkLink)) ? 'Bağlantı kopyalandı; WhatsApp/Telegram\'a yapıştır' : 'Kopyalanamadı; bağlantıyı elle kopyala');
        }
        async function copyApkLink() { toast((await copyText(apkLink)) ? 'Bağlantı kopyalandı' : 'Kopyalanamadı'); }

        /* ---------------- BULUTTA APK SİHİRBAZI (3 ADIM) ---------------- */
        let buildStep = 1;
        function renderBuildChecklist() {
            const i = getApkInputs(true), repo = (document.getElementById('ghRepo').value || '').trim();
            const rows = platform !== 'apk' ? [
                [has(project.files, 'index.html') || Object.keys(project.files).some(n => /App\.(jsx|tsx)$/.test(n)), 'Yayınlanacak uygulama projede var'],
                [ghHasToken, 'GitHub token kayıtlı'],
                [/^[\w.-]+\/[\w.-]+$/.test(repo), 'Depo: ' + (repo || 'henüz yazılmadı') + (platform === 'web' || platform === 'sensor' ? ' (web için herkese açık olmalı)' : '')]
            ] : [
                [!!i && !!document.getElementById('apkAppName').value.trim(), 'Uygulama adı ve paket ID: ' + (document.getElementById('apkAppName').value || '—') + ' · ' + (document.getElementById('apkAppId').value || '—')],
                [has(project.bins || {}, 'assets/icon-only.png'), 'Simge ve açılış ekranı (yoksa otomatik üretilir)'],
                [ghHasToken, 'GitHub token kayıtlı'],
                [/^[\w.-]+\/[\w.-]+$/.test(repo), 'Depo: ' + (repo || 'henüz yazılmadı')]
            ].concat(appUsesNativeHw() ? [[true, 'Bluetooth/USB eklentileri derlemeye otomatik eklenecek (APK)']] : []);
            { let nsec = 0; try { nsec = secScan().length; } catch (e) {} rows.push([nsec === 0, nsec ? nsec + ' gizli anahtar bulundu (⋯ Menü → Yayın öncesi kontrol)' : 'Koda yazılmış gizli anahtar yok']); }
            document.getElementById('bwChecklist').innerHTML = rows.map(r => '<div class="' + (r[0] ? 'text-emerald-300' : 'text-amber-300') + '">' + (r[0] ? '✓ ' : '○ ') + escapeHtml(r[1]) + '</div>').join('');
        }
        function putFile(path, text) {
            if (sessions[path]) sessions[path].getDocument().setValue(text);
            else project.files[path] = text;
        }
        function apkPrepare(i) {   // APK / imzalı sürüm için projeyi hazırlar (dosyalar, workflow, capacitor ayarı, simge)
            const f = project.files;
            const plain = has(f, 'package.json') ? /build-www/.test(f['package.json']) : (has(f, 'index.html') && !['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x)));
            if (!has(f, 'package.json')) {
                if (plain) ensurePlainApkFiles();
                else if (['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x))) ensureApkFiles();
                else { setBuildStep(1); toast('Projede uygulama yok. Önce bir uygulama oluştur (AI Asistan sekmesi veya şablon).'); return false; }
            }
            try { ensureDataImports(); ufEnsureImports(); rnEnsureImports(); mlEnsureImports(); thEnsureImports(); } catch (e) {}
            if (ensureNativeHw()) toast('Bluetooth/USB eklentileri projeye eklendi (APK içinde donanım bağlantısı için)');
            // Bizim ürettiğimiz dosyaları güncel ayarlarla yenile (yeni sürüm adı/kodu, izinler, release adımı)
            const wf = '.github/workflows/android.yml';
            if (!has(f, wf) || /^name: Android APK Derle/.test(f[wf])) putFile(wf, makeWorkflow(i));
            if (has(f, 'capacitor.config.json')) {
                try { const c = JSON.parse(f['capacitor.config.json']); c.appId = i.appId; c.appName = i.name; putFile('capacitor.config.json', JSON.stringify(c, null, 2)); } catch (e) {}
            } else putFile('capacitor.config.json', makeCapConfig(i, plain ? 'www' : 'dist'));
            if (!has(project.bins || {}, 'assets/icon-only.png')) {
                document.getElementById('icText').value = (i.name.trim().charAt(0) || 'A').toUpperCase();
                updateIconPreview();
                addIconsToProject();
            }
            renderFiles(); scheduleSave();
            return true;
        }
        async function oneClickBuild(btnId) {
            if (ghBusy) { toast('⏳ Şu an bir GitHub işlemi devam ediyor…'); return; }
            await brandEnsure({ kind: 'apk' });
            const i = getApkInputs();
            if (!i) return setBuildStep(1);
            const token = await loadGhToken();
            if (!token) { setBuildStep(2); return toast('Önce GitHub token\'ını kaydet'); }
            if (!/^[\w.-]+\/[\w.-]+$/.test((document.getElementById('ghRepo').value || '').trim())) { setBuildStep(2); document.getElementById('ghRepo').focus(); return toast('Depo adını "kullanici/depo" biçiminde yaz'); }
            if (!apkPrepare(i)) return;
            setBuildStep(3);
            await pushToGitHub({ btnId: btnId || 'ghOneClick' });
        }
