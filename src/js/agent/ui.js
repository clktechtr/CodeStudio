        const CSA = new CSAgent(); CSA.selfHeal = new CSSelfHeal(CSA); CSA.circuit = new CSCircuitSync(CSA); CSA.onTestResults = (r, d) => { if (CSA.tools.testWait) CSA.tools.testWait(r, d); };
        function csaRollback() {
            if (agent.running) return toast('Ajan çalışırken geri alınamaz; önce Durdur');
            if (CSA.cp.rollback() && CSA.lastRun && Date.now() - CSA.lastRun.at < 20 * 60000 && !CSA.lastRun.rated) { CSA.lastRun.rated = true; CSA.mem.feedback(CSA.lastRun.recalled, false); CSA.ws.add('info', '🧬 Geri aldığın için kullanılan dersler olumsuz işaretlendi'); }
        }
        async function csaThumb(good) {
            const r = CSA.lastRun; if (!r) return toast('Değerlendirilecek ajan çalışması yok');
            if (!r.rated) { r.rated = true; CSA.mem.feedback(r.recalled, good); }
            if (good) return toast('👍 Teşekkürler; kullanılan dersler güçlendirildi');
            const t = await askText('Ne yanlıştı?', '', 'Kısaca yaz; ajan bunu ders olarak ezberler (boş bırakırsan yalnız işaretlenir).');
            if (t && t.trim().length >= 8) { CSA.mem.add(t.trim(), CSMemory.tok(r.goal), 'strategy', 'user', true); toast('📌 Ders eklendi ve sabitlendi'); } else toast('👎 İşaretlendi');
        }
        function csaMemAct(a) {
            if (a === 'clear') return askConfirm('Ders defterini sil', 'Tüm öğrenilenler silinsin mi?', 'Sil').then(ok => { if (ok) { CSA.mem.L = []; CSA.mem.save(); } });
            if (a === 'merge') { toast('Birleştiriliyor…'); return CSA.mem.consolidate(true).then(n => toast(n ? n + ' kural çıkarıldı (eski liste yedeklendi)' : 'Birleştirilemedi (anahtar bağlı mı / yeterli ders var mı?)')); }
            if (a === 'export') return copyText(JSON.stringify(CSA.mem.L)).then(ok => toast(ok ? 'Dersler panoya kopyalandı' : 'Kopyalanamadı'));
            if (a === 'import') return askText('Dersleri içe aktar', '', 'Dışa aktarılan JSON\'u yapıştır').then(v => { if (v === null) return; try { const arr = JSON.parse(v); let n = 0; (Array.isArray(arr) ? arr : []).forEach(l => { if (l && typeof l.text === 'string' && CSA.mem.add(l.text, l.tags, l.kind, 'user', !!l.pin)) n++; }); toast(n + ' ders eklendi'); } catch (e) { toast('Geçersiz JSON'); } });
        }
        function csaLearnChanged() { try { localStorage.setItem('codestudio_learn', document.getElementById('aiLearn').checked ? '1' : '0'); localStorage.setItem('codestudio_autopilot', document.getElementById('aiAutopilot').checked ? '1' : '0'); } catch (e) {} }
        function csaClear() { CSA.ws.clear(); }
        function csaShowDiff() {
            const d = CSA.lastDiff || CSA.cp.diffSummary();
            if (!d || !d.changedCount) return toast('Gösterilecek değişiklik yok');
            const body = (d.snippets && d.snippets.length)
                ? d.snippets.join('\n\n')
                : []
                    .concat((d.added || []).map(x => '+ ' + x.path + ' (+' + x.added + ' yeni)'))
                    .concat((d.modified || []).map(x => '~ ' + x.path + ' (+' + x.added + '/-' + x.removed + ')'))
                    .concat((d.deleted || []).map(x => '- ' + x.path + ' (-' + x.removed + ' silindi)'))
                    .join('\n');
            return modal({ title: 'Δ Değişiklikler · ' + d.summary, msg: body.slice(0, 6000), buttons: [{ label: 'Kapat', primary: true }] });
        }
        function csaExportLog() {
            const box = CSA.ws.box;
            if (!box || !box.children || !box.children.length) return toast('Kopyalanacak ajan günlüğü yok');
            const lines = [];
            Array.from(box.children).forEach(el => {
                const sum = el.querySelector && el.querySelector('summary');
                const pre = el.querySelector && el.querySelector('pre');
                if (sum) lines.push(sum.textContent.trim());
                if (pre && pre.textContent.trim()) lines.push(pre.textContent.trim());
            });
            const meta = document.getElementById('csaMeta');
            const header = '=== CodeStudio Ajan Günlüğü ===' + (meta && meta.textContent ? '\n' + meta.textContent : '');
            return copyText(header + '\n\n' + lines.join('\n')).then(ok => toast(ok ? '📋 Ajan günlüğü panoya kopyalandı' : 'Kopyalanamadı'));
        }
        function csaModeOn() { const e = document.getElementById('aiAgentMode'); return !e || e.value !== 'fast'; }
        function csaMode() { try { localStorage.setItem('codestudio_agentmode', document.getElementById('aiAgentMode').value); localStorage.setItem('codestudio_selfheal', document.getElementById('aiSelfHeal').checked ? '1' : '0'); } catch (e) {} }
        function csaFixLibs() {
            const f = arduinoFiles(); if (!f.length) return toast('Projede Arduino dosyası yok');
            let n = 0; const libs = [];
            f.forEach(x => { const lg = CSLibGuard.complete(fileText(x)); if (lg.added.length) { aiApplyFiles([{ path: x, v: lg.code.replace(/\n$/, '') }]); n += lg.added.length; lg.libs.forEach(l => libs.push(l)); } });
            toast(n ? '📚 ' + n + ' eksik include eklendi. Kurulacak: ' + Array.from(new Set(libs)).join(', ') : 'Eksik kütüphane bildirimi yok');
        }
        try { if (localStorage.getItem('codestudio_learn') === '0') document.getElementById('aiLearn').checked = false; if (localStorage.getItem('codestudio_autopilot') === '0') document.getElementById('aiAutopilot').checked = false; CSA.mem.ui(); } catch (e) {}
        try { const m = localStorage.getItem('codestudio_agentmode'), e = document.getElementById('aiAgentMode'); if (e && m) e.value = m; const h = document.getElementById('aiSelfHeal'); if (h && localStorage.getItem('codestudio_selfheal') === '1') h.checked = true; CSA.cp.ui(); } catch (e) {}