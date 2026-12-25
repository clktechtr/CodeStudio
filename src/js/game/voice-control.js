        /* ---------------- v83: SESLİ KONTROL (konuşarak proje yönetme, sesli onay, sesli yayın) ---------------- */
        const VC_KEY = 'codestudio_voice';
        const vc = { on: false, loop: false, speaking: false, listening: false, rec: null, hold: 0, cancel: null, lang: 'tr-TR', rate: 1, speak: true, confirm: true, log: [], busy: false, lastErr: '', fails: 0, ctx: 0 };
        function vcLoad() { try { const o = JSON.parse(localStorage.getItem(VC_KEY) || '{}'); if (o.lang === 'tr-TR' || o.lang === 'en-US') vc.lang = o.lang; if (o.rate >= 0.6 && o.rate <= 1.5) vc.rate = +o.rate; if (typeof o.speak === 'boolean') vc.speak = o.speak; if (typeof o.confirm === 'boolean') vc.confirm = o.confirm; } catch (e) {} }
        function vcSave() { try { localStorage.setItem(VC_KEY, JSON.stringify({ lang: vc.lang, rate: vc.rate, speak: vc.speak, confirm: vc.confirm })); } catch (e) {} }
        function vcSupport() { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; return { stt: !!SR, tts: 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined', secure: window.isSecureContext !== false }; }
        function vcNorm(s) { return String(s || '').toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
        const vcSleep = ms => new Promise(r => setTimeout(r, ms));
        function vcClean(t) {
            let s = String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/https?:\/\/\S+/g, 'bir bağlantı').replace(/[*_#>|]+/g, ' ').replace(/\[(BİTTİ|BITTI|DEVAM)\]/gi, '').replace(/\s+/g, ' ').trim();
            return s;
        }
        function vcShort(t, n) { const s = vcClean(t); n = n || 300; if (s.length <= n) return s; const cut = s.slice(0, n), i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); return (i > n * 0.4 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, '')) + ' …'; }
        function vcLog(role, text) { vc.log.push({ role, text: String(text).slice(0, 600), t: Date.now() }); if (vc.log.length > 40) vc.log.shift(); vcRenderLog(); }
        function vcBarSet(state, text) {
            const b = $('vcBar'); if (!b) return; const show = vc.on || !!state; b.classList.toggle('hidden', !show); b.classList.toggle('flex', show);
            const ic = { listen: '🎙', speak: '🗣', think: '💭', idle: '🎙', off: '' }[state || 'idle'] || '🎙'; $('vcBarIcon').textContent = ic; $('vcBarText').textContent = text || ({ listen: 'Dinliyorum…', speak: 'Konuşuyor…', think: 'Düşünüyor…', idle: 'Sesli mod açık' }[state || 'idle'] || '');
            const t = $('vcToggle'); if (t) { t.textContent = vc.on ? '⏹ Sesli modu kapat' : '🎙 Sesli modu başlat'; t.setAttribute('aria-pressed', vc.on ? 'true' : 'false'); }
        }
        function vcRenderLog() { const el = $('vcLog'); if (!el) return; el.textContent = ''; vc.log.slice(-14).forEach(l => { const d = document.createElement('div'); d.className = l.role === 'user' ? 'text-sky-300' : l.role === 'sys' ? 'text-amber-300' : 'text-emerald-300'; d.textContent = (l.role === 'user' ? '🧑 ' : l.role === 'sys' ? 'ℹ ' : '🤖 ') + l.text; el.appendChild(d); }); el.scrollTop = el.scrollHeight; }
        // --- konuşma (TTS)
        function vcSay(text, o) {
            const full = vcClean(text); if (!full) return Promise.resolve(); vcLog('claude', full); vcBarSet('speak', vcShort(full, 90));
            if (!vc.speak || !vcSupport().tts) return Promise.resolve();
            return new Promise(res => {
                let done = false; const fin = () => { if (done) return; done = true; vc.speaking = false; clearTimeout(wd); res(); };
                const wd = setTimeout(fin, 900 + full.length * 95);
                try {
                    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(full); u.lang = vc.lang; u.rate = vc.rate;
                    try { const v = speechSynthesis.getVoices().find(x => x.lang === vc.lang) || speechSynthesis.getVoices().find(x => (x.lang || '').slice(0, 2) === vc.lang.slice(0, 2)); if (v) u.voice = v; } catch (e) {}
                    u.onend = fin; u.onerror = fin; vc.speaking = true; speechSynthesis.speak(u);
                } catch (e) { fin(); }
            });
        }
        function vcShutUp() { try { speechSynthesis.cancel(); } catch (e) {} vc.speaking = false; }
        // --- dinleme (STT)
        function vcCancelHear() { if (vc.cancel) { try { vc.cancel(); } catch (e) {} } }
        function vcHear(o) {
            o = o || {}; vcCancelHear();
            return new Promise(res => {
                const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { vc.lastErr = 'unsupported'; return res(null); }
                let done = false, rec; const fin = v => { if (done) return; done = true; vc.listening = false; vc.cancel = null; clearTimeout(to); try { rec.abort(); } catch (e) {} vcBarSet(vc.on ? 'idle' : ''); res(v); };
                const to = setTimeout(() => { vc.lastErr = 'no-speech'; fin(null); }, o.ms || 12000);
                try { rec = new SR(); rec.lang = vc.lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1; } catch (e) { vc.lastErr = 'start'; return fin(null); }
                vc.rec = rec; vc.cancel = () => { vc.lastErr = 'aborted'; fin(null); };
                rec.onresult = ev => { let txt = '', fin2 = false, conf = 1; for (let i = ev.resultIndex || 0; i < ev.results.length; i++) { const r = ev.results[i]; txt += r[0].transcript; if (r.isFinal) { fin2 = true; if (r[0].confidence != null) conf = r[0].confidence; } } txt = txt.trim(); if (!fin2) { vcBarSet('listen', '🎙 ' + txt); return; } if (txt) { vc.lastErr = ''; fin({ text: txt, conf }); } };
                rec.onerror = ev => { vc.lastErr = (ev && ev.error) || 'error'; fin(null); };
                rec.onend = () => { if (!done) { vc.lastErr = vc.lastErr || 'no-speech'; fin(null); } };
                try { vc.listening = true; vcBarSet('listen'); rec.start(); } catch (e) { vc.lastErr = 'start'; fin(null); }
            });
        }
        // --- evet / hayır eşleştirme
        const VC_YES = /\b(evet|tamam|olur|onayla|onayliyorum|onaylandi|kabul|uygula|devam|yap|baslat|peki|dogru|aynen|ok|okey|yes)\b/, VC_NO = /\b(hayir|iptal|vazgec|vazgectim|yapma|olmaz|istemiyorum|durdur|dur|degil|no)\b/, VC_READ = /\b(oku|detay|detaylar|ayrinti|ayrintilari|anlat|ne degisecek|tekrar|tekrarla)\b/;
        function vcYN(n) { const w = n.split(' ').length; if (w > 6) return ''; const y = VC_YES.test(n), no = VC_NO.test(n); if (y && !no) return 'yes'; if (no && !y) return 'no'; return ''; }
        async function vcYesNo(q, o) {
            o = o || {};
            for (let i = 0; i < 3 && vc.on !== false; i++) {
                await vcSay(i ? 'Anlayamadım. ' + (o.short || q) : q); const h = await vcHear({ ms: 14000 });
                if (!h) { if (vc.lastErr === 'not-allowed' || vc.lastErr === 'service-not-allowed' || vc.lastErr === 'unsupported' || vc.lastErr === 'audio-capture') return 'err'; continue; }
                const n = vcNorm(h.text); if (h.conf < 0.4) continue; const yn = vcYN(n); if (yn) return yn; if (o.read && VC_READ.test(n) && n.split(' ').length <= 6) return 'read'; if (o.free && n.split(' ').length >= 3) return { free: h.text };
            }
            return 'none';
        }
        // --- modal (onay penceresi) sesle yanıtlanır
        function vcMatchButton(n, buttons) {
            const labels = buttons.map(b => vcNorm(b.label)), cancelRe = /\b(iptal|vazgec|hayir|kapat|simdi degil|gonderme|sonra)\b/;
            const yn = vcYN(n); const prim = buttons.findIndex(b => b.primary), pi = prim >= 0 ? prim : buttons.length - 1;
            const ci = labels.findIndex(l => cancelRe.test(l));
            if (buttons.length >= 3) {
                const ord = { bir: 0, birinci: 0, 1: 0, iki: 1, ikinci: 1, 2: 1, uc: 2, ucuncu: 2, 3: 2, dort: 3, dorduncu: 3, 4: 3 }; const toks = n.split(' ');
                for (const t of toks) if (t in ord && ord[t] < buttons.length && toks.length <= 3) return ord[t];
                let best = -1, bs = 0, tie = false; labels.forEach((l, i) => { const lt = l.split(' ').filter(x => x.length >= 4); const sc = lt.filter(x => toks.some(y => y === x || (y.length >= 4 && (x.startsWith(y) || y.startsWith(x))))).length; if (sc > bs) { bs = sc; best = i; tie = false; } else if (sc === bs && sc > 0) tie = true; }); if (best >= 0 && !tie) return best;
            }
            if (yn === 'yes') return pi; if (yn === 'no') return ci >= 0 ? ci : 0;
            return -1;
        }
        function vcModalSpeech(o) {
            const bl = o.buttons.map(b => b.label), two = bl.length === 2 && /iptal|vazgec|hayir/.test(vcNorm(bl[0]));
            const ask = o.input ? 'Söyle, bitince tamam de.' : two ? 'Onaylıyor musun? "Evet" ya da "hayır" de.' : 'Seçenekler: ' + bl.map((l, i) => (i + 1) + ', ' + l).join('; ') + '. Numarasını ya da adını söyle.';
            return [o.title, o.msg ? vcShort(o.msg, 260) : '', ask].filter(Boolean).join('. ');
        }
        function vcVoiceModal(o, p) {
            let done = false; p.then(() => { done = true; vcCancelHear(); vcShutUp(); }); vc.hold++; p.then(() => { vc.hold = Math.max(0, vc.hold - 1); });
            const clickBtn = i => { const b = $('modalBtns').children[i]; if (b) b.click(); };
            (async () => {
                const secret = /token|anahtar|şifre|sifre|parola|secret|password|api key/i.test((o.title || '') + ' ' + (o.msg || ''));
                if (o.input) {
                    if (secret) { await vcSay('Bu alan gizli bilgi isteyebilir; güvenlik için sesle alamam. Ekrana kendin yaz.'); return; }
                    for (let i = 0; i < 3 && !done; i++) {
                        await vcSay(i ? 'Tekrar söyler misin?' : vcModalSpeech(o)); if (done) return; const h = await vcHear({ ms: 12000 }); if (done) return; if (!h) continue;
                        const n = vcNorm(h.text); if (VC_NO.test(n) && n.split(' ').length <= 3) { clickBtn(0); return; }
                        const val = h.text.replace(/[.!?]+$/, '').replace(/\s*[,.]?\s*(tamam|bitti)$/i, '').trim(); $('modalInput').value = val;
                        const yn = await vcYesNo('"' + val + '" yazdım. Tamam mı?'); if (done) return; if (yn === 'yes') { clickBtn(o.buttons.length - 1); return; } if (yn === 'no') continue; return;
                    }
                    return;
                }
                for (let i = 0; i < 3 && !done; i++) {
                    await vcSay(i ? 'Anlayamadım. ' + vcModalSpeech({ title: '', buttons: o.buttons }) : vcModalSpeech(o)); if (done) return;
                    const h = await vcHear({ ms: 15000 }); if (done) return; if (!h) { if (['not-allowed', 'service-not-allowed', 'unsupported', 'audio-capture'].includes(vc.lastErr)) return; continue; }
                    if (h.conf < 0.4) continue; const idx = vcMatchButton(vcNorm(h.text), o.buttons); if (idx >= 0) { vcLog('sys', 'Sesli seçim: ' + o.buttons[idx].label); clickBtn(idx); return; }
                }
                if (!done) vcLog('sys', 'Sesli yanıt alınamadı; onay penceresi ekranda bekliyor.');
            })();
        }
        const vcModal0 = modal;
        modal = function (o) { const p = vcModal0(o); if (vc.on && vc.confirm) { try { vcVoiceModal(o, p); } catch (e) {} } return p; };
        // --- komut yönlendirici
        const VC_HELP = 'Şunları diyebilirsin: "yeni uygulama yap" ve ne istediğini anlat; "çalıştır"; "hata var mı"; "yayınla"; "APK yap"; "geri al"; "durum ne"; "projelerimi göster"; ya da doğrudan değişiklik iste, örneğin "başlığı kırmızı yap". Değişiklikleri uygulamadan önce özetleyip sana soracağım. Durdurmak için "dur", kapatmak için "sesli modu kapat" de.';
        function vcIsNewApp(n) { return /\b(yeni|sifirdan|bana)\b/.test(n) && /\b(yap|yapar misin|olustur|hazirla|gelistir|kodla)\b/.test(n) && /\b(uygulama|uygulamasi|proje|projesi|oyun|oyunu|site|sitesi|web|program|araci|sayfa|sayfasi)\b/.test(n) && !/\b(mevcut|bu uygulamaya|buna|bunun)\b/.test(n); }
        async function vcHandle(text, conf) {
            const n = vcNorm(text); if (!n) return; vcLog('user', text);
            if (/^(dur|sus|sessiz ol|sessiz|kes)$/.test(n)) { vcShutUp(); return; }
            if (/\b(sesli modu (kapat|bitir)|dinlemeyi (birak|kapat|bitir)|sesli mod kapat|mikrofonu kapat)\b/.test(n)) { await vcSay('Sesli mod kapandı. Görüşürüz.'); vcStop(true); return; }
            if (conf != null && conf < 0.35) { await vcSay('Tam anlayamadım, tekrar eder misin?'); return; }
            if (/^(yardim|komutlar|ne yapabilirim|neler yapabilirsin|nasil kullanirim)/.test(n)) return vcSay(VC_HELP);
            if (/^(evet|tamam|hayir|olur|peki)$/.test(n)) return vcSay('Şu an bekleyen bir onay yok.');
            if (/\b(sesli yanit(i|lari)? (kapat|kis)|cevaplari okuma|konusma(yi)? kapat)\b/.test(n)) { vc.speak = false; vcSave(); vcRender(); vcLog('sys', 'Sesli yanıt kapatıldı (yazı olarak gösterilir).'); return; }
            if (/\b(sesli yanit(i|lari)? ac|cevaplari oku)\b/.test(n)) { vc.speak = true; vcSave(); vcRender(); return vcSay('Sesli yanıt açıldı.'); }
            if (/^(ajan(la)?|ajan modu)\b/.test(n)) return vcAgent(text.replace(/^\s*ajan(la)?( modu)?[\s,:;-]*/i, ''));
            if (/\b(sahne (duzenleyici\w*|editor\w*|panel\w*)|sahneyi duzenle)\b/.test(n)) { if (!project.game) return vcSay('Sahne düzenleyici oyun projeleri içindir. Önce "oyun şablonlarını göster" de.'); gsOpen(); return vcSay('Sahne düzenleyiciyi açtım. Nesneleri sürükleyerek yerleştirebilirsin. Ya da bana "ağacı sağa taşı" ya da "sahneye bir kaya koy" diye söyle; önce onayını alırım.'); }
            if (/\b(oyun (paneli|studyosu|sablon\w*)|sablonlari goster|oyun sablonlari)\b/.test(n)) { gmOpen(); gmTab('sablon'); return vcSay('Oyun stüdyosunu açtım. Şablonlardan birini seçebilirsin; ya da "bana yılan oyunu yap" de.'); }
            if (/\b(farkli kaydet|dosya ac|dosyayi ac|tek html)\b/.test(n)) { hdrMenu(true); return vcSay('Dosya menüsünü açtım. Tarayıcılar dosya seçimini sesle başlatmama izin vermez; lütfen ekrandan dokun.'); }
            if (vcIsNewApp(n)) return vcNewApp(text);
            if (/^(onizlemeyi |uygulamayi |projeyi |oyunu |siteyi )?(calistir|baslat|ac|goster|dene)( onizleme| onizlemeyi)?$/.test(n) || /^onizleme$/.test(n)) return vcRun();
            if (/(hata var mi|sorun var mi|kontrol et|calisiyor mu|test et|tara)/.test(n) && n.split(' ').length <= 5) return vcCheck();
            if (/^(son (degisikligi|ai degisikligini) )?geri al$|^son degisikligi geri al$|^degisikligi geri al$/.test(n)) return vcUndo();
            if (/(apk (yap|olustur|derle|hazirla|cikar)|android uygulama(si)? (yap|derle)|telefona (kur|yukle))/.test(n)) return vcPublish('apk');
            if (/^(web (sitesi )?olarak |siteyi |uygulamayi |projeyi |oyunu )?(yayinla|canliya al|yayina al|yayinla bunu)( web)?$|web (sitesi )?olarak yayinla|internette yayinla/.test(n)) return vcPublish('web');
            if (/(durum ne|ne durumdayiz|son durum|ozet|ne yaptin|neredeyiz)/.test(n)) return vcStatus();
            if (/^kaydet$/.test(n)) { try { await pmSaveNow(); } catch (e) {} return vcSay('Kaydedildi.'); }
            if (/^(dosyalari (say|oku|listele)|hangi dosyalar var)/.test(n)) return vcSay('Projede ' + Object.keys(project.files).length + ' dosya var: ' + Object.keys(project.files).filter(f => !/^\.github\//.test(f)).slice(0, 12).join(', ') + '.');
            if (/^(projelerimi (goster|oku|say)|proje(ler)? listesi|hangi projelerim var)/.test(n)) return vcProjects();
            const mo = /^(.+?) (projesini|projeyi|uygulamasini|oyununu|sitesini) (ac|getir|ac bakalim)$/.exec(n); if (mo) return vcOpenProject(mo[1]);
            return vcAsk(text, 0);
        }
        async function vcWaitRun(ms) { const t0 = Date.now(); await vcSleep(Math.min(ms || 3500, 8000)); return (typeof errorActive !== 'undefined' && errorActive) ? String(lastErrorText || 'Önizleme boş kaldı').split('\n').slice(0, 2).join(' ').slice(0, 220) : ''; }
        async function vcRun() {
            if (!Object.keys(project.files).length) return vcSay('Projede dosya yok. "Yeni uygulama yap" diyerek başlayabilirsin.');
            if (typeof arduinoFiles === 'function' && arduinoFiles().length && !has(project.files, 'index.html')) return vcCheck();
            switchTab('preview'); try { runOrCompileCode({ manual: true }); } catch (e) {} const err = await vcWaitRun(3500);
            return vcSay(err ? 'Çalıştırdım ama hata var: ' + err + ' Düzeltmemi ister misin? "Hatayı düzelt" de.' : 'Çalıştı, hata görünmüyor.');
        }
        async function vcCheck() {
            const parts = [];
            if (typeof arduinoFiles === 'function' && arduinoFiles().length) { const r = arduinoLint(); parts.push(r.errs.length ? 'Arduino denetiminde ' + r.errs.length + ' hata var: ' + r.errs.slice(0, 2).join('; ') : 'Arduino yazım denetiminde hata yok.'); }
            else { const err = (typeof errorActive !== 'undefined' && errorActive) ? String(lastErrorText || '').split('\n')[0].slice(0, 200) : ''; parts.push(err ? 'Önizlemede hata var: ' + err : 'Önizlemede hata görünmüyor.'); try { const q = qaScan(project.files, project.bins || {}); const hi = q.filter(x => /hata|err|kritik/i.test(x.lvl || x.level || '')); parts.push(q.length ? 'Kalite taramasında ' + q.length + ' bulgu var' + (hi.length ? ', ' + hi.length + ' tanesi önemli' : '') + '.' : 'Kalite taramasında bulgu yok.'); } catch (e) {} }
            return vcSay(parts.join(' '));
        }
        async function vcUndo() {
            if (!aiUndoStack.length) return vcSay('Geri alınacak bir AI değişikliği yok.');
            const yn = await vcYesNo('Son AI değişikliğini geri alayım mı?'); if (yn !== 'yes') return vcSay('Tamam, geri almadım.');
            aiUndoApply(); return vcSay('Son değişiklik geri alındı.');
        }
        async function vcStatus() {
            const n = Object.keys(project.files).filter(f => !/^\.github\//.test(f)).length, lp = (typeof pubGet === 'function') ? pubGet() : null, err = (typeof errorActive !== 'undefined' && errorActive);
            return vcSay('Proje "' + (project.name || 'adsız') + '": ' + n + ' dosya. ' + (err ? 'Şu an önizlemede hata var. ' : 'Önizlemede hata yok. ') + (lp ? 'Yayında: ' + lp.url.replace(/^https?:\/\//, '') + '. ' + (pubDirty() ? 'Yayındaki sürüm eskide kaldı.' : 'Yayın güncel.') : 'Henüz yayınlanmadı.') + ' AI ' + (aiHasKeyNow() ? 'bağlı.' : 'bağlı değil.'));
        }
        async function vcProjects() { let l = []; try { l = await pmAll(); } catch (e) {} if (!l.length) return vcSay('Kayıtlı proje yok.'); return vcSay(l.length + ' proje var: ' + l.slice(0, 8).map(r => r.name).join(', ') + '. Birini açmak için "<ad> projesini aç" de.'); }
        async function vcOpenProject(q) {
            let l = []; try { l = await pmAll(); } catch (e) {} const nq = vcNorm(q), best = l.map(r => ({ r, s: vcNorm(r.name) })).filter(x => x.s && (x.s.includes(nq) || nq.includes(x.s) || nq.split(' ').some(t => t.length >= 4 && x.s.includes(t))));
            if (!best.length) return vcSay('"' + q + '" adında bir proje bulamadım.'); if (best.length > 1 && !best.some(x => x.s === nq)) return vcSay(best.length + ' proje eşleşti: ' + best.slice(0, 4).map(x => x.r.name).join(', ') + '. Adını tam söyler misin?');
            const r = (best.find(x => x.s === nq) || best[0]).r; await pmOpen(r.id); return vcSay('"' + r.name + '" açıldı.');
        }
        async function vcAgent(goal) {
            if (!goal || goal.length < 4) return vcSay('Ajanın ne yapmasını istediğini de söyle, örneğin "ajan, not defteri uygulaması yap".');
            if (!aiHasKeyNow()) return vcSay('AI anahtarı bağlı değil.');
            await vcSay('Ajanı başlatıyorum. Başlamadan önce senden onay isteyecek.'); await agentRun(goal);
            const last = aiMsgs[aiMsgs.length - 1]; return vcSay(last && last.role === 'model' ? vcShort(last.text, 260) : 'Ajan işini bitirdi.');
        }
        // --- sıfırdan uygulama
        async function vcNewApp(text) {
            if (!aiHasKeyNow()) return vcSay('AI anahtarı bağlı değil. Anahtar gizli olduğu için sesle verilemez; AI sekmesinden bir kez yapıştırman gerekiyor.');
            const idea = vcShort(text, 280).replace(/^\s*(bana\s+)?(bir\s+)?/i, '').trim();
            const yn = await vcYesNo('Yeni bir proje açıp şunu yapacağım: ' + idea + '. Başlayayım mı?', { short: 'Yeni proje açıp yapayım mı?' }); if (yn !== 'yes') return vcSay('Tamam, başlamadım.');
            $('wizIdea').value = idea; $('wizType').value = /\b(react)\b/i.test(text) ? 'react' : 'html'; vcBarSet('think', 'Uygulama yazılıyor…'); await vcSay('Yazıyorum. Bu 10 ila 40 saniye sürebilir.');
            try { await aiWizard(false); } catch (e) {}
            const st = String($('wizStatus').textContent || ''); if (/^✗/.test(st)) return vcSay('Uygulama yazılamadı: ' + st.replace(/^✗\s*/, '').slice(0, 200));
            const err = await vcWaitRun(4000); if (err) return vcFix(err, 0);
            return vcSay('Uygulama hazır ve çalışıyor, hata görünmüyor. Değişiklik için ne istediğini söyle ya da "yayınla" de.');
        }
        // --- AI isteği: özetle, sesle onayla, uygula, denetle
        async function vcAsk(text, depth) {
            if (!aiHasKeyNow()) return vcSay('AI anahtarı bağlı değil. Güvenlik için anahtarı sesle veremezsin; AI sekmesinden bir kez yapıştırman gerekiyor.');
            if (aiBusy || agent.running) return vcSay('AI şu an başka bir işle meşgul; bitince tekrar söyle.');
            let req = text;
            for (let round = 0; round < 4 && vc.on !== false; round++) {
                const before = aiMsgs.length; vcBarSet('think', 'AI düşünüyor…'); vcSay('Tamam, üzerinde çalışıyorum.'); 
                try { await aiSend(req); } catch (e) { return vcSay('AI hatası: ' + String(e.message || e).slice(0, 160)); }
                const m = aiMsgs.slice(before).reverse().find(x => x.role === 'model' || x.role === 'error');
                if (!m) return vcSay('AI cevap vermedi.'); if (m.role === 'error') return vcSay('AI cevap veremedi: ' + String(m.text).split('\n')[0].slice(0, 180));
                const parts = aiParse(m.text), files = parts.filter(p => p.t === 'code' && p.path && !AI_PROT.test(p.path)), ops = [].concat(...parts.filter(p => p.t === 'ops').map(p => p.list)), said = parts.filter(p => p.t === 'text').map(p => p.v).join(' ');
                vcFlowProposal(files, parts); if (!files.length && !ops.length) return vcSay(vcShort(said || m.text, 420));
                const names = files.map(f => baseOf(f.path) + (has(project.files, f.path) ? '' : ' (yeni)')), sum = (files.length ? files.length + ' dosyada değişiklik önerdim: ' + names.slice(0, 4).join(', ') + (names.length > 4 ? ' ve ' + (names.length - 4) + ' dosya daha' : '') + '. ' : '') + (ops.length ? ops.length + ' dosya işlemi de var. ' : '');
                const q = sum + (vcShort(said, 200) ? vcShort(said, 200) + ' ' : '') + 'Uygulayayım mı? "Evet", "hayır" ya da ayrıntı için "oku" de; istersen yeni bir istek de söyleyebilirsin.';
                let ans = await vcYesNo(q, { read: true, free: true, short: 'Uygulayayım mı?' });
                while (ans === 'read') { await vcSay(vcShort(said, 900) || 'Ek açıklama yok.'); ans = await vcYesNo('Uygulayayım mı?', { read: true, free: true }); }
                if (ans === 'no') return vcSay('Tamam, uygulamadım. Önerdiğim değişiklik sohbette duruyor.');
                if (ans && ans.free) { req = ans.free; vcLog('user', ans.free); continue; }
                if (ans !== 'yes') return vcSay('Cevap alamadım, değişiklikleri uygulamadım. Sohbet ekranında düğmeyle uygulayabilirsin.');
                try { if (files.length) { const g = await FILE_POLICY.gate(files); if (g && g.length) aiApplyFiles(g, { check: true }); } if (ops.length) aiApplyOps(ops, true); } catch (e) { return vcSay('Uygularken hata oldu: ' + String(e.message || e).slice(0, 160)); }
                const err = await vcWaitRun(3500); if (err) return vcFix(err, depth + 1);
                return vcSay('Uygulandı' + (files.length ? ': ' + names.slice(0, 3).join(', ') : '') + '. Önizleme çalışıyor, hata yok. Başka bir şey var mı? Beğenmezsen "geri al" de.');
            }
        }
        async function vcFix(err, depth) {
            if (depth >= 3) return vcSay('Uygulandı ama hata sürüyor: ' + err + ' Üç kez denedim; ayrıntıya ekrandan bakmak gerekebilir.');
            const yn = await vcYesNo('Uygulandı ama önizlemede hata çıktı: ' + err + '. Düzelteyim mi?', { short: 'Hatayı düzelteyim mi?' }); if (yn !== 'yes') return vcSay('Tamam, hatayı bıraktım. "Geri al" diyerek değişikliği iptal edebilirsin.');
            return vcAsk('Önizlemede şu hata çıktı, düzelt: ' + err, depth);
        }
        // --- yayınlama (web / APK)
        function vcSlug(s) { return String(s || 'uygulama').toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'uygulama'; }
        async function vcPublish(kind) {
            if (!Object.keys(project.files).length) return vcSay('Yayınlanacak bir proje yok.');
            const token = await loadGhToken();
            if (!token) { try { goPublish(); } catch (e) {} return vcSay('GitHub bağlı değil. Token gizli bir bilgi olduğu için sesle verilemez. Yayın sekmesinde bir kez GitHub\'a bağlan; sonra tekrar "yayınla" de.'); }
            let repo = ($('ghRepo').value || '').trim();
            if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
                const name = vcSlug(project.name), yn = await vcYesNo('Henüz bir GitHub deposu seçili değil. GitHub\'da "' + name + '" adında yeni bir depo açayım mı? Depo herkese açık olacak, yani kodunu herkes görebilir. Onaylıyor musun?', { short: 'Herkese açık yeni depo açayım mı?' });
                if (yn !== 'yes') return vcSay('Tamam, yayınlamadım.');
                $('ghNewName').value = name; $('ghNewVis').value = 'public'; await ghNewRepoUi(); repo = ($('ghRepo').value || '').trim();
                if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return vcSay('Depo açılamadı: ' + String($('ghNewMsg').textContent || '').slice(0, 200));
                vcLog('sys', 'Yeni depo: ' + repo);
            }
            try { const pc = prepChecks().filter(x => x.lvl === 'err' || x.level === 'err' || x.sev === 'err'); if (pc.length) { const yn = await vcYesNo('Yayın öncesi kontrolde ' + pc.length + ' sorun var: ' + String(pc[0].msg || pc[0].text || pc[0].t || '').slice(0, 120) + '. Yine de devam edeyim mi?', { short: 'Yine de yayınlayayım mı?' }); if (yn !== 'yes') return vcSay('Tamam, yayınlamadım. Önce sorunları düzeltelim.'); } } catch (e) {}
            const what = kind === 'apk' ? 'APK derlemesini başlatayım' : 'web sitesi olarak yayınlayayım';
            const yn = await vcYesNo(repo + ' deposuna gönderip ' + what + ' mı?', { short: 'Başlayayım mı?' }); if (yn !== 'yes') return vcSay('Tamam, yayınlamadım.');
            const t0 = Date.now(); $('ghLog').textContent = ''; vcBarSet('think', 'Yayınlanıyor…'); await vcSay(kind === 'apk' ? 'Başlıyorum. APK derlemesi birkaç dakika sürer; bitince haber vereceğim.' : 'Başlıyorum. Birkaç dakika sürebilir; bitince haber vereceğim.');
            try { if (kind === 'apk') { try { wzSetTarget('apk', true); } catch (e) {} await pushToGitHub(); } else await publishWeb(); } catch (e) { return vcSay('Yayın başlatılamadı: ' + String(e.message || e).slice(0, 160)); }
            const limit = Date.now() + (kind === 'apk' ? 20 : 8) * 60000; let lastSay = Date.now();
            while (Date.now() < limit && vc.on !== false) {
                let lp = null; try { lp = JSON.parse(localStorage.getItem('codestudio_lastpub') || 'null'); } catch (e) {}
                if (lp && lp.ts >= t0 && lp.url) { vcLog('sys', 'Yayın adresi: ' + lp.url); try { await copyText(lp.url); } catch (e) {} return vcSay((kind === 'apk' ? 'APK hazır. ' : 'Yayınlandı. ') + 'Adres: ' + lp.url.replace(/^https?:\/\//, '') + '. Adresi panoya kopyaladım.'); }
                const log = String($('ghLog').textContent || ''), bad = /(✗|başarısız|hata:)/i.exec(log.split('\n').slice(-3).join('\n'));
                if (bad) return vcSay('Yayın başarısız oldu: ' + log.split('\n').filter(l => /✗|başarısız|hata/i.test(l)).slice(-1)[0].slice(0, 200));
                if (Date.now() - lastSay > 75000) { lastSay = Date.now(); vcSay('Hâlâ çalışıyor, bekliyorum.'); }
                await vcSleep(3000);
            }
            return vcSay(vc.on === false ? 'Sesli mod kapandı; yayın arka planda sürüyor, Yayın sekmesinden izleyebilirsin.' : 'Hâlâ bitmedi. Yayın sekmesinde durumu görebilirsin; bitince "durum ne" diye sor.');
        }
        // --- ana döngü
        async function vcStart() {
            if (vc.on) return; const s = vcSupport();
            if (!s.stt) { vcLog('sys', 'Bu tarayıcı konuşma tanımayı desteklemiyor. Aşağıdaki kutuya yazdığın komutlar aynı şekilde çalışır.'); vcRender(); return toast('Bu cihaz konuşma tanımayı desteklemiyor; yazılı komut kutusunu kullan'); }
            if (!s.secure) { vcLog('sys', 'Konuşma tanıma yalnızca https (güvenli bağlantı) üzerinde çalışır.'); vcRender(); return toast('Konuşma tanıma için güvenli (https) bağlantı gerekir'); }
            vc.on = true; vc.fails = 0; vcBarSet('idle'); vcRender(); vcFlowOn(true); await vcSay('Sesli mod açık. Dinliyorum. Ne yapmak istersin? Yardım için "yardım" de.'); vcLoop();
        }
        function vcStop(quiet) { vc.on = false; vcCancelHear(); vcShutUp(); vcBarSet(''); vcRender(); try { vcFlowOn(false); } catch (e) {} if (!quiet) toast('Sesli mod kapandı'); }
        async function vcLoop() {
            if (vc.loop) return; vc.loop = true;
            try {
                while (vc.on) {
                    while (vc.hold > 0 && vc.on) await vcSleep(200); if (!vc.on) break;
                    const h = await vcHear({ ms: 60000 }); if (!vc.on) break; if (vc.hold > 0) continue;
                    if (!h) {
                        const e = vc.lastErr; if (['not-allowed', 'service-not-allowed'].includes(e)) { await vcSay('Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verip tekrar aç.'); vcStop(true); break; }
                        if (['audio-capture', 'unsupported'].includes(e)) { await vcSay('Mikrofon bulunamadı ya da kullanılamıyor.'); vcStop(true); break; }
                        if (e === 'network') { vc.fails++; if (vc.fails >= 3) { await vcSay('Konuşma tanıma servisine ulaşılamıyor; internet bağlantını kontrol et. Sesli modu kapatıyorum.'); vcStop(true); break; } }
                        else if (e === 'start') { vc.fails++; if (vc.fails >= 5) { vcLog('sys', 'Dinleme başlatılamadı; sesli mod kapatıldı.'); vcStop(true); break; } }
                        await vcSleep(e === 'no-speech' || e === 'aborted' ? 150 : 900); continue;
                    }
                    vc.fails = 0; vc.busy = true; try { await vcHandle(h.text, h.conf); } catch (e) { vcLog('sys', 'Hata: ' + (e && e.message || e)); } finally { vc.busy = false; vcBarSet(vc.on ? 'idle' : ''); }
                }
            } finally { vc.loop = false; }
        }
        async function vcTyped() { const el = $('vcText'), t = String(el.value || '').trim(); if (!t) return; el.value = ''; if (vc.busy) return toast('Önceki komut sürüyor'); vc.busy = true; try { await vcHandle(t, null); } catch (e) { vcLog('sys', 'Hata: ' + (e && e.message || e)); } finally { vc.busy = false; vcBarSet(vc.on ? 'idle' : ''); } }
        function vcOpen() { glShow('vcPanel', true); vcRender(); }
        function vcClose() { glShow('vcPanel', false); }
        function vcSet() { vc.confirm = $('vcConfirm').checked; vc.speak = $('vcSpeak').checked; vc.lang = $('vcLang').value; vc.rate = +$('vcRate').value; $('vcRateV').textContent = vc.rate.toFixed(1) + '×'; vcSave(); }
        function vcRender() {
            if (!$('vcPanel')) return; const s = vcSupport(); $('vcConfirm').checked = vc.confirm; $('vcSpeak').checked = vc.speak; $('vcLang').value = vc.lang; $('vcRate').value = vc.rate; $('vcRateV').textContent = vc.rate.toFixed(1) + '×';
            $('vcSupport').textContent = (s.stt ? '✓ Konuşma tanıma var' : '✗ Bu cihazda konuşma tanıma yok (yazılı komut kutusu çalışır)') + ' · ' + (s.tts ? '✓ Sesli okuma var' : '✗ Sesli okuma yok (cevaplar yazı olarak görünür)') + (s.secure ? '' : ' · ✗ güvenli bağlantı (https) gerekli'); vcBarSet(vc.on ? (vc.listening ? 'listen' : 'idle') : ''); vcRenderLog();
        }
        vcLoad();
