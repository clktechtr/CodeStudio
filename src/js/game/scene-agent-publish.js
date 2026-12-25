        /* ---------------- v85: SAHNE DÜZENLEYİCİDE AI AJANI (sahne + oyun mekaniği; yazıyla ya da sesle) ---------------- */
        let gsAiBusy = false;
        function gsAiSay(t, bad) { const m = $('gsAiMsg'); if (m) { m.textContent = t || ''; m.className = 'text-[11px] min-h-[1rem] ' + (bad ? 'text-red-300' : 'text-sky-200'); } }
        function gsReload() {
            const keep = GS.scene, inf = gsInfo(); GS.W = inf.W; GS.H = inf.H; GS.bg = inf.bg; GS.lay = gsRead(); GS.imgs = {}; GS.sel = -1; GS.undo = []; GS.redo = [];
            const sc = $('gsScene'); sc.textContent = ''; [['*', 'Tüm sahneler'], ...inf.scenes.map(s => [s, 'Sahne: ' + s])].forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sc.appendChild(o); });
            GS.scene = [...sc.options].some(o => o.value === keep) ? keep : (inf.scenes[0] || '*'); sc.value = GS.scene; gsBtns(); gsTray(); gsFit(); gsRender();
        }
        const GS_AI_RULES = ' (Kurallar: dosyaları TAM ver; çalışan oyun kodunu bozma; yeni sahneleri g.scene("ad", {...}) ile ekle ve g.start("ad") ile bağla; nesne yerleşimini game/layout.js\'e yaz; yalnızca projedeki varlık adlarını kullan; menü, seviye, skor, can, düşman, boss gibi oyun kurallarını game.js içinde kur; dokunmatik kontrolü unutma. Cevabında ne yaptığını 2-3 kısa cümleyle anlat.)';
        async function gsAiSend(over) {
            const ta = $('gsAi'), text = String(over || (ta && ta.value) || '').trim();
            if (text.length < 3) return gsAiSay('Ne yapılacağını yaz ya da 🎤 ile söyle.', true);
            if (!aiHasKeyNow()) return gsAiSay('AI anahtarı bağlı değil. Üstteki "Kapat" ile çıkıp AI sekmesinden anahtarını bir kez yapıştır.', true);
            if (gsAiBusy || aiBusy || agent.running) return gsAiSay('AI şu an başka bir işle meşgul; bitince tekrar dene.', true);
            gsAiBusy = true; $('gsAiGo').disabled = true;
            try { gsPersist(); await gsAiLoop(text, 0); if (ta) ta.value = ''; } catch (e) { gsAiSay('Hata: ' + String(e.message || e).slice(0, 200), true); } finally { gsAiBusy = false; $('gsAiGo').disabled = false; }
        }
        async function gsAiLoop(text, depth) {
            const before = aiMsgs.length; gsAiSay('🤖 AI düşünüyor… (10–40 sn sürebilir)');
            try { await aiSend('Oyun/sahne isteği (sahne düzenleyiciden): ' + text + GS_AI_RULES); } catch (e) { return gsAiSay('AI hatası: ' + String(e.message || e).slice(0, 180), true); }
            const m = aiMsgs.slice(before).reverse().find(x => x.role === 'model' || x.role === 'error');
            if (!m) return gsAiSay('AI cevap vermedi.', true); if (m.role === 'error') return gsAiSay('AI cevap veremedi: ' + String(m.text).split('\n')[0].slice(0, 200), true);
            const parts = aiParse(m.text), files = parts.filter(p => p.t === 'code' && p.path && !AI_PROT.test(p.path)), ops = [].concat(...parts.filter(p => p.t === 'ops').map(p => p.list)), said = parts.filter(p => p.t === 'text').map(p => p.v).join(' ').replace(/\s+/g, ' ').trim();
            if (!files.length && !ops.length) return gsAiSay('AI: ' + (said || m.text).slice(0, 500));
            const names = files.map(f => f.path + (has(project.files, f.path) ? '' : ' (yeni)')), msg = (said ? said.slice(0, 500) + '\n\n' : '') + (files.length ? 'Değişecek dosyalar: ' + names.slice(0, 8).join(', ') + (names.length > 8 ? ' …' : '') + '.' : '') + (ops.length ? ' ' + ops.length + ' dosya işlemi var.' : '') + '\n\nUygulayayım mı? Beğenmezsen sonra Geri al ile (AI sekmesi) döndürebilirsin.';
            gsAiSay('AI önerisi hazır, onayın bekleniyor.');
            if (!(await askConfirm('AI şunu öneriyor', msg, 'Uygula'))) return gsAiSay('Uygulanmadı. Öneri AI sohbetinde duruyor.');
            try { if (files.length) { const g = await FILE_POLICY.gate(files); if (g && g.length) aiApplyFiles(g, { check: true }); } if (ops.length) aiApplyOps(ops, true); } catch (e) { return gsAiSay('Uygularken hata: ' + String(e.message || e).slice(0, 180), true); }
            gsReload(); gsAiSay('✓ Uygulandı: ' + (names.slice(0, 4).join(', ') || 'işlemler') + '. Çalıştırılıp denetleniyor…');
            const err = await vcWaitRun(3500);
            if (err) { if (depth >= 2) return gsAiSay('Uygulandı ama önizlemede hata sürüyor: ' + err, true); if (await askConfirm('Önizlemede hata çıktı', err + '\n\nAI düzeltsin mi?', 'Düzelt')) return gsAiLoop('Önizlemede şu hata çıktı, düzelt: ' + err, depth + 1); return gsAiSay('Hata bırakıldı: ' + err, true); }
            gsAiSay('✓ Uygulandı ve önizlemede hata yok. "▶ Dene" ile oyunu çalıştırabilirsin.');
        }
        async function gsAiWhole() {
            const idea = await askText('Tüm oyunu AI yazsın', '', 'Nasıl bir oyun? Örn: "Uzayda düşmanlardan kaçan, 3 seviyeli, boss\'lu bir oyun"'); if (!idea || idea.trim().length < 4) return;
            return gsAiSend('Bu projedeki oyunu şu fikre göre BAŞTAN yaz: ' + idea.trim() + '. Ana menü sahnesi, oyun sahnesi, bitiş sahnesi, skor, can, en az 3 seviye ya da artan zorluk olsun; mevcut varlıkları kullan; ilk yerleşimi game/layout.js\'e yaz.');
        }
        async function gsMic() {
            const s = vcSupport(); if (!s.stt) return gsAiSay('Bu tarayıcıda konuşma tanıma yok; yazarak ilet.', true);
            gsAiSay('🎤 Dinliyorum… söyle (ör. "sağ üste üç yıldız koy").'); $('gsMic').setAttribute('aria-pressed', 'true');
            const r = await vcHear({ ms: 15000 }); $('gsMic').setAttribute('aria-pressed', 'false');
            if (!r || !r.text) { const e = vc.lastErr; return gsAiSay(e === 'not-allowed' || e === 'service-not-allowed' ? 'Mikrofon izni verilmedi.' : 'Bir şey duyamadım; tekrar bas ya da yaz.', true); }
            const ta = $('gsAi'); ta.value = (ta.value ? ta.value + ' ' : '') + r.text; gsAiSay('Duydum: "' + r.text + '". Doğruysa "🤖 Yap"a bas.');
        }

        function gsAiPre(t) { const ta = $('gsAi'); if (ta) ta.value = t; return gsAiSend(t); }


        /* ---------------- v88: oyun — yerinde deneme, tek cümleyle oyun, skor/bölüm, yayın kontrolü ---------------- */
        let pmKind = 'app', gmAiBusy2 = false;
        function pmSetKind(k) {
            pmKind = k === 'game' ? 'game' : 'app';
            [['app', 'pmKindApp'], ['game', 'pmKindGame']].forEach(([kk, id]) => { const b = $(id); if (!b) return; const on = kk === pmKind; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.className = 'py-2 rounded-lg border ' + (on ? 'bg-pink-600 border-pink-400 text-white font-semibold' : 'bg-vscode-bg border-vscode-border text-gray-300'); });
            const ta = $('pmIdea'), go = $('pmGoBtn'), h = $('pmKindHint');
            if (ta) ta.placeholder = pmKind === 'game' ? 'Örn: Uzayda meteorlardan kaçan, 5 bölümlü bir oyun yap' : 'Örn: Bana fener uygulaması yap';
            if (go) go.textContent = pmKind === 'game' ? 'Oyunu yap 🎮' : 'Yap 🚀';
            if (h) h.textContent = pmKind === 'game' ? 'Oyun: menü, bölümler, skor tablosu ve ses hazır gelir. Sonra sahne düzenleyiciden elinle ayarlarsın; web ya da APK olarak yayınlarsın.' : '';
        }
        function gsTry() {
            if (!project.game) return; gsPersist(); try { if (gmLibOld()) putFile('cs-game.js', gmLibSource()); } catch (e) {}
            const ent = has(project.files, 'index.html') ? 'index.html' : project.active; let plan;
            try { plan = planRun(project.files, ent, false); } catch (e) { return toast('Oyun hazırlanamadı: ' + (e.message || e)); }
            if (!plan || plan.kind !== 'web') return toast('Oyun sayfası (index.html) bulunamadı');
            const sc = GS.scene && GS.scene !== '*' ? GS.scene : ''; let html = plan.html;
            if (sc) { const tag = '<script>window.__csStartScene=' + JSON.stringify(sc).replace(/</g, '\\u003c') + ';<\/script>'; const h2 = html.replace(/<head[^>]*>/i, m => m + tag); html = h2 !== html ? h2 : tag + html; }
            const f = $('gsTestFrame'), box = $('gsTest'); $('gsTestMsg').textContent = ''; $('gsTestName').textContent = sc ? 'Sahne: ' + sc : 'Oyun baştan';
            box.classList.remove('hidden'); box.classList.add('flex'); f.srcdoc = html; setTimeout(() => { try { f.focus(); } catch (e) {} }, 300);
        }
        function gsTestRestart() { gsTry(); }
        function gsTestClose() { const box = $('gsTest'); if (!box || box.classList.contains('hidden')) return; const f = $('gsTestFrame'); try { f.srcdoc = ''; f.src = 'about:blank'; } catch (e) {} box.classList.add('hidden'); box.classList.remove('flex'); }
        function gsTestOnErr(t) { const m = $('gsTestMsg'); if (m) m.textContent = '⚠ Oyunda hata: ' + String(t).split('\n')[0].slice(0, 220); }
        function gmTry() {
            if (!project.game) return gmMsg('Önce bir oyun başlat.', true);
            try { if (gmLibOld()) putFile('cs-game.js', gmLibSource()); } catch (e) {}
            gmClose(); try { runOrCompileCode({ manual: true }); } catch (e) {} try { switchTab('preview'); } catch (e) {} toast('Oyun önizlemede çalışıyor');
        }
        function gmCloudRender() { const e = $('gmCloudState'); if (!e) return; const d = project.data; e.textContent = d && d.mode === 'supabase' ? '☁️ Bulut açık · tablolar: ' + (d.cols || []).join(', ') : '📱 Şu an yalnız bu cihazda (bulut kapalı)'; }
        async function gmCloud(on) {
            if (!project.game) return;
            if (on) { gmClose(); dvOpen(); document.getElementById('dvModeCloud').checked = true; document.getElementById('dvModeLocal').checked = false; document.getElementById('dvCols').value = 'skorlar'; document.getElementById('dvAccBoard').checked = true; document.getElementById('dvAccPriv').checked = false; document.getElementById('dvAccPub').checked = false; dvRender(); dvMsg('Oyun skorları için hazır: tablo "skorlar", herkes görür ve ekler, kimse silemez. Aşağıdaki adımları sırayla yap.', false); return; }
            if (!project.data) return gmMsg('Zaten yalnız bu cihazda.', false);
            if (!(await askConfirm('Bulutu kapat', 'Skorlar yalnız bu cihazda tutulacak. Bulut ayarları projeden kaldırılır (Supabase\'deki veriler silinmez).', 'Kapat'))) return;
            dvRemove(); gmCloudRender(); gmMsg('✓ Bulut kapatıldı; skorlar yalnız bu cihazda.', false);
        }
        function gmIdeaGo() { const ta = $('gmIdea'); gmFromIdea(ta ? ta.value : ''); }
        async function gmAiRun(text, opt, depth) {
            const before = aiMsgs.length;
            try { await aiSend(text); } catch (e) { return { ok: false, err: 'AI hatası: ' + String(e.message || e).slice(0, 180) }; }
            const m = aiMsgs.slice(before).reverse().find(x => x.role === 'model' || x.role === 'error');
            if (!m) return { ok: false, err: 'AI cevap vermedi.' }; if (m.role === 'error') return { ok: false, err: 'AI cevap veremedi: ' + String(m.text).split('\n')[0].slice(0, 200) };
            const parts = aiParse(m.text), files = parts.filter(p => p.t === 'code' && p.path && !AI_PROT.test(p.path)), ops = [].concat(...parts.filter(p => p.t === 'ops').map(p => p.list)), said = parts.filter(p => p.t === 'text').map(p => p.v).join(' ').replace(/\s+/g, ' ').trim();
            if (!files.length && !ops.length) return { ok: false, err: 'AI kod vermedi: ' + (said || m.text).slice(0, 200) };
            const names = files.map(f => f.path);
            if (!opt.auto) { try { busyHide(); } catch (e) {} if (!(await askConfirm('AI şunu öneriyor', (said ? said.slice(0, 400) + '\n\n' : '') + 'Değişecek dosyalar: ' + names.slice(0, 8).join(', ') + '.', 'Uygula'))) return { ok: false, err: 'Uygulanmadı; öneri AI sohbetinde duruyor.', skipped: true }; try { busyShow('🎮 Uygulanıyor…', () => {}); } catch (e) {} }
            try { if (files.length) { const gt = await FILE_POLICY.gate(files); if (gt && gt.length) aiApplyFiles(gt, { check: true }); } if (ops.length) aiApplyOps(ops, true); } catch (e) { return { ok: false, err: 'Uygularken hata: ' + String(e.message || e).slice(0, 180) }; }
            try { if (GS.open) gsReload(); } catch (e) {}
            const err = await vcWaitRun(4000);
            if (err && (depth || 0) < 2) return gmAiRun('Önizlemede şu hata çıktı, düzelt. Yalnızca game.js dosyasını TAM ver: ' + err, opt, (depth || 0) + 1);
            return { ok: !err, err: err || '', files: names, said };
        }
        async function gmAiDo(text, opt) {
            if (gmAiBusy2 || aiBusy || fixBusy || (typeof agent !== 'undefined' && agent.running)) { toast('AI şu an çalışıyor, birazdan dene'); return null; }
            gmAiBusy2 = true; try { busyShow((opt && opt.busyText) || '🎮 AI oyunu hazırlıyor… (20–60 sn sürebilir)', () => toast('İptal edilemiyor; birkaç saniye bekle')); } catch (e) {}
            let r; try { r = await gmAiRun(text, opt || {}, 0); } catch (e) { r = { ok: false, err: String(e.message || e).slice(0, 200) }; } finally { gmAiBusy2 = false; try { busyHide(); } catch (e) {} }
            return r;
        }
        // v104: fikre en yakın oyun türünü seç (Mario → platform; Altın Avı'na zorla çevirme)
        function gmAscii(t) { return String(t || '').toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u'); }
        function gmPickTpl(idea, noDef) {
            const x = gmAscii(idea);
            const rules = [['platform', /mario|platform|sonic|zipla|atla|bayrak|super|süper/], ['yilan', /yilan|snake/], ['blok', /tetris|blok/], ['hafiza', /hafiza|eslestir|kart esle/], ['labirent', /labirent|maze/], ['ucus', /ucak|kus|flappy|ucus|helikopter/], ['kos', /kos|runner|sonsuz|kacis/], ['uzay', /uzay|roket|meteor|gemi|galaksi/]];
            for (const [id, re] of rules) if (re.test(x) && GM_TPL.find(t => t.id === id)) return id;
            return noDef ? null : 'bolumler';
        }
        const GM_GENRE_NOTE = { platform: 'YATAY KAYAN PLATFORM oyunu: sola-sağa yürü, zıpla, yerçekimi, platformlar, altın toplama, düşmanın ÜSTÜNE zıplayarak ezme, bayrağa ulaşınca bölüm biter. Yukarıdan düşen nesne/diken oyunu OLMASIN.', yilan: 'klasik yılan oyunu', blok: 'blok yerleştirme oyunu', hafiza: 'kart eşleştirme hafıza oyunu', labirent: 'labirent oyunu', ucus: 'dokununca zıplayan/uçan oyun', kos: 'sonsuz koşu oyunu', uzay: 'uzay gemisi oyunu', bolumler: 'bölümlü altın toplama oyunu' };
        /* v105: ŞABLONSUZ oyun üretimi. Boş iskelet açılır; AI önce oyunu planlar (hangi varlık/ses/bölüm gerekir), hazır
           kütüphanedeki UYGUN olanlar kullanılır, uygun olmayanlar düzenlenir ya da sıfırdan üretilir, sonra oyun kodu yazılır. */
        function gmBlankGame(title, orient) {
            const L = orient === 'landscape', W = L ? 640 : 360, H = L ? 360 : 640, t = String(title || 'Oyunum').replace(/['\\\n\r]/g, ' ').slice(0, 30);
            return '// ' + t + ': boş oyun iskeleti. AI oyunu bu dosyaya yazar.\nconst g = CSGame.create({ id: "oyun", width: ' + W + ', height: ' + H + ', bg: "#101826" });\ng.scene("menu", {\n  update(g, dt) {},\n  draw(g, ctx) {\n    g.text("' + t + '", ' + (W / 2) + ', ' + (H / 2 - 20) + ', { size: 26, color: "#ffffff", align: "center" });\n    g.text("Oyun hazırlanıyor…", ' + (W / 2) + ', ' + (H / 2 + 20) + ', { size: 16, color: "#9ca3af", align: "center" });\n  }\n});\ng.start("menu");\n';
        }
        function gmCatalog() {
            const a = Object.keys(GM_PACK).map(k => k + ' (' + (GM_PACK[k].label || k) + ')').join(', '), sd = Object.keys(GM_SPACK).map(k => k + ' (' + (GM_SPACK[k].label || k) + ', ' + (GM_SPACK[k].cat || '') + ')').join(', ');
            return { a, sd };
        }
        async function gmPlanGame(idea) {
            const c = gmCatalog(); let err = '';
            for (let a = 0; a < 2; a++) {
                const r = await gmAiTimeout(aiComplete({ purpose: 'oyun_plan', system: 'Sen deneyimli bir 2D mobil oyun tasarımcısısın. Yalnızca istenen JSON\'u ver; kod bloğu ve açıklama yazma.', turns: [{ role: 'user', text:
                    'Kodlama bilmeyen bir kullanıcı şu oyunu istiyor: "' + idea + '".\nOyunu SIFIRDAN tasarla (hazır bir oyun şablonu YOK; kullanıcının istediği türde ve temada olsun, başka bir oyuna benzetme).\n' +
                    'Hazır varlık kütüphanesi: ' + c.a + '.\nHazır ses kütüphanesi: ' + c.sd + '.\n' +
                    'Her varlık ve ses için karar ver: "pack" = kütüphanedeki hazır olan bu oyuna GERÇEKTEN uyuyorsa aynen kullan; "edit" = kütüphanede benzeri var ama değişmeli (base = kütüphane adı, desc = ne değişsin); "new" = uygun hazır yok, sıfırdan üretilecek (desc = nasıl görünsün/duyulsun). Alakasız hazır varlık seçme.\n' +
                    'Yalnızca şu JSON: {"title":"oyun adı (en çok 30 harf)","orient":"portrait"|"landscape","ozet":"oyunun nasıl oynandığı 2-3 cümle","assets":[{"name":"kucuk_harf_ad","how":"pack|edit|new","base":"kütüphane adı (pack/edit için)","desc":"..."}],"sounds":[{"name":"ad","how":"pack|edit|new","base":"...","kind":"sfx|music","desc":"..."}],"stages":["Bölüm 1 adı","Bölüm 2 adı"]}. ' +
                    'Kurallar: en çok 14 varlık (karakter, düşman/engel, toplanabilir, zemin/platform, arka plan gibi gerçekten gerekenler), en çok 7 ses (en az bir müzik ve oyunun olaylarına uygun efektler), 3-8 bölüm adı (oyuna uygun, birbirinden farklı temalı). Adlar yalnız a-z, 0-9 ve alt çizgi.' + (a ? ' Önceki cevabın geçersizdi (' + err + '); biçime tam uyarak ver.' : '') }], temperature: a ? 0.4 : 0.7 }), 70000);
                const j = brJson(r && r.text); if (!j || !Array.isArray(j.assets)) { err = 'JSON/varlık listesi yok'; continue; }
                const nm = x => gmCleanName(x) || '', uniq = new Set(), assets = [], sounds = [];
                (j.assets || []).slice(0, 14).forEach(x => { if (!x) return; let n = nm(x.name), how = ['pack', 'edit', 'new'].includes(x.how) ? x.how : 'new', base = nm(x.base); if (!n || uniq.has('a' + n)) return; if ((how === 'pack' || how === 'edit') && !GM_PACK[base] && !(how === 'pack' && GM_PACK[n])) how = 'new'; if (how === 'pack' && !GM_PACK[base]) base = n; uniq.add('a' + n); assets.push({ name: n, how, base, desc: String(x.desc || n).slice(0, 160) }); });
                (j.sounds || []).slice(0, 7).forEach(x => { if (!x) return; let n = nm(x.name), how = ['pack', 'edit', 'new'].includes(x.how) ? x.how : 'new', base = nm(x.base), kind = x.kind === 'music' ? 'music' : 'sfx'; if (!n || uniq.has('s' + n)) return; if ((how === 'pack' || how === 'edit') && !GM_SPACK[base] && !(how === 'pack' && GM_SPACK[n])) how = 'new'; if (how === 'pack' && !GM_SPACK[base]) base = n; if (GM_SPACK[base]) kind = GM_SPACK[base].k === 'music' ? 'music' : 'sfx'; uniq.add('s' + n); sounds.push({ name: n, how, base, kind, desc: String(x.desc || n).slice(0, 160) }); });
                if (!assets.length) { err = 'varlık listesi boş'; continue; }
                const stages = (Array.isArray(j.stages) ? j.stages : []).map(x => String(x).replace(/['"\\<>&]/g, '').slice(0, 24)).filter(Boolean).slice(0, 8);
                return { title: String(j.title || idea).replace(/[<>&"\\']/g, '').slice(0, 30) || 'Oyunum', orient: j.orient === 'landscape' ? 'landscape' : 'portrait', ozet: String(j.ozet || '').slice(0, 500), assets, sounds, stages, rid: r.rid };
            }
            throw new Error('plan çıkarılamadı (' + err + ')');
        }
        async function gmPool(items, n, fn) { let i = 0; const run = async () => { while (i < items.length) { const k = i++; try { await fn(items[k], k); } catch (e) {} } }; await Promise.all(Array.from({ length: Math.min(n, items.length) }, run)); }
        function gmPlaceholder(name) { const hue = Array.from(name).reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360, col = x => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = 'hsl(' + hue + ',' + (60 + x * 0) + '%,55%)'; return gmHex6(c.fillStyle) || '#4f8cff'; }; const rows = ['................', '....oooooooo....', '..oooooooooooo..', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '.oooooooooooooo.', '..oooooooooooo..', '....oooooooo....', '................', '................']; return { k: 'grid', pal: { o: col(0) }, rows, cat: 'Benim', label: name + ' (geçici)' }; }
        async function gmBuildParts(plan, report) {
            // --- varlıklar
            const amap = {}, todoA = [];
            plan.assets.forEach(a => {
                if (a.how === 'pack' && GM_PACK[a.base]) { amap[a.name] = JSON.parse(JSON.stringify(GM_PACK[a.base])); amap[a.name].cat = 'Hazır'; report.pack.push(a.name); }
                else todoA.push(a);
            });
            let done = 0;
            await gmPool(todoA, 2, async (a) => {
                if (gmGenCancel) return;
                try { busyShow('🎨 Varlıklar hazırlanıyor (' + (done + 1) + '/' + todoA.length + '): ' + a.name + '…', () => { gmGenCancel = true; toast('Durduruluyor…'); }); } catch (e) {}
                const base = a.how === 'edit' ? GM_PACK[a.base] : null;
                const n = base && base.rows ? base.rows.length : 16;
                const prompt = base
                    ? 'Mevcut 2D oyun varlığı (' + base.rows[0].length + '×' + base.rows.length + ' piksel çizim):\n' + JSON.stringify({ pal: base.pal, rows: base.rows }) + '\n\nBu oyun için gereken değişiklik: "' + a.desc + '". Varlığı buna göre güncelle; boyutu koru.\n' + gmAiSpec('grid', n, 1)
                    : '2D oyun için bir varlık çiz: "' + a.desc + '" (oyun: ' + plan.title + '). Boyut: ' + n + '×' + n + '.\n' + gmAiSpec('grid', n, 1);
                try { const p = await gmAiAsk(prompt, 'grid', n, 1); amap[a.name] = Object.assign(p.defs[0], { cat: a.how === 'edit' ? 'Düzenlenmiş' : 'Benim', label: a.desc.slice(0, 40) }); (a.how === 'edit' ? report.edit : report.fresh).push(a.name); }
                catch (e) { if (base) { amap[a.name] = Object.assign(JSON.parse(JSON.stringify(base)), { cat: 'Hazır', label: a.desc.slice(0, 40) }); report.fallback.push(a.name + ' (AI düzenleyemedi, hazır hâli kaldı)'); } else { amap[a.name] = gmPlaceholder(a.name); report.fallback.push(a.name + ' (geçici kare; Varlıklar sayfasından AI ile yeniden üret)'); } }
                done++;
            });
            // --- sesler
            const smap = {}, todoS = [];
            plan.sounds.forEach(a => {
                if (a.how === 'pack' && GM_SPACK[a.base]) { smap[a.name] = JSON.parse(JSON.stringify(GM_SPACK[a.base])); report.spack.push(a.name); }
                else todoS.push(a);
            });
            let sd = 0;
            await gmPool(todoS, 2, async (a) => {
                if (gmGenCancel) return;
                try { busyShow('🔊 Sesler hazırlanıyor (' + (sd + 1) + '/' + todoS.length + '): ' + a.name + '…', () => { gmGenCancel = true; toast('Durduruluyor…'); }); } catch (e) {}
                const base = a.how === 'edit' ? GM_SPACK[a.base] : null, kind = a.kind === 'music' ? 'music' : 'sfx';
                const prompt = base ? 'Mevcut oyun sesi:\n' + JSON.stringify(base) + '\n\nBu oyun için gereken değişiklik: "' + a.desc + '". Sesi buna göre güncelle.\n' + gmSndSpec(base.k === 'music' ? 'music' : 'sfx')
                    : '2D oyun için ' + (kind === 'music' ? 'kısa döngülü bir müzik' : 'bir ses efekti') + ' tasarla: "' + a.desc + '" (oyun: ' + plan.title + ').\n' + gmSndSpec(kind);
                try { const c = await gmSndAsk(prompt, base ? (base.k === 'music' ? 'music' : 'sfx') : kind); delete c.rid; c.cat = c.k === 'music' ? 'Müzik' : 'Efekt'; c.label = a.desc.slice(0, 40); smap[a.name] = c; (base ? report.sedit : report.sfresh).push(a.name); }
                catch (e) { if (base) { smap[a.name] = JSON.parse(JSON.stringify(base)); report.fallback.push(a.name + ' (ses düzenlenemedi, hazır hâli kaldı)'); } else report.fallback.push(a.name + ' (ses üretilemedi, eklenmedi)'); }
                sd++;
            });
            return { amap, smap };
        }
        let gmGenCancel = false;
        async function gmFromIdea(idea) {
            idea = String(idea || '').trim(); if (idea.length < 3) return toast('Nasıl bir oyun istediğini yaz');
            if (!aiHasKeyNow()) { toast('Önce ücretsiz AI anahtarını bağla'); try { pmHideHome(); } catch (e) {} try { gmClose(); } catch (e) {} try { openGuide(2); } catch (e) {} return; }
            if (gmAiBusy2 || aiBusy || fixBusy) return toast('AI şu an çalışıyor, birazdan dene');
            const title0 = idea.replace(/[<>&"]/g, '').slice(0, 30) || 'Oyunum';
            const files = { 'index.html': gmIndexHtml(title0), 'cs-game.js': gmLibSource(), [GM_ASSET_FILE]: gmAssetsSource({}), [GM_SND_FILE]: gmSoundsSource({}), 'game.js': gmBlankGame(title0, 'portrait') };
            const b = pmBlank(idea, 'html');
            if (!(await pmNew({ name: b.name, files, active: 'game.js' }))) return;
            project.game = { orient: 'portrait', title: title0, tpl: '', full: true }; scheduleSave(); renderFiles();
            try { const el = $('pmIdea'); if (el) el.value = ''; const g2 = $('gmIdea'); if (g2) g2.value = ''; gmClose(); } catch (e) {}
            try { runOrCompileCode({ manual: true }); } catch (e) {}
            gmGenCancel = false; gmAiBusy2 = true; const report = { pack: [], edit: [], fresh: [], fallback: [], spack: [], sedit: [], sfresh: [] }; let plan = null, r = null;
            try {
                try { busyShow('🧭 Oyun planlanıyor… (varlık, ses ve bölümler)', () => { gmGenCancel = true; toast('Durduruluyor…'); }); } catch (e) {}
                try { plan = await gmPlanGame(idea); } catch (e) { toast('Plan çıkmadı (' + String(e.message).slice(0, 80) + '); doğrudan oyun yazılacak'); }
                if (plan && !gmGenCancel) {
                    project.game.orient = plan.orient; project.game.title = plan.title; putFile('index.html', gmIndexHtml(plan.title)); putFile('game.js', gmBlankGame(plan.title, plan.orient));
                    const parts = await gmBuildParts(plan, report);
                    if (Object.keys(parts.amap).length) putFile(GM_ASSET_FILE, gmAssetsSource(parts.amap)); if (Object.keys(parts.smap).length) putFile(GM_SND_FILE, gmSoundsSource(parts.smap));
                    gmSndWire(); renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: true }); } catch (e) {}
                }
            } catch (e) { toast('Hazırlık hatası: ' + String(e.message || e).slice(0, 100)); }
            finally { gmAiBusy2 = false; try { busyHide(); } catch (e) {} }
            if (gmGenCancel) { toast('Durduruldu. Boş oyun açık; AI sekmesinden istediğini yazabilirsin.'); return { ok: false, err: 'durduruldu' }; }
            const L = (project.game.orient === 'landscape'), names = Object.keys((gmReadAssets().map) || {}), stageTxt = plan && plan.stages && plan.stages.length ? 'Bölümler (g.stages): ' + plan.stages.join(', ') + '. Her bölüm FARKLI yerleşim/zorlukta olsun; g.completeStage(yıldız, skor) ile bitsin.' : 'Oyuna uygun, birbirinden farklı en az 4 bölüm yap (g.stages + g.completeStage + yıldız).';
            const gmTry = () => gmAiDo('Kodlama bilmeyen bir kullanıcı şu oyunu istiyor: "' + idea + '". game.js şu an BOŞ bir iskelettir; oyunu SIFIRDAN yaz (hazır örnek oyun yok; kullanıcının istediği türde ve temada olsun, başka bir oyuna benzetme).' +
                (plan ? ' Tasarım: ' + plan.title + ' — ' + plan.ozet : '') + ' Projedeki varlıklar bu oyun için hazırlandı: ' + names.join(', ') + ' (hepsini anlamlı yerde kullan; listede olmayan varlık adı uydurma). Seslerin hepsini olayına uygun yerde çal (müziği menüde/oyunda başlat). ' + stageTxt +
                ' game.js dosyasının TAMAMINI yaz; başka dosyaya dokunma (cs-game.js, game/assets.js, game/sounds.js değişmesin). Gerekenler: ana menü sahnesi (Oyna, Bölümler, Skorlar düğmeleri), oyun sahnesi, oyun bitti ekranı, can, skor (oyun bitince g.submitScore), dokunmatik kontrol. Oyun ' + (L ? 'yatay 640x360' : 'dikey 360x640') + ' olsun. Hatasız, çalışır halde ver ve kısa bir Türkçe açıklama yaz.', { auto: true, busyText: '🎮 AI oyun kodunu yazıyor… (30–90 sn sürebilir)' });
            r = await gmTry();
            try { switchTab('preview'); runOrCompileCode({ manual: true }); } catch (e) {}
            const sum = []; if (report.pack.length) sum.push('hazır varlık: ' + report.pack.length); if (report.edit.length) sum.push('düzenlenen: ' + report.edit.length); if (report.fresh.length) sum.push('yeni üretilen: ' + report.fresh.length); const sn = report.spack.length + report.sedit.length + report.sfresh.length; if (sn) sum.push('ses: ' + sn);
            if (r && r.ok) toast('🎮 Oyun hazır! (' + sum.join(', ') + ')' + (report.fallback.length ? ' · ' + report.fallback.length + ' öğe geçici/hazır kaldı: Varlıklar/Sesler sayfasından yenile' : ''));
            else {
                const why = r && r.err ? String(r.err).slice(0, 200) : 'AI çalışmadı.';
                if (await askConfirm('AI oyunu yazamadı', 'Hata: ' + why + '\n\nVarlıklar ve sesler hazır; oyun kodu yazılamadı (ekranda boş iskelet var). AI tekrar denensin mi? (Olmazsa AI sekmesinden başka model seçip yeniden dene.)', 'Tekrar dene')) {
                    r = await gmTry(); try { switchTab('preview'); runOrCompileCode({ manual: true }); } catch (e) {}
                    toast(r && r.ok ? '🎮 Oyun hazır!' : 'Yine olmadı: ' + String((r && r.err) || '').slice(0, 100) + ' — başka model seçip tekrar dene.');
                } else toast('Varlıklar ve sesler hazır. AI sekmesinden "oyunu yaz" diyebilirsin.');
            }
            r = r || {}; r.report = report; r.plan = plan; return r;
        }
        async function gmScoreStages() {
            if (!project.game) return gmMsg('Önce bir oyun başlat.', true);
            const js = String(fileText('game.js') || ''), h1 = /submitScore/.test(js), h2 = /\.stages\(/.test(js);
            if (h1 && h2) return gmMsg('✓ Bu oyunda zaten skor tablosu ve bölümler var. Oyunda sağ üstteki 🏆 ve 🗺 düğmeleri bunları açar.', false);
            if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const need = [!h1 ? 'skor tablosu (oyun bitince g.submitScore)' : '', !h2 ? 'bölümler (g.stages, g.completeStage, yıldızlar, bölüm seçme)' : ''].filter(Boolean).join(' ve ');
            gmMsg('AI ekliyor…', false);
            const r = await gmAiDo('Bu oyuna ' + need + ' ekle. Mevcut oyunu bozma; yalnızca game.js dosyasını TAM ver; gerekiyorsa menü, bölüm sonu ve oyun sonu ekranlarını da yap.', { auto: false, busyText: '🏆 AI skor ve bölümleri ekliyor… (20–60 sn)' });
            if (!r) return; if (r.skipped) return gmMsg(r.err, true);
            gmMsg(r.ok ? '✓ Eklendi. "▶ Oyunu dene" ile bak.' : '⚠ ' + (r.err || 'Olmadı'), !r.ok);
        }
        function gmCheck() {
            gmTab('ayar'); const g = project.game, box = $('gmCheckBox'); if (!box) return; box.textContent = ''; if (!g) return;
            const html = String(fileText('index.html') || ''), js = String(fileText('game.js') || ''), items = [];
            const add = (ok, t, warn) => items.push({ ok, t, warn });
            add(!!(g.title && g.title.trim()), 'Oyunun adı: ' + (g.title || 'yok'));
            add(g.orient === 'portrait' || g.orient === 'landscape', 'Ekran yönü: ' + ({ portrait: 'dikey', landscape: 'yatay', any: 'serbest (oyun yöne göre bozulabilir; dikey ya da yatay seç)' })[g.orient], true);
            add(/cs-game\.js/.test(html) && /game\.js/.test(html), 'index.html oyun dosyalarını yüklüyor');
            add(/name=["']viewport["']/.test(html), 'Telefon görünümü (viewport) tanımlı');
            let synt = ''; try { new Function(js); } catch (e) { synt = String(e.message || e); } add(!synt, synt ? 'game.js hatalı: ' + synt.slice(0, 120) : 'game.js sözdizimi doğru');
            const kb = Math.round((String(fileText(GM_ASSET_FILE) || '').length + String(fileText(GM_SND_FILE) || '').length) / 1024); add(kb < 2500, 'Varlık ve ses boyutu ' + kb + ' KB' + (kb >= 2500 ? ' (çok büyük; kullanmadıklarını sil)' : ''), true);
            add(/submitScore/.test(js), 'Skor kaydı var (cihazda en iyi 10 skor)', true);
            add(/\.stages\(/.test(js), 'Bölümler var (bölüm seçme + yıldızlar)', true);
            add(/g\.sfx\(|g\.music\(/.test(js), 'Ses var', true);
            add(g.full !== false, 'Tam ekran açık (APK)', true);
            add(true, project.data && project.data.mode === 'supabase' ? 'Skorlar bulutta (dünya sıralaması)' : 'Skorlar yalnız bu cihazda');
            items.forEach(x => { const d = document.createElement('div'); d.className = x.ok ? 'text-emerald-300' : x.warn ? 'text-amber-300' : 'text-red-300'; d.textContent = (x.ok ? '✅ ' : x.warn ? '⚠️ ' : '❌ ') + x.t; box.appendChild(d); });
            const row = document.createElement('div'); row.className = 'flex flex-wrap gap-2 pt-2';
            [['🌐 Web olarak yayınla', 'web'], ['📱 APK yap', 'apk']].forEach(([l, k]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'px-3 py-2 min-h-[40px] rounded-lg bg-violet-700 hover:bg-violet-600 text-white font-semibold'; b.textContent = l; b.onclick = () => gmPublish(k); row.appendChild(b); });
            box.appendChild(row);
        }
        function gmPublish(kind) { gmClose(); try { switchTab('apkBuilder'); wzSetTarget(kind, true); setBuildStep(wzSteps()[1]); } catch (e) { toast('Yayın ekranı açılamadı'); } }

        /* ---------------- v90: büyük görselleri küçült (WebP) ---------------- */
        function imgCandidates() {
            return Object.keys(project.bins || {}).filter(n => /\.(png|jpe?g|bmp)$/i.test(n) && !/^(assets|resources|android|ios|node_modules)\//i.test(n) && Math.round(String(project.bins[n]).length * 0.75 / 1024) > 200);
        }
        async function imgToWebp(b64, name) {
            const mime = /\.png$/i.test(name) ? 'image/png' : /\.bmp$/i.test(name) ? 'image/bmp' : 'image/jpeg';
            const img = new Image(); img.src = 'data:' + mime + ';base64,' + b64; await img.decode();
            let w = img.naturalWidth, h = img.naturalHeight; const sc = Math.min(1, 1600 / Math.max(w, h)); w = Math.max(1, Math.round(w * sc)); h = Math.max(1, Math.round(h * sc));
            const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
            const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.82)); if (!blob || blob.type !== 'image/webp') return null;
            const u8 = new Uint8Array(await blob.arrayBuffer()); return { b64: u8ToB64(u8), bytes: u8.length, w, h };
        }
        async function imgShrinkAll(opt) {
            const cands = imgCandidates(); if (!cands.length) { toast('Küçültülecek büyük görsel yok'); return { done: 0 }; }
            const plan = [];
            for (const n of cands) { try { const r = await imgToWebp(project.bins[n], n); const old = Math.round(String(project.bins[n]).length * 0.75); if (r && r.bytes < old * 0.8) plan.push({ n, r, old, nn: n.replace(/\.(png|jpe?g|bmp)$/i, '.webp') }); } catch (e) {} }
            if (!plan.length) { toast('Görseller zaten yeterince küçük ya da çevrilemedi'); return { done: 0 }; }
            const saved = plan.reduce((a, p) => a + p.old - p.r.bytes, 0);
            if (!(opt && opt.yes)) { const ok = await askConfirm('Görselleri küçült', plan.length + ' görsel WebP\'ye çevrilecek (en uzun kenar en çok 1600 px), toplam ' + Math.round(saved / 1024) + ' KB kazanılır. Kodlardaki dosya adları da güncellenir. Şeffaf PNG\'ler şeffaf kalır.', 'Küçült'); if (!ok) return { done: 0 }; }
            let refs = 0;
            plan.forEach(p => {
                if (has(project.bins, p.nn) || has(project.files, p.nn)) p.nn = p.nn.replace(/\.webp$/, '-kucuk.webp');
                const bn = p.n.split('/').pop(), nbn = p.nn.split('/').pop(), esc = bn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('(?<![\\w.-])' + esc + '(?![\\w])', 'g');
                Object.keys(project.files).forEach(f => { const t = project.files[f]; if (typeof t !== 'string' || !/\.(html?|css|jsx?|tsx?|json|md|svg|vue)$/i.test(f)) return; const t2 = t.replace(re, nbn); if (t2 !== t) { putFile(f, t2); refs++; } });
                project.bins[p.nn] = p.r.b64; delete project.bins[p.n];
            });
            try { renderFiles(); scheduleSave(); } catch (e) {}
            toast('🖼 ' + plan.length + ' görsel küçüldü · ' + Math.round(saved / 1024) + ' KB kazanç');
            try { if (typeof prepRun === 'function') prepRun(); } catch (e) {}
            return { done: plan.length, saved, refs };
        }
