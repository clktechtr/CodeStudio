        class CSWorkspace {
            constructor() { this.n = 0; }
            get box() { return document.getElementById('csaLog'); }
            open() { const d = document.getElementById('csaWs'); if (d) d.open = true; }
            clear() {
                if (this.box) this.box.textContent = '';
                const meta = document.getElementById('csaMeta'); if (meta) meta.textContent = '';
                const plan = document.getElementById('csaPlanBox'); if (plan) plan.remove();
                const db = document.getElementById('csaDiffBtn'); if (db) db.remove();
                const sb = document.getElementById('csaBar'); if (sb) sb.remove();
                this.n = 0;
            }
            _ensureMeta() {
                const box = this.box; if (!box || !box.parentNode) return null;
                let meta = document.getElementById('csaMeta');
                if (!meta) {
                    meta = document.createElement('div');
                    meta.id = 'csaMeta';
                    meta.className = 'text-[10px] text-gray-400 px-1 pb-1 flex flex-wrap gap-x-2 gap-y-0.5';
                    box.parentNode.insertBefore(meta, box);
                }
                return meta;
            }
            setMeta(info) {
                const meta = this._ensureMeta(); if (!meta || !info) return;
                const parts = [];
                if (info.step != null && info.max != null) parts.push('Adım ' + info.step + '/' + info.max);
                if (info.elapsedMs != null) parts.push(Math.round(info.elapsedMs / 1000) + ' sn');
                if (info.realTokens > 0) parts.push(info.realTokens + ' tok');
                else if (info.estTokens != null) parts.push('~' + info.estTokens + ' tok');
                if (info.cacheHits > 0) parts.push('♻ ' + info.cacheHits);
                if (info.planTotal) parts.push('Plan ' + (info.planDone || 0) + '/' + info.planTotal);
                if (info.model) parts.push(String(info.model).split('/').pop().slice(0, 26));
                meta.textContent = parts.join(' · ');
            }
            _ensureBar() {
                const box = this.box; if (!box || !box.parentNode) return null;
                let bar = document.getElementById('csaBar');
                if (!bar) {
                    bar = document.createElement('div');
                    bar.id = 'csaBar';
                    bar.className = 'mb-1 flex items-center justify-between gap-2 text-[10px]';
                    const st = document.createElement('span');
                    st.id = 'csaStateBadge';
                    st.className = 'px-1.5 py-0.5 rounded font-semibold bg-gray-800 text-gray-300';
                    st.textContent = 'Hazır';
                    bar.appendChild(st);
                    const cp = document.createElement('button');
                    cp.id = 'csaCopyLogBtn';
                    cp.type = 'button';
                    cp.className = 'px-1.5 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-300';
                    cp.textContent = '📋 Günlük';
                    cp.onclick = () => { try { if (typeof csaExportLog === 'function') csaExportLog(); } catch (e) {} };
                    bar.appendChild(cp);
                    box.parentNode.insertBefore(bar, box);
                }
                return bar;
            }
            setStatus(state, text) {
                const bar = this._ensureBar(); if (!bar) return;
                const badge = document.getElementById('csaStateBadge'); if (!badge) return;
                const cls = {
                    run: 'bg-sky-900/70 text-sky-200',
                    ok: 'bg-emerald-900/70 text-emerald-200',
                    err: 'bg-red-900/70 text-red-200',
                    stop: 'bg-amber-900/70 text-amber-200'
                };
                badge.className = 'px-1.5 py-0.5 rounded font-semibold ' + (cls[state] || 'bg-gray-800 text-gray-300');
                badge.textContent = text || state;
            }
            setDiff(diffObj) {
                const box = this.box; if (!box || !box.parentNode) return;
                let btn = document.getElementById('csaDiffBtn');
                if (!diffObj || !diffObj.changedCount) { if (btn) btn.remove(); return; }
                if (!btn) {
                    btn = document.createElement('button');
                    btn.id = 'csaDiffBtn';
                    btn.type = 'button';
                    btn.className = 'mb-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-700/70 hover:bg-indigo-600 text-indigo-100';
                    btn.onclick = () => { try { if (typeof csaShowDiff === 'function') csaShowDiff(); } catch (e) {} };
                    box.parentNode.insertBefore(btn, box);
                }
                btn.textContent = 'Δ Farkı gör (' + diffObj.summary + ')';
            }
            renderPlan(steps) {
                const box = this.box; if (!box || !box.parentNode) return;
                let el = document.getElementById('csaPlanBox');
                if (!steps || !steps.length) { if (el) el.remove(); return; }
                if (!el) {
                    el = document.createElement('div');
                    el.id = 'csaPlanBox';
                    el.className = 'mb-1.5 rounded border border-sky-500/30 bg-sky-950/30 px-2 py-1 text-[10px] space-y-0.5';
                    box.parentNode.insertBefore(el, box);
                }
                el.textContent = '';
                const head = document.createElement('div');
                head.className = 'text-sky-200 font-semibold';
                const done = steps.filter(s => s.status === 'done' || s.status === 'skipped').length;
                head.textContent = '🗺 Plan (' + done + '/' + steps.length + ')';
                el.appendChild(head);
                steps.forEach(s => {
                    const row = document.createElement('div');
                    row.className = s.status === 'done' ? 'text-emerald-300 line-through opacity-80' : s.status === 'active' ? 'text-sky-100 font-medium' : s.status === 'skipped' ? 'text-gray-500 line-through' : 'text-gray-400';
                    const ic = s.status === 'done' ? '✓ ' : s.status === 'active' ? '▸ ' : s.status === 'skipped' ? '⊘ ' : '○ ';
                    row.textContent = ic + s.id + '. ' + s.text;
                    el.appendChild(row);
                });
            }
            add(kind, title, body) {
                try { agTlHook(kind, title); } catch (e) {}
                const box = this.box; if (!box) return;
                const colors = { think: 'text-sky-300', act: 'text-amber-300', obs: 'text-emerald-300', err: 'text-red-300', info: 'text-gray-300', sync: 'text-pink-300', diff: 'text-indigo-300' };
                const d = document.createElement('details'); d.className = 'border-l-2 pl-2 ' + (colors[kind] || 'text-gray-300') + ' border-current/40'; d.dataset.kind = kind;
                const s = document.createElement('summary'); s.className = 'cursor-pointer break-words'; s.textContent = title; d.appendChild(s);
                if (body) { const p = document.createElement('pre'); p.className = 'mt-1 text-[10px] text-gray-300 whitespace-pre-wrap break-words max-h-40 overflow-auto bg-black/30 rounded p-1.5'; p.textContent = String(body).slice(0, 4000); d.appendChild(p); }
                box.appendChild(d); box.scrollTop = box.scrollHeight; this.n++;
            }
        }
