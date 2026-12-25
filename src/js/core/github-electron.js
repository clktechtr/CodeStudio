        /* ---------------- GITHUB'A GÖNDER ----------------
           Token: AES-GCM ile şifrelenip IndexedDB'de saklanır. Şifre anahtarı dışa aktarılamaz (extractable:false).
           Düz metin olarak hiçbir yere (localStorage, proje, ZIP) yazılmaz. */
        const GH_KEY = 'codestudio_gh';
        const GH_API = 'https://api.github.com';
        let ghTokenMem = null;
        let ghHasToken = false;
        let ghPoll = 0;

        async function secureKey(create) {
            let k = await idbGet('tokenKey', 'secure');
            if (!k && create) {
                k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
                if (!(await idbPut('tokenKey', k, 'secure'))) throw new Error('anahtar saklanamadı');
            }
            return k;
        }
        async function saveGhToken(token) {
            const key = await secureKey(true);
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token));
            if (!(await idbPut('token', { iv, ct }, 'secure'))) throw new Error('token saklanamadı');
        }
        async function loadGhToken() {
            if (ghTokenMem) return ghTokenMem;
            try {
                const rec = await idbGet('token', 'secure'), key = await secureKey(false);
                if (!rec || !key) return null;
                return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, rec.ct));
            } catch (e) { return null; }
        }

        function ghSettings() { try { return JSON.parse(localStorage.getItem(GH_KEY) || '{}') || {}; } catch (e) { return {}; } }
        function saveGhSettings(extra) {
            try {
                localStorage.setItem(GH_KEY, JSON.stringify(Object.assign(ghSettings(), {
                    repo: $('ghRepo').value.trim(), branch: $('ghBranch').value.trim(), msg: $('ghMsg').value,
                    mirror: $('ghMirror').checked, create: $('ghCreate').checked, pub: $('ghPublic').checked
                }, extra || {})));
            } catch (e) {}
        }

        function updateGhUi() {
            $('ghTokenBox').classList.toggle('hidden', ghHasToken);
            $('ghConnected').classList.toggle('hidden', !ghHasToken);
            const u = ghSettings().login;
            $('ghUser').textContent = u ? '@' + u + ' olarak bağlı' : 'Token kayıtlı';
        }

        async function initGh() {
            const st = ghSettings();
            if (st.repo) $('ghRepo').value = st.repo;
            if (st.branch) $('ghBranch').value = st.branch;
            if (typeof st.msg === 'string' && st.msg) $('ghMsg').value = st.msg;
            $('ghMirror').checked = !!st.mirror;
            $('ghCreate').checked = st.create === undefined ? true : !!st.create;
            $('ghPublic').checked = !!st.pub;
            ghHasToken = !!(await idbGet('token', 'secure'));
            updateGhUi();
        }

        function ghExplain(status, j) {
            const m = (j && j.message) || '';
            if (status === 401) return 'Token geçersiz veya süresi dolmuş (401). Yeni bir token oluşturup kaydet.';
            if (status === 403) return 'İzin reddedildi (403): ' + m + ' Token\'da "Contents" ve "Workflows" yazma izni olmalı.';
            if (status === 404) return 'Bulunamadı (404). Depo adı yanlış olabilir ya da token bu depoya erişemiyor.';
            if (status === 409) return m || 'Çakışma (409).';
            if (status === 422) return 'GitHub isteği reddetti (422): ' + m;
            return 'GitHub hatası ' + status + ': ' + m;
        }
        async function ghApi(token, method, path, body) {
            const headers = { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
            if (body) headers['Content-Type'] = 'application/json';
            const r = await fetch(GH_API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
            let json = null;
            try { json = await r.json(); } catch (e) {}
            if (!r.ok) { const err = new Error(ghExplain(r.status, json)); err.status = r.status; err.raw = String(json && json.message || ''); throw err; }
            return json;
        }

        async function connectGhToken() {
            const inp = $('ghToken');
            const token = inp.value.trim();
            if (!token) return toast('Token\'ı yapıştır');
            if (/\s/.test(token)) return toast('Token boşluk içeremez');
            try {
                const me = await ghApi(token, 'GET', '/user');
                ghTokenMem = null;
                try { await saveGhToken(token); }
                catch (e) { ghTokenMem = token; toast('Bu ortamda güvenli saklama yok; token yalnızca bu oturumda tutulacak'); }
                inp.value = '';
                ghHasToken = true;
                saveGhSettings({ login: me.login });
                updateGhUi();
                try { ghNewHint(); } catch (e0) {}
                if (!ghTokenMem) toast('Bağlandı: @' + me.login + ' (token şifrelenip kaydedildi)');
            } catch (e) { toast(e.message); }
        }
        async function forgetGhToken() {
            if (!(await askConfirm('Token\'ı sil', 'Kayıtlı GitHub token\'ı bu tarayıcıdan silinecek. GitHub tarafında da iptal etmeni öneririm.', 'Sil'))) return;
            ghTokenMem = null;
            await idbDel('token', 'secure');
            await idbDel('tokenKey', 'secure');
            ghHasToken = false;
            saveGhSettings({ login: '' });
            updateGhUi();
            toast('Token silindi');
        }

        function ghLog(msg) {
            const el = $('ghLog');
            el.textContent += (el.textContent ? '\n' : '') + msg;
            el.scrollTop = el.scrollHeight;
        }
        function ghLink(label, href) {
            const a = document.createElement('a');
            a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
            a.className = 'text-sky-400 underline mr-3';
            a.textContent = label;
            $('ghLinks').appendChild(a);
        }
        const ghSleep = (ms) => new Promise(r => setTimeout(r, ms));

        function utf8ToB64(str) { return btoa(unescape(encodeURIComponent(str))); }

        async function pushToGitHub(opts) {
            const web = !!(opts && opts.web === true);
            const desktop = !!(opts && opts.desktop === true);
            const release = !!(opts && opts.release === true);
            const store = !!(opts && opts.store === true);
            hideBuildFail();
            const btn = $('ghPushBtn');
            $('ghLog').textContent = '';
            $('ghLinks').textContent = '';
            const token = await loadGhToken();
            if (!token) return toast('Önce GitHub token\'ını kaydet');
            const m = /^([\w.-]+)\/([\w.-]+)$/.exec($('ghRepo').value.trim());
            if (!m) return toast('Depo adı "kullanici/depo" biçiminde olmalı');
            const owner = m[1], name = m[2];
            const branch = $('ghBranch').value.trim() || 'main';
            if (!/^[\w./-]+$/.test(branch)) return toast('Geçersiz dal adı');
            const message = $('ghMsg').value.trim() || 'CodeStudio ile güncellendi';
            if (!(await secGate())) return;
            saveGhSettings();
            btn.disabled = true;
            $('ghLog').textContent = '';
            $('ghLinks').textContent = '';
            ghPoll++;
            const base = '/repos/' + owner + '/' + name;
            const hasWorkflow = Object.keys(project.files).some(n => /^\.github\/workflows\//.test(n));
            let step = '', pushOk = false;
            try {
                step = 'depo';
                ghLog('Depo kontrol ediliyor...');
                let info;
                try { info = await ghApi(token, 'GET', base); }
                catch (e) {
                    if (e.status === 404 && $('ghCreate').checked) {
                        const me = await ghApi(token, 'GET', '/user');
                        if (me.login.toLowerCase() !== owner.toLowerCase()) throw new Error('Otomatik oluşturma yalnızca kendi hesabında çalışır.');
                        ghLog('Depo yok; ' + ((web || ($('ghPublic') && $('ghPublic').checked)) ? 'herkese açık' : 'gizli') + ' depo oluşturuluyor...');
                        info = await ghApi(token, 'POST', '/user/repos', { name, private: !(web || ($('ghPublic') && $('ghPublic').checked)), auto_init: true });
                    } else throw e;
                }
                if (info.permissions && info.permissions.push === false) throw new Error('Bu depoya yazma iznin yok (token izinlerini kontrol et).');
                if (web && info.private) throw new Error('Web yayını (GitHub Pages) ücretsiz hesapta yalnızca herkese açık depolarda çalışır ve "' + name + '" gizli. GitHub\'da depo → Settings → Danger Zone → Change visibility ile herkese açık yap, ya da yeni bir depo adı yaz (otomatik herkese açık oluşturulur). Dikkat: kaynak kodun herkese görünür olur.');

                step = 'dal';
                let parent = null, createRef = false;
                try { parent = (await ghApi(token, 'GET', base + '/git/ref/heads/' + branch)).object.sha; }
                catch (e) { if (e.status !== 404 && e.status !== 409) throw e; }
                if (!parent) {
                    let def = null;
                    try { def = (await ghApi(token, 'GET', base + '/git/ref/heads/' + info.default_branch)).object.sha; }
                    catch (e) { if (e.status !== 404 && e.status !== 409) throw e; }
                    if (def) { parent = def; createRef = true; ghLog('"' + branch + '" dalı yok; "' + info.default_branch + '" dalından oluşturulacak.'); }
                    else {
                        ghLog('Depo boş; ilk commit oluşturuluyor...');
                        const r = await ghApi(token, 'PUT', base + '/contents/README.md', { message: 'İlk commit', content: utf8ToB64('# ' + name + '\n'), branch });
                        parent = r.commit.sha;
                    }
                }
                const linked = !!(project.gh && project.gh.repo.toLowerCase() === (owner + '/' + name).toLowerCase() && project.gh.branch === branch);
                if (linked && project.gh.baseSha && parent !== project.gh.baseSha) {
                    if (!(await askConfirm('GitHub\'da yeni değişiklik var', 'Bu projeyi açtığından beri depoda başka commit yapılmış. Devam edersen dosyaların GitHub\'daki aynı dosyaların üzerine yazılır (birleştirme yapılmaz). Devam edilsin mi?', 'Üzerine yaz'))) { ghLog('İptal edildi: depoda yeni değişiklik var.'); return false; }
                }
                const onlyChanged = linked && !!project.gh.hashes && parent === project.gh.baseSha;
                const parentCommit = await ghApi(token, 'GET', base + '/git/commits/' + parent);
                const baseTree = parentCommit.tree.sha;

                if (web) {
                    step = 'pages';
                    await ensurePages(token, base);
                }
                step = 'dosyalar';
                let names = Object.keys(project.files).concat(Object.keys(project.bins || {})); const entries = [];
                if (onlyChanged) { const cur = pmHashes(project); names = names.filter(n => project.gh.hashes[n] !== cur[n]); }
                ghLog(names.length + (onlyChanged ? ' değişen dosya yükleniyor...' : ' dosya yükleniyor...'));
                for (let i = 0; i < names.length; i += 4) {
                    const chunk = names.slice(i, i + 4);
                    const res = await Promise.all(chunk.map(n => has(project.files, n)
                        ? ghApi(token, 'POST', base + '/git/blobs', { content: project.files[n], encoding: 'utf-8' })
                        : ghApi(token, 'POST', base + '/git/blobs', { content: project.bins[n], encoding: 'base64' })));
                    chunk.forEach((n, j) => entries.push({ path: n, mode: '100644', type: 'blob', sha: res[j].sha }));
                }
                if ($('ghMirror').checked) {
                    const t = await ghApi(token, 'GET', base + '/git/trees/' + baseTree + '?recursive=1');
                    const del = (t.tree || []).filter(x => x.type === 'blob' && !has(project.files, x.path) && !has(project.bins || {}, x.path) && !/^(android|ios|node_modules)\//.test(x.path));
                    del.forEach(x => entries.push({ path: x.path, mode: '100644', type: 'blob', sha: null }));
                    if (del.length) ghLog(del.length + ' eski dosya depodan silinecek.');
                    if (t.truncated) ghLog('Uyarı: depo çok büyük, silme listesi eksik olabilir.');
                }

                if (onlyChanged) {
                    const gone = Object.keys(project.gh.hashes).filter(n => !has(project.files, n) && !has(project.bins || {}, n) && !entries.some(e => e.path === n));
                    gone.forEach(n => entries.push({ path: n, mode: '100644', type: 'blob', sha: null }));
                    if (gone.length) ghLog(gone.length + ' silinen dosya depodan kaldırılacak.');
                }
                step = 'commit';
                const tree = await ghApi(token, 'POST', base + '/git/trees', { base_tree: baseTree, tree: entries });
                if (tree.sha === baseTree) {
                    ghLog('✓ Değişiklik yok; depo zaten güncel.');
                    if (web) { const u = await webUrl(token, base, owner, name); ghLog('Site adresi: ' + u); showApkQr(u, 'web'); }
                    if (desktop) { await startDesktopRun(token, base, branch); await pollGhRuns(token, base, parent, owner, name, branch, 'desktop'); }
                    if (store) { await startStoreRun(token, base, branch); await pollGhRuns(token, base, parent, owner, name, branch, 'store'); }
                    else if (release) { await startReleaseRun(token, base, branch); await pollGhRuns(token, base, parent, owner, name, branch, 'release'); }
                    ghLink('Actions sayfası', 'https://github.com/' + owner + '/' + name + '/actions');
                    try { pmAfterPush(owner, name, branch, parent); } catch (e) {}
                    pushOk = true; return true;
                }
                const nc = await ghApi(token, 'POST', base + '/git/commits', { message, tree: tree.sha, parents: [parent] });
                if (createRef) await ghApi(token, 'POST', base + '/git/refs', { ref: 'refs/heads/' + branch, sha: nc.sha });
                else await ghApi(token, 'PATCH', base + '/git/refs/heads/' + branch, { sha: nc.sha });
                ghLog('✓ Gönderildi: ' + nc.sha.slice(0, 7) + ' (' + branch + ')');
                pushOk = true; try { pmAfterPush(owner, name, branch, nc.sha); } catch (e) {}
                ghLink('Commit', 'https://github.com/' + owner + '/' + name + '/commit/' + nc.sha);
                ghLink('Actions', 'https://github.com/' + owner + '/' + name + '/actions');
                if (desktop) { btn.disabled = false; await startDesktopRun(token, base, branch); await pollGhRuns(token, base, nc.sha, owner, name, branch, 'desktop'); }
                else if (store) { btn.disabled = false; await startStoreRun(token, base, branch); await pollGhRuns(token, base, nc.sha, owner, name, branch, 'store'); }
                else if (release) { btn.disabled = false; await startReleaseRun(token, base, branch); await pollGhRuns(token, base, nc.sha, owner, name, branch, 'release'); }
                else if (hasWorkflow) { btn.disabled = false; await pollGhRuns(token, base, nc.sha, owner, name, branch, (opts && opts.kind) || (web ? 'web' : 'apk')); }
            } catch (e) {
                ghLog('✗ ' + e.message);
                try { wzReportPushError(e, step); } catch (x) {}
                if (hasWorkflow && ['commit', 'dosyalar'].includes(step) && [403, 404, 422].includes(e.status)) {
                    ghLog('İpucu: workflow dosyası için token\'da "Workflows: Read and write" (klasik tokenda "workflow") izni gerekir.');
                }
            } finally { btn.disabled = false; }
            return pushOk;
        }


        /* ---------------- MASAÜSTÜ PROGRAMI (ELECTRON) ---------------- */
        const DESKTOP_MAIN = "// CodeStudio masaüstü kabuğu: uygulamanı (app/ klasörü) bir pencerede açar.\nconst { app, BrowserWindow, shell, dialog } = require('electron');\nconst path = require('path');\n\nfunction pencereOlustur() {\n  const pencere = new BrowserWindow({\n    width: 1000,\n    height: 720,\n    minWidth: 360,\n    minHeight: 480,\n    backgroundColor: '#0f172a',\n    autoHideMenuBar: true,\n    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }\n  });\n\n  // Dış bağlantıları (https://...) uygulama içinde değil, tarayıcıda aç\n  pencere.webContents.setWindowOpenHandler(({ url }) => {\n    if (/^https?:/i.test(url)) shell.openExternal(url);\n    return { action: 'deny' };\n  });\n\n  // USB seri port (Arduino) izinleri: Web Serial kullanan uygulamalar için\n  const oturum = pencere.webContents.session;\n  oturum.setPermissionCheckHandler((wc, izin) => izin === 'serial' || izin === 'clipboard-sanitized-write');\n  oturum.setDevicePermissionHandler((ayrinti) => ayrinti.deviceType === 'serial');\n  oturum.on('select-serial-port', async (olay, portlar, wc, geri) => {\n    olay.preventDefault();\n    if (!portlar.length) return geri('');\n    if (portlar.length === 1) return geri(portlar[0].portId);\n    const r = await dialog.showMessageBox(pencere, {\n      type: 'question',\n      message: 'Hangi cihaza bağlanılsın?',\n      buttons: portlar.map((p) => p.displayName || p.portName || p.portId).concat(['İptal']),\n      cancelId: portlar.length\n    });\n    geri(r.response < portlar.length ? portlar[r.response].portId : '');\n  });\n\n  pencere.loadFile(path.join(__dirname, 'app', 'index.html'));\n}\n\napp.whenReady().then(pencereOlustur);\napp.on('window-all-closed', () => app.quit());\n";
        function makeDesktopPackageJson(i) {
            return JSON.stringify({
                name: i.pkg, productName: i.name, version: i.verName, description: i.name + ' masaüstü programı',
                author: 'CodeStudio', private: true, main: 'main.cjs',
                scripts: { start: 'electron .' },
                devDependencies: { 'electron': '^33.0.0', 'electron-builder': '^25.1.8' },
                build: {
                    appId: i.appId, productName: i.name, directories: { output: 'dist' },
                    files: ['main.cjs', 'app/**/*', 'package.json'],
                    win: { target: ['portable'], artifactName: '${name}-Windows.${ext}' },
                    portable: { artifactName: '${name}-Windows.${ext}' },
                    mac: { target: ['zip'], artifactName: '${name}-macOS-${arch}.${ext}' },
                    linux: { target: ['AppImage'], artifactName: '${name}-Linux.${ext}' }
                }
            }, null, 2);
        }
        function makeDesktopWorkflow() {
            return `name: Masaüstü Programı Derle
on:
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    strategy:
      fail-fast: false
      matrix:
        os: [ windows-latest, macos-latest, ubuntu-latest ]
    runs-on: \${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

${tsStep()}      - name: Web uygulamasını derle ve desktop/app içine koy
        shell: bash
        run: |
          mkdir -p desktop/app
          if [ -f package.json ] && grep -q '"vite"' package.json; then
            npm install
            npm run build
            cp -r dist/. desktop/app/
          else
            node -e "const fs=require('fs');for(const f of fs.readdirSync('.')){if(['desktop','.git','.github','node_modules'].includes(f))continue;fs.cpSync(f,'desktop/app/'+f,{recursive:true});}"
          fi

      - name: Masaüstü paketini derle
        shell: bash
        working-directory: desktop
        env:
          CSC_IDENTITY_AUTO_DISCOVERY: false
        run: |
          if [ -f ../assets/icon-only.png ]; then mkdir -p build && cp ../assets/icon-only.png build/icon.png; fi
          npm install
          npx electron-builder --publish never

      - uses: actions/upload-artifact@v4
        with:
          name: desktop-\${{ matrix.os }}
          path: |
            desktop/dist/*.exe
            desktop/dist/*.zip
            desktop/dist/*.AppImage
          if-no-files-found: error

  release:
    needs: build
    if: \${{ !cancelled() && needs.build.result != 'cancelled' }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with:
          path: out
          pattern: desktop-*
          merge-multiple: true

      - name: Release olarak yayınla (indirme bağlantısı)
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          TAG="desktop-\${{ github.run_number }}"
          gh release create "$TAG" out/* --repo "\${{ github.repository }}" --target "\${{ github.sha }}" --title "Masaüstü $TAG" --notes "CodeStudio ile derlendi" || gh release upload "$TAG" out/* --repo "\${{ github.repository }}" --clobber`;
        }
        async function startDesktopRun(token, base, branch) {
            ghPollSince = Date.now() - 60000;
            ghLog('Masaüstü derlemesi başlatılıyor...');
            for (let k = 0; k < 8; k++) {
                try { await ghApi(token, 'POST', base + '/actions/workflows/desktop.yml/dispatches', { ref: branch }); return; }
                catch (e) {
                    if (e.status === 403) throw new Error('Derlemeyi başlatma izni yok: token\'da "Actions: Read and write" (klasik tokenda "workflow") izni gerekir.');
                    if (e.status !== 404 && e.status !== 422) throw e;
                    await ghSleep(window.__GH_POLL_MS || 3000);   // yeni workflow dosyası GitHub'da görünene kadar bekle
                }
            }
            throw new Error('Derleme başlatılamadı (workflow dosyası henüz görünmedi). Birkaç saniye sonra tekrar dene.');
        }
        async function publishDesktop() {
            const token = await loadGhToken();
            if (!token) { setBuildStep(2); return toast('Önce GitHub token\'ını kaydet'); }
            if (!/^[\w.-]+\/[\w.-]+$/.test((document.getElementById('ghRepo').value || '').trim())) { setBuildStep(2); document.getElementById('ghRepo').focus(); return toast('Depo adını "kullanici/depo" biçiminde yaz'); }
            await brandEnsure({ kind: 'desktop' });
            const f = project.files;
            const hasPkg = has(f, 'package.json');
            const reactApp = ['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x));
            if (!(hasPkg && /"vite"/.test(f['package.json']))) {
                if (!hasPkg && reactApp) ensureWebReactFiles();
                else if (!has(f, 'index.html')) { setBuildStep(1); return toast('Projede masaüstüne çevrilecek bir uygulama yok. Önce AI ile bir uygulama üret.'); }
            }
            const i = getApkInputs(true);
            putFile('desktop/package.json', makeDesktopPackageJson(i));
            putFile('desktop/main.cjs', DESKTOP_MAIN);
            const wf = '.github/workflows/desktop.yml';
            if (!has(f, wf) || /^name: Masaüstü Programı Derle/.test(f[wf])) putFile(wf, makeDesktopWorkflow());
            renderFiles(); scheduleSave();
            setBuildStep(3);
            await pushToGitHub({ desktop: true });
        }
