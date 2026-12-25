        class CSMemory {
            constructor() { this.K = 'codestudio_lessons'; this.R = 'codestudio_runs'; this.N = 'codestudio_lessons_new'; this.load(); }
            load() {
                try { this.L = JSON.parse(localStorage.getItem(this.K) || '[]') || []; } catch (e) { this.L = []; }
                try { this.runs = JSON.parse(localStorage.getItem(this.R) || '[]') || []; } catch (e) { this.runs = []; }
                try { this.newSince = parseInt(localStorage.getItem(this.N) || '0', 10) || 0; } catch (e) { this.newSince = 0; }
            }
            save() { try { localStorage.setItem(this.K, JSON.stringify(this.L)); localStorage.setItem(this.R, JSON.stringify(this.runs.slice(-80))); localStorage.setItem(this.N, String(this.newSince)); } catch (e) {} this.ui(); }
            on() { const c = document.getElementById('aiLearn'); return !c || c.checked; }
            static tok(s) {
                const STOP = new Set(['için', 'ile', 'bir', 'bu', 'şu', 'ama', 'gibi', 'olan', 'the', 'and', 'for', 'var', 'yok', 'daha', 'çok', 'kadar', 'sonra', 'önce', 'dosya', 'hata', 'satır', 'with', 'from', 'that', 'this']);
                const out = []; String(s || '').toLowerCase().split(/[^a-z0-9çğıöşüâîû_]+/).forEach(w => { if (w.length >= 3 && !STOP.has(w)) { const t = w.slice(0, 7); if (!out.includes(t)) out.push(t); } });
                return out.slice(0, 12);
            }
            recall(query, k) {
                if (!this.on() || !this.L.length) return [];
                const q = new Set(CSMemory.tok(query)); const now = Date.now();
                return this.L.map(l => { const hit = l.tags.filter(t => q.has(t)).length; const sc = hit * 2 + (l.pin ? 3 : 0) + Math.log(1 + l.n) + (l.ok - l.bad) * 0.5 - (now - l.t) / (90 * 864e5); return { l, hit, sc }; })
                    .filter(x => (x.hit >= 1 && x.sc > 1.5) || x.l.pin).sort((a, b) => b.sc - a.sc).slice(0, k || 5).map(x => x.l);
            }
            add(text, tags, kind, src, pin) {
                if (!this.on() && src !== 'user') return null;
                text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240); if (text.length < 12) return null;
                tags = Array.from(new Set((tags || []).concat(CSMemory.tok(text)))).slice(0, 14);
                const jac = (a, b) => { const A = new Set(a), B = new Set(b); let i = 0; A.forEach(x => { if (B.has(x)) i++; }); return i / (A.size + B.size - i || 1); };
                const same = this.L.find(l => l.text.toLowerCase() === text.toLowerCase() || jac(l.tags, tags) >= 0.65);
                if (same) { same.n++; same.t = Date.now(); if (pin) same.pin = true; if (text.length > same.text.length && src !== 'auto') same.text = text; this.save(); return same; }
                const l = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, tags, kind: kind || 'error', src: src || 'auto', n: 1, ok: 0, bad: 0, t: Date.now(), pin: !!pin };
                this.L.push(l); this.newSince++;
                while (this.L.length > 60) { const v = this.L.filter(x => !x.pin).sort((a, b) => this.value(a) - this.value(b))[0]; if (!v) break; this.L.splice(this.L.indexOf(v), 1); }
                this.save(); return l;
            }
            value(l) { return l.ok * 2 - l.bad * 2 + l.n * 0.5 + (Date.now() - l.t < 7 * 864e5 ? 1 : 0); }
            feedback(ids, good) {
                (ids || []).forEach(id => { const l = this.L.find(x => x.id === id); if (l) { if (good) l.ok++; else l.bad++; } });
                this.L = this.L.filter(l => l.pin || !(l.bad >= 3 && l.bad > l.ok * 2));
                this.save();
            }
            static toolRule(e) {
                const s = String(e);
                if (/Dosya yok/.test(s)) return ['Var olmayan dosyayı okuma/silme; önce listDirectory ile gerçek yolu doğrula.', ['readfil', 'listdir']];
                if (/Korumalı yol/.test(s)) return ['.github/, android/ ve node_modules/ altına yazılamaz; bu dosyalara dokunmadan çöz.', ['korumal', 'github', 'android']];
                if (/content .*metin/.test(s)) return ['writeFile için content, dosyanın TAM metni (string) olmalı; boş ya da parça verme.', ['writefil', 'content']];
                if (/bulunamadı/.test(s) && /find/.test(s)) return ['patchFile/patchFiles öncesi readFile ile ilgili satırları okuyup find metnini birebir kopyala.', ['patchfi', 'find', 'readfil']];
                if (/geçerli JSON/.test(s)) return ['Cevabı yalnız tek JSON nesnesi ver; kod içindeki satır sonlarını \\n, tırnakları \\" yaz.', ['json', 'format']];
                if (/Bilinmeyen araç/.test(s)) return ['Yalnızca listelenen araçları kullan (readFile, batchRead, readOutline, patchFile, patchFiles, writeFile, findReferences, runChecks, finish).', ['araç', 'araclar']];
                if (/klasörle çakışıyor/.test(s)) return ['Yeni dosya yolu mevcut bir dosya/klasör adıyla çakışmasın; listDirectory ile kontrol et.', ['yol', 'klasör']];
                return ['Araç hatası görüldü: ' + s.replace(/^ARAÇ HATASI:\s*/, '').slice(0, 120) + ' — aynı çağrıyı tekrarlama.', CSMemory.tok(s)];
            }
            afterRun(info) {
                if (this.on()) {
                    this.feedback(info.recalled, info.outcome === 'ok');
                    const short = (t, n) => String(t || '').replace(/\s+/g, ' ').slice(0, n);
                    if (info.outcome === 'ok' && info.errSeen && info.fixThought) this.add('"' + short(info.errSeen, 90) + '" hatasında işe yarayan çözüm: ' + short(info.fixThought, 130), CSMemory.tok(info.errSeen), 'error', 'auto');
                    (info.toolErrs || []).slice(0, 3).forEach(e => { const r = CSMemory.toolRule(e); this.add(r[0], r[1], 'tool', 'auto'); });
                    (info.gateFails || []).slice(0, 2).forEach(p => this.add('Bitirmeden önce doğrula: "' + short(p, 100) + '" türü sorun finish sonrası ortaya çıktı; yazdıktan sonra runChecks ile kontrol et.', CSMemory.tok(p), 'error', 'auto'));
                    if (info.outcome !== 'ok' && info.reason && !/durdurdun/.test(info.reason)) this.add('"' + short(info.goal, 60) + '" tipi görevde takıldım (' + short(info.reason, 60) + '): küçük adımlara böl, önce readOutline/batchRead ile dosyaları incele, her değişiklikten sonra runChecks çağır.', CSMemory.tok(info.goal), 'strategy', 'auto');
                }
                this.runs.push({ t: Date.now(), goal: String(info.goal || '').slice(0, 100), ok: info.outcome === 'ok', steps: info.steps, ms: info.elapsedMs || 0, tok: info.estTokens || 0, model: info.model || '', reason: String(info.reason || '').slice(0, 80), heal: !!info.heal, verified: !!info.verified });
                this.save();
            }
            async reflect(info) {
                if (!this.on() || !aiHasKeyNow() || !(info.errSeen || info.outcome !== 'ok' || (info.gateFails || []).length)) return 0;
                const prompt = 'Aşağıdaki ajan çalışmasından gelecekte işe yarayacak EN FAZLA 2 kısa, genel, uygulanabilir kural çıkar (her biri tek cümle, Türkçe). Yalnızca şu JSON\'u ver: {"dersler":[{"kural":"...","etiket":["anahtar","kelime"]}]}\n\nGÖREV: ' + String(info.goal).slice(0, 200) + '\nSONUÇ: ' + info.outcome + (info.reason ? ' (' + info.reason + ')' : '') + '\nGÖRÜLEN HATA: ' + String(info.errSeen || '-').slice(0, 300) + '\nÇÖZÜM DÜŞÜNCESİ: ' + String(info.fixThought || '-').slice(0, 200) + '\nARAÇ HATALARI: ' + (info.toolErrs || []).join(' | ').slice(0, 300) + '\nDOĞRULAMA SORUNLARI: ' + (info.gateFails || []).join(' | ').slice(0, 300);
                try {
                    const r = await aiComplete({ purpose: 'agent_ders', system: 'Sen bir kod ajanının deneyimlerinden kısa kurallar çıkaran bir analistsin. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: prompt }], temperature: 0.2 });
                    const o = CSParse.json(r.text); let n = 0;
                    ((o && o.dersler) || []).slice(0, 2).forEach(d => { if (d && typeof d.kural === 'string' && this.add(d.kural, Array.isArray(d.etiket) ? d.etiket.map(x => String(x).toLowerCase().slice(0, 7)) : [], 'error', 'ai')) n++; });
                    return n;
                } catch (e) { return 0; }
            }
            async consolidate(force) {
                if (!aiHasKeyNow() || !this.on()) return 0;
                if (!force && (this.L.length < 20 || this.newSince < 8)) return 0;
                const src = this.L.filter(l => !l.pin); if (src.length < 6) return 0;
                try {
                    const r = await aiComplete({ purpose: 'agent_ders', system: 'Sen bir kod ajanının ders defterini sadeleştiren bir editörsün. Yalnızca istenen JSON\'u ver.', turns: [{ role: 'user', text: 'Aşağıdaki derslerden tekrarları birleştirip EN FAZLA 10 genel, net kural çıkar (Türkçe, her biri tek cümle). Yalnızca: {"kurallar":[{"kural":"...","etiket":["..."]}]}\n\n' + src.map(l => '- ' + l.text).join('\n') }], temperature: 0.2 });
                    const o = CSParse.json(r.text); const rules = ((o && o.kurallar) || []).filter(d => d && typeof d.kural === 'string' && d.kural.length >= 12).slice(0, 10);
                    if (rules.length < 2) return 0;
                    try { localStorage.setItem(this.K + '_bak', JSON.stringify(this.L)); } catch (e) {}
                    const keep = this.L.filter(l => l.pin || l.ok >= 2 || l.n >= 4);
                    this.L = keep; this.newSince = 0;
                    rules.forEach(d => this.add(d.kural, (Array.isArray(d.etiket) ? d.etiket : []).map(x => String(x).toLowerCase().slice(0, 7)), 'strategy', 'ai'));
                    this.newSince = 0; this.save(); return rules.length;
                } catch (e) { return 0; }
            }
            bestModel(list) {
                const st = {}; this.runs.forEach(r => { if (!r.model) return; const s = st[r.model] || (st[r.model] = { ok: 0, fail: 0 }); if (r.ok) s.ok++; else s.fail++; });
                let best = '', bs = 0.5; (list || []).forEach(m => { const s = st[m]; if (!s || s.ok + s.fail < 2) return; const sc = (s.ok + 1) / (s.ok + s.fail + 2); if (sc > bs) { bs = sc; best = m; } });
                return best;
            }
            stats() {
                const st = {}; this.runs.forEach(r => { if (!r.model) return; const s = st[r.model] || (st[r.model] = { ok: 0, fail: 0 }); if (r.ok) s.ok++; else s.fail++; });
                const ok = this.runs.filter(r => r.ok).length;
                return { total: this.runs.length, ok, models: st };
            }
            summaryText() {
                const s = this.stats();
                return s.total
                    ? 'Çalışma: ' + s.total + ' · başarılı: ' + s.ok + ' (%' + Math.round(100 * s.ok / s.total) + ') · ders: ' + this.L.length + (Object.keys(s.models).length ? '\nModeller: ' + Object.keys(s.models).map(m => m + ' ' + s.models[m].ok + '✓/' + s.models[m].fail + '✗').join(' · ') : '')
                    : 'Henüz çalışma yok · ders: ' + this.L.length;
            }
            ui() {
                const box = document.getElementById('csaMemList'), st = document.getElementById('csaMemStats'); if (!box) return;
                if (st) st.textContent = this.summaryText();
                box.textContent = '';
                if (!this.L.length) { const d = document.createElement('div'); d.className = 'text-gray-500'; d.textContent = 'Ajan hatalarından ve düzeltmelerinden öğrendikçe dersler burada birikir.'; box.appendChild(d); return; }
                this.L.slice().sort((a, b) => (b.pin - a.pin) || this.value(b) - this.value(a)).forEach(l => {
                    const row = document.createElement('div'); row.className = 'flex items-start gap-1.5 bg-black/30 rounded px-1.5 py-1';
                    const t = document.createElement('span'); t.className = 'flex-1 min-w-0 break-words text-gray-200'; t.textContent = (l.pin ? '📌 ' : '') + l.text; row.appendChild(t);
                    const m = document.createElement('span'); m.className = 'text-[10px] text-gray-500 whitespace-nowrap'; m.textContent = l.src + ' ·×' + l.n + ' ·' + l.ok + '✓/' + l.bad + '✗'; row.appendChild(m);
                    const p = document.createElement('button'); p.textContent = l.pin ? '📍' : '📌'; p.title = 'Sabitle'; p.setAttribute('aria-label', 'Dersi sabitle'); p.onclick = () => { l.pin = !l.pin; this.save(); }; row.appendChild(p);
                    const x = document.createElement('button'); x.textContent = '✕'; x.className = 'text-gray-400 hover:text-red-400'; x.setAttribute('aria-label', 'Dersi sil'); x.onclick = () => { this.L = this.L.filter(y => y !== l); this.save(); }; row.appendChild(x);
                    box.appendChild(row);
                });
            }
        }
