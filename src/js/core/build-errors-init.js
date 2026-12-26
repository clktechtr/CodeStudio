        /* ---------------- DERLEME HATASI AÇIKLAYICI ---------------- */
        let lastBuildFail = null;
        function hideBuildFail() { const b = document.getElementById('buildFailBox'); if (b) b.classList.add('hidden'); const a = document.getElementById('bfAi'); if (a) a.classList.add('hidden'); }
        function cleanBuildLog(raw) {
            const lines = String(raw || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map(l => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z\s?/, '').replace(/^##\[(error|warning|group|endgroup)\]/, (m, k) => k === 'error' ? 'HATA: ' : ''));
            const errs = lines.filter(l => /error|failed|cannot|could not|not found|exception|ERR!|FAILURE|denied|not accessible|not exported/i.test(l)).slice(-25);
            return (errs.join('\n') + '\n---\n' + lines.slice(-30).join('\n')).slice(-5000).trim();
        }
        function explainBuildError(step, log, kind) {
            const t = String(log || ''), st = String(step || '');
            let m;
            const R = (title, hint, ai) => ({ title, hint, ai: ai !== false });
            if (kind === 'web' && /Get Pages site failed|Ensure GitHub Pages has been enabled|Pages.*(not enabled|disabled)|deploy-pages|Resource not accessible by integration/i.test(t + ' ' + st)) {
                return R('GitHub Pages açık değil ya da izin yok', 'Depoda şunu yap:\n1) Settings → Pages → "Source" olarak "GitHub Actions" seç.\n2) Depo gizliyse herkese açık yap (ücretsiz hesapta Pages bunu ister).\n3) Sonra aşağıdan ya da 3. adımdan tekrar yayınla.', false);
            }
            if (kind === 'web' && /SMOKE FAIL/.test(t)) {
                const lines = (t.match(/SMOKE FAIL: [^\n]*/g) || []).slice(0, 5).map(x => '• ' + x.replace(/^SMOKE FAIL: /, '')).join('\n');
                return R('Site yayınlandı ama açılış testinden geçemedi', 'Site GitHub Pages\'e yüklendi; fakat otomatik test siteyi gerçek bir tarayıcıda açınca şunları buldu:\n' + lines + '\n\nÇoğu zaman bir dosya yolu yanlıştır ya da kodda çalışma anı hatası vardır. AI düzeltip yeniden yayınlayabilir.');
            }
            if (kind === 'release' && /KEYSTORE_BASE64 secret tanimli degil/i.test(t)) {
                return R('İmza anahtarı depoda yok', 'Depoda KEYSTORE_BASE64 gizli anahtarı tanımlı değil. Menü → İmzalı APK / AAB panelinden tekrar "derle ve yayınla" de; anahtar otomatik yüklenir (token\'da "Secrets: Read and write" izni gerekir).', false);
            }
            if (kind === 'release' && /password was incorrect|Keystore was tampered|Cannot recover key|keystore password was incorrect/i.test(t)) {
                return R('İmza anahtarı parolası uymuyor', 'Depodaki gizli parola, anahtar dosyasıyla eşleşmiyor (yedekten yüklediğin anahtar başka olabilir). Panelden "Yedekten yükle" ile doğru yedeği seç ve tekrar derle.', false);
            }
            if (kind === 'release' && /Alias <[^>]*> does not exist|alias.*(does not exist|not found)/i.test(t)) {
                return R('İmza anahtarında bu isimde kayıt yok', 'GitHub\'daki KEY_ALIAS değeri anahtar dosyasındaki kayıt adıyla uyuşmuyor. Panelden tekrar derle: gizli anahtarlar yeniden yüklenir.', false);
            }
            if (kind === 'backend' && /Render'da bu adreste hizmet yok/i.test(t)) {
                return R('Render hizmeti henüz bağlı değil', 'Sunucun CI\'da sorunsuz çalıştı; ama Render\'da bu adreste bir hizmet yok. Tek seferlik: Menü → Akıllı yayın planı → "Render\'a bağla" → Blueprint\'i onayla. Render sana bir adres verir; onu plandaki "Arka yüz adresi" kutusuna yazıp tekrar yayınla. (Bu hatayı AI düzeltemez.)', false);
            }
            if (kind === 'backend' && /12 dakikada yanıt vermedi/i.test(t)) {
                return R('Render servisi yanıt vermiyor', 'Render ilk kurulumda 3-5 dk sürebilir. Render panelinde servisin "Logs" sekmesine bak: çoğu zaman sunucu PORT ortam değişkenini dinlemiyordur (process.env.PORT) ya da başlatma komutu yanlıştır. AI kodu düzeltebilir.');
            }
            if (kind === 'backend' && /Sunucu 30 sn içinde yanıt vermedi/i.test(t)) {
                return R('Sunucu başlamıyor', 'Sunucu CI ortamında açılmadı. "Ham günlük" sunucunun kendi çıktısını gösterir (eksik paket, sözdizimi hatası, yanlış başlatma komutu).');
            }
            if (kind === 'desktop' && /image .*(must be|at least)|icon.*(small|size|at least)|512x512/i.test(t)) {
                return R('Simge çok küçük', 'Masaüstü paketi için simge en az 512x512 piksel olmalı. 1. adımdaki simge üreticisiyle simgeyi yeniden oluştur ve tekrar dene.', false);
            }
            if (kind === 'desktop' && /Cannot compute electron version|electron.*(download|ECONNRESET|403|ETIMEDOUT)|Application entry file|main\.cjs/i.test(t)) {
                return R('Electron paketi hazırlanamadı', 'Electron indirilemedi ya da giriş dosyası bulunamadı. Çoğu zaman geçici bir ağ sorunudur: birkaç dakika sonra tekrar dene. Sürerse depodaki desktop/ klasörünü silip yeniden gönder.', false);
            }
            if (/Release/i.test(st) && /403|Resource not accessible|HTTP 40[13]|not permitted/i.test(t)) {
                return R((kind === 'desktop' ? 'Paketler derlendi' : 'APK derlendi') + ' ama indirme bağlantısı (Release) oluşturulamadı', 'Dosyalar hazır; Run sayfasındaki "Artifacts" bölümünden indirebilirsin. QR için: depoda Settings → Actions → General → "Workflow permissions" → "Read and write permissions" seç, sonra tekrar derle.', false);
            }
            if ((m = /Failed to resolve import "([^"]+)"|Could not resolve "([^"]+)"|Cannot find module '([^']+)'|Module not found: Error: Can't resolve '([^']+)'|Rollup failed to resolve import "([^"]+)"/.exec(t))) {
                const what = m[1] || m[2] || m[3] || m[4] || m[5];
                return R('Bir dosya ya da paket bulunamadı: ' + what, 'Kodda "' + what + '" adresini kullanıyorsun ama bu dosya projede yok ya da paket package.json\'a eklenmemiş. AI dosyayı ekleyebilir ya da kodu o paket olmadan çalışacak şekilde değiştirebilir.');
            }
            if (/"default" is not exported|has no default export|does not provide an export named|No matching export/i.test(t)) {
                return R('Bir dosyada "export default" eksik', 'Bir bileşen dosyası dışarıya verilmiyor (export default ...). Bu çok yaygın bir hatadır; AI birkaç saniyede düzeltir.');
            }
            if (/SyntaxError|Unexpected token|Unterminated|Transform failed|Expected "[^"]+" but found|Unexpected "|Unexpected end of file|Parse error/i.test(t)) {
                return R('Kodda yazım (sözdizimi) hatası var', 'Bir parantez, tırnak ya da etiket eksik/fazla olabilir. Ham günlükte dosya adı ve satır numarası yazar. AI hatayı bulup düzeltebilir.');
            }
            if (/ERESOLVE|E404|No matching version|ETARGET|npm (ERR!|error) (code )?(E404|404)/i.test(t)) {
                return R('Bir paket kurulamadı', 'package.json\'daki paketlerden biri bulunamadı ya da sürümleri birbiriyle uyuşmuyor. AI package.json\'ı düzeltebilir.');
            }
            if (/Manifest merger failed|AAPT|resource .* not found|AndroidManifest/i.test(t)) {
                return R('Android bildirim dosyasında (izinler/paket) sorun var', 'Uygulama kimliği (örn. com.firma.uygulama) ya da izin listesi geçersiz olabilir. 1. adımda paket kimliğini küçük harf ve noktalarla kontrol et.', false);
            }
            if (/Unsupported class file major version|invalid source release|Java.*(version|home)|requires Java|JAVA_HOME/i.test(t)) {
                return R('Java sürümü uyuşmuyor', 'Derleme hattındaki Java sürümü bu Android ayarlarıyla uyumsuz. Depodaki .github/workflows/android.yml dosyasını silip 3. adımdan tekrar göndersen güncel şablon yazılır.', false);
            }
            if (/SDK location not found|ANDROID_(HOME|SDK_ROOT)/i.test(t)) {
                return R('Android SDK bulunamadı', 'Bu bulutta normalde otomatik gelir. android/ klasörü elle bozulmuş olabilir; depodan android/ klasörünü silip tekrar derle (yeniden oluşturulur).', false);
            }
            if (/duplicate class|Execution failed for task ':app:(\w+)'/i.test(t)) {
                return R('Android derlemesi (Gradle) başarısız', 'Ham günlüğün sonundaki "What went wrong" kısmı asıl nedeni söyler. En sık neden izinler, paket kimliği ya da çakışan kütüphanelerdir. Gerekirse günlüğü bana yapıştır.', false);
            }
            if (/Permission denied/i.test(t) && /gradlew/i.test(t)) {
                return R('gradlew çalıştırma izni yok', 'Workflow dosyasındaki "chmod +x ./gradlew" satırı eksik olabilir. .github/workflows/android.yml dosyasını silip tekrar gönder; güncel şablon yazılır.', false);
            }
            if (/dist.*(does not exist|not found)|ENOENT.*(dist|www)|web assets directory|webDir/i.test(t)) {
                return R('Web derlemesi çıktısı bulunamadı', 'Uygulama web olarak derlenemedi, bu yüzden paketlenecek bir şey yok. Üstteki adımlardaki ilk hataya bak; AI kodu düzeltebilir.');
            }
            return R('Derleme' + (st ? ' "' + st + '" adımında' : '') + ' başarısız oldu', 'Net bir neden tanıyamadım. "Ham günlük" bölümünü aç; AI buna bakarak düzeltmeyi deneyebilir.');
        }
        async function showBuildFailure(token, base, run, kind) {
            let step = '', tail = '';
            if (run.id) {
                try {
                    const jobs = (await ghApi(token, 'GET', base + '/actions/runs/' + run.id + '/jobs')).jobs || [];
                    const j = jobs.find(x => x.conclusion === 'failure') || jobs[0];
                    if (j) {
                        const st = (j.steps || []).find(x => x.conclusion === 'failure');
                        step = st ? st.name : '';
                        try {
                            const r = await fetch(GH_API + base + '/actions/jobs/' + j.id + '/logs', { headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
                            if (r.ok) tail = cleanBuildLog(await r.text());
                        } catch (e) {}
                    }
                } catch (e) {}
            }
            const ex = explainBuildError(step, tail, kind);
            lastBuildFail = { kind, step, tail, ex };
            document.getElementById('bfTitle').textContent = '✗ ' + ex.title;
            document.getElementById('bfHint').textContent = ex.hint + (tail ? '' : '\n(Günlüğün ayrıntısı tarayıcıdan okunamadı; Run sayfasındaki günlüğe bakabilirsin.)');
            document.getElementById('bfRaw').textContent = tail || (step ? 'Başarısız adım: ' + step : '(günlük yok)');
            document.getElementById('bfFixBtn').classList.toggle('hidden', !ex.ai);
            document.getElementById('buildFailBox').classList.remove('hidden');
            document.getElementById('buildFailBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
            ghLog('✗ ' + ex.title);
            try { CST.event('build_fail', { kind: kind, title: ex.title }); } catch (e) { }
            const wzAi = await wzAiExplain({ kind, step, raw: tail || ex.hint });
            const fixable = wzAi ? wzAi.duzeltilebilir : ex.ai;
            document.getElementById('bfFixBtn').classList.toggle('hidden', !fixable);
            wzNotify('err', ex.title, wzAi ? wzAi.ozet : ex.hint);
            autoBuildMaybe({ ai: fixable });
        }
        async function fixBuildWithAi() {
            const f = lastBuildFail;
            if (!f) return;
            if (!aiHasKeyNow()) { switchTab('ai'); const h = document.getElementById('aiHelp'); if (h) h.open = true; return toast('Önce ücretsiz AI anahtarını bağla'); }
            if (fixBusy || aiBusy) return;
            const btn = document.getElementById('bfFixBtn');
            fixBusy = true; btn.disabled = true; btn.textContent = '⏳ AI düzeltiyor...';
            try {
                const ctx = aiContextText({ files: true, err: false });
                const user = ctx + '\n\nDERLEME HATASI (' + (f.kind === 'web' ? 'web yayını' : f.kind === 'backend' ? 'arka yüz (sunucu) yayını' : f.kind === 'frontend' ? 'ön yüz derlemesi' : f.kind === 'desktop' ? 'masaüstü derlemesi' : 'APK derlemesi') + (f.step ? ', adım: ' + f.step : '') + '):\n' + AI_FENCE + '\n' + (f.tail || f.ex.title) + '\n' + AI_FENCE + '\n\nBu derleme hatasını düzelt. Yalnızca gerekli dosyaları değiştir (örn. src/App.jsx, package.json, vite.config.js); .github/ ve android/ dosyalarına dokunma. Değiştirdiğin her dosyanın TAM içeriğini file:yol ile ver. Açıklamayı en fazla 2 cümle yap.';
                const r = await aiComplete({ purpose: 'hata_duzelt', system: aiSystem(), turns: [{ role: 'user', text: user }], temperature: 0.2 });
                const parts = aiParse(r.text);
                let files = parts.filter(p => p.t === 'code' && p.path);
                if (!files.length) { const codes = parts.filter(p => p.t === 'code'); if (codes.length === 1) files = [{ path: project.active, v: codes[0].v }]; }
                files = files.filter(x => !AI_PROT.test(x.path));
                aiMsgs.push({ role: 'user', text: '(Derleme hatası düzeltme) ' + f.ex.title });
                aiMsgs.push({ role: 'model', text: r.text });
                aiSaveChat(); aiRenderChat();
                if (!files.length) throw new Error('AI düzeltilmiş dosya vermedi. AI sekmesinden sohbetle tekrar iste.');
                window.__verLabel = 'derleme hatası düzeltmesi';
                files = await FILE_POLICY.gate(files);
                if (!files.length) throw new Error('Düzeltme kritik/korumalı dosyalara dokunuyordu; uygulanmadı.');
                aiApplyFiles(files);
                hideBuildFail();
                ghLog('AI ' + files.map(x => x.path).join(', ') + ' dosyasını düzeltti; yeniden gönderiliyor...');
            } catch (e) { toast('Düzeltme başarısız: ' + (e.message || e)); fixBusy = false; btn.disabled = false; btn.textContent = '🪄 AI ile Düzelt ve Yeniden Gönder'; return; }
            fixBusy = false; btn.disabled = false; btn.textContent = '🪄 AI ile Düzelt ve Yeniden Gönder';
            if (f.kind === 'web') await publishWeb(); else if (f.kind === 'backend' || f.kind === 'frontend') await depApply(true); else await oneClickBuild();
        }

        async function ensurePages(token, base) {
            try {
                let p = null;
                try { p = await ghApi(token, 'GET', base + '/pages'); } catch (e) { if (e.status !== 404) throw e; }
                if (!p) { ghLog('GitHub Pages açılıyor...'); await ghApi(token, 'POST', base + '/pages', { build_type: 'workflow' }); }
                else if (p.build_type && p.build_type !== 'workflow') { await ghApi(token, 'PUT', base + '/pages', { build_type: 'workflow' }); }
            } catch (e) {
                if (e.status === 409) return;
                ghLog('Uyarı: Pages otomatik açılamadı (' + e.message + '). Depo → Settings → Pages → Source: "GitHub Actions" seç. Fine-grained token kullanıyorsan "Pages: Read and write" izni de gerekir.');
            }
        }
        async function webUrl(token, base, owner, name) {
            try { const p = await ghApi(token, 'GET', base + '/pages'); if (p && p.html_url) return p.html_url; } catch (e) {}
            const o = owner.toLowerCase();
            return 'https://' + o + '.github.io/' + (name.toLowerCase() === o + '.github.io' ? '' : name + '/');
        }
        let ghPollSince = 0;
        const wfKind = (r) => /pages\.yml$/.test(r.path || '') ? 'web' : /release\.yml$/.test(r.path || '') ? 'release' : /store-assets\.yml$/.test(r.path || '') ? 'store' : /backend\.yml$/.test(r.path || '') ? 'backend' : /frontend-check\.yml$/.test(r.path || '') ? 'frontend' : /desktop\.yml$/.test(r.path || '') ? 'desktop' : 'apk';
        async function pollGhRuns(token, base, sha, owner, name, branch, kind) {
            const my = ghPoll, started = Date.now(), every = window.__GH_POLL_MS || 8000;
            const trackMsg = kind === 'web' ? 'Web yayını takip ediliyor…' : kind === 'desktop' ? 'Masaüstü derlemesi takip ediliyor (5-10 dk)…' : kind === 'release' ? 'İmzalı sürüm derlemesi takip ediliyor (5-10 dk)…' : kind === 'store' ? 'Ekran görüntüleri üretiliyor (3-6 dk)…' : 'APK derlemesi takip ediliyor…';
            ghLog(trackMsg);
            try { ghStatus('running', trackMsg); } catch (e) {}
            let last = '';
            while (my === ghPoll) {
                if (Date.now() - started > 15 * 60000) { try { ghStatus('warn', 'Takip süresi doldu; durumu Actions sayfasından kontrol et.'); } catch (e) {} return ghLog('Takip süresi doldu; durumu Actions sayfasından bak.'); }
                let run = null;
                try { run = ((await ghApi(token, 'GET', base + '/actions/runs?head_sha=' + sha + '&per_page=10')).workflow_runs || []).find(r => wfKind(r) === kind && ((kind !== 'desktop' && kind !== 'release' && kind !== 'store') || !r.created_at || Date.parse(r.created_at) >= ghPollSince)); }
                catch (e) { try { ghStatus('error', 'Durum alınamadı: ' + e.message); } catch (x) {} return ghLog('Durum alınamadı: ' + e.message); }
                if (!run) {
                    if (Date.now() - started > 150000) {
                        try { ghStatus('warn', '2 dakikada derleme başlamadı; Actions sayfasını kontrol et.'); } catch (e) {}
                        return ghLog('2 dakikada derleme başlamadı. Dal adı "main" mi? Depoda Actions açık mı? Actions sayfasını kontrol et.');
                    }
                } else if (run.status === 'completed') {
                    try { hubMark(kind, run.conclusion, run.html_url); } catch (e) {}
                    if (run.conclusion === 'success') { try { wzNotify('ok', (WZ_KIND[kind] || 'Derleme') + ' hazır'); } catch (e) {} try { ghStatus('success', (WZ_KIND[kind] || 'İşlem') + ' başarıyla tamamlandı!'); } catch (e) {} }
                    if (run.conclusion === 'success' && kind === 'desktop') {
                        let rel = null;
                        try { if (run.run_number) rel = await ghApi(token, 'GET', base + '/releases/tags/desktop-' + run.run_number); } catch (e) {}
                        const assets = (rel && rel.assets) || [];
                        if (rel && assets.length) {
                            ghLog('✓ Masaüstü programı hazır! ' + assets.length + ' dosya: ' + assets.map(a => a.name).join(', '));
                            assets.forEach(a => ghLink((/\.exe$/i.test(a.name) ? 'Windows' : /\.zip$/i.test(a.name) ? 'Mac' : /AppImage$/i.test(a.name) ? 'Linux' : a.name) + ' indir', a.browser_download_url));
                            showApkQr(rel.html_url || ('https://github.com/' + owner + '/' + name + '/releases/tag/desktop-' + run.run_number), 'desktop');
                        } else ghLog('✓ Derleme bitti; Release bulunamadı. Run sayfasındaki "Artifacts" bölümünden indir.');
                    } else if (run.conclusion === 'success' && kind === 'store') {
                        ghLog('✓ Mağaza kiti hazır: ekran görüntüleri (1080x2160), simge ve öne çıkan görsel.');
                        if (run.html_url) { ghLink('Kiti indir (sayfanın altındaki "Artifacts" → play-magaza-kiti)', run.html_url); }
                        ghLog('Dosyaları Play Console → Mağaza girişi bölümüne yükle. Adımlar için projedeki store/PLAY-ADIMLARI.md dosyasına bak.');
                    } else if (run.conclusion === 'success' && kind === 'release') {
                        let rel = null;
                        try { if (run.run_number) rel = await ghApi(token, 'GET', base + '/releases/tags/release-' + run.run_number); } catch (e) {}
                        const assets = (rel && rel.assets) || [], apk = assets.find(a => /\.apk$/i.test(a.name)), aab = assets.find(a => /\.aab$/i.test(a.name));
                        if (apk || aab) {
                            ghLog('✓ İmzalı sürüm hazır!' + (apk ? ' APK (telefona kurulum)' : '') + (aab ? (apk ? ' + ' : ' ') + 'AAB (Play Store)' : ''));
                            if (apk) { ghLink('İmzalı APK indir', apk.browser_download_url); showApkQr(apk.browser_download_url); }
                            if (aab) { ghLink('AAB indir (Play Store)', aab.browser_download_url); ghLog('AAB dosyasını Play Console → uygulaman → Test/Üretim → "Yeni sürüm oluştur" bölümüne yükle.'); }
                        } else ghLog('✓ Derleme bitti; Release bulunamadı. Run sayfasındaki "Artifacts" bölümünden "release-imzali" dosyasını indir.');
                    } else if (run.conclusion === 'success' && kind === 'backend') {
                        const dc = depCfg(); ghLog('✓ Arka yüz: CI denetimi geçti' + (dc && dc.backendUrl ? ' ve Render adresi yanıt verdi: ' + dc.backendUrl : '') + '.'); if (dc && dc.backendUrl) { ghLink('Arka yüzü aç', dc.backendUrl); showApkQr(dc.backendUrl, 'web'); }
                    } else if (run.conclusion === 'success' && kind === 'frontend') {
                        ghLog('✓ Ön yüz derlemesi CI\'da geçti. Netlify / Cloudflare / Vercel depoyu bağladıysan kendisi yayınlar.');
                    } else if (run.conclusion === 'success' && kind === 'web') {
                        const u = await webUrl(token, base, owner, name);
                        ghLog('✓ Site yayında! ' + u + (/\n  smoke:\n/.test(String(project.files['.github/workflows/pages.yml'] || '')) ? ' (açılış testi geçti)' : ''));
                        try { ghStatus('success', 'Site yayında: ' + u); } catch (e) {}
                        showApkQr(u, 'web');
                        ghLink('Siteyi aç', u);
                    } else if (run.conclusion === 'success') {
                        let url = null;
                        try {
                            if (!run.run_number) throw new Error('run no yok');
                            const rel = await ghApi(token, 'GET', base + '/releases/tags/apk-' + run.run_number);
                            const asset = (rel.assets || []).find(x => /\.apk$/i.test(x.name));
                            if (asset) url = asset.browser_download_url;
                        } catch (e) {}
                        if (url) { ghLog('✓ APK hazır! QR kodu telefonunla okut ya da bağlantıyı paylaş.'); showApkQr(url); }
                        else ghLog('✓ APK hazır! Release bulunamadı; Run sayfasında "Artifacts" bölümünden app-debug-apk dosyasını indir, ZIP\'ten çıkan app-debug.apk\'yı telefona kur.');
                    } else {
                        const failTxt = (kind === 'web' ? 'Yayın' : kind === 'backend' ? 'Arka yüz doğrulaması' : 'Derleme') + ' başarısız (' + run.conclusion + '). Nedeni araştırılıyor…';
                        ghLog('✗ ' + failTxt);
                        try { ghStatus('error', failTxt); } catch (e) {}
                        try { await showBuildFailure(token, base, run, kind); } catch (e) { ghLog('Günlük okunamadı; Run sayfasındaki günlüğe bak.'); }
                    }
                    ghLink('Run sayfası', run.html_url);
                    return;
                } else {
                    const msg = (kind === 'web' ? 'Web yayını çalışıyor…' : 'Derleniyor…') + ' (' + run.status + ')';
                    if (msg !== last) { ghLog(msg); try { ghStatus('running', msg); } catch (e) {} last = msg; }
                }
                await ghSleep(every);
            }
        }

        /* ---------------- BAŞLATMA ---------------- */
        const $ = (id) => document.getElementById(id);

        function sanitizeProject(p) {
            if (!p || typeof p.files !== 'object' || !p.files) return null;
            const files = {};
            Object.keys(p.files).forEach(k => {
                const c = cleanPath(k);
                if (c && typeof p.files[k] === 'string') files[c] = p.files[k];
            });
            const names = Object.keys(files);
            if (!names.length) return null;
            const nm = String(p.name || 'proje').replace(/[^\w\-.]/g, '_') || 'proje';
            const bins = {};
            if (p.bins && typeof p.bins === 'object') Object.keys(p.bins).forEach(k => {
                const c = cleanPath(k);
                if (c && typeof p.bins[k] === 'string' && !has(files, c)) bins[c] = p.bins[k];
            });
            const out = { name: nm, files, bins, active: has(files, p.active) ? p.active : names[0] };
            const br = brSanBrand(p.brand); if (br) out.brand = br;
            { const st = stSanitize(p.store); if (st) out.store = st; }
            { const hb = hubSanitize(p.hub); if (hb) out.hub = hb; }
            { const pl = planSanitize(p.plan); if (pl) out.plan = pl; }
            { const d = dvSanitize(p.data); if (d) out.data = d; }
            { const fk = ufSanitize(p.fbk); if (fk) out.fbk = fk; }
            { const rl = rnSanitize(p.rel); if (rl) out.rel = rl; }
            { const ml = mlSanitize(p.i18n); if (ml) out.i18n = ml; }
            { const th = thSanitize(p.theme); if (th) out.theme = th; }
            { const gm = gmSanitize(p.game); if (gm) out.game = gm; }
            if (p.sign && typeof p.sign === 'object' && /^[\w.-]+\/[\w.-]+$/.test(p.sign.repo || '') && (p.sign.lastCode | 0) > 0) out.sign = { repo: p.sign.repo, lastCode: p.sign.lastCode | 0 };
            return out;
        }

        const TEMPLATE_EXTRA = {serial:{"arduino/sensor_serial.ino":"// ============================================================\n//  USB SENSÖR + RÖLE  (Arduino UNO / Nano / Mega ...)\n// ============================================================\n// Kullanım: Arduino IDE'de yeni taslak aç, bu kodu yapıştır,\n// kartı seç, \"Yükle\"ye bas. Sonra uygulamadaki \"USB ile bağlan\".\n//\n// Bağlantılar:\n//   Sensör (LM35 / potansiyometre / LDR) -> A0\n//   Röle 1 -> D7      Röle 2 -> D8\nconst int SENSOR_PIN = A0;\nconst int ROLE_PINLERI[] = {7, 8};\nconst int ROLE_SAYISI = 2;\nconst bool AKTIF_LOW = true;      // Çoğu röle modülü LOW ile çeker. HIGH ile çekiyorsa false yap.\nString satir = \"\";\n\nvoid roleYaz(int n, bool acik) {\n  bool seviye = AKTIF_LOW ? !acik : acik;\n  digitalWrite(ROLE_PINLERI[n - 1], seviye ? HIGH : LOW);\n}\n\nvoid komutIsle(String k) {      // \"R1:1\" -> röle 1 aç, \"R2:0\" -> röle 2 kapat\n  k.trim();\n  if (k.length() < 4 || k[0] != 'R' || k[2] != ':') return;\n  int n = k[1] - '0';\n  bool acik = (k[3] == '1');\n  if (n < 1 || n > ROLE_SAYISI) return;\n  roleYaz(n, acik);\n  Serial.print(\"R\"); Serial.print(n); Serial.print(\":\"); Serial.println(acik ? 1 : 0);\n}\n\nvoid setup() {\n  Serial.begin(9600);           // Uygulamadaki BAUD ile aynı olmalı\n  for (int i = 1; i <= ROLE_SAYISI; i++) {\n    pinMode(ROLE_PINLERI[i - 1], OUTPUT);\n    roleYaz(i, false);\n  }\n}\n\nvoid loop() {\n  // Uygulamadan gelen komutları oku\n  while (Serial.available()) {\n    char c = Serial.read();\n    if (c == '\\n') { komutIsle(satir); satir = \"\"; }\n    else if (c != '\\r') satir += c;\n  }\n  // Saniyede bir sensör değerini gönder\n  static unsigned long son = 0;\n  if (millis() - son >= 1000) {\n    son = millis();\n    int ham = analogRead(SENSOR_PIN);                // 0..1023\n    float sicaklik = ham * (5.0 / 1023.0) * 100.0;   // LM35: 10 mV = 1 °C\n    Serial.print(\"sicaklik:\"); Serial.print(sicaklik, 1);\n    Serial.print(\",ham:\"); Serial.println(ham);\n  }\n}\n"},ble:{"arduino/esp32_ble.ino":"// ============================================================\n//  BLUETOOTH (BLE) SENSÖR + RÖLE  (ESP32)\n// ============================================================\n// Kullanım: Arduino IDE -> Araçlar -> Kart: \"ESP32 Dev Module\".\n// Bu kodu yükle, sonra uygulamada \"Bluetooth ile bağlan\" de ve\n// listeden \"CodeStudio-ESP32\" cihazını seç.\n//\n// Bağlantılar:  Sensör -> GPIO34 (analog)   Röle 1 -> GPIO26   Röle 2 -> GPIO27\n#include <BLEDevice.h>\n#include <BLEServer.h>\n#include <BLEUtils.h>\n#include <BLE2902.h>\n\n#define SERVICE_UUID \"6E400001-B5A3-F393-E0A9-E50E24DCCA9E\"\n#define RX_UUID      \"6E400002-B5A3-F393-E0A9-E50E24DCCA9E\"   // telefon -> kart (komut)\n#define TX_UUID      \"6E400003-B5A3-F393-E0A9-E50E24DCCA9E\"   // kart -> telefon (veri)\n\nconst int SENSOR_PIN = 34;\nconst int ROLE_PINLERI[] = {26, 27};\nconst int ROLE_SAYISI = 2;\nconst bool AKTIF_LOW = true;      // Röle modülün LOW ile çekiyorsa true\n\nBLECharacteristic *txKarakter;\nString gelen = \"\";\n\nvoid komutIsle(String k);\n\nvoid gonder(String metin) {       // BLE paketleri 20 bayt: parçalayarak yolla\n  metin += \"\\n\";\n  for (unsigned int i = 0; i < metin.length(); i += 20) {\n    String parca = metin.substring(i, i + 20);\n    txKarakter->setValue((uint8_t *)parca.c_str(), parca.length());\n    txKarakter->notify();\n    delay(10);\n  }\n}\n\nvoid roleYaz(int n, bool acik) {\n  bool seviye = AKTIF_LOW ? !acik : acik;\n  digitalWrite(ROLE_PINLERI[n - 1], seviye ? HIGH : LOW);\n}\n\nvoid komutIsle(String k) {        // \"R1:1\" -> röle 1 aç\n  k.trim();\n  if (k.length() < 4 || k[0] != 'R' || k[2] != ':') return;\n  int n = k[1] - '0';\n  bool acik = (k[3] == '1');\n  if (n < 1 || n > ROLE_SAYISI) return;\n  roleYaz(n, acik);\n  gonder(\"R\" + String(n) + \":\" + String(acik ? 1 : 0));\n}\n\nclass SunucuOlaylari : public BLEServerCallbacks {\n  void onConnect(BLEServer *s) {}\n  void onDisconnect(BLEServer *s) { BLEDevice::startAdvertising(); }   // kopunca tekrar görünür ol\n};\n\nclass KomutOlaylari : public BLECharacteristicCallbacks {\n  void onWrite(BLECharacteristic *k) {\n    String v = k->getValue().c_str();\n    for (unsigned int i = 0; i < v.length(); i++) {\n      char c = v[i];\n      if (c == '\\n') { komutIsle(gelen); gelen = \"\"; }\n      else if (c != '\\r') gelen += c;\n    }\n  }\n};\n\nvoid setup() {\n  for (int i = 1; i <= ROLE_SAYISI; i++) {\n    pinMode(ROLE_PINLERI[i - 1], OUTPUT);\n    roleYaz(i, false);\n  }\n  BLEDevice::init(\"CodeStudio-ESP32\");\n  BLEServer *sunucu = BLEDevice::createServer();\n  sunucu->setCallbacks(new SunucuOlaylari());\n  BLEService *servis = sunucu->createService(SERVICE_UUID);\n  txKarakter = servis->createCharacteristic(TX_UUID, BLECharacteristic::PROPERTY_NOTIFY);\n  txKarakter->addDescriptor(new BLE2902());\n  BLECharacteristic *rx = servis->createCharacteristic(RX_UUID, BLECharacteristic::PROPERTY_WRITE);\n  rx->setCallbacks(new KomutOlaylari());\n  servis->start();\n  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);\n  BLEDevice::startAdvertising();\n}\n\nvoid loop() {\n  static unsigned long son = 0;\n  if (millis() - son >= 1000) {\n    son = millis();\n    int ham = analogRead(SENSOR_PIN);            // ESP32: 0..4095\n    gonder(\"ham:\" + String(ham));\n  }\n}\n"},relay:{"arduino/relay_serial.ino":"// ============================================================\n//  4 KANALLI RÖLE KUMANDA  (Arduino UNO / Nano)\n// ============================================================\n// Kullanım: Arduino IDE'de yükle, uygulamada \"USB ile bağlan\" de.\n// Röle 1..4 -> D4, D5, D6, D7\nconst int ROLE_PINLERI[] = {4, 5, 6, 7};\nconst int ROLE_SAYISI = 4;\nconst bool AKTIF_LOW = true;      // Röle modülün LOW ile çekiyorsa true\nbool durum[4] = {false, false, false, false};\nString satir = \"\";\n\nvoid roleYaz(int n, bool acik) {\n  durum[n - 1] = acik;\n  bool seviye = AKTIF_LOW ? !acik : acik;\n  digitalWrite(ROLE_PINLERI[n - 1], seviye ? HIGH : LOW);\n}\n\nvoid durumGonder() {              // \"R1:0,R2:1,R3:0,R4:0\"\n  for (int i = 1; i <= ROLE_SAYISI; i++) {\n    Serial.print(\"R\"); Serial.print(i); Serial.print(\":\"); Serial.print(durum[i - 1] ? 1 : 0);\n    Serial.print(i < ROLE_SAYISI ? \",\" : \"\\n\");\n  }\n}\n\nvoid komutIsle(String k) {\n  k.trim();\n  if (k.length() < 4 || k[0] != 'R' || k[2] != ':') return;\n  int n = k[1] - '0';\n  if (n < 1 || n > ROLE_SAYISI) return;\n  roleYaz(n, k[3] == '1');\n  durumGonder();\n}\n\nvoid setup() {\n  Serial.begin(9600);\n  for (int i = 1; i <= ROLE_SAYISI; i++) {\n    pinMode(ROLE_PINLERI[i - 1], OUTPUT);\n    roleYaz(i, false);\n  }\n}\n\nvoid loop() {\n  while (Serial.available()) {\n    char c = Serial.read();\n    if (c == '\\n') { komutIsle(satir); satir = \"\"; }\n    else if (c != '\\r') satir += c;\n  }\n  static unsigned long son = 0;\n  if (millis() - son >= 2000) { son = millis(); durumGonder(); }   // 2 saniyede bir durumu bildir\n}\n"}};
        function templateProject(key) {
            if (TPL_NEW[key]) { const t = TPL_NEW[key]; return { name: t.name, files: Object.assign({}, t.files), active: t.active }; }
            if (key === 'vite') return { name: 'react-mobil-uygulama', files: viteFiles(getApkInputs(true)), active: 'src/App.jsx' };
            const map = { led: 'App.jsx', notes: 'App.jsx', sensor: 'App.jsx', serial: 'App.jsx', ble: 'App.jsx', relay: 'App.jsx', react: 'App.jsx', reactTest: 'App.jsx', html: 'index.html', capacitor: 'index.html', python: 'main.py' };
            const f = map[key] || 'App.jsx';
            const names = { led: 'sanal-led-panel', notes: 'not-defteri', sensor: 'sensor-panosu', serial: 'usb-sensor-paneli', ble: 'ble-sensor-paneli', relay: 'role-kumanda', python: 'python-proje' };
            const files = { [f]: templates[key] };
            if (TEMPLATE_EXTRA[key]) Object.assign(files, TEMPLATE_EXTRA[key]);
            return { name: names[key] || 'proje', files, active: f };
        }

        window.addEventListener('DOMContentLoaded', () => {
            ace.require("ace/ext/language_tools");
            editor = ace.edit("editor");
            editor.setTheme("ace/theme/monokai");
            editor.setOptions({
                enableBasicAutocompletion: true,
                enableLiveAutocompletion: true,
                enableSnippets: true,
                showPrintMargin: false,
                highlightActiveLine: true,
                fontSize: fontSize
            });

            editor.commands.addCommand({ name: 'fmtCurrent', bindKey: { win: 'Shift-Alt-F', mac: 'Shift-Option-F' }, exec: () => { fmtCurrent(); } });
            editor.commands.addCommand({ name: 'runCode', bindKey: { win: 'Ctrl-Enter', mac: 'Command-Enter' }, exec: () => runOrCompileCode() });
            editor.commands.addCommand({ name: 'saveFile', bindKey: { win: 'Ctrl-S', mac: 'Command-S' }, exec: () => flSave() });
            editor.commands.addCommand({ name: 'saveFileAs', bindKey: { win: 'Ctrl-Shift-S', mac: 'Command-Shift-S' }, exec: () => flSaveAs() });

            editor.on('changeSelection', updateCursorStats);
            new ResizeObserver(() => editor.resize()).observe($('editor'));
            window.addEventListener('resize', () => editor.resize());
            window.addEventListener('pagehide', saveState);

            const st = loadState();
            let p = st && sanitizeProject(st.project);
            if (st) {
                if (st.fontSize) { fontSize = st.fontSize; editor.setFontSize(fontSize); }
                if (st.theme === 'chrome') { activeTheme = 'monokai'; toggleTheme(true); }
                autoRun = !!st.autoRun;
            }
            if (!p) p = templateProject('reactTest');
            project = p;
            $('projectName').value = project.name;
            updateAutoRunBtn();
            setViewport('phone');
            switchFile(project.active);
            initGh().catch(() => {});
            try { if (!navigator.webdriver || localStorage.getItem('cs_force_home') === '1') pmStartup(st && st.project); else { pmActive = true; if (!st) project.ph0 = pmAllHash(project); } } catch (e) { pmActive = true; }
            offInit(); offNet(); try { platInit(); } catch (e) { console.warn('plat', e); }
            try { a11yInit(); } catch (e) { console.warn('a11y', e); }
            initLibCache().catch(() => {}).then(() => {
                runOrCompileCode({ manual: false });
                setTimeout(() => {
                    prefetchLibs().then(r => { if (r.got) logToConsole('[Sistem] Kütüphaneler önbelleğe alındı; sonraki açılışlarda önizleme hızlı yüklenir.', 'success'); }).catch(() => {});
                }, 2500);
            });
        });

