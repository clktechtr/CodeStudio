        /* ---------------- ÖNCEKİ SOHBETLER ---------------- */
        function aiHistGet() { try { const a = JSON.parse(localStorage.getItem('codestudio_aichats') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
        function aiHistPut(a) {
            a = a.slice(0, 30);
            while (a.length) { try { localStorage.setItem('codestudio_aichats', JSON.stringify(a)); return true; } catch (e) { a = a.slice(0, a.length - 1); } }
            try { localStorage.removeItem('codestudio_aichats'); } catch (e) {}
            return false;
        }
        function aiArchiveCurrent() {
            const msgs = aiMsgs.filter(m => m.role === 'user' || m.role === 'model');
            const first = msgs.find(m => m.role === 'user');
            if (!first) return false;
            const title = String(first.text).replace(/^\(Otomatik onarım\)\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Sohbet';
            const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), title, proj: project.name, msgs: msgs.slice(-30).map(m => ({ role: m.role, text: String(m.text).slice(0, 6000), shown: m.shown, via: m.via })) };
            return aiHistPut([e].concat(aiHistGet()));
        }
        function openAiHist() {
            const p = document.getElementById('aiHistPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            renderAiHist();
        }
        function closeAiHist() { const p = document.getElementById('aiHistPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function renderAiHist() {
            const box = document.getElementById('aiHistList'), list = aiHistGet();
            box.textContent = '';
            if (!list.length) {
                const d = document.createElement('div'); d.className = 'text-gray-500 text-center py-6';
                d.textContent = 'Henüz kayıtlı sohbet yok. "Yeni sohbet"e basınca mevcut sohbet buraya kaydedilir.'; box.appendChild(d); return;
            }
            list.forEach(e => {
                const row = document.createElement('div');
                row.className = 'bg-vscode-bg border border-vscode-border rounded-lg p-2 flex items-center gap-2';
                const info = document.createElement('div'); info.className = 'min-w-0 flex-1';
                const t = document.createElement('div'); t.className = 'text-white truncate'; t.textContent = e.title;
                const sub = document.createElement('div'); sub.className = 'text-[11px] text-gray-500 truncate';
                sub.textContent = new Date(e.ts).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · ' + (e.proj || 'proje') + ' · ' + e.msgs.length + ' mesaj';
                info.appendChild(t); info.appendChild(sub);
                const open = document.createElement('button'); open.className = 'px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white'; open.textContent = 'Aç'; open.dataset.hist = e.id; open.onclick = () => aiHistOpen(e.id);
                const del = document.createElement('button'); del.className = 'px-2 py-1 rounded bg-vscode-border text-red-300'; del.textContent = '🗑'; del.setAttribute('aria-label', 'Sohbeti sil'); del.onclick = () => aiHistDel(e.id);
                row.appendChild(info); row.appendChild(open); row.appendChild(del); box.appendChild(row);
            });
        }
        function aiHistOpen(id) {
            if (aiBusy) return toast('AI şu an cevap yazıyor');
            const all = aiHistGet(), e = all.find(x => x.id === id);
            if (!e) return;
            aiHistPut(all.filter(x => x.id !== id));
            aiArchiveCurrent();
            aiMsgs = e.msgs.slice();
            aiSaveChat(); aiRenderChat(); closeAiHist();
            toast('Sohbet açıldı: ' + e.title);
        }
        function aiHistDel(id) { aiHistPut(aiHistGet().filter(x => x.id !== id)); renderAiHist(); }
        async function aiHistClear() {
            if (!aiHistGet().length) return;
            if (await askConfirm('Geçmişi sil', 'Kayıtlı tüm önceki AI sohbetleri silinecek. Şimdiki sohbet etkilenmez.', 'Sil')) { aiHistPut([]); renderAiHist(); }
        }

        /* ---------------- PROJEYE ÖZEL AI ÖNERİLERİ ---------------- */
        /* (bildirimler başta tanımlı) */
        function aiProjSig() {
            const n = Object.keys(project.files).sort(); let tot = 0;
            n.forEach(k => { tot += (fileText(k) || '').length; });
            return project.name + '|' + n.join(',') + '|' + Math.round(tot / 300);
        }
        function aiLocalSuggest() {
            const names = Object.keys(project.files), txt = names.map(n => /\.(jsx?|tsx?|html?|css|ino|py|json)$/i.test(n) ? (fileText(n) || '') : '').join('\n').slice(0, 80000);
            const L = [];
            const add = (label, prompt) => { if (!L.some(x => x.label === label)) L.push({ label, prompt }); };
            if (/CS_NATIVE|navigator\.(serial|bluetooth)|Serial\.|bluetooth/i.test(txt)) {
                add('Mikrodenetleyici analizi', aiQuickText('mcu'));
                add('Bağlantı durumu göstergesi', 'Kart bağlantı durumunu ekranın üstünde renkli bir gösterge ile göster (bağlı / bağlı değil). Mevcut tasarımı bozma.');
            }
            if (/<canvas|oyun|game/i.test(txt)) add('Skor ekle', 'Oyuna bir skor göstergesi ve en yüksek skoru telefonda saklayan bir özellik ekle.');
            if (/useState/.test(txt) && !/localStorage/.test(txt)) add('Verileri kaydet', 'Uygulamanın verileri sayfa kapanınca kaybolmasın; localStorage ile kaydet ve açılışta geri yükle.');
            if (has(project.files, 'package.json')) add('APK için kontrol et', 'Bu projeyi Capacitor ile APK yapmak için kontrol et; derlemeyi bozabilecek eksik ya da hatalı bir şey varsa düzelt.');
            if (!/<button|onClick/i.test(txt)) add('Buton + sayaç ekle', aiQuickText('addButton'));
            if (!/\btest\s*\(/.test(txt)) add('Test yaz', 'Bu uygulama için 3 basit test yaz (Testler sekmesinin test/expect biçimiyle).');
            add('Tasarımı güzelleştir', 'Renkleri, boşlukları ve yazı boyutlarını daha güzel ve telefonda rahat kullanılır hâle getir; işlevleri değiştirme.');
            add('Buton + sayaç ekle', aiQuickText('addButton'));
            add('Mikrodenetleyici analizi', aiQuickText('mcu'));
            add('Türkçe açıklama satırları ekle', 'Koda ne işe yaradığını anlatan kısa Türkçe açıklama satırları ekle; kodun işleyişini değiştirme.');
            return L.slice(0, 4);
        }
        function aiSugLoad() {
            if (aiSugLoaded) return; aiSugLoaded = true;
            try { const c = JSON.parse(localStorage.getItem('codestudio_aisug') || 'null'); if (c && Array.isArray(c.items)) { aiSugItems = c.items; aiSugSig = c.sig || ''; aiSugAt = c.ts || 0; } } catch (e) {}
        }
        function aiRenderSuggest() {
            aiSugLoad();
            const items = (aiSugItems.length && aiSugSig === aiProjSig()) ? aiSugItems : aiLocalSuggest(), fromAi = items === aiSugItems;
            const box = document.getElementById('aiSuggest');
            const mk = (label, cls, fn, id) => { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = fn; if (id) b.id = id; return b; };
            const base = 'px-2 py-1 rounded bg-vscode-border hover:bg-gray-600 text-gray-200';
            if (box) {
                box.textContent = '';
                box.appendChild(mk('Açıkla', base, () => aiQuick('explain'), 'aiSugExplain'));
                box.appendChild(mk('Hatayı düzelt', base, () => aiQuick('fix'), 'aiSugFix'));
                items.forEach((it, i) => box.appendChild(mk(it.label, 'px-2 py-1 rounded bg-pink-900/40 border border-pink-500/30 hover:bg-pink-800/50 text-pink-100', () => aiSend(it.prompt), 'aiSugItem' + i)));
                box.appendChild(mk(aiSugBusy ? '⏳ Analiz ediliyor…' : '↻', 'px-2 py-1 rounded text-gray-400 hover:text-white', () => aiSuggestRefresh(true), 'aiSugRefresh'));
                box.lastChild.title = fromAi ? 'Öneriler projeni inceleyen AI tarafından hazırlandı. Yenilemek için bas.' : 'Hazır öneriler (projene göre). AI ile projeni incelemek için bas.';
            }
            document.querySelectorAll('#sdChips .sdAi').forEach(n => n.remove());
            const anchor = document.getElementById('sdPickBtn');
            if (anchor) items.slice().reverse().forEach(it => { const b = mk(it.label, 'sdAi px-2 py-1 rounded-full bg-pink-900/60 text-pink-100', () => sdChip(it.prompt)); anchor.after(b); });
        }
        async function aiSuggestRefresh(force) {
            if (!aiHasKeyNow()) { if (force) toast('AI ile öneri için önce AI anahtarını bağla'); aiRenderSuggest(); return; }
            if (aiSugBusy || aiBusy || fixBusy) { if (force) toast('AI şu an meşgul, birazdan tekrar dene'); return; }
            aiSugBusy = true; aiSugAt = Date.now(); aiRenderSuggest();
            const sig = aiProjSig();
            try {
                const ctx = aiContextText({ files: true, err: false }).slice(0, 14000);
                const sys = 'Sen CodeStudio mobil IDE\'sinde proje inceleyen bir asistansın. Kullanıcı kodlama bilmez; elektronik/Arduino mantığına aşinadır. SADECE geçerli bir JSON dizisi döndür, başka hiçbir şey yazma. Biçim: [{"label":"en çok 4 kelime","prompt":"AI asistana gönderilecek tam ve uygulanabilir Türkçe istek"}] — tam 4 öğe. Öneriler bu projeye özgü ve projeyi bir adım ileri taşıyan, küçük ve uygulanabilir işler olsun. "Açıkla" ve "Hatayı düzelt" önerme.';
                const r = await aiComplete({ purpose: 'oneri', system: sys, turns: [{ role: 'user', text: ctx + '\n\nBu projeyi incele ve en uygun 4 öneriyi JSON olarak ver.' }], temperature: 0.5 });
                const m = /\[[\s\S]*\]/.exec(r.text);
                const arr = JSON.parse(m ? m[0] : r.text);
                const items = (Array.isArray(arr) ? arr : []).filter(x => x && typeof x.label === 'string' && typeof x.prompt === 'string' && x.label.trim() && x.prompt.trim())
                    .slice(0, 4).map(x => ({ label: x.label.trim().slice(0, 32), prompt: x.prompt.trim().slice(0, 600) }));
                if (!items.length) throw new Error('boş');
                aiSugItems = items; aiSugSig = sig;
                try { localStorage.setItem('codestudio_aisug', JSON.stringify({ sig, items, ts: Date.now() })); } catch (e) {}
            } catch (e) { if (force) toast('Öneriler hazırlanamadı; hazır öneriler gösteriliyor'); }
            finally { aiSugBusy = false; aiRenderSuggest(); }
        }
        function aiSuggestMaybe() {
            aiSugLoad();
            if (!aiHasKeyNow() || navigator.webdriver) { aiRenderSuggest(); return; }
            if (aiSugItems.length && aiSugSig === aiProjSig()) return;
            if (Date.now() - aiSugAt < 45000) return;
            aiSuggestRefresh(false);
        }

        /* ---------------- AÇILIŞ REHBERİ ---------------- */
        let guideStep = 0;
        const GUIDE_STEPS = 6;
        function openGuide(step) {
            guideStep = typeof step === 'number' ? step : 0;
            const p = document.getElementById('guidePanel'); p.classList.remove('hidden'); p.classList.add('flex');
            renderGuide();
        }
        function closeGuide() {
            const p = document.getElementById('guidePanel'); p.classList.add('hidden'); p.classList.remove('flex');
            try { localStorage.setItem('codestudio_guide', '1'); } catch (e) {}
        }
        function guideGo(d) {
            if (guideStep + d >= GUIDE_STEPS) return closeGuide();
            guideStep = Math.max(0, guideStep + d); renderGuide();
        }
        function guidePlat(p) { setPlatform(p); renderGuide(); }
        async function guideConnect() {
            const v = document.getElementById('gdKey').value.trim();
            if (!v) return toast('Önce anahtarı yapıştır');
            if (aiProv !== 'gemini') await aiSetProvider('gemini');
            document.getElementById('aiKey').value = v;
            await aiConnect();
            if (aiHasKeyNow()) renderGuide();
        }
        function guideRun(text) {
            const t = (text || '').trim();
            if (!t) return toast('Ne yapmak istediğini yaz');
            if (!aiHasKeyNow()) { guideStep = 2; renderGuide(); return toast('Önce ücretsiz AI anahtarını bağla'); }
            closeGuide();
            if (simple) simpleSend(t);
            else { openAiDock(); document.getElementById('wizIdea').value = t; aiWizard(); }
        }
        function renderGuide() {
            const dots = document.getElementById('guideDots'); dots.textContent = '';
            for (let i = 0; i < GUIDE_STEPS; i++) { const d = document.createElement('span'); d.className = 'w-2 h-2 rounded-full ' + (i === guideStep ? 'bg-pink-500' : i < guideStep ? 'bg-pink-900' : 'bg-vscode-border'); dots.appendChild(d); }
            const pb = document.getElementById('guidePrev'), nb = document.getElementById('guideNext');
            pb.style.visibility = guideStep === 0 ? 'hidden' : 'visible';
            nb.textContent = guideStep === GUIDE_STEPS - 1 ? 'Başla 🚀' : 'İleri →';
            const B = document.getElementById('guideBody');
            const h = t => '<div class="text-lg font-bold text-white">' + t + '</div>';
            const li = (e, t) => '<li class="flex gap-2"><span class="shrink-0">' + e + '</span><span>' + t + '</span></li>';
            let html = '';
            if (guideStep === 0) {
                html = h('Hoş geldin! 👋') + '<p>CodeStudio ile <b>kod bilmeden</b> uygulama yapabilirsin. Ne istediğini yaz; yapay zekâ kodu yazar, sen telefonda dener, sonra APK, web sitesi ya da masaüstü programı olarak yayınlarsın.</p>' +
                    '<ol class="space-y-2">' + li('1️⃣', '<b>Anlat:</b> "Bana fener uygulaması yap" gibi bir cümle yaz.') + li('2️⃣', '<b>Dene:</b> Uygulama anında yanında çalışır; beğenmediğini sohbetle değiştir.') + li('3️⃣', '<b>Yayınla:</b> Tek tıkla bağlantı + QR kod al, arkadaşlarınla paylaş.') + '</ol>' +
                    '<p class="text-gray-400 text-xs">Arduino / ESP32 ile uğraşıyorsan sensör ve röle paneli şablonları da hazır. Bu rehberi sonra üstteki ❓ düğmesinden tekrar açabilirsin.</p>';
            } else if (guideStep === 1) {
                const pl = [['apk', '📱 Telefon uygulaması', 'APK dosyası'], ['web', '🌐 Web sitesi', 'tek tıkla yayın + QR'], ['sensor', '🔌 Sensör paneli', 'Arduino / Bluetooth'], ['desktop', '🖥️ Masaüstü programı', 'Windows · Mac · Linux']];
                html = h('Ne yapmak istiyorsun?') + '<p class="text-gray-400">Sonradan değiştirebilirsin; sadece önerileri buna göre ayarlarım.</p><div class="grid grid-cols-2 gap-2">' +
                    pl.map(x => '<button id="gdPlat-' + x[0] + '" onclick="guidePlat(\'' + x[0] + '\')" class="py-3 rounded-xl border ' + (platform === x[0] ? 'bg-pink-600 border-pink-400 text-white font-semibold' : 'bg-vscode-bg border-vscode-border text-gray-300') + '">' + x[1] + '<br><span class="text-[10px] opacity-70">' + x[2] + '</span></button>').join('') +
                    '</div><p class="text-xs text-gray-400">' + PLATFORMS[platform].hint + '</p>';
            } else if (guideStep === 2) {
                const has = aiHasKeyNow() && aiProv === 'gemini' || !!aiHasKeyMap.gemini;
                html = h('Ücretsiz AI anahtarı (bir kez)') + '<p>Yapay zekâ için ücretsiz bir anahtar gerekir. Kredi kartı istemez; anahtar bu cihazda şifreli saklanır, bir daha sorulmaz.</p>' +
                    (has ? '<div class="rounded-lg bg-emerald-900/30 border border-emerald-500/40 p-2.5 text-emerald-200">✓ Gemini anahtarın bağlı. Devam edebilirsin.</div>' :
                    '<ol class="space-y-2">' + AI_PROVIDERS.gemini.steps.map((t, i) => '<li class="flex gap-2"><span class="shrink-0 w-5 h-5 rounded-full bg-pink-600 text-white text-[11px] flex items-center justify-center font-bold">' + (i + 1) + '</span><span>' + t + '</span></li>').join('') + '</ol>' +
                    '<div class="flex gap-2"><input id="gdKey" type="password" autocomplete="off" placeholder="Anahtarı buraya yapıştır" class="flex-1 min-w-0 bg-vscode-bg border border-vscode-border rounded-lg px-2 py-2 text-white"><button id="gdConnect" onclick="guideConnect()" class="px-3 rounded-lg bg-pink-600 hover:bg-pink-500 text-white">Bağlan</button></div>' +
                    '<p class="text-xs text-gray-400">Şimdi istemiyorsan "İleri"ye bas; sonra AI paneli ya da sade moddaki 🔑 düğmesinden bağlarsın. (OpenRouter ve Groq da seçilebilir.)</p>');
            } else if (guideStep === 3) {
                const ex = ['Bana fener uygulaması yap', 'Sayaç uygulaması yap, + ve - butonları olsun', 'LED açıp kapatan bir kumanda paneli yap', 'Basit bir hesap makinesi yap'];
                html = h('İlk uygulamanı yap 🪄') + '<p>Bir örneğe dokun ya da kendi cümleni yaz. AI uygulamayı yazar ve önizlemede çalıştırır (10-40 sn sürebilir).</p>' +
                    '<div class="flex flex-col gap-2">' + ex.map((t, i) => '<button id="gdEx' + i + '" onclick="guideRun(' + JSON.stringify(t).replace(/"/g, '&quot;') + ')" class="text-left px-3 py-2 rounded-lg bg-vscode-bg border border-vscode-border hover:border-pink-500 text-gray-100">' + t + '</button>').join('') + '</div>' +
                    '<div class="flex gap-2"><input id="gdIdea" placeholder="Kendi fikrin..." class="flex-1 min-w-0 bg-vscode-bg border border-vscode-border rounded-lg px-2 py-2 text-white"><button onclick="guideRun(document.getElementById(\'gdIdea\').value)" class="px-3 rounded-lg bg-pink-600 hover:bg-pink-500 text-white">Yap</button></div>' +
                    (aiHasKeyNow() ? '' : '<p class="text-xs text-amber-300">Bunun için önceki adımdaki ücretsiz anahtarı bağlamalısın.</p>');
            } else if (guideStep === 4) {
                html = h('Sonradan değiştirmek çok kolay') + '<ul class="space-y-2.5">' +
                    li('💬', '<b>Sohbetle:</b> "Rengi kırmızı yap", "Buton ekle" yaz; AI değiştirir.') +
                    li('👆', '<b>Öğe seç:</b> Önizlemede bir şeye dokun, sonra "bunu büyüt" de.') +
                    li('↩', '<b>Geri al:</b> Beğenmediysen tek tıkla önceki hâle dön.') +
                    li('📜', '<b>Sürümler:</b> Her AI değişikliğinden önce proje otomatik kaydedilir.') +
                    li('🪄', '<b>Hata çıkarsa:</b> "Hatayı AI ile Otomatik Onar" düğmesine bas.') +
                    li('💬', '<b>AI paneli ayrı:</b> Gelişmiş modda AI Asistan önizleme, konsol ve testlerle <i>aynı anda</i> açık kalır; hata mesajlarında kopyala / düzenle / tekrar gönder düğmeleri vardır. Bir model cevap vermezse "otomatik deneme" sıradakine geçer.') + '</ul>';
            } else {
                html = h('Yayınla ve paylaş 🚀') + '<ul class="space-y-2.5">' +
                    li('🌐', '<b>Web sitesi:</b> En hızlısı. Herkese açık adres + QR kod; telefonda "Ana ekrana ekle" ile uygulama gibi kullanılır.') +
                    li('📱', '<b>Telefon uygulaması (APK):</b> GitHub hesabınla bulutta derlenir; 5-10 dakikada QR ile indirirsin.') +
                    li('🖥️', '<b>Masaüstü:</b> Windows için tek tıkla açılan .exe, Mac ve Linux paketleri.') +
                    li('🔌', '<b>Arduino / ESP32:</b> Sol menüdeki hazır sensör ve röle şablonlarıyla başla; USB ve Bluetooth APK içinde de çalışır.') + '</ul>' +
                    '<p class="text-xs text-gray-400">Sade moddaysan 🚀 Yayınla düğmesi, gelişmiş moddaysan Capacitor / Build sekmesi seni adım adım yönlendirir.</p>';
            }
            B.innerHTML = html;
        }

        /* ---------------- HATA DURUMU, KATMAN VE OTOMATİK ONARIM ---------------- */
        let errorActive = false, errLastAt = 0, wizWatch = null, fixBusy = false, errOverlayDismissed = false;
        function markError(text) {
            const now = Date.now();
            if (now - errLastAt > 1500) lastErrorText = text;
            else if (!lastErrorText.includes(text)) lastErrorText = (lastErrorText + '\n' + text).slice(-3000);
            errLastAt = now;
            errorActive = true;
            updateFixUi();
            if (wizWatch && wizWatch.left > 0 && now < wizWatch.until) {
                wizWatch.left--;
                setTimeout(() => aiAutoFix({ auto: true }), 900);
            }
        }
        function clearError() {
            errorActive = false;
            errOverlayDismissed = false;
            const o = document.getElementById('errOverlay');
            if (o) o.classList.add('hidden');
            updateFixUi();
        }
        function updateFixUi() {
            const busy = fixBusy;
            const label = busy ? '⏳ AI onarıyor...' : '🪄 Hatayı AI ile Otomatik Onar';
            ['errFixBtn', 'fixFab', 'consoleFixBtn'].forEach(id => { const b = document.getElementById(id); if (b) { b.textContent = label; b.disabled = busy; } });
            const o = document.getElementById('errOverlay');
            const overlayOpen = o && !o.classList.contains('hidden');
            const fab = document.getElementById('fixFab');
            if (fab) fab.classList.toggle('hidden', !(errorActive && !overlayOpen));
            const bar = document.getElementById('consoleFixBar');
            if (bar) bar.classList.toggle('hidden', !errorActive);
        }
        function friendlyError(m) {
            const t = String(m || ''); let x;
            if (/yüklenemedi|internet bağlantısını/i.test(t)) return { title: 'Gerekli kütüphane yüklenemedi', hint: 'İnternet bağlantını kontrol et. İlk açılışta React ve Babel indirilir; sonra çevrimdışı da çalışır.', noFix: true };
            if (t === '__BLANK__') return { title: 'Ekran boş görünüyor', hint: 'Dosyanın sonunda ReactDOM.createRoot(document.getElementById("root")).render(<App />); satırı olmayabilir ya da App hiçbir şey göstermiyor olabilir.' };
            if ((x = /([\w$.]+) is not defined/.exec(t))) return { title: '"' + x[1] + '" tanımlı değil', hint: 'Kodda "' + x[1] + '" kullanılmış ama hiç tanıtılmamış. Yazım hatası, büyük/küçük harf farkı ya da eksik bir tanım olabilir.' };
            if (/Unexpected token|Unexpected identifier|Unterminated|Unexpected end of input|Missing semicolon|\(\d+:\d+\)/i.test(t)) return { title: 'Kodda yazım hatası var', hint: 'Bir parantez, tırnak ya da süslü parantez eksik veya fazla olabilir. Hata satırı aşağıda yazıyor.' };
            if (/Cannot read propert(y|ies) of (undefined|null)/i.test(t)) return { title: 'Boş bir değere erişildi', hint: 'Henüz değeri olmayan bir şeyin içine bakılıyor. Genellikle bir liste ya da nesne beklenirken boş geliyor.' };
            if (/is not a function/i.test(t)) return { title: 'Fonksiyon olmayan bir şey çağrıldı', hint: 'Bir isim fonksiyon gibi kullanılmış ama fonksiyon değil. Ad yanlış yazılmış olabilir.' };
            if (/Invalid hook call|Hooks can only/i.test(t)) return { title: 'React Hook yanlış yerde kullanıldı', hint: 'useState/useEffect gibi kancalar yalnızca bileşen fonksiyonunun en üst düzeyinde çağrılabilir.' };
            if (/not valid as a React child/i.test(t)) return { title: 'Ekrana yazılamayan bir değer var', hint: 'Bir nesne doğrudan ekrana basılmaya çalışılıyor. Değeri yazıya çevirmen ya da listeyi map ile çizmen gerekir.' };
            return { title: 'Uygulamada bir hata oluştu', hint: 'Aşağıdaki ayrıntıyı AI otomatik onarıcıya gönderebilirsin.' };
        }
        function showErrOverlay(msg) {
            const f = friendlyError(msg);
            document.getElementById('errTitle').textContent = f.title;
            document.getElementById('errHint').textContent = f.hint;
            document.getElementById('errRaw').textContent = msg === '__BLANK__' ? '(hata mesajı yok: ekran boş kaldı)' : String(msg).slice(0, 600);
            document.getElementById('errFixBtn').classList.toggle('hidden', !!f.noFix);
            if (!errOverlayDismissed) document.getElementById('errOverlay').classList.remove('hidden');
            updateFixUi();
        }
        function hideErrOverlay(dismiss) {
            if (dismiss) errOverlayDismissed = true;
            document.getElementById('errOverlay').classList.add('hidden');
            updateFixUi();
        }
        async function aiAutoFix(o) {
            o = o || {};
            if (fixBusy || aiBusy) return;
            const err = lastErrorText || (errorActive ? '__BLANK__' : '');
            if (!err) return toast('Düzeltilecek bir hata yok');
            if (!aiHasKeyNow()) { switchTab('ai'); toast('Otomatik onarım için önce ücretsiz AI anahtarını bağla'); return; }
            fixBusy = true; updateFixUi();
            try {
                const ctx = aiContextText({ files: true, err: false });
                const errText = err === '__BLANK__' ? 'Hata mesajı yok ama önizleme boş kaldı (ekranda hiçbir şey çizilmedi).' : err;
                const user = ctx + '\n\nÇALIŞTIRMA HATASI:\n' + AI_FENCE + '\n' + errText + '\n' + AI_FENCE + '\n\nBu hatayı düzelt. Başka hiçbir şeyi değiştirme. Cevabında en fazla 2 cümlelik açıklama ve düzelttiğin dosyaların TAM içeriği (file: biçimiyle) olsun.';
                const r = await aiComplete({ purpose: 'hata_duzelt', system: aiSystem(), turns: [{ role: 'user', text: user }], temperature: 0.2 });
                const parts = aiParse(r.text);
                let files = parts.filter(p => p.t === 'code' && p.path);
                if (!files.length) { const codes = parts.filter(p => p.t === 'code'); if (codes.length === 1) files = [{ path: project.active, v: codes[0].v }]; }
                files = files.filter(f => !AI_PROT.test(f.path));
                aiMsgs.push({ role: 'user', text: '(Otomatik onarım) ' + errText.split('\n')[0].slice(0, 200) });
                aiMsgs.push({ role: 'model', text: r.text });
                aiSaveChat(); aiRenderChat();
                if (!files.length) throw new Error('AI düzeltilmiş kod vermedi. AI sekmesinden sohbetle tekrar iste.');
                files = await FILE_POLICY.gate(files);
                if (!files.length) throw new Error('Düzeltme kritik/korumalı dosyalara dokunuyordu; uygulanmadı.');
                aiApplyFiles(files);
                toast('AI hatayı onardı; önizleme yenilendi' + (o.auto ? ' (otomatik)' : ''));
            } catch (e) { toast('Onarım başarısız: ' + (e.message || e)); }
            finally { fixBusy = false; updateFixUi(); }
        }
