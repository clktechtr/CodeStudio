        /* ---------------- v95: AI ajan — proje haritası, ilgili dosya bağlamı, küçük yama, parça başına test ---------------- */
        const AX = { limit: 40000, goal: '', extra: new Set(), lastPick: null };
        function axOn() { const c = document.getElementById('aiAx'); return !c || c.checked; }
        function axTestOn() { const c = document.getElementById('aiAxTest'); return !c || c.checked; }
        function axNames() { return Object.keys(project.files).filter(n => !GM_HIDE.test(n) && !/(^|\/)package-lock\.json$/.test(n)); }
        function axExt(n) { const m = /\.([A-Za-z0-9]+)$/.exec(n); return m ? m[1].toLowerCase() : ''; }
        function axResolve(from, rel) {
            if (!rel || /^(?:[a-z]+:)?\/\//i.test(rel) || /^(?:data|blob|mailto):/i.test(rel)) return '';
            rel = rel.split(/[?#]/)[0]; if (!rel) return '';
            const dir = from.indexOf('/') >= 0 ? from.slice(0, from.lastIndexOf('/')) : '';
            const segs = (rel[0] === '/' ? rel.slice(1) : (rel[0] === '.' || !dir ? (dir ? dir + '/' : '') + rel : (dir ? dir + '/' : '') + rel)).split('/'), out = [];
            segs.forEach(s => { if (s === '..') out.pop(); else if (s !== '.' && s !== '') out.push(s); });
            const base = out.join('/');
            const tries = [base, base + '.js', base + '.jsx', base + '.ts', base + '.tsx', base + '.mjs', base + '/index.js', base + '/index.jsx'];
            return tries.find(t => has(project.files, t)) || '';
        }
        // Bir dosyanın doğrudan bağlı olduğu dosyalar (import / require / src / href)
        function axDeps(n) {
            const t = String(fileText(n) || ''), e = axExt(n), set = new Set();
            const add = r => { const p = axResolve(n, r); if (p && p !== n) set.add(p); };
            let m;
            if (/^(?:[cm]?[jt]sx?)$/.test(e)) {
                const re = /(?:import\s+(?:[\w*{}\s,$]+\s+from\s+)?|export\s+[\w*{}\s,$]+\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;
                while ((m = re.exec(t))) { if (m[1][0] === '.' || m[1][0] === '/') add(m[1]); }
            } else if (e === 'html' || e === 'htm') {
                const re = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
                while ((m = re.exec(t))) add(m[1]);
            } else if (e === 'css') {
                const re = /@import\s+(?:url\()?['"]?([^'")]+)/g;
                while ((m = re.exec(t))) add(m[1]);
            }
            return Array.from(set);
        }
        function axSymbols(n) {
            const t = String(fileText(n) || ''), e = axExt(n), out = [];
            const push = s => { if (s && !out.includes(s) && out.length < 14) out.push(s); };
            if (/^(?:[cm]?[jt]sx?|html?)$/.test(e)) {
                const re = /(?:^|\n)[ \t]{0,8}(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>)/g;
                let m; while ((m = re.exec(t))) push(m[1] || m[2] || m[3]);
                if (e === 'html' || e === 'htm') { const re2 = /\sid=["']([\w-]+)["']/g; let k = 0; while ((m = re2.exec(t)) && k < 5) { push('#' + m[1]); k++; } }
            } else if (e === 'css') { const m = t.match(/[^{}\n]+(?=\{)/g) || []; m.slice(0, 6).forEach(s => push(s.trim().slice(0, 24))); }
            else if (e === 'md') { const h = /^#{1,3}\s+(.+)$/m.exec(t); if (h) push(h[1].slice(0, 40)); }
            else if (e === 'json') { try { const o = JSON.parse(t); if (o && typeof o === 'object' && !Array.isArray(o)) Object.keys(o).slice(0, 8).forEach(push); } catch (x) {} }
            return out;
        }
        function axMapText(maxChars) {
            const names = axNames().sort(), lines = [];
            names.forEach(n => {
                const t = String(fileText(n) || ''), sy = axSymbols(n), dp = axDeps(n);
                lines.push('- ' + n + ' (' + t.split('\n').length + ' satır)' + (sy.length ? ' · içinde: ' + sy.join(', ') : '') + (dp.length ? ' · bağlı: ' + dp.join(', ') : ''));
            });
            let out = lines.join('\n'); maxChars = maxChars || 7000;
            if (out.length > maxChars) { let k = lines.length; while (k > 1 && lines.slice(0, k).join('\n').length > maxChars) k--; out = lines.slice(0, k).join('\n') + '\n… (+' + (lines.length - k) + ' dosya daha; listDirectory ile gör)'; }
            return out;
        }
        function axWho(n) { return axNames().filter(k => k !== n && axDeps(k).includes(n)); }   // n dosyasını kullananlar
        function axTestsFor(changed) {   // değişen dosyalarla ilgili v91 testleri
            const tests = tsFiles(), set = new Set(changed), out = [];
            tests.forEach(tf => {
                if (set.has(tf)) { out.push(tf); return; }
                const d1 = axDeps(tf), d2 = new Set(d1); d1.forEach(x => axDeps(x).forEach(y => d2.add(y)));
                if (changed.some(c => d2.has(c))) out.push(tf);
            });
            return out;
        }
        function axTok(s) { return Array.from(new Set(String(s || '').toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u').split(/[^a-z0-9_$]+/).filter(w => w.length >= 3))); }
        // Hedefe göre dosyaları puanlar; bütçeye sığanları döndürür
        function axSelect(goal, limit) {
            const names = axNames(), sizes = {}; let total = 0;
            names.forEach(n => { sizes[n] = String(fileText(n) || '').length; total += sizes[n]; });
            if (total <= limit) return { all: true, chosen: names, rest: [], total };
            const toks = axTok(goal), err = (typeof lastErrorText === 'string' && lastErrorText) ? lastErrorText.toLowerCase() : '';
            const score = {};
            names.forEach(n => {
                let s = 0; const low = n.toLowerCase(), base = low.split('/').pop().replace(/\.[^.]+$/, '');
                if (n === project.active) s += 100;
                if (AX.extra.has(n)) s += 90;
                if (err && (err.includes(low) || (base.length > 2 && err.includes(base + '.')))) s += 60;
                toks.forEach(w => { if (base === w || base.includes(w) || w.includes(base) && base.length > 3) s += 40; });
                const sy = axSymbols(n).map(x => x.toLowerCase().replace(/^#/, ''));
                let sh = 0; sy.forEach(x => { if (x.length > 2 && toks.some(w => x.includes(w) || w.includes(x))) sh++; }); s += Math.min(sh, 3) * 25;
                if (sizes[n] < 60000) { const tx = String(fileText(n)).toLowerCase(); let hit = 0; toks.slice(0, 8).forEach(w => { if (tx.includes(w)) hit++; }); s += hit * 3; }
                if (/^(index\.html|package\.json|src\/(main|app|index)\.[a-z]+)$/i.test(n)) s += 10;
                score[n] = s;
            });
            const top = names.slice().sort((a, b) => score[b] - score[a]).slice(0, 3).filter(n => score[n] >= 25);
            top.forEach(n => axDeps(n).forEach(d => { score[d] = (score[d] || 0) + 20; }));
            const order = names.slice().sort((a, b) => (score[b] - score[a]) || (sizes[a] - sizes[b]));
            const chosen = [], rest = []; let used = 0;
            order.forEach(n => {
                const need = Math.min(sizes[n], 30000);
                if (score[n] > 0 && (used + need <= limit || (n === project.active && !chosen.length))) { chosen.push(n); used += need; } else rest.push(n);
            });
            return { all: false, chosen, rest, total, used, score };
        }
        // aiContextText içinde "PROJE" bölümünü üretir; küçük projede null döner (eski davranış aynen sürer)
        function axFilesBlock() {
            if (!axOn()) return null;
            const sel = axSelect(AX.goal || '', AX.limit);
            AX.lastPick = sel;
            if (sel.all) return null;
            let out = 'PROJE: ' + project.name + '\nAçık dosya: ' + project.active + '\n';
            if (Object.keys(project.bins || {}).length) out += 'Görseller: ' + Object.keys(project.bins).join(', ') + '\n';
            out += '\nPROJE HARİTASI (dosya · satır sayısı · içindeki ana işlevler · bağlı olduğu dosyalar):\n' + axMapText(6000) + '\n';
            out += '\nProje büyük olduğu için aşağıda yalnız hedefle ilgili ' + sel.chosen.length + ' dosyanın TAM içeriği var. Başka bir dosyayı görmek istersen cevabında ```oku bloğu aç ve her satıra bir dosya yolu yaz; bir sonraki adımda içeriği sana verilir. Haritada olmayan dosyayı UYDURMA.\n';
            sel.chosen.forEach(n => {
                const t = String(fileText(n) || '');
                out += '\n=== ' + n + (t.length > 30000 ? ' (ilk 30000 karakter)' : '') + ' ===\n' + AI_FENCE + '\n' + (t.length > 30000 ? t.slice(0, 30000) : t) + '\n' + AI_FENCE + '\n';
            });
            return out;
        }
        // ---- Küçük yama: SEARCH/REPLACE ----
        function axApplyEdits(base, edits) {   // {ok, text, n, same, err}
            let text = String(base || ''), n = 0, same = 0;
            for (let i = 0; i < edits.length; i++) {
                const s = String(edits[i].s || '').replace(/\r\n/g, '\n'), r = String(edits[i].r || '').replace(/\r\n/g, '\n');
                if (!s.trim()) return { ok: false, err: (i + 1) + '. değişiklikte SEARCH boş' };
                let idx = text.indexOf(s), cnt = idx < 0 ? 0 : text.split(s).length - 1;
                if (cnt > 1) return { ok: false, err: (i + 1) + '. değişiklikteki SEARCH metni dosyada ' + cnt + ' yerde geçiyor; benzersiz olacak kadar çevre satır ekle' };
                if (cnt === 1) { text = text.slice(0, idx) + r + text.slice(idx + s.length); n++; continue; }
                // girinti / satır sonu boşluğu toleransı: satır satır kırpılmış karşılaştırma
                const L = text.split('\n'), S = s.split('\n').map(x => x.trim()); while (S.length && !S[S.length - 1]) S.pop(); while (S.length && !S[0]) S.shift();
                const hits = []; for (let a = 0; a + S.length <= L.length; a++) { let ok = true; for (let b = 0; b < S.length; b++) if (L[a + b].trim() !== S[b]) { ok = false; break; } if (ok) hits.push(a); }
                if (hits.length === 1 && S.length) {
                    const a = hits[0], lead = x => /^[ \t]*/.exec(x)[0];
                    const raw = s.split('\n'); while (raw.length && !raw[0].trim()) raw.shift(); while (raw.length && !raw[raw.length - 1].trim()) raw.pop();
                    const map = {}; raw.forEach((x, k) => { if (x.trim() && !(lead(x) in map)) map[lead(x)] = lead(L[a + k]); });
                    const baseS = lead(raw[0]), baseF = lead(L[a]);
                    const R2 = r.split('\n').map(x => { if (!x.trim()) return x; const w = lead(x); if (w in map) return map[w] + x.slice(w.length); if (w.startsWith(baseS)) return baseF + w.slice(baseS.length) + x.slice(w.length); return x; });
                    L.splice(a, S.length, ...R2); text = L.join('\n'); n++; continue;
                }
                if (hits.length > 1) return { ok: false, err: (i + 1) + '. değişiklikteki SEARCH metni (boşluklar yok sayılınca) ' + hits.length + ' yerde geçiyor; çevre satır ekle' };
                if (r.trim().length >= 12 && text.includes(r.trim())) { same++; continue; }   // zaten uygulanmış
                const first = S.find(x => x.length > 3) || '', ln = first ? L.findIndex(x => x.includes(first)) : -1;
                return { ok: false, err: (i + 1) + '. değişiklikteki SEARCH metni dosyada bulunamadı.' + (ln >= 0 ? ' İlk satırına benzer satır ' + (ln + 1) + '. satırda var: dosyadan AYNEN kopyala.' : ' Dosyayı okuyup AYNEN kopyala.') };
            }
            return { ok: true, text, n, same };
        }
        function axParsePatch(body) {
            const edits = [], re = /<<<<<<<[ \t]*SEARCH[ \t]*\n([\s\S]*?)\n?=======[ \t]*\n([\s\S]*?)\n?>>>>>>>[ \t]*REPLACE[ \t]*(?:\n|$)/g; let m;
            while ((m = re.exec(body))) edits.push({ s: m[1], r: m[2] });
            if (edits.some(e => /^[=<>]+$/m.test(e.s) || /^[=<>]+$/m.test(e.r) || /^[=>]/.test(e.s) || /^[=>]/.test(e.r))) edits.length = 0;
            if (!edits.length) {   // zayıf modeller işaretleri bozuk yazar: <<<< sayısı, SEARCH:, kapanışta REPLACE yok / blok kesik
                const re2 = /<{3,}[ \t]*SEARCH[ \t]*:?[ \t]*\r?\n([\s\S]*?)\r?\n?={3,}[ \t]*\r?\n([\s\S]*?)(?:\r?\n?>{3,}[ \t]*(?:REPLACE[ \t]*)?(?:\r?\n|$)|$)/gi;
                while ((m = re2.exec(body))) { if (m[1].trim()) edits.push({ s: m[1], r: m[2] }); if (re2.lastIndex >= body.length) break; }
            }
            return edits;
        }
        // aiParse sonrası: yama bloklarını tam içerikli dosya parçasına çevirir (diğer her yer değişmeden çalışır)
        function axResolveParts(parts) {
            const cur = {}; parts.patchErr = parts.patchErr || [];
            for (let i = 0; i < parts.length; i++) {
                const p = parts[i]; if (p.t !== 'patch') continue;
                const path = p.path ? opPath(p.path) : opPath(project.active);
                if (!path) { parts[i] = { t: 'text', v: '⚠ Yama uygulanamadı: geçersiz dosya yolu.' }; parts.patchErr.push('geçersiz yol'); continue; }
                if (!p.edits.length) { parts[i] = { t: 'text', v: '⚠ Yama uygulanamadı (' + path + '): SEARCH/REPLACE bloğu okunamadı.' }; parts.patchErr.push(path + ': blok okunamadı'); continue; }
                const exists = has(project.files, path), base = Object.prototype.hasOwnProperty.call(cur, path) ? cur[path] : (exists ? String(fileText(path)) : '');
                let res;
                if (!exists && p.edits.length === 1 && !String(p.edits[0].s).trim()) res = { ok: true, text: p.edits[0].r, n: 1, same: 0 };
                else res = axApplyEdits(base, p.edits);
                if (!res.ok) { parts[i] = { t: 'text', v: '⚠ Yama uygulanamadı (' + path + '): ' + res.err }; parts.patchErr.push(path + ': ' + res.err); continue; }
                cur[path] = res.text;
                parts[i] = { t: 'code', path, lang: axExt(path), v: res.text.replace(/\n$/, ''), patch: p.edits.length, patchSame: res.same === p.edits.length };
            }
            return parts;
        }
        // ---- "oku" istekleri ----
        function axTakeReads(parts) {
            const out = []; (parts.oku || []).forEach(p => { const q = opPath(p); if (q && has(project.files, q) && !AX.extra.has(q)) { AX.extra.add(q); out.push(q); } });
            return out;
        }
        // ---- Parça başına test (ajan doğrulaması) ----
        async function axRunRelated(changed) {   // -> {ran, problems[], names[]}
            const res = { ran: false, problems: [], names: [] };
            if (!axTestOn() || !changed.length || !tsFiles().length) return res;
            const only = axTestsFor(changed); if (!only.length) return res;
            const r = await tsRun({ only }); res.ran = true; res.names = only;
            if (r.error) { res.problems.push('Testler çalışmadı: ' + r.error); return res; }
            const bad = r.results.filter(x => !x.ok && !x.skip);
            if (bad.length) res.problems.push('PARÇA TESTİ BAŞARISIZ (' + only.join(', ') + '): ' + bad.slice(0, 5).map(x => x.name + ' → ' + String(x.err).slice(0, 160)).join(' | '));
            res.pass = r.results.length - bad.length;
            return res;
        }
        const AX_PROMPT = 'BÜYÜK DOSYA / KÜÇÜK DEĞİŞİKLİK: Dosya 150 satırdan uzunsa ve yalnız bir yeri değişiyorsa tam dosyayı yeniden yazma; yama bloğu ver: ```patch file:yol (altına) <<<<<<< SEARCH / dosyada AYNEN geçen, benzersiz birkaç satır / ======= / yeni hali / >>>>>>> REPLACE. Birden çok değişiklik için SEARCH-REPLACE çiftini art arda yaz. Yeni dosya ve küçük dosyada tam içerik ver. Mobil uygulama ile mikrodenetleyici (Arduino/ESP) birlikte isteniyorsa cihaz kodunu ASLA uygulama dosyasına yazma: ayrı arduino/devre.ino (birden çok cihazda arduino/<cihaz>/<cihaz>.ino) ve pin/bağlantı tablosu içeren DEVRE.md dosyası ver. Arduino/ESP kodunda harici bir kütüphane kullanırsan (#include) kütüphanenin Arduino Kütüphane Yöneticisi\'ndeki TAM adını arduino/libraries.txt dosyasına satır satır yaz ve yalnız şu listedekileri kullan: @@LIBS@@. Listede olmayan kütüphane gerekirse kullanma; aynı işi kartın yerleşik kütüphaneleriyle yap. Kullanıcıya hangi kütüphanenin ne işe yaradığını ve derleme sırasında otomatik kurulacağını kısaca açıkla. Bağlamda bulunmayan bir dosya gerekiyorsa ```oku bloğuna yolunu yaz (her satır bir yol).';
        function axFirstTurn(listFn) {   // ReAct ajanının ilk mesajındaki proje bölümü
            if (!axOn() || axNames().length < 4) return listFn();
            return 'Proje: ' + project.name + ' · açık dosya: ' + project.active + '\nPROJE HARİTASI (dosya · satır sayısı · içindeki ana işlevler · bağlı olduğu dosyalar):\n' + axMapText(7000) + '\n\nBüyük dosyada readFile start/end kullan; bir dosyayı değiştirmeden önce relatedFiles ile onu kullanan dosyaları ve testlerini gör.';
        }