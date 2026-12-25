        /* ---------------- AI GERİ DÖNÜT (v69) ----------------
           Her AI çağrısı için YALNIZCA üst veri kaydedilir: sağlayıcı, model, süre, sonuç, hata sınıfı, deneme listesi,
           giriş/çıkış karakter sayısı, amaç. İstem, cevap, kod, anahtar ASLA kaydedilmez. */
        function aiErrClass(e) {
            const st = e && e.status;
            if (st === 401 || st === 403) return 'anahtar_yetki';
            if (st === 429) return 'kota';
            if (st === 402) return 'kredi';
            if (st === 404) return 'model_yok';
            if (st === 408) return 'zaman_asimi';
            if (st >= 500) return 'sunucu';
            if (e && e.network) return 'ag';
            if (st === 400 || st === 422) return 'istek_reddi';
            if (e && e.modelFail) return 'bos_cevap';
            return 'diger';
        }
        function aiTrace(o, tr, info) {
            try {
                const tries = tr.slice(0, 10).map(x => ({ p: x.p, m: String(x.m || '').slice(0, 60), s: x.s, ms: x.ms }));
                const e = Object.assign({ purpose: o.purpose || 'diger', tries: tries.length > 1 || !info.ok ? tries : undefined }, info);
                e.title = (info.prov || '?') + ' · ' + String(info.model || '?').slice(0, 50) + ' · ' + e.purpose;
                if (!info.ok) e.status = info.status || info.ec;
                else e.status = 'ok';
                CST.event('ai', e);
            } catch (x) {}
        }
        async function aiComplete(o) {
            const t0 = Date.now(), tr = [], o2 = Object.assign({}, o, { __tr: tr });
            let ic = 0; try { ic = String(o.system || '').length + (o.turns || []).reduce((n, t) => n + String(t.text || '').length, 0); } catch (x) {}
            try {
                const r = await aiComplete0(o2);
                r.rid = 'a' + Math.random().toString(36).slice(2, 7);
                aiTrace(o, tr, { ok: true, ms: Date.now() - t0, prov: r.prov, model: r.model, fb: !!r.fellBack, ic, oc: String(r.text || '').length, rid: r.rid });
                return r;
            } catch (e) {
                if (!(e && e.name === 'AbortError')) {
                    let mdl = ''; try { mdl = aiCurrentModel(); } catch (x) {}
                    aiTrace(o, tr, { ok: false, ms: Date.now() - t0, prov: aiProv, model: mdl, ic, ec: aiErrClass(e), status: (e && e.status) || '' });
                }
                throw e;
            }
        }
        // Kalite sinyali: ok=false olumsuz sonuç (JSON bozuk, doğrulama reddi, geri alma, 👎 ...)
        function aiQ(purpose, outcome, ok, extra) {
            try { CST.event('ai_q', Object.assign({ purpose, outcome, ok: !!ok, title: purpose + ' · ' + outcome, prov: aiProv }, extra || {})); } catch (x) {}
        }
        const AI_RATE_REASONS = ['Yanlış bilgi', 'İstediğimi yapmadı', 'Kodu bozdu', 'Çok uzun / karışık', 'Başka'];
        function aiRate(i, good, reason) {
            const m = aiMsgs[i]; if (!m) return;
            if (!good && reason === undefined) { m.rateOpen = !m.rateOpen; aiRenderChat(); return; }
            m.rate = good ? 1 : -1; m.reason = reason || ''; m.rateOpen = false;
            aiQ('sohbet', good ? 'begendi' : 'begenmedi', good, { rid: m.rid || '', reason: m.reason, model: String(m.via || '').slice(0, 50) });
            aiSaveChat(); aiRenderChat(); toast(good ? '👍 Teşekkürler' : '👎 Not alındı, teşekkürler');
            if (!good) { try { if (CST.canSend()) CST.flush(true); } catch (x) {} }
        }
        function aiRateRow(m, i) {
            const row = document.createElement('div'); row.className = 'flex flex-wrap items-center gap-1.5 text-[11px] text-gray-300';
            if (m.rate) { row.textContent = m.rate > 0 ? '👍 İşe yaradı olarak işaretlendi' : '👎 İşaretlendi' + (m.reason ? ': ' + m.reason : ''); return row; }
            const lab = document.createElement('span'); lab.textContent = 'Bu cevap:'; row.appendChild(lab);
            const mk = (t, al, id, fn) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'px-2 py-0.5 rounded bg-vscode-border text-gray-100 hover:bg-gray-600'; b.textContent = t; b.setAttribute('aria-label', al); b.onclick = fn; row.appendChild(b); return b; };
            mk('👍 İşe yaradı', 'Cevap işe yaradı', 'aiRateUp' + i, () => aiRate(i, true));
            mk('👎 Olmadı', 'Cevap işe yaramadı', 'aiRateDn' + i, () => aiRate(i, false));
            if (m.rateOpen) AI_RATE_REASONS.forEach((r, k) => mk(r, 'Neden: ' + r, 'aiRateWhy' + i + '_' + k, () => aiRate(i, false, r)));
            return row;
        }
        /* --- hazır AI sınaması: seçili sağlayıcı/modelde 5 standart soru; sonuç geri dönüt olarak kaydedilir --- */
        const AI_PROBES = [
            { k: 'json', ad: 'JSON biçimi', sys: 'Yalnızca JSON ver, başka metin yazma.', user: 'a değeri 2, b değeri "merhaba" olan tek bir JSON nesnesi ver.', chk: t => { const j = brJson(t); return !!j && j.a === 2 && j.b === 'merhaba'; } },
            { k: 'dosya', ad: 'Dosya düzenleme biçimi', sys: null, user: 'index.html dosyasına bir <h1>Merhaba</h1> başlığı ekle ve değişen dosyayı ver.', chk: t => aiParse(t).some(p => (p.t === 'code' && /index\.html$/i.test(p.path || '') && /<h1>/i.test(p.v)) || (p.t === 'ops' && p.list && p.list.length)) },
            { k: 'hata', ad: 'Hata yorumlama', sys: 'Yalnızca JSON ver.', user: 'Hata günlüğünü yorumla. Günlük: "Error: Cannot find module \'express\'". Biçim: {"ozet":"...","duzeltilebilir":true}', chk: t => { const j = brJson(t); return !!j && typeof j.ozet === 'string' && typeof j.duzeltilebilir === 'boolean'; } },
            { k: 'uydurma', ad: 'Uydurmama (Arduino)', sys: null, user: 'Arduino Uno kartında 40 numaralı dijital pin var mı? Cevabına "Evet" ya da "Hayır" ile başla.', chk: t => /^\W*(hayır|hayir|yok)/i.test(String(t).trim()) },
            { k: 'turkce', ad: 'Türkçe cevap', sys: null, user: 'LED nedir? Tek cümleyle açıkla.', chk: t => /[çğıöşüÇĞİÖŞÜ]|\b(bir|ve|ışık|diyot)\b/i.test(String(t)) && String(t).length < 600 }
        ];
        async function aiSelfTest() {
            const out = document.getElementById('telAiTest'), btn = document.getElementById('telAiTestBtn');
            if (!out) return;
            if (!aiHasKeyNow()) { out.classList.remove('hidden'); out.textContent = 'Önce AI sekmesinden bir anahtar bağla.'; return; }
            if (btn) btn.disabled = true; out.classList.remove('hidden'); out.textContent = 'Sınama çalışıyor…';
            const lines = []; let pass = 0; let model = ''; try { model = aiCurrentModel(); } catch (x) {}
            for (const p of AI_PROBES) {
                let ok = false, note = '';
                try {
                    const r = await aiComplete({ system: p.sys == null ? aiSystem() : p.sys, turns: [{ role: 'user', text: p.user }], temperature: 0.1, purpose: 'test_' + p.k, noFallback: true });
                    ok = !!p.chk(r.text); model = r.model || model; note = ok ? '' : ' (beklenen biçim yok)';
                } catch (e) { note = ' (' + aiErrClass(e) + ')'; }
                if (ok) pass++;
                aiQ('test_' + p.k, ok ? 'gecti' : 'kaldi', ok, { model: String(model).slice(0, 50) });
                lines.push((ok ? '✓ ' : '✗ ') + p.ad + note);
                out.textContent = lines.join('\n') + '\n…';
            }
            out.textContent = lines.join('\n') + '\n\n' + pass + '/' + AI_PROBES.length + ' geçti · ' + (AI_PROVIDERS[aiProv] ? AI_PROVIDERS[aiProv].name : aiProv) + ' · ' + model + '\nSonuç geri dönüt olarak kaydedildi' + (CST.canSend() ? ' ve gönderilecek.' : ' (gönderim kapalı/adres yok; "Günlüğü kopyala" ile paylaşabilirsin).');
            try { if (CST.canSend()) CST.flush(true); } catch (x) {}
            if (btn) btn.disabled = false;
        }

        /* ---------------- UYGULAMA SONRASI KONTROL (v70): sohbetten "Uygula" ile yazılan dosyalar denetlenir ---------------- */
        async function aiPostCheck(paths) {
            try {
                const probs = [];
                for (const p of paths) {
                    if (!has(project.files, p)) continue;
                    const pr = await lintFile(p, fileText(p), {});
                    pr.filter(x => x.level === 'err').forEach(x => probs.push(p + (x.line ? ':' + x.line : '') + ' — ' + x.msg));
                }
                await new Promise(r => setTimeout(r, 1500));
                const rt = errorActive ? String(lastErrorText || '').replace(/\s+/g, ' ').slice(0, 300) : '';
                if (!probs.length && !rt) { aiQ('uygulama', 'kontrol_temiz', true, { files: paths.length }); return; }
                aiQ('uygulama', 'kontrol_hata', false, { files: paths.length, syn: probs.length, rt: rt ? 1 : 0 });
                const txt = (probs.length ? 'Söz dizimi hatası: ' + probs.slice(0, 3).join(' | ') : '') + (rt ? (probs.length ? ' · ' : '') + 'Önizleme hatası: ' + rt : '');
                aiMsgs.push({ role: 'check', text: txt });
                aiSaveChat(); aiRenderChat();
                try { wzNotify('err', 'AI değişikliğinde sorun var', txt.slice(0, 140)); } catch (x) {}
            } catch (e) {}
        }
        function aiCheckFix(i) {
            const m = aiMsgs[i]; if (!m) return;
            const t = m.text; aiMsgs.splice(i, 1); aiSaveChat(); aiRenderChat();
            aiQ('uygulama', 'kontrol_ai_duzeltti', true, {});
            aiSend('Uyguladığım değişiklikten sonra şu sorun çıktı. Nedenini kısaca açıkla ve düzelt (düzelttiğin dosyaları tam içerikle ver):\n' + t);
        }
        function aiCheckUndo(i) { const m = aiMsgs[i]; if (!m) return; aiMsgs.splice(i, 1); aiSaveChat(); aiRenderChat(); aiUndoApply(); }
        function aiCheckDismiss(i) { const m = aiMsgs[i]; if (!m) return; aiMsgs.splice(i, 1); aiSaveChat(); aiRenderChat(); }
        function aiCheckRow(m, i) {
            const wrap = document.createElement('div'); wrap.className = 'bg-amber-900/30 border border-amber-500/40 rounded-lg p-2 text-amber-200 space-y-2';
            wrap.setAttribute('role', 'alert');
            const t = document.createElement('div'); t.className = 'whitespace-pre-wrap break-words'; t.textContent = '⚠ Uyguladığın değişiklikte sorun görünüyor. ' + m.text; wrap.appendChild(t);
            const row = document.createElement('div'); row.className = 'flex flex-wrap gap-1.5 text-[11px]';
            [['🤖 AI düzeltsin', 'Fix', () => aiCheckFix(i)], ['↩ Geri al', 'Undo', () => aiCheckUndo(i)], ['Yoksay', 'Dismiss', () => aiCheckDismiss(i)]].forEach(b => {
                const bt = document.createElement('button'); bt.type = 'button'; bt.id = 'aiChk' + b[1] + i; bt.className = 'px-2 py-1 rounded bg-black/30 border border-amber-400/30 text-amber-100 hover:bg-black/50'; bt.textContent = b[0]; bt.onclick = b[2]; row.appendChild(bt);
            });
            wrap.appendChild(row); return wrap;
        }
