        class CSDiff {
            static lines(s) { return String(s == null ? '' : s).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n'); }
            // Hızlı ve güvenli satır ekleme/silme istatistiği (multiset + LCS yaklaşımı)
            static stats(oldText, newText) {
                const a = oldText == null ? [] : CSDiff.lines(oldText);
                const b = newText == null ? [] : CSDiff.lines(newText);
                if (oldText == null && newText != null) return { added: b.length, removed: 0, changed: true };
                if (oldText != null && newText == null) return { added: 0, removed: a.length, changed: true };
                if (a.length === b.length && a.every((v, i) => v === b[i])) return { added: 0, removed: 0, changed: false };
                // Ortak baş ve sonu atla
                let s = 0;
                while (s < a.length && s < b.length && a[s] === b[s]) s++;
                let ea = a.length - 1, eb = b.length - 1;
                while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
                const ma = a.slice(s, ea + 1), mb = b.slice(s, eb + 1);
                // Küçük dilimlerde gerçek LCS, çok büyük dosyalarda frekans farkı (performans için)
                if (ma.length * mb.length <= 250000) {
                    const prev = new Uint16Array(mb.length + 1);
                    const cur = new Uint16Array(mb.length + 1);
                    for (let i = 1; i <= ma.length; i++) {
                        cur[0] = 0;
                        const ai = ma[i - 1];
                        for (let j = 1; j <= mb.length; j++) {
                            cur[j] = ai === mb[j - 1] ? prev[j - 1] + 1 : (prev[j] >= cur[j - 1] ? prev[j] : cur[j - 1]);
                        }
                        prev.set(cur);
                    }
                    const lcs = prev[mb.length];
                    return { added: mb.length - lcs, removed: ma.length - lcs, changed: true };
                }
                const cnt = new Map();
                ma.forEach(l => cnt.set(l, (cnt.get(l) || 0) + 1));
                let common = 0;
                mb.forEach(l => { const c = cnt.get(l) || 0; if (c > 0) { common++; cnt.set(l, c - 1); } });
                return { added: mb.length - common, removed: ma.length - common, changed: true };
            }
            static project(baseFiles, curFiles) {
                const base = baseFiles || {}, cur = curFiles || {};
                const added = [], deleted = [], modified = [];
                let totalAdded = 0, totalRemoved = 0;
                const keys = Array.from(new Set(Object.keys(base).concat(Object.keys(cur)))).sort();
                keys.forEach(p => {
                    const inB = Object.prototype.hasOwnProperty.call(base, p);
                    const inC = Object.prototype.hasOwnProperty.call(cur, p);
                    if (!inB && inC) {
                        const st = CSDiff.stats(null, cur[p]);
                        added.push({ path: p, added: st.added, removed: 0 });
                        totalAdded += st.added;
                    } else if (inB && !inC) {
                        const st = CSDiff.stats(base[p], null);
                        deleted.push({ path: p, added: 0, removed: st.removed });
                        totalRemoved += st.removed;
                    } else if (base[p] !== cur[p]) {
                        const st = CSDiff.stats(base[p], cur[p]);
                        if (st.changed) {
                            modified.push({ path: p, added: st.added, removed: st.removed });
                            totalAdded += st.added;
                            totalRemoved += st.removed;
                        }
                    }
                });
                const changedCount = added.length + deleted.length + modified.length;
                const parts = [];
                if (added.length) parts.push('+' + added.length + ' yeni');
                if (modified.length) parts.push('~' + modified.length + ' değişti');
                if (deleted.length) parts.push('-' + deleted.length + ' silindi');
                const summary = changedCount
                    ? parts.join(', ') + ' (+' + totalAdded + '/-' + totalRemoved + ' satır)'
                    : 'Değişiklik yok';
                return { added, deleted, modified, totalAdded, totalRemoved, changedCount, summary };
            }
            static snippet(path, oldText, newText, maxLines) {
                const lim = maxLines || 24;
                if (oldText === newText) return '';
                const a = oldText == null ? [] : CSDiff.lines(oldText);
                const b = newText == null ? [] : CSDiff.lines(newText);
                let s = 0;
                while (s < a.length && s < b.length && a[s] === b[s]) s++;
                let ea = a.length - 1, eb = b.length - 1;
                while (ea >= s && eb >= s && a[ea] === b[eb]) { ea--; eb--; }
                const out = ['--- ' + path + ' (satır ' + (s + 1) + '+) ---'];
                const ctx = s > 0 ? ['  ' + a[s - 1].slice(0, 140)] : [];
                ctx.forEach(l => out.push(l));
                const rem = a.slice(s, ea + 1), add = b.slice(s, eb + 1);
                for (let i = 0; i < rem.length && out.length < lim; i++) out.push('- ' + rem[i].slice(0, 140));
                for (let i = 0; i < add.length && out.length < lim; i++) out.push('+ ' + add[i].slice(0, 140));
                if (rem.length + add.length > lim) out.push('… (kısaltıldı)');
                return out.join('\n');
            }
        }
