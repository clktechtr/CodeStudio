        /* ---------------- AJAN MODU + DOSYA İŞLEMLERİ ---------------- */
        /* ---------------- MERKEZİ DOSYA POLİTİKASI (AI ve içe aktarma işlemleri buradan geçer) ---------------- */
        const FILE_POLICY = {
            hard: /^(\.github\/|android\/|ios\/|node_modules\/|\.git\/|cs-game\.js$|game\/assets\.js$|game\/sounds\.js$)/i,   // AI asla yazamaz / silemez / taşıyamaz
            crit: /^(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|capacitor\.config\.[a-z]+|vite\.config\.[a-z]+|tsconfig[\w.-]*\.json|\.gitignore|\.env[\w.]*)$/i,   // VAR OLAN kritik dosya: kullanıcı onayı gerekir
            maxChars: 600000, maxFiles: 60,
            verdict(p) { return this.hard.test(p) ? 'deny' : this.crit.test(p) ? 'crit' : 'ok'; },
            // Kullanıcıya soran kapı: onaylananları (approved=true) döndürür
            async gate(list) {
                const out = [], denied = [], ask = [];
                (list || []).forEach(f => {
                    if (!f || !f.path) return;
                    const p = opPath(f.path); if (!p) { denied.push(String(f.path).slice(0, 40) + ' (geçersiz yol)'); return; }
                    const v = this.verdict(p);
                    if (v === 'deny') denied.push(p + ' (korumalı)');
                    else if (v === 'crit' && has(project.files, p) && !f.approved) ask.push(f);
                    else out.push(f);
                });
                if (ask.length) {
                    const ok = await askConfirm('Kritik dosya değişikliği', 'AI şu yapılandırma dosyalarını DEĞİŞTİRMEK istiyor: ' + ask.map(f => f.path).join(', ') + '. Yanlış bir değişiklik derlemeyi bozabilir. İzin verilsin mi?', 'İzin ver');
                    if (ok) ask.forEach(f => { f.approved = true; out.push(f); }); else ask.forEach(f => denied.push(f.path + ' (onaylanmadı)'));
                }
                if (denied.length) toast('Atlandı: ' + denied.slice(0, 3).join(', ') + (denied.length > 3 ? ' …' : ''));
                let appr = false; try { appr = localStorage.getItem('cs_aiapprove') === '1'; } catch (e) {}
                if (appr && out.length) {
                    const o = {}, nw = {}; out.forEach(f => { o[f.path] = has(project.files, f.path) ? project.files[f.path] : undefined; nw[f.path] = f.v; });
                    const i = await pmShowDiff('AI şu değişiklikleri yapmak istiyor', o, nw, ['Reddet', 'Uygula']);
                    if (i !== 1) { toast('Değişiklikler uygulanmadı'); return []; }
                }
                return out;
            }
        };
        const AI_PROT = FILE_POLICY.hard;
        function opPath(raw) {
            let p = String(raw || '').replace(/[`'"]/g, '').trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^\/+/, '').replace(/\/{2,}/g, '/').replace(/\/$/, '');
            if (!p || p.length > 120) return null;
            if (p.split('/').some(s => !/^[\w\-.@]+$/.test(s) || /^\.+$/.test(s))) return null;
            return p;
        }
        function aiParseOps(txt) {
            const out = [];
            String(txt).split('\n').forEach(l => {
                l = l.trim().replace(/^[-*•]\s*/, ''); let m;
                if ((m = /^(?:SIL|DELETE|RM)\s+(\S+)$/i.exec(l))) { const a = opPath(m[1]); if (a) out.push({ op: 'del', a }); }
                else if ((m = /^(?:TASI|TAŞI|ADLANDIR|RENAME|MV|MOVE)\s+(\S+)\s*(?:->|→|=>)\s*(\S+)$/i.exec(l))) { const a = opPath(m[1]), b = opPath(m[2]); if (a && b && a !== b) out.push({ op: 'mv', a, b }); }
                else if ((m = /^(?:KLASOR|KLASÖR|MKDIR)\s+(\S+)$/i.exec(l))) { const a = opPath(m[1]); if (a) out.push({ op: 'dir', a }); }
            });
            return out.slice(0, 40);
        }
        function aiOpLabel(o) { return o.op === 'del' ? '🗑 Sil: ' + o.a : o.op === 'mv' ? '↔ Taşı / adlandır: ' + o.a + ' → ' + o.b : '📁 Klasör aç: ' + o.a; }
        function aiKillSession(k) { if (sessions[k]) { const s = sessions[k]; delete sessions[k]; try { s.destroy(); } catch (e) {} } }
        function aiApplyOps(list, quiet) {
            if (!list.length) return 0;
            snapshotVersion('AI dosya işlemlerinden önce');
            const group = [], notes = []; let n = 0;
            const under = p => Object.keys(project.files).filter(k => k === p || k.startsWith(p + '/'));
            list.forEach(o => {
                if (AI_PROT.test(o.a) || FILE_POLICY.crit.test(o.a) || (o.b && (AI_PROT.test(o.b) || FILE_POLICY.crit.test(o.b)))) { notes.push('korumalı yol: ' + o.a); return; }
                if (o.op === 'del') {
                    const t = under(o.a);
                    if (!t.length) { notes.push('bulunamadı: ' + o.a); return; }
                    if (Object.keys(project.files).length - t.length < 1) { notes.push('son dosya silinemez'); return; }
                    t.forEach(k => { group.push({ path: k, old: fileText(k) }); delete project.files[k]; aiKillSession(k); n++; });
                } else if (o.op === 'mv') {
                    const t = under(o.a);
                    if (!t.length) { notes.push('bulunamadı: ' + o.a); return; }
                    const rest = {}; Object.keys(project.files).filter(k => !t.includes(k)).forEach(k => { rest[k] = 1; });
                    const moves = t.map(k => [k, o.b + k.slice(o.a.length)]);
                    if (moves.some(m => pathConflict(rest, m[1]))) { notes.push('hedef dolu: ' + o.b); return; }
                    moves.forEach(([k, nk]) => { const tx = fileText(k); group.push({ path: k, old: tx }, { path: nk, old: null }); delete project.files[k]; aiKillSession(k); project.files[nk] = tx; n++; });
                } else if (o.op === 'dir') {
                    if (under(o.a).length) { notes.push('zaten var: ' + o.a); return; }
                    const k = o.a + '/.gitkeep';
                    if (pathConflict(project.files, k)) { notes.push('klasör adı bir dosyayla çakışıyor: ' + o.a); return; }
                    project.files[k] = ''; group.push({ path: k, old: null }); n++;
                }
            });
            if (!n) { if (!quiet) toast(notes[0] || 'İşlem yapılmadı'); return 0; }
            aiUndoStack.push(group);
            const names = Object.keys(project.files);
            if (!has(project.files, project.active)) project.active = names.find(x => !/\.gitkeep$/.test(x)) || names[0];
            renderFiles(); switchFile(project.active); scheduleSave(); runOrCompileCode({ manual: false });
            if (!quiet) toast(n + ' dosya işlemi uygulandı' + (notes.length ? ' (' + notes.length + ' atlandı: ' + notes[0] + ')' : ''));
            return n;
        }
        async function aiApplyOpsUi(list) {
            if (list.some(o => o.op === 'del') && !(await askConfirm('Dosya sil', list.filter(o => o.op === 'del').map(o => o.a).join(', ') + ' silinsin mi? Önceki hâli 📜 Sürümler\'de ve "Son uygulamayı geri al"da saklanır.', 'Sil'))) return;
            aiApplyOps(list);
        }

        // ---- Ajan ----
        const agent = { running: false, stop: false };
        const AGENT_RULES = '\n\nAJAN MODU (otonom): Hedefi kullanıcıya soru sormadan kendin bitir. İlk adımda 3-6 maddelik kısa plan yaz ve aynı cevapta ilk dosyaları ver. Her adımda: 1-2 cümleyle ne yaptığını yaz; yeni ya da değiştirdiğin her dosyanın TAM içeriğini file:yol ile ver (bir adımda en çok 6 dosya; büyük işi adımlara böl). Dosya silmek, taşımak ya da klasör açmak için ```ops bloğu kullan (satırlar: "SIL yol", "TASI eski -> yeni", "KLASOR yol"). "ÖNCEKİ ADIMLAR" içinde HATA varsa önce onu düzelt. Arduino (.ino) kodu tarayıcıda derlenemez; yalnız yazım denetimi (parantez, setup/loop, eksik ;, include) yapılır ve sonucu "çalışma sonucu"nda "ARDUINO KONTROL" olarak görürsün. Her şey tamam ve hata yoksa cevabının SON satırı tam olarak [BİTTİ] olsun; yapılacak iş sürüyorsa SON satır [DEVAM] olsun.';
        function agentOn() { const c = document.getElementById('aiAgent'); return !!(c && c.checked); }
        function agentMax() { const e = document.getElementById('aiAgentMax'); const v = e ? parseInt(e.value, 10) : 5; return [4, 5, 8, 12, 16].includes(v) ? v : 5; }
        function agentModelRaw() { const e = document.getElementById('aiAgentModel'); return e && e.value ? e.value : ''; }
        function agentModel() { const v = agentModelRaw(); return v === '__auto__' ? CSA.mem.bestModel(aiModelsCache[aiProv] || []) : v; }
        function autopilotOn() { const c = document.getElementById('aiAutopilot'); return !!(c && c.checked); }
        function agentFillModels() {
            const e = document.getElementById('aiAgentModel'); if (!e) return;
            const prov = aiProv, cur = e.value, list = aiModelsCache[prov] || [];
            let saved = ''; try { saved = localStorage.getItem('codestudio_agentmodel_' + prov) || ''; } catch (x) {}
            const want = cur && (list.includes(cur) || cur === '__auto__') ? cur : (list.includes(saved) || saved === '__auto__' ? saved : '');
            e.textContent = '';
            const d = document.createElement('option'); d.value = ''; d.textContent = 'Sohbette seçili model'; e.appendChild(d);
            const au = document.createElement('option'); au.value = '__auto__'; au.textContent = '🏆 Otomatik (en başarılı model)'; e.appendChild(au);
            list.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = m; e.appendChild(o); });
            e.value = want;
        }
        function agentCfgChanged() {
            try { localStorage.setItem('codestudio_agentmax', String(agentMax())); localStorage.setItem('codestudio_agentmodel_' + aiProv, agentModelRaw()); } catch (e) {}
        }
        function agentChanged() {
            const cfg = document.getElementById('agentCfg'); if (cfg) cfg.classList.toggle('hidden', !agentOn());
            if (agentOn()) agentFillModels();
            try { localStorage.setItem('codestudio_agent', agentOn() ? '1' : '0'); } catch (e) {}
            const b = document.getElementById('aiSendBtn'), i = document.getElementById('aiInput');
            if (b) b.textContent = agentOn() ? '🤖 Başlat' : 'Gönder';
            try { aiModeSync(); } catch (e) {}
            if (i) i.placeholder = agentOn() ? "Hedefi yaz; ajan kendi bitirir. Örn: 'Not defteri uygulaması yap: ekle, sil, arama olsun'" : "Ne yapmak istiyorsun? Örn: 'Rölelerin adını değiştir' veya 'Sensör okuma butonu ekle'";
        }
        function agentStatus(t) {
            const bar = document.getElementById('agentBar'), tx = document.getElementById('agentText');
            if (!bar) return;
            bar.classList.toggle('hidden', !t); if (t) tx.textContent = t;
        }
        let agentUBusy = false;
        function agentStop() {
            if (!agent.running && !agentUBusy) return;
            agent.stop = true;
            try { if (typeof CSA !== 'undefined' && CSA.abort) CSA.abort(); } catch (e) {}
            agentStatus('⏹ Durduruluyor…');
        }
        const agentWait = async ms => { for (let t = 0; t < ms && !agent.stop; t += 250) await new Promise(r => setTimeout(r, 250)); };
        async function agentRun(goal) {
            if (agentUBusy) return toast('⏳ İsteğin hâlâ anlaşılıyor, bir saniye bekle…');
            const names = aiAttach.map(a => a.name);
            if (!names.length || !goal || agent.running || aiBusy || !aiHasKeyNow()) return agentRun0(goal);
            const idx = aiMsgs.length;
            aiMsgs.push({ role: 'user', text: '[Ekler: ' + names.join(', ') + ']', shown: '📎 Ekli dosyalar ajana verildi: ' + names.join(', ') });
            aiRenderChat(true);
            try { return await agentRun0(goal); }
            finally {
                if (aiMsgs.length === idx + 1) { aiMsgs.splice(idx, 1); aiRenderChat(); } // ajan hiç başlamadı (onay verilmedi): ekler kalsın
                else { aiAttach = []; aiRenderAttach(); }
            }
        }
        async function agentRun0(goal) {
            if (agent.running || aiBusy) return;
            if (!goal) return toast('Önce hedefi yaz');
            if (!aiHasKeyNow()) return toast('Önce AI anahtarını bağla');
            if (understandOn()) {
                agentUBusy = true; agent.stop = false; agentStatus('🧠 İsteğin anlaşılıyor… (birkaç saniye sürebilir)');
                const sb = document.getElementById('aiSendBtn'); if (sb) sb.disabled = true;
                let u = null;
                try { u = await agentUnderstand(goal); } finally { agentUBusy = false; agentStatus(''); if (sb) sb.disabled = false; }
                if (u === null || agent.stop) { agent.stop = false; toast('İptal edildi; isteğin kutuda duruyor, düzenleyip tekrar gönderebilirsin'); return; }
                if (agent.running || aiBusy) return;
                goal = u;
            }
            if (!autopilotOn() && !(await askConfirm('🤖 Ajan modu', 'AI hedefini kendi başına adım adım yapacak: dosyaları yazar, siler, taşır, çalıştırır, hata çıkarsa kendi düzeltir (en çok ' + agentMax() + ' adım). Başlamadan önce proje 📜 Sürümler\'e kaydedilir; istediğin an ⏹ Durdur\'a basabilirsin.', 'Başlat'))) return;
            if (csaModeOn()) { document.getElementById('aiInput').value = ''; return CSA.runAuto(goal); }
            const MAX = agentMax(), AMODEL = agentModel();
            agent.running = true; agent.stop = false; aiBusy = true;
            document.getElementById('aiInput').value = '';
            snapshotVersion('Ajan öncesi', true);
            { const sp = agentSplit(goal); aiMsgs.push({ role: 'user', text: goal, shown: '🤖 AJAN HEDEFİ: ' + sp.g }); if (sp.note) aiMsgs.push({ role: 'model', text: '🧭 Onayladığın anlayış:\n' + sp.note }); }
            const log = []; let fixTries = 0, idle = 0, nFiles = 0, nOps = 0, step = 0, done = false, reason = ''; AX.extra = new Set();
            try {
                for (step = 1; step <= MAX; step++) {
                    if (agent.stop) { reason = 'sen durdurdun'; break; }
                    agentStatus('🤖 Adım ' + step + '/' + MAX + ': AI çalışıyor…'); aiThink = ''; aiRenderChat(true);
                    AX.goal = goal; const ctx = aiContextText({ files: true, err: false });
                    const user = ctx + '\n\nAJAN HEDEFİ:\n' + goal + '\n\nÖNCEKİ ADIMLAR:\n' + (log.length ? log.join('\n') : '(henüz yok; bu ilk adım: önce kısa plan yaz)') + '\n\nŞimdi adım ' + step + '.';
                    const r = await aiComplete({ purpose: 'agent', system: aiSystem() + AGENT_RULES, turns: [{ role: 'user', text: user }], temperature: 0.3, model: AMODEL || undefined, onTry: (m, prev) => { aiThink = prev + ' cevap vermedi → ' + m + ' deneniyor...'; aiRenderChat(true); } });
                    aiMsgs.push({ role: 'model', text: r.text }); aiSaveChat();
                    if (agent.stop) { aiRenderChat(true); reason = 'sen durdurdun'; break; }
                    const parts = aiParse(r.text), rd = axTakeReads(parts);
                    if (rd.length) log.push('- Adım ' + step + ': okuma isteği verildi: ' + rd.join(', ') + ' (sonraki adımda bağlamda)');
                    const files = parts.filter(p => p.t === 'code' && p.path && !AI_PROT.test(p.path));
                    const ops = [].concat(...parts.filter(p => p.t === 'ops').map(p => p.list));
                    const said = r.text.replace(/```[\s\S]*?```/g, '').replace(/\[(BİTTİ|BITTI|DEVAM)\]/gi, '').trim().replace(/\s+/g, ' ').slice(0, 300);
                    const finished = /\[B[İI]TT[İI]\]/i.test(r.text);
                    clearError();
                    let did = 0;
                    if (ops.length) { agentStatus('🤖 Adım ' + step + '/' + MAX + ': dosya işlemleri uygulanıyor…'); did += aiApplyOps(ops, true); nOps += did; }
                    if (files.length) { agentStatus('🤖 Adım ' + step + '/' + MAX + ': ' + files.length + ' dosya yazılıyor…'); aiApplyFiles(await FILE_POLICY.gate(files)); nFiles += files.length; did += files.length; }
                    aiRenderChat(true);
                    let err = '';
                    if (did) { agentStatus('🤖 Adım ' + step + '/' + MAX + ': çalıştırılıp denetleniyor…'); await agentWait(4000); if (errorActive) err = (lastErrorText || 'Önizleme boş kaldı (hata mesajı yok)').slice(0, 800); }
                    if (did && files.some(f => AR_RE.test(f.path))) { const lr = arduinoLint(); if (lr.errs.length || lr.warns.length) err = (err ? err + '\n' : '') + 'ARDUINO KONTROL: ' + lr.errs.concat(lr.warns).join(' | '); }
                    if (parts.patchErr && parts.patchErr.length) err = (err ? err + '\n' : '') + 'YAMA HATASI: ' + parts.patchErr.join(' | ').slice(0, 400);
                    if (did && !err && files.length) { try { const tr = await axRunRelated(files.map(f => f.path)); if (tr.problems.length) err = tr.problems[0].slice(0, 500); } catch (e) {} }
                    log.push('- Adım ' + step + ': ' + said + ' | yazılan dosyalar: ' + (files.map(f => f.path).join(', ') || '-') + (ops.length ? ' | dosya işlemi: ' + ops.length : '') + ' | çalışma sonucu: ' + (err ? 'HATA → ' + err.replace(/\s+/g, ' ') : did ? 'hata yok' : 'değişiklik yapılmadı'));
                    if (err) { fixTries++; if (fixTries > 3) { reason = '3 düzeltme denemesinden sonra hata sürüyor'; break; } continue; }
                    fixTries = 0;
                    if (!did && !rd.length) { idle++; if (idle >= 2 && !finished) { reason = 'AI ilerleme sağlamadı'; break; } } else idle = 0;
                    if (finished) { done = true; break; }
                }
                if (!done && !reason) reason = MAX + ' adım sınırına ulaşıldı';
            } catch (e) { reason = 'hata: ' + (e.message || e); }
            const steps = Math.min(step, MAX);
            aiMsgs.push({ role: 'model', text: '🤖 Ajan ' + (done ? 'işi bitirdi' : 'durdu (' + reason + ')') + ' — ' + steps + ' adım, ' + nFiles + ' dosya yazıldı' + (nOps ? ', ' + nOps + ' dosya işlemi' : '') + '.' + (done ? '' : '\nİstersen hedefi sohbetten sürdürebilirsin.') + '\nBeğenmediysen "Son uygulamayı geri al" ya da 📜 Sürümler\'den "Ajan öncesi" kaydına dön.' });
            agent.running = false; aiBusy = false; aiThink = ''; agentStatus('');
            aiSaveChat(); aiRefreshUi(); aiRenderChat();
            toast(done ? '🤖 Ajan bitirdi' : '🤖 Ajan durdu: ' + reason);
        }
        /* ---------------- ARDUINO / C++ YAZIM DENETİMİ + OTOMATİK DERLEME DÜZELTME ---------------- */
        const AR_RE = /\.(ino|pde|cpp|c|h|hpp)$/i;
        const AR_LIBS = { 'DHT.h': 'DHT sensor library (Adafruit)', 'Adafruit_Sensor.h': 'Adafruit Unified Sensor', 'OneWire.h': 'OneWire', 'DallasTemperature.h': 'DallasTemperature', 'Adafruit_BMP280.h': 'Adafruit BMP280 Library', 'Adafruit_GFX.h': 'Adafruit GFX Library', 'Adafruit_SSD1306.h': 'Adafruit SSD1306', 'LiquidCrystal_I2C.h': 'LiquidCrystal I2C', 'Adafruit_NeoPixel.h': 'Adafruit NeoPixel', 'ESP32Servo.h': 'ESP32Servo', 'PubSubClient.h': 'PubSubClient', 'ArduinoJson.h': 'ArduinoJson', 'MPU6050.h': 'MPU6050', 'IRremote.h': 'IRremote', 'Adafruit_MPU6050.h': 'Adafruit MPU6050' };
        function arduinoStrip(src) {
            let out = '', i = 0; const n = src.length, bad = [];
            while (i < n) {
                const c = src[i], d = src[i + 1];
                if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
                if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) { bad.push('Kapanmamış /* yorum'); for (let k = i; k < n; k++) if (src[k] === '\n') out += '\n'; break; } for (let k = i; k < e + 2; k++) if (src[k] === '\n') out += '\n'; i = e + 2; continue; }
                if (c === '"' || c === "'") {
                    let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
                    if (src[j] !== c) { bad.push('Satır ' + (out.split('\n').length) + ': kapanmamış ' + (c === '"' ? 'metin ("…")' : 'karakter (\'…\')')); out += c + c; i = j; continue; }
                    out += c + c; i = j + 1; continue;
                }
                out += c; i++;
            }
            return { s: out, bad };
        }
        function arduinoFiles() { return Object.keys(project.files).filter(n => AR_RE.test(n)); }
        function arduinoLintOne(sk) {
            const errs = [], warns = [], libs = new Set(), names = arduinoFiles().filter(n => !sk || !/\.(ino|pde)$/i.test(n) || sk.inos.includes(n));
            let setups = 0, loops = 0, hasIno = false, serialUse = false, serialBegin = false;
            const baseSet = new Set(Object.keys(project.files).map(n => n.split('/').pop()));
            names.forEach(n => {
                const raw = fileText(n), isIno = /\.(ino|pde)$/i.test(n); if (isIno) hasIno = true;
                raw.split('\n').forEach((l, i) => {
                    let m;
                    if ((m = /^\s*#\s*include\s*"([^"]+)"/.exec(l)) && !baseSet.has(m[1].split('/').pop())) errs.push(n + ' satır ' + (i + 1) + ': "' + m[1] + '" dosyası projede yok');
                    if ((m = /^\s*#\s*include\s*<([^>]+)>/.exec(l)) && AR_LIBS[m[1]]) libs.add(AR_LIBS[m[1]]);
                });
                const st = arduinoStrip(raw); st.bad.forEach(b => errs.push(n + ': ' + b));
                const lines = st.s.split('\n'), stack = [], pairs = { ')': '(', ']': '[', '}': '{' };
                let depthOk = true;
                lines.forEach((l, i) => {
                    if (/^\s*#/.test(l)) return;
                    for (const ch of l) {
                        if ('([{'.includes(ch)) stack.push([ch, i + 1]);
                        else if (')]}'.includes(ch)) { const t = stack.pop(); if (!t || t[0] !== pairs[ch]) { if (depthOk) errs.push(n + ' satır ' + (i + 1) + ': "' + ch + '" yerinde değil (parantez/süslü parantez eşleşmiyor)'); depthOk = false; } }
                    }
                });
                if (depthOk && stack.length) { const t = stack[stack.length - 1]; errs.push(n + ' satır ' + t[1] + ': açılan "' + t[0] + '" hiç kapanmamış'); }
                let ifs = 0; lines.forEach(l => { if (/^\s*#\s*(if|ifdef|ifndef)\b/.test(l)) ifs++; else if (/^\s*#\s*endif\b/.test(l)) ifs--; });
                if (ifs !== 0) errs.push(n + ': #if / #endif sayısı eşleşmiyor');
                if (isIno) { setups += (st.s.match(/\bvoid\s+setup\s*\(\s*(void)?\s*\)/g) || []).length; loops += (st.s.match(/\bvoid\s+loop\s*\(\s*(void)?\s*\)/g) || []).length; }
                if (/\bSerial\s*\.\s*(print|println|available|read|write)\b/.test(st.s)) serialUse = true;
                if (/\bSerial\s*\.\s*begin\b/.test(st.s)) serialBegin = true;
                // eksik noktalı virgül sezgisi (yalnız fonksiyon gövdesi içinde)
                let depth = 0, prev = '';
                lines.forEach((l, i) => {
                    const t = l.trim();
                    if (!t) return;
                    const d0 = depth;
                    for (const ch of t) { if (ch === '{') depth++; else if (ch === '}') depth = Math.max(0, depth - 1); }
                    if (t[0] === '#') { prev = t; return; }
                    if (d0 > 0 && /\)$/.test(t) && /^[A-Za-z_][\w:.>\-]*\s*\(/.test(t) && !/^(if|for|while|switch|else|catch|do)\b/.test(t) && !/[,(&|+\-*\/?:=<>\\]$/.test(prev)) {
                        let k = i + 1; while (k < lines.length && !lines[k].trim()) k++;
                        const nx = k < lines.length ? lines[k].trim() : '';
                        if (nx && !/^[{.)\]&|?:,+\-*\/=<>]/.test(nx) && !/^(if|for|while)\b.*\)$/.test(prev)) warns.push(n + ' satır ' + (i + 1) + ': satır sonunda ";" eksik olabilir → ' + t.slice(0, 50));
                    }
                    prev = t;
                });
            });
            if (hasIno) {
                if (setups === 0) errs.push('void setup() fonksiyonu yok'); else if (setups > 1) errs.push('void setup() birden fazla tanımlı');
                if (loops === 0) errs.push('void loop() fonksiyonu yok'); else if (loops > 1) errs.push('void loop() birden fazla tanımlı');
            }
            if (serialUse && !serialBegin) warns.push('Serial kullanılıyor ama hiçbir yerde Serial.begin(...) yok');
            return { errs, warns: warns.slice(0, 6), libs: Array.from(libs), count: names.length };
        }
        function arduinoCheckUi() {
            if (!arduinoFiles().length) return toast('Projede Arduino (.ino / .cpp / .h) dosyası yok');
            const r = arduinoLint();
            let t = '🔍 Arduino yazım denetimi (' + r.count + ' dosya)\n';
            if (!r.errs.length && !r.warns.length) t += '✓ Parantez, setup/loop, include ve noktalı virgül denetiminde sorun bulunamadı.';
            else { r.errs.forEach(e => { t += '✗ ' + e + '\n'; }); r.warns.forEach(e => { t += '⚠ ' + e + '\n'; }); }
            if (r.libs.length) t += '\n📚 Arduino IDE\'de kurulacak kütüphaneler: ' + r.libs.join(' · ');
            t += '\n\n(Bu bir yazım denetimidir; gerçek derleme için Arduino IDE\'de "Doğrula"ya bas. Pin/kütüphane uyumunu denetleyemez.)';
            aiMsgs.push({ role: 'model', text: t.trim() }); aiSaveChat(); aiRenderChat(); openAiDock();
        }
        // Derleme hatasında otomatik düzeltme (en çok 2 kez / 20 dk)
        const abf = { n: 0, t: 0 };
        function autoBuildOn() { const c = document.getElementById('aiAutoBuild'); return !!(c && c.checked); }
        function autoBuildChanged() { try { localStorage.setItem('codestudio_autobuild', autoBuildOn() ? '1' : '0'); } catch (e) {} }
        function autoBuildMaybe(ex) {
            if (!autoBuildOn() || !ex || !ex.ai) return;
            if (!aiHasKeyNow() || fixBusy || aiBusy) return;
            if (Date.now() - abf.t > 20 * 60000) abf.n = 0;
            if (abf.n >= 3) { ghLog('🔁 Otomatik düzeltme sınırına (3 deneme) ulaşıldı; hatayı elle düzeltmeyi dene.'); return; }
            abf.n++; abf.t = Date.now();
            ghLog('🔁 Otomatik düzeltme ' + abf.n + '/3: AI hatayı düzeltip yeniden gönderecek…');
            setTimeout(() => { fixBuildWithAi(); }, 1200);
        }
        try { const c = document.getElementById('aiAutoBuild'); if (c && localStorage.getItem('codestudio_autobuild') === '1') c.checked = true; } catch (e) {}