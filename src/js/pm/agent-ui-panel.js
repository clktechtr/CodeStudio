        /* ---------------- SOHBET / AJAN TEK ANAHTAR (v48) ---------------- */
        function aiSetAgent(on) {
            const c = document.getElementById('aiAgent'); if (!c) return;
            c.checked = !!on; agentChanged();
        }
        function aiModeSync() {
            const on = agentOn();
            [['aiModeChat', !on], ['aiModeAgent', on]].forEach(([id, v]) => { const b = document.getElementById(id); if (!b) return; b.setAttribute('aria-pressed', String(v)); b.className = 'flex-1 px-3 py-1.5 rounded-md font-semibold ' + (v ? (id === 'aiModeAgent' ? 'bg-pink-600 text-white' : 'bg-sky-700 text-white') : 'text-gray-300 hover:text-white'); });
        }
        function aiModeBuild() {
            const q = id => document.getElementById(id);
            if (q('aiModeBar') || !q('aiAgent') || !q('aiInput')) return;
            const lab = q('aiAgent').closest('label'); if (lab) lab.classList.add('hidden');   // eski onay kutusu gizli kalır; durum aynı yerde tutulur
            const bar = document.createElement('div'); bar.id = 'aiModeBar'; bar.className = 'flex gap-1 p-0.5 rounded-lg bg-vscode-bg border border-vscode-border'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Çalışma modu');
            bar.innerHTML = '<button type="button" id="aiModeChat" onclick="aiSetAgent(false)" title="Sorunu yaz, AI cevaplasın; sen Uygula dersin">💬 Sohbet</button><button type="button" id="aiModeAgent" onclick="aiSetAgent(true)" title="Hedefi yaz; AI kendi başına adım adım yapsın">🤖 Ajan</button>';
            const inRow = q('aiInput').parentNode;
            inRow.parentNode.insertBefore(bar, inRow.previousElementSibling && inRow.previousElementSibling.id === 'aiPickChip' ? inRow.previousElementSibling : inRow);
            const cfg = q('agentCfg'); if (cfg) bar.parentNode.insertBefore(cfg, bar.nextSibling);
            // adım listesi (ajan çalışırken ve bitince)
            const tl = document.createElement('details'); tl.id = 'agentTL'; tl.className = 'hidden rounded border border-pink-500/30 bg-pink-900/10 text-[11px]'; tl.open = true;
            tl.innerHTML = '<summary class="cursor-pointer px-2 py-1.5 text-pink-100 font-medium" id="agentTLSum">🧭 Ajan adımları</summary><ol id="agentTLList" class="px-2 pb-2 space-y-1"></ol>';
            const ab = q('agentBar'); if (ab) ab.parentNode.insertBefore(tl, ab.nextSibling);
            aiModeSync();
        }
        /* ---------------- AJAN ADIM LİSTESİ (v48): araç çağrılarını insan diliyle gösterir ---------------- */
        const AG_TL = { items: [], cur: null, thought: '' };
        function agTlText(it) {
            const a = it.arg || '', g = re => { const m = re.exec(a); return m ? m[1] : ''; };
            const path = g(/"path":"([^"]+)"/) || (/^[\w./@-]+\.\w+/.exec(a) || [''])[0];
            return ({ listDirectory: 'Proje dosyalarına bakıyor', readFile: 'Okuyor: ' + path, batchRead: 'Birden çok dosya okuyor', readOutline: 'İskeleti çıkarıyor: ' + path, writeFile: 'Yazıyor: ' + path, createFiles: 'Birden çok dosya yazıyor', patchFile: 'Küçük düzeltme: ' + path, patchFiles: 'Çoklu yama: ' + path, searchProject: 'Arıyor: ' + g(/"query":"([^"]+)"/), findReferences: 'Referansları arıyor: ' + g(/"symbol":"([^"]+)"/), relatedFiles: 'Bağlı dosyaları inceliyor: ' + path, projectMap: 'Proje haritasına bakıyor', showDiff: 'Değişiklik farkını kontrol ediyor', updatePlan: 'Plan adımını güncelliyor', runChecks: 'Tüm kontrolleri çalıştırıyor', runPartTests: 'İlgili parça testlerini çalıştırıyor',
                runTests: 'Testleri çalıştırıyor', getErrors: 'Hata var mı diye bakıyor', lintArduino: 'Arduino kodunu denetliyor', lintProject: 'Söz dizimini denetliyor', formatFile: 'Biçimlendiriyor: ' + path, fixLibraries: 'Eksik kütüphaneleri ekliyor', checkPins: 'Pinleri denetliyor',
                compileArduino: 'Arduino kodunu derliyor (bulut)', libDocs: 'Kütüphane belgesini okuyor: ' + (g(/"name":"([^"]+)"/) || g(/"repo":"([^"]+)"/)), deleteFile: 'Siliyor: ' + path, renameFile: 'Yeniden adlandırıyor: ' + path, readConsole: 'Konsola bakıyor', askUser: 'Sana soruyor', finish: 'Bitiriyor ve otomatik doğruluyor' })[it.tool] || it.tool;
        }
        function agTlHook(kind, title) {
            const T = AG_TL; title = String(title || '');
            if (kind === 'info' && /^(🎯|🔁 Yeniden|🩺)/.test(title)) { T.items = []; T.cur = null; T.thought = ''; }
            else if (kind === 'think') T.thought = title.replace(/^Adım \d+ · 💭 /, '').slice(0, 140);
            else if (kind === 'act') { const m = /^Adım (\d+) · 🔧 (\w+) ?([\s\S]*)$/.exec(title); if (m) { T.cur = { step: +m[1], tool: m[2], arg: m[3], thought: T.thought, st: 'run', res: '' }; T.items.push(T.cur); } }
            else if (kind === 'obs') { if (T.cur && T.cur.st === 'run') { T.cur.st = 'ok'; T.cur.res = title.replace(/^\s*👁 Gözlem:\s*/, '').replace(/^✓ /, '').slice(0, 120); } }
            else if (kind === 'err') { if (T.cur && T.cur.st === 'run') { T.cur.st = 'err'; T.cur.res = title.replace(/^\s*✗ /, '').slice(0, 140); } else if (/^✗|hata/i.test(title)) T.items.push({ step: 0, tool: 'note', st: 'err', arg: '', res: title.slice(0, 140), thought: '' }); }
            else return;
            agTlRender();
        }
        function agTlRender() {
            const box = document.getElementById('agentTL'), ol = document.getElementById('agentTLList'); if (!box || !ol) return;
            const T = AG_TL; box.classList.toggle('hidden', !T.items.length); ol.textContent = '';
            const done = T.items.filter(i => i.st === 'ok').length, bad = T.items.filter(i => i.st === 'err').length;
            document.getElementById('agentTLSum').textContent = '🧭 Ajan adımları · ' + T.items.length + (done ? ' · ✓ ' + done : '') + (bad ? ' · ✗ ' + bad : '') + (agent.running || (typeof CSA !== 'undefined' && CSA.running) ? ' · çalışıyor' : '');
            T.items.slice(-14).forEach(it => {
                const li = document.createElement('li'); li.className = 'flex gap-1.5 items-start ' + (it.st === 'run' ? 'text-pink-100' : it.st === 'err' ? 'text-red-300' : 'text-gray-300');
                const ic = document.createElement('span'); ic.className = 'shrink-0 w-4 text-center' + (it.st === 'run' ? ' animate-pulse' : ''); ic.textContent = it.st === 'run' ? '⏳' : it.st === 'ok' ? '✓' : '✗'; ic.setAttribute('aria-hidden', 'true'); li.appendChild(ic);
                const tx = document.createElement('span'); tx.className = 'min-w-0 break-words';
                const t = document.createElement('span'); t.className = 'font-medium'; t.textContent = (it.step ? it.step + '. ' : '') + (it.tool === 'note' ? 'Sorun' : agTlText(it)); tx.appendChild(t);
                const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = it.st === 'run' ? ' (sürüyor)' : it.st === 'ok' ? ' (tamam)' : ' (başarısız)'; tx.appendChild(sr);
                const sub = it.st === 'run' ? it.thought : it.res; if (sub) { const d = document.createElement('span'); d.className = 'block text-[10px] text-gray-400'; d.textContent = sub; tx.appendChild(d); }
                li.appendChild(tx); ol.appendChild(li);
            });
            ol.scrollTop = ol.scrollHeight;
        }

        /* ---------------- TELEFONDA SADE AI EKRANI (v42): sohbet önde, ayarlar katlı ---------------- */
        function aiAdvSummary() {
            const sm = document.getElementById('aiAdvSum'); if (!sm) return;
            const c = document.getElementById('aiCtxFiles');
            const n = Object.keys(project.files).length;
            const ap = document.getElementById('aiAutopilot');
            sm.textContent = '⚙ Gelişmiş · AI\'ya giden: ' + (c && c.checked ? n + ' proje dosyası' : 'dosya gönderilmiyor') + (ap && ap.checked ? ' · otopilot açık' : '');
        }
        function aiAdvBuild() {
            if (document.getElementById('aiAdv')) return;
            const q = id => document.getElementById(id);
            const ctxRow = q('aiCtxFiles') && q('aiCtxFiles').closest('.space-y-1\\.5');
            if (!ctxRow) return;
            aiModeBuild();
            const adv = document.createElement('details'); adv.id = 'aiAdv'; adv.className = 'rounded border border-vscode-border bg-vscode-bg/50 text-[11px]';
            const sm = document.createElement('summary'); sm.id = 'aiAdvSum'; sm.className = 'px-2 py-1.5 cursor-pointer text-gray-300'; adv.appendChild(sm);
            const body = document.createElement('div'); body.id = 'aiAdvBody'; body.className = 'p-2 space-y-2'; adv.appendChild(body);
            ctxRow.parentNode.insertBefore(adv, ctxRow);
            [ctxRow, q('aiAgentLogs') || q('csaWs'), q('aiAgentLogs') ? null : q('csaMem')].forEach(e => { if (e) body.appendChild(e); });
            const c = q('aiCtxFiles'); if (c) c.addEventListener('change', aiAdvSummary);
            ['aiAutopilot', 'aiSelfHeal', 'aiCritic', 'aiPlan', 'aiAutoBuild'].forEach(i => { const e = q(i); if (e) e.addEventListener('change', aiAdvSummary); });
            // "Tek cümleyle uygulama" kutusu: telefonda katlı
            const wiz = q('wizIdea') && q('wizIdea').closest('div.rounded-xl');
            if (wiz && !q('aiWizBox')) {
                const d = document.createElement('details'); d.id = 'aiWizBox'; d.className = 'rounded-xl border border-pink-500/40'; d.open = false;
                const s2 = document.createElement('summary'); s2.className = 'px-3 py-2 cursor-pointer text-pink-200 font-semibold'; s2.textContent = '⚡ Hızlı mod: tek cümleyle uygulama yap (önce planlamak istersen yukarıdaki 🧭 düğmesi)'; d.appendChild(s2);
                wiz.parentNode.insertBefore(d, wiz); d.appendChild(wiz);
            }
            aiAdvSummary();
            
        }
        window.addEventListener('DOMContentLoaded', () => { try { aiLayoutBuild(); } catch (e) { console.warn('aiLayout', e); } try { aiAdvBuild(); } catch (e) {} });

