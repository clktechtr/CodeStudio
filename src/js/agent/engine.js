        class CSAgent {
            constructor() {
                this.mem = new CSMemory();
                this.recalled = [];
                this.lastRun = null;
                this.lastModel = '';
                this.cp = new CSCheckpoint();
                this.ws = new CSWorkspace();
                this.planner = new CSPlanner();
                this.tools = new CSTools(this);
                this.verifier = new CSVerifier(this);
                this.heal = false;
                this.ckpt = null;
                this.baseline = null;
                this.lastDiff = null;
                this.activeCtl = null;
                this.written = new Set();
                this.sync = null;
            }
            abort() {
                if (this.activeCtl) {
                    try { this.activeCtl.abort(); } catch (e) {}
                }
            }
            static estimateTokens(turns, systemText) {
                let chars = String(systemText || '').length;
                (turns || []).forEach(t => { chars += String(t && t.text || '').length; });
                return Math.ceil(chars / 3.6);
            }
            system() {
                const arduino = arduinoFiles().length > 0;
                return 'Sen CodeStudio mobil IDE\'sinin yapay zeka ajanısın (ReAct v3). Kullanıcı kodlama bilmeyebilir; elektronik / Arduino / ESP32 mantığına aşinadır. Türkçe ve kısa konuş. Çalışma ortamı: ' + platLine() + '.' + (has(project.files, 'package.json') ? ' Bu proje Vite + React projesi: normal import/export kullan.' : ' Bu proje tarayıcı içinde çalışır: tek dosya React JSX ise import kullanma, React global (React.useState); stil için Tailwind sınıfları; dosya sonunda ReactDOM.createRoot(document.getElementById("root")).render(<App />); olsun.') + '\n\nSEN BİR OTONOM AJANSIN (ReAct v3). Her cevabında SADECE tek bir JSON nesnesi ver, başka hiçbir şey yazma.\nTekli araç:\n{"thought": "kısa Türkçe düşünce", "action": "araç_adı", "args": { ... }}\nBirden çok salt-okunur aracı tek adımda çalıştırmak için (en çok 6; yazma/silme/finish ile karıştırma):\n{"thought": "kısa Türkçe düşünce", "actions": [{"action":"readOutline","args":{"path":"..."}},{"action":"findReferences","args":{"symbol":"..."}}]}\n\nARAÇLAR:\n' +
                    this.tools.specs().map(s => '- ' + s[0] + ' ' + s[1] + ' → ' + s[2]).join('\n') +
                    '\n\nKURALLAR:\n1) Önce gerekli dosyaları batchRead veya readFile ile oku; büyük dosyalarda önce readOutline ile iskelete bak. Bir sembolün kullanımını findReferences ile bul. Arduino kütüphanesi API\'si için libDocs kullan, uydurma.\n2) Yeni dosya ya da büyük değişiklikte writeFile ile TAM içeriği ver ("..." yok); birden çok küçük dosya oluştururken createFiles kullan; küçük değişiklikte patchFile veya patchFiles kullan.\n3) Gerçekten gerekli ve tahmin edilemeyen bir bilgi varsa askUser ile TEK kısa soru sor (en çok 2 kez).\n4) Değişiklik yaptıktan sonra runChecks (söz dizimi + Arduino + pin + önizleme) veya getErrors' + (arduino ? '/lintArduino/compileArduino' : '') + ' ile doğrula; sorun varsa düzelt. Plan varsa updatePlan ile adımları done işaretle.\n5) İş bitince showDiff gerekirse bak, ardından action="finish" ve args.summary ile 1-3 cümle net özet ver. Sistem finish sırasında otomatik doğrulama kapısını çalıştırır.\n6) Web projelerinde uygunsa görevi doğrulayan 1-3 küçük test yaz ve runTests / runPartTests ile geçir.\n7) Aynı araç çağrısını tekrar tekrar deneme; hata alırsan nedenini okuyup yaklaşımını değiştir.' + (this.recalled && this.recalled.length ? '\n\nGEÇMİŞ DERSLER (daha önce yaptığın hatalardan öğrendiklerin; uygula, tekrar etme):\n' + this.recalled.map(l => '- ' + l.text).join('\n') : '');
            }
            // Akıllı bağlam sıkıştırma: eski gözlemleri ve yinelenen readFile çıktılarını daraltır
            compress(turns, maxChars) {
                const lim = maxChars || 42000;
                const seenReads = new Set();
                const out = new Array(turns.length);
                // Sondan başa: en güncel okumaları koru, aynı dosyanın eski okumalarını kısalt
                for (let i = turns.length - 1; i >= 0; i--) {
                    const t = turns[i];
                    if (t.role === 'user' && i < turns.length - 4 && /^GÖZLEM/.test(t.text)) {
                        const rm = /^GÖZLEM \(readFile\):\n--- ([^\s(]+)/.exec(t.text);
                        if (rm) {
                            if (seenReads.has(rm[1])) {
                                out[i] = { role: 'user', text: 'GÖZLEM (readFile): ' + rm[1] + ' (daha güncel okuma aşağıda; token tasarrufu için kısaltıldı)' };
                                continue;
                            }
                            seenReads.add(rm[1]);
                        }
                        if (t.text.length > 1600) {
                            out[i] = { role: 'user', text: t.text.slice(0, 800) + '\n…(eski gözlem kısaltıldı)' };
                            continue;
                        }
                    }
                    out[i] = t;
                }
                // Toplam karakter bütçesini aşarsa en eski gözlemleri biraz daha daralt
                let total = out.reduce((acc, x) => acc + String(x.text || '').length, 0);
                for (let i = 1; i < out.length - 4 && total > lim; i++) {
                    if (out[i].role === 'user' && /^GÖZLEM/.test(out[i].text) && out[i].text.length > 400) {
                        const shortened = out[i].text.slice(0, 320) + '\n…(bütçe nedeniyle kısaltıldı)';
                        total -= (out[i].text.length - shortened.length);
                        out[i] = { role: 'user', text: shortened };
                    }
                }
                return out;
            }
            altModel(cur) { try { const bad = aiBadGet(aiProv); return aiOrder(aiProv, aiModelsCache[aiProv] || []).find(m => m !== cur && !bad[m]) || ''; } catch (e) { return ''; } }
            async verify() {
                return this.verifier.run();
            }
            // Çoklu eylem doğrulayıcısı: toplu yürütme yalnız salt-okunur araçlara izin verir
            _canBatch(list) {
                return list.length > 1 && list.every(s => CSTools.READ_ONLY.has(s.action));
            }
            async runAuto(goal, opt) {
                opt = opt || {};
                const r1 = await this.run(goal, opt);
                if (r1.skipped || r1.ok || r1.stopped || opt.noRetry || !autopilotOn() || !aiHasKeyNow()) return r1;
                const alt = this.altModel(r1.model);
                this.ws.add('info', '🔁 Otopilot: ilk deneme başarısız (' + r1.reason + '). Farklı yaklaşım' + (alt ? ' ve model (' + alt + ')' : '') + ' ile yeniden deneniyor');
                const g2 = goal + '\n\nÖNCEKİ DENEME BAŞARISIZ OLDU. Neden: ' + r1.reason + '\nSon adımlar: ' + r1.log.slice(-3).join(' | ') + '\nAynı hatayı tekrarlama; farklı bir yaklaşım dene, küçük adımlarla ilerle, her değişiklikten sonra runChecks ile doğrula.';
                const r2 = await this.run(g2, Object.assign({}, opt, { model: alt || undefined, keepCkpt: r1.ckpt, retry: true, max: Math.max(opt.max || agentMax(), 6) }));
                if (r2.ok || r2.stopped) return r2;
                if (r1.ckpt) { this.ws.add('info', '↩ İki deneme de başarısız: otopilot ajan öncesine geri döndü'); this.cp.rollback(r1.ckpt); }
                this.mem.add('"' + goal.slice(0, 60).replace(/\s+/g, ' ') + '" iki denemede de başarısız oldu (' + r2.reason + '): görevi daha küçük parçalara böl ya da kullanıcıdan netlik iste.', CSMemory.tok(goal), 'strategy', 'auto');
                return r2;
            }
            async run(goal, opt) {
                opt = opt || {};
                if (agent.running || aiBusy) return { ok: false, skipped: true };
                const tStart = Date.now();
                let MAX = opt.max || agentMax(); const AMODEL = opt.model !== undefined ? opt.model : agentModel();
                agent.running = true; agent.stop = false; aiBusy = true; this.heal = !!opt.heal; this.ckpt = opt.keepCkpt || null;
                this.baseline = CSCheckpoint.capture();
                this.lastDiff = null;
                this.tools.resetCache();
                this.written = new Set();
                this.recalled = this.mem.recall(goal + ' ' + Object.keys(project.files).join(' ') + ' ' + (errorActive ? lastErrorText : ''), 5);
                if (!opt.heal && !opt.retry) {
                    const sp = agentSplit(goal);
                    aiMsgs.push({ role: 'user', text: goal, shown: '🤖 AJAN (ReAct v3): ' + sp.g });
                    if (sp.note) aiMsgs.push({ role: 'model', text: '🧭 Onayladığın anlayış:\n' + sp.note });
                }
                this.tools.askN = 0; this.tools.criticSeen = null; this.ws.open();
                if (this.ws.setStatus) this.ws.setStatus('run', '● Çalışıyor');
                this.ws.add('info', (opt.retry ? '🔁 Yeniden deneme' : opt.heal ? '🩺 Öz-onarım' : '🎯 Görev') + ': ' + goal.slice(0, 160), goal);
                if (this.recalled.length) this.ws.add('info', '🧬 ' + this.recalled.length + ' geçmiş ders uygulanıyor', this.recalled.map(l => '- ' + l.text).join('\n'));
                const turns = [{ role: 'user', text: 'GÖREV:\n' + goal + '\n\nPROJE DOSYALARI:\n' + axFirstTurn(() => this.tools.listDirectory()) + '\n\nİlk adımını JSON olarak ver.' }];
                let readBonus = 0, step = 0, finished = false, verified = false, summary = '', reason = '', badJson = 0;
                let sameCall = '', sameN = 0, sameNudged = false;
                let gate = 0, extended = 0, vNotes = [], noWriteNudge = 0, mutated = false, toolCallCount = 0;
                const callHistory = []; // salınım (A->B->A->B) tespiti için
                const toolErrs = [], gateFails = [], log = []; let errSeen = '', fixThought = ''; this.lastModel = '';
                let planCancel = false, lastTokens = 0, realTokens = 0;
                try {
                    if (!opt.retry) { this.lastPlan = ''; this.planner.reset(); }
                    if (opt.retry && this.lastPlan) {
                        turns[0].text += '\n\nONAYLANAN PLAN (önceki denemeden):\n' + this.planner.promptBlock();
                        this.ws.renderPlan(this.planner.steps);
                    } else if (!opt.heal && !opt.retry && !opt.noPlan && planOn() && csPlanWanted(goal)) {
                        this.lastPlan = ''; this.planner.reset();
                        agentStatus('🗺 Plan hazırlanıyor…'); this.ws.add('info', '🗺 Plan hazırlanıyor…');
                        try {
                            const pr = await aiComplete({ purpose: 'agent_plan', system: 'Sen bir kod ajanının planlayıcısısın. Kullanıcı hedefini ve proje dosya listesini alırsın. Kod YAZMA. Türkçe, EN FAZLA 5 madde; her madde tek satır: "1. ne yapılacak (dosya adı)". Tahmin edilemeyecek kritik bir bilgi eksikse son satıra "Soru: ..." yaz.', turns: [{ role: 'user', text: 'HEDEF:\n' + goal + '\n\nPROJE DOSYALARI:\n' + this.tools.listDirectory().slice(0, 1500) }], temperature: 0.2, model: AMODEL || undefined });
                            const plan = String(pr.text || '').replace(/```[a-z]*\n?|```/g, '').trim().slice(0, 900);
                            if (agent.stop) { reason = 'sen durdurdun'; planCancel = true; }
                            else if (plan.length > 10) {
                                this.ws.add('info', '🗺 Plan:\n' + plan, plan);
                                let note = '';
                                if (!autopilotOn()) {
                                    const r = await modal({ title: '🗺 Ajanın planı', msg: plan, buttons: [{ label: 'Vazgeç' }, { label: 'Not ekle' }, { label: 'Onayla', primary: true }] });
                                    if (r.index === 1) { const r2 = await modal({ title: 'Plana not', msg: 'Ajana ek talimatın:', input: true, def: '', buttons: [{ label: 'Vazgeç' }, { label: 'Tamam', primary: true }] }); if (r2.index === 1) note = String(r2.value || '').trim().slice(0, 300); else planCancel = true; }
                                    else if (r.index !== 2) planCancel = true;
                                    if (planCancel) { reason = 'sen durdurdun (plan onaylanmadı)'; this.ws.add('info', '✋ Plan onaylanmadı, ajan başlamadı'); }
                                }
                                if (!planCancel) {
                                    this.planner.load(plan, note);
                                    this.lastPlan = this.planner.promptBlock();
                                    this.ws.renderPlan(this.planner.steps);
                                    turns[0].text += '\n\nONAYLANAN PLAN (buna uy; "Soru:" varsa önce askUser ile sor; adımları bitirince updatePlan çağır):\n' + this.lastPlan;
                                }
                            }
                        } catch (e) { this.ws.add('info', '🗺 Plan alınamadı, plansız devam: ' + String(e.message || e).slice(0, 100)); }
                    }
                    for (step = 1; step <= MAX && !planCancel; step++) {
                        if (agent.stop) { reason = 'sen durdurdun'; break; }
                        const sysText = this.system();
                        const compTurns = this.compress(turns);
                        lastTokens = CSAgent.estimateTokens(compTurns, sysText);
                        const pc = this.planner.counts();
                        this.ws.setMeta({ step, max: MAX, elapsedMs: Date.now() - tStart, estTokens: lastTokens, realTokens, cacheHits: this.tools.cacheHits, planDone: pc.done, planTotal: pc.total, model: this.lastModel });
                        agentStatus('🧠 ReAct adım ' + step + '/' + MAX + ': AI düşünüyor…'); aiThink = ''; aiRenderChat(true);
                        const stepCtl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
                        this.activeCtl = stepCtl;
                        let r;
                        try {
                            r = await aiComplete({ purpose: 'agent', system: sysText, turns: compTurns, temperature: 0.2, model: AMODEL || undefined, signal: stepCtl ? stepCtl.signal : undefined, onTry: (m, prev) => { aiThink = prev + ' → ' + m; aiRenderChat(true); } });
                        } catch (ae) {
                            if (agent.stop || (ae && ae.name === 'AbortError')) { reason = 'sen durdurdun'; break; }
                            throw ae;
                        } finally {
                            this.activeCtl = null;
                        }
                        this.lastModel = r.model;
                        if (r.usage && r.usage.total > 0) realTokens += r.usage.total;
                        if (agent.stop) { reason = 'sen durdurdun'; break; }
                        turns.push({ role: 'model', text: r.text });

                        if (r.truncated) {
                            this.ws.add('err', '⚠ Model yanıtı token sınırında yarıda kesildi', r.text.slice(-400));
                            turns.push({ role: 'user', text: 'GÖZLEM (KESİLEN YANIT): Önceki cevabın token sınırında yarıda kesildi. Büyük dosyayı tek seferde writeFile ile yazma; patchFile / patchFiles ile küçük parça değiştir ya da daha kısa JSON ver.' });
                            continue;
                        }

                        const parsedSteps = CSParse.steps(r.text);
                        if (!parsedSteps) {
                            badJson++; toolErrs.push('geçerli JSON gelmedi');
                            this.ws.add('err', 'Adım ' + step + ': geçerli JSON gelmedi', r.text.slice(0, 600));
                            if (badJson >= 3) { reason = 'AI üç kez geçerli JSON vermedi'; break; }
                            turns.push({ role: 'user', text: 'GÖZLEM: Cevabın geçerli JSON değildi. SADECE {"thought":"...","action":"...","args":{...}} ver (kod çiti ya da açıklama yazma).' });
                            continue;
                        }
                        badJson = 0;

                        // Çoklu salt-okunur eylem mi? Yoksa tekli eylem mi?
                        const batchMode = this._canBatch(parsedSteps);
                        const execList = batchMode ? parsedSteps : [parsedSteps[0]];
                        if (!batchMode && parsedSteps.length > 1) {
                            this.ws.add('info', 'ℹ Güvenlik için yazma/bitirme içeren çoklu yanıttan yalnız ilk adım çalıştırıldı: ' + execList[0].action);
                        }

                        const st = execList[0];
                        this.ws.add('think', 'Adım ' + step + ' · 💭 ' + (st.thought || '(düşünce yok)'));

                        // finish kontrolü (tekli çalışır)
                        if (st.action === 'finish') {
                            const argsTxt = JSON.stringify(st.args).slice(0, 160);
                            this.ws.add('act', 'Adım ' + step + ' · 🔧 finish ' + argsTxt);
                            log.push('adım ' + step + ': finish — ' + (st.thought || '').slice(0, 80));
                            const curDiff = this.baseline ? CSDiff.project(this.baseline, CSCheckpoint.capture()) : { changedCount: 0 };
                            if (!this.written.size && !mutated && !curDiff.changedCount && noWriteNudge < 1) {
                                noWriteNudge++;
                                this.ws.add('err', '⚠ "finish" reddedildi: hiç dosya yazılmadı ya da değiştirilmedi');
                                if (step >= MAX) { MAX = step + 1; this.ws.add('info', '➕ Dosya yazılmadığı için adım sınırı +1'); }
                                turns.push({ role: 'user', text: 'GÖZLEM (finish REDDEDİLDİ): Bu çalışmada hiçbir dosya yazmadın ya da değiştirmedin. Hedef bir değişiklik gerektiriyorsa önce writeFile / patchFile / patchFiles ile yap, sonra finish ver. Gerçekten değişiklik gerekmiyorsa (yalnızca soru ya da inceleme) summary alanında nedenini açıkça yaz ve tekrar finish ver.' });
                                continue;
                            }
                            summary = String(st.args.summary || st.thought || '').slice(0, 600);
                            agentStatus('🧪 Otomatik doğrulama çalışıyor…');
                            const vr = await this.verify();
                            if (agent.stop) { reason = 'sen durdurdun'; break; }
                            if (vr.problems.length) {
                                gate++; gateFails.push(vr.problems[0]); if (!errSeen) errSeen = vr.problems[0];
                                this.ws.add('err', '🧪 Doğrulama başarısız (' + gate + '/3): ' + vr.problems[0].slice(0, 120), vr.problems.join('\n'));
                                if (gate >= 3) { reason = 'doğrulama 3 kez başarısız: ' + vr.problems[0].slice(0, 100); break; }
                                if (step >= MAX && extended < 2) { MAX = step + 2; extended++; this.ws.add('info', '➕ Doğrulama düzeltmesi için adım sınırı +2'); }
                                turns.push({ role: 'user', text: 'GÖZLEM (OTOMATİK DOĞRULAMA BAŞARISIZ — görev henüz bitmedi):\n' + vr.problems.join('\n') + '\n\nSorunu düzelt, yazdıktan sonra tekrar finish ver; sistem yine doğrulayacak.' });
                                continue;
                            }
                            finished = true; verified = vr.ran.length > 0; vNotes = vr.notes;
                            this.ws.add('obs', '✓ Doğrulandı' + (vr.notes.length ? ' (' + vr.notes.join(', ') + ')' : '') + ' · Bitti: ' + summary);
                            break;
                        }

                        // Döngü ve salınım algılama
                        const sig = execList.map(x => x.action + JSON.stringify(x.args).slice(0, 160)).join('||');
                        if (sig === sameCall) {
                            sameN++;
                            if (sameN === 1 && !sameNudged) {
                                sameNudged = true;
                                this.ws.add('info', '⚠ Tekrarlı çağrı algılandı; strateji değiştirme uyarısı gönderiliyor');
                                turns.push({ role: 'user', text: 'GÖZLEM (UYARI): Az önceki çağrıyı aynen tekrarladın. Aynı çağrıyı yineleme; farklı bir araç kullan (örn. readOutline, findReferences, searchProject) ya da eksik bilgiyi varsayıp ilerle.' });
                                continue;
                            }
                            if (sameN >= 2) { reason = 'aynı aracı tekrar tekrar çağırıyor'; break; }
                        } else {
                            sameCall = sig; sameN = 0; sameNudged = false;
                        }
                        callHistory.push(sig);
                        if (callHistory.length >= 4) {
                            const n = callHistory.length;
                            if (callHistory[n - 1] === callHistory[n - 3] && callHistory[n - 2] === callHistory[n - 4] && callHistory[n - 1] !== callHistory[n - 2]) {
                                reason = 'iki araç arasında salınım (döngü) tespit edildi';
                                this.ws.add('err', '↻ A→B→A→B salınım tespit edildi, döngü kırılıyor');
                                break;
                            }
                        }

                        // Eylemleri çalıştır (batch salt-okunur ise hepsini birleştir)
                        const obsParts = [];
                        let stepHadReadOnly = true;
                        for (let ei = 0; ei < execList.length; ei++) {
                            const act = execList[ei];
                            if (!CSTools.READ_ONLY.has(act.action)) stepHadReadOnly = false;
                            const argsTxt = act.action === 'writeFile'
                                ? (act.args.path + ' (' + String(act.args.content || '').length + ' karakter)')
                                : JSON.stringify(act.args).slice(0, 160);
                            this.ws.add('act', 'Adım ' + step + (execList.length > 1 ? '.' + (ei + 1) : '') + ' · 🔧 ' + act.action + ' ' + argsTxt);
                            log.push('adım ' + step + ': ' + act.action + (act.args.path ? ' ' + act.args.path : '') + ' — ' + (act.thought || '').slice(0, 80));
                            toolCallCount++;
                            let obs;
                            try {
                                agentStatus('🧠 ReAct adım ' + step + '/' + MAX + ': ' + act.action + '…');
                                obs = String(await this.tools.call(act.action, act.args));
                                this.ws.add('obs', '   👁 Gözlem: ' + obs.split('\n')[0].slice(0, 140), obs);
                            } catch (e) {
                                obs = 'ARAÇ HATASI: ' + (e.message || e);
                                toolErrs.push(obs);
                                this.ws.add('err', '   ✗ ' + obs, obs);
                            }
                            if (!/^ARAÇ HATASI/.test(obs) && CSTools.MUTATING.has(act.action)) mutated = true;
                            if (/^HATA VAR/.test(obs) && !errSeen) errSeen = obs.replace(/^HATA VAR:\s*/, '').replace(/\s+/g, ' ').slice(0, 200);
                            if ((act.action === 'writeFile' || act.action === 'patchFile' || act.action === 'patchFiles') && errSeen && !/^ARAÇ HATASI/.test(obs)) fixThought = act.thought;
                            if (this.heal && !errSeen && step === 1) errSeen = goal.split('\n').find(l => /^Hata:/.test(l)) || '';
                            obsParts.push('GÖZLEM (' + act.action + '):\n' + obs.slice(0, execList.length > 1 ? Math.floor(15000 / execList.length) : 15000));
                        }

                        if (stepHadReadOnly && execList.every(x => /^(readFile|batchRead|readOutline|listDirectory|searchProject|findReferences|relatedFiles|projectMap)$/.test(x.action)) && readBonus < 3) {
                            readBonus++; MAX++; this.ws.add('info', '➕ Okuma adımı sayılmadı (sınır ' + MAX + ')');
                        }
                        turns.push({ role: 'user', text: obsParts.join('\n\n') + (step === MAX - 1 ? '\n\n(Son adımın: bir sonraki cevapta finish ver.)' : '') });
                        if (step === MAX && !extended && (this.written.size || mutated) && autopilotOn()) { MAX += 3; extended = 1; this.ws.add('info', '➕ Otopilot: ilerleme var, adım sınırı +3'); }
                    }
                    if (!finished && !reason) reason = MAX + ' adım sınırına ulaşıldı';
                } catch (e) {
                    reason = 'hata: ' + (e.message || e); this.ws.add('err', '✗ ' + reason);
                    if (this.ckpt) { this.ws.add('info', '↩ Hata nedeniyle checkpoint\'e geri dönülüyor'); this.cp.rollback(this.ckpt); }
                }

                const elapsedMs = Date.now() - tStart;
                const curSnap = CSCheckpoint.capture();
                const finalDiff = this.baseline ? CSDiff.project(this.baseline, curSnap) : { changedCount: 0, summary: '', added: [], modified: [], deleted: [] };
                if (finalDiff.changedCount) {
                    const snippets = [];
                    finalDiff.modified.slice(0, 8).forEach(x => {
                        const sn = CSDiff.snippet(x.path, this.baseline[x.path], curSnap[x.path], 30);
                        if (sn) snippets.push(sn);
                    });
                    finalDiff.added.slice(0, 5).forEach(x => snippets.push('+++ ' + x.path + ' (+' + x.added + ' yeni satır)'));
                    finalDiff.deleted.slice(0, 5).forEach(x => snippets.push('--- ' + x.path + ' (-' + x.removed + ' satır silindi)'));
                    finalDiff.snippets = snippets;
                    this.lastDiff = finalDiff;
                    const dBody = snippets.join('\n\n') || finalDiff.summary;
                    this.ws.add('diff', 'Δ Değişiklik özeti: ' + finalDiff.summary, dBody);
                } else {
                    this.lastDiff = null;
                }
                if (this.ws.setDiff) this.ws.setDiff(this.lastDiff);
                const stoppedNow = /durdurdun/.test(reason);
                if (this.ws.setStatus) {
                    if (finished) this.ws.setStatus('ok', verified ? '✓ Doğrulandı' : '✓ Tamamlandı');
                    else if (stoppedNow) this.ws.setStatus('stop', '■ Durduruldu');
                    else this.ws.setStatus('err', '✗ Başarısız');
                }
                const pcEnd = this.planner.counts();
                this.ws.setMeta({ step: Math.min(step, MAX), max: MAX, elapsedMs, estTokens: lastTokens, realTokens, cacheHits: this.tools.cacheHits, planDone: pcEnd.done, planTotal: pcEnd.total, model: this.lastModel });

                if (!finished && !errSeen && errorActive) errSeen = String(lastErrorText).replace(/\s+/g, ' ').slice(0, 200);
                const wr = Array.from(this.written), stopped = /durdurdun/.test(reason);
                let tail = '';
                if (!finished && errorActive && wr.length) tail = '\n⚠ Önizlemede hata sürüyor; "↩ Geri al" ile ajan öncesine dönebilirsin.';
                const diffNote = finalDiff.changedCount ? '\nDeğişiklik: ' + finalDiff.summary + '.' : '';
                const tokLabel = realTokens > 0 ? realTokens + ' tok' : '~' + lastTokens + ' tok';
                const cacheNote = this.tools.cacheHits > 0 ? ', ' + this.tools.cacheHits + ' önbellek' : '';
                const perfNote = ' (' + Math.round(elapsedMs / 1000) + ' sn, ' + toolCallCount + ' araç çağrısı, ' + tokLabel + cacheNote + ')';
                aiMsgs.push({
                    role: 'model',
                    text: '🧠 Ajan ' + (finished ? 'işi bitirdi' + (verified ? ' ve doğruladı ✅' : '') : 'durdu (' + reason + ')') + ' — ' + Math.min(step, MAX) + ' adım' + perfNote + (wr.length ? ', yazılan: ' + wr.join(', ') : (finished && !mutated && !finalDiff.changedCount ? ', dosya değişmedi' : '')) + '.' + (summary ? '\n' + summary : '') + diffNote + (finished && vNotes.length ? '\nDoğrulama: ' + vNotes.join(', ') + '.' : '') + tail + '\nAjan çalışma alanında adımları görebilir, "↩ Geri al" ile ajan öncesine dönebilirsin.'
                });
                const info = {
                    goal: opt.retry ? goal.split('\n\nÖNCEKİ')[0] : goal,
                    outcome: finished ? 'ok' : 'fail',
                    reason,
                    steps: Math.min(step, MAX),
                    toolCalls: toolCallCount,
                    elapsedMs,
                    estTokens: lastTokens,
                    realTokens,
                    cacheHits: this.tools.cacheHits,
                    model: this.lastModel,
                    errSeen,
                    fixThought,
                    toolErrs,
                    gateFails,
                    recalled: this.recalled.map(l => l.id),
                    heal: this.heal,
                    verified,
                    diff: finalDiff.changedCount ? finalDiff.summary : ''
                };
                agent.running = false; aiBusy = false; aiThink = ''; agentStatus('');
                info.at = Date.now(); this.lastRun = info;
                try {
                    const rc = /doğrulama/.test(reason) ? 'dogrulama' : /sınır/.test(reason) ? 'adim_siniri' : /JSON/.test(reason) ? 'json' : /aynı aracı|salınım/.test(reason) ? 'dongu' : /^hata/.test(reason) ? 'istisna' : stopped ? 'durduruldu' : 'diger';
                    if (!stopped) CST.event('agent', { ok: finished, steps: info.steps, reason: finished ? '' : rc, model: info.model || '', verified: verified, heal: !!this.heal });
                } catch (e) {}
                if (!stopped) {
                    this.mem.afterRun(info);
                    this.mem.reflect(info).then(n => { if (n) this.ws.add('info', '🧬 ' + n + ' yeni ders öğrenildi (AI analizi)'); return this.mem.consolidate(false); }).then(n => { if (n) this.ws.add('info', '🧬 Ders defteri birleştirildi (' + n + ' kural)'); }).catch(() => {});
                }
                aiSaveChat(); aiRefreshUi(); aiRenderChat(); this.cp.ui();
                toast(finished ? '🧠 Ajan bitirdi' + (verified ? ' ve doğruladı ✅' : '') : '🧠 Ajan durdu: ' + reason);
                return { ok: finished, reason, stopped, ckpt: this.ckpt, model: this.lastModel, log, wrote: wr.length, elapsedMs, estTokens: lastTokens, diff: finalDiff };
            }
        }
