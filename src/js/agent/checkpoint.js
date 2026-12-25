        class CSCheckpoint {
            constructor() { this.key = 'codestudio_ckpts'; this.stack = []; try { this.stack = JSON.parse(localStorage.getItem(this.key) || '[]') || []; } catch (e) { this.stack = []; } }
            static capture() {
                const files = {};
                Object.keys(project.files).forEach(n => { files[n] = fileText(n); });
                return files;
            }
            save(label) {
                const files = CSCheckpoint.capture();
                const c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), label: String(label || 'Ajan öncesi').slice(0, 60), name: project.name, files, active: project.active };
                this.stack.push(c); while (this.stack.length > 6) this.stack.shift();
                this.persist(); this.ui(); return c.id;
            }
            persist() {
                let s = this.stack.slice();
                for (;;) { try { localStorage.setItem(this.key, JSON.stringify(s)); return; } catch (e) { if (s.length <= 1) return; s.shift(); } }
            }
            last() { return this.stack[this.stack.length - 1] || null; }
            find(id) { return id ? this.stack.find(x => x.id === id) || null : this.last(); }
            diffSummary(id) {
                const c = this.find(id);
                if (!c || !c.files || typeof CSDiff === 'undefined') return null;
                return CSDiff.project(c.files, CSCheckpoint.capture());
            }
            rollback(id) {
                const c = this.find(id);
                if (!c) { toast('Geri dönülecek checkpoint yok'); return false; }
                Object.keys(project.files).forEach(n => { if (!has(c.files, n)) { delete project.files[n]; aiKillSession(n); } });
                Object.keys(c.files).forEach(n => { if (sessions[n]) sessions[n].getDocument().setValue(c.files[n]); else project.files[n] = c.files[n]; });
                project.active = has(project.files, c.active) ? c.active : Object.keys(project.files)[0];
                renderFiles(); switchFile(project.active); scheduleSave(); clearError(); runOrCompileCode({ manual: false });
                this.stack = this.stack.filter(x => x !== c); this.persist(); this.ui();
                toast('↩ Geri alındı: ' + c.label); return true;
            }
            ui() { const b = document.getElementById('csaRollback'); if (b) { b.disabled = !this.stack.length; b.textContent = '↩ Geri al' + (this.stack.length ? ' (' + this.stack.length + ')' : ''); } }
        }
