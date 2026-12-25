        /* ---------------- YAYIN MERKEZİ (v67): tüm yayın adımları tek listede ---------------- */
        const HUB_RUNS = ['web', 'apk', 'release', 'store', 'backend', 'frontend', 'desktop'];
        const HUB_MANUAL = ['play_hesap', 'play_giris', 'play_formlar', 'play_test', 'play_uretim'];
        function hubState() {
            if (!project.hub || typeof project.hub !== 'object') project.hub = { runs: {}, manual: {} };
            if (!project.hub.runs) project.hub.runs = {}; if (!project.hub.manual) project.hub.manual = {};
            return project.hub;
        }
        function hubSanitize(o) {
            if (!o || typeof o !== 'object') return null;
            const out = { runs: {}, manual: {} };
            HUB_RUNS.forEach(k => { const r = o.runs && o.runs[k]; if (r && typeof r === 'object') out.runs[k] = { ok: r.ok === true, t: +r.t > 0 ? +r.t : 0, url: /^https:\/\/github\.com\//.test(r.url || '') ? String(r.url).slice(0, 300) : '' }; });
            HUB_MANUAL.forEach(k => { if (o.manual && o.manual[k] === true) out.manual[k] = true; });
            return out;
        }
        function hubMark(kind, conclusion, url) {
            if (HUB_RUNS.indexOf(kind) < 0) return;
            hubState().runs[kind] = { ok: conclusion === 'success', t: Date.now(), url: /^https:\/\/github\.com\//.test(url || '') ? String(url).slice(0, 300) : '' };
            scheduleSave();
        }
        function hubDate(t) { try { return new Date(t).toLocaleDateString('tr-TR'); } catch (e) { return ''; } }
        async function hubCollect() {
            const f = project.files, h = hubState(), items = [];
            const run = k => h.runs[k] || null;
            const add = (phase, key, title, state, why, act, label) => items.push({ phase, key, title, state, why, act: act || null, label: label || '' });
            const app = has(f, 'index.html') || ['App.jsx', 'src/App.jsx', 'App.tsx', 'src/App.tsx'].some(x => has(f, x));
            add('Hazırlık', 'app', 'Uygulama projede', app ? 'ok' : 'todo', app ? 'index.html ya da App.jsx bulundu.' : 'Yayınlanacak bir uygulama yok: index.html ya da App.jsx gerekir.', null, '');
            let sec = []; try { sec = secScan(f); } catch (e) {}
            add('Hazırlık', 'sec', 'Koda yazılmış gizli anahtar yok', sec.length ? 'todo' : 'ok', sec.length ? sec.length + ' gizli anahtar / şifre bulundu.' : 'Tarama temiz.', () => prepOpen(), 'Kontrol et');
            const dir = legalDir(), legal = has(f, dir + 'privacy.html') && has(f, dir + 'terms.html');
            add('Hazırlık', 'legal', 'Gizlilik politikası ve kullanım şartları', legal ? 'ok' : 'todo', legal ? 'Sayfalar projede.' : 'Mağazalar gizlilik politikası adresi ister.', () => prepOpen(), 'Ekle');
            const wp = has(f, dir + 'manifest.webmanifest') && has(f, dir + 'sw.js');
            add('Hazırlık', 'wp', 'Çevrimdışı çalışma ve ana ekrana ekleme', wp ? 'ok' : 'todo', wp ? 'Manifest ve service worker var.' : 'Web paketi eklenmemiş.', () => prepOpen(), 'Ekle');
            const repo = (($('ghRepo') || {}).value || '').trim(), repoOk = /^[\w.-]+\/[\w.-]+$/.test(repo);
            add('GitHub ve web', 'gh', 'GitHub hesabı ve depo', ghHasToken && repoOk ? 'ok' : 'todo', !ghHasToken ? 'GitHub\'a bağlanılmamış.' : repoOk ? repo + ' deposuna bağlı.' : 'Depo adı ("kullanici/depo") yazılmamış.', () => { hubClose(); switchTab('apkBuilder'); }, 'Bağlan');
            const rw = run('web'), site = wpSiteUrl();
            add('GitHub ve web', 'web', 'Web sitesi yayında', rw && rw.ok ? 'ok' : rw ? 'warn' : 'todo', rw ? (rw.ok ? 'Son başarılı yayın: ' + hubDate(rw.t) + (site ? ' · ' + site : '') : 'Son yayın başarısız oldu (' + hubDate(rw.t) + ').') : 'Henüz yayınlanmadı.', () => { hubClose(); publishWeb(); }, rw ? 'Yeniden yayınla' : 'Yayınla');
            let dc = null; try { dc = depCfg(); } catch (e) {}
            if (has(f, 'render.yaml')) {
                const rb = run('backend');
                add('GitHub ve web', 'backend', 'Arka yüz sunucusu (Render)', rb && rb.ok ? 'ok' : rb ? 'warn' : 'todo', rb ? (rb.ok ? 'Son başarılı kontrol: ' + hubDate(rb.t) : 'Son kontrol başarısız: Render günlüğüne bak.') : 'Yayın planı hazır; henüz doğrulanmadı.', () => { hubClose(); depOpen(); }, 'Yayın planı');
            }
            let ks = null; try { ks = await ksLoad(ksPid()); } catch (e) {}
            add('Android', 'ks', 'İmza anahtarı (yedeği sakla!)', ks ? 'ok' : 'todo', ks ? 'Bu cihazda var. Yedek dosyası güvenli bir yerde mi?' : 'İlk imzalı derlemede otomatik üretilir.', () => { hubClose(); signOpen(); }, 'İmza paneli');
            const rr = run('release');
            add('Android', 'release', 'İmzalı APK + AAB derlendi', rr && rr.ok ? 'ok' : rr ? 'warn' : 'todo', rr ? (rr.ok ? 'Son başarılı derleme: ' + hubDate(rr.t) : 'Son derleme başarısız oldu (' + hubDate(rr.t) + ').') : 'Henüz derlenmedi.', () => { hubClose(); signOpen(); }, 'İmzalı derle');
            const stOkFiles = has(f, ST_FILES.title) && has(project.bins || {}, ST_ICON); let stBad = [];
            try { stLoadFromFiles(); stBad = stCheck(stValues()); } catch (e) {}
            add('Mağaza', 'kit', 'Mağaza metinleri, simge, öne çıkan görsel', stOkFiles && !stBad.length ? 'ok' : stOkFiles ? 'warn' : 'todo', stOkFiles ? (stBad.length ? stBad[0] + '.' : 'Dosyalar projede.') : 'Henüz hazırlanmadı.', () => { hubClose(); stOpen(); }, 'Mağaza kiti');
            const rs = run('store');
            add('Mağaza', 'shots', 'Telefon ekran görüntüleri (en az 2)', rs && rs.ok ? 'ok' : rs ? 'warn' : 'todo', rs ? (rs.ok ? 'Son başarılı üretim: ' + hubDate(rs.t) + '. Sayısını Artifacts içinde kontrol et.' : 'Son üretim başarısız oldu.') : 'Henüz üretilmedi.', () => { hubClose(); stOpen(); }, 'Üret');
            const man = [['play_hesap', 'Play Console geliştirici hesabı açıldı', 'Tek seferlik ücretli kayıt; kimlik doğrulaması günler sürebilir.'], ['play_giris', 'Play Console\'da uygulama oluşturuldu, mağaza girişi dolduruldu', 'Metinler ve görseller store/PLAY-ADIMLARI.md\'deki gibi.'], ['play_formlar', 'Veri güvenliği, içerik derecelendirme ve gizlilik adresi formları dolduruldu', 'Öneriler store/PLAY-ADIMLARI.md içinde; yanıtlar senin sorumluluğunda.'], ['play_test', 'AAB "Dahili test"e yüklendi ve telefonda denendi', 'Üretime çıkmadan önce kendi telefonunda dene.'], ['play_uretim', 'Üretim sürümü incelemeye gönderildi', 'İnceleme birkaç gün sürebilir.']];
            man.forEach(m => add('Play Console (senin yapacakların)', m[0], m[1], h.manual[m[0]] ? 'ok' : 'manual', m[2], null, ''));
            return items;
        }
        async function hubRender() {
            const items = await hubCollect(), box = $('hubList'); box.textContent = '';
            const done = items.filter(x => x.state === 'ok').length, pct = Math.round(done * 100 / items.length);
            $('hubBar').style.width = pct + '%'; $('hubProg').setAttribute('aria-valuenow', String(pct)); $('hubPct').textContent = done + ' / ' + items.length + ' adım tamam';
            const next = items.find(x => x.state !== 'ok'), nb = $('hubNext'); nb.textContent = '';
            if (next) {
                const t = document.createElement('div'); t.className = 'font-semibold text-white'; t.textContent = 'Sıradaki adım: ' + next.title; nb.appendChild(t);
                const w = document.createElement('div'); w.className = 'text-gray-300'; w.textContent = next.why; nb.appendChild(w);
                if (next.act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium'; b.textContent = next.label || 'Aç'; b.onclick = () => next.act(); nb.appendChild(b); }
                else if (next.state === 'manual') { const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium'; b.textContent = 'Yaptım, işaretle'; b.onclick = () => hubToggle(next.key); nb.appendChild(b); }
            } else { const t = document.createElement('div'); t.className = 'font-semibold text-emerald-300'; t.textContent = 'Tüm adımlar tamam. Uygulaman yayında!'; nb.appendChild(t); }
            let phase = '';
            items.forEach(x => {
                if (x.phase !== phase) { phase = x.phase; const hd = document.createElement('div'); hd.className = 'pt-2 text-[11px] uppercase tracking-wide text-gray-400'; hd.textContent = phase; box.appendChild(hd); }
                const row = document.createElement('div'); row.className = 'flex items-start gap-2 rounded-lg border border-vscode-border bg-vscode-bg p-2';
                const ic = document.createElement('span'); ic.setAttribute('aria-hidden', 'true'); ic.className = 'shrink-0 w-4 text-center font-bold ' + (x.state === 'ok' ? 'text-emerald-300' : x.state === 'warn' ? 'text-amber-300' : 'text-gray-400'); ic.textContent = x.state === 'ok' ? '✓' : x.state === 'warn' ? '!' : '○';
                const tx = document.createElement('div'); tx.className = 'min-w-0 flex-1';
                const a = document.createElement('div'); a.className = x.state === 'ok' ? 'text-emerald-300' : 'text-gray-100'; a.textContent = (x.state === 'ok' ? 'Tamam: ' : x.state === 'warn' ? 'Dikkat: ' : x.state === 'manual' ? 'Sırada: ' : 'Yapılacak: ') + x.title; tx.appendChild(a);
                const b = document.createElement('div'); b.className = 'text-gray-400 text-[11px] break-words'; b.textContent = x.why; tx.appendChild(b);
                row.appendChild(ic); row.appendChild(tx);
                if (x.key.indexOf('play_') === 0) { const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = x.state === 'ok'; cb.setAttribute('aria-label', x.title + ' — yapıldı'); cb.onchange = () => hubToggle(x.key); cb.className = 'mt-0.5 shrink-0'; row.appendChild(cb); }
                else if (x.act && x.state !== 'ok') { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'shrink-0 px-2 py-1 rounded bg-vscode-border text-gray-200'; bt.textContent = x.label; bt.setAttribute('aria-label', x.label + ': ' + x.title); bt.onclick = () => x.act(); row.appendChild(bt); }
                box.appendChild(row);
            });
        }
        function hubToggle(key) { if (HUB_MANUAL.indexOf(key) < 0) return; const m = hubState().manual; if (m[key]) delete m[key]; else m[key] = true; scheduleSave(); hubRender(); }
        function hubOpen() { glShow('hubPanel', true); hubRender(); }
        function hubClose() { glShow('hubPanel', false); }
