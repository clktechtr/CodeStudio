        class CSPlanner {
            constructor() {
                this.steps = [];
                this.raw = '';
                this.note = '';
            }
            reset() { this.steps = []; this.raw = ''; this.note = ''; }
            // Hem numaralı düz metin ("1. ...") hem JSON plan çıktısını ayrıştırır
            static parse(text) {
                const cleaned = String(text || '').replace(/```[a-z]*\n?|```/g, '').trim();
                if (!cleaned) return [];
                const steps = [];
                if (typeof CSParse !== 'undefined' && cleaned.includes('{')) {
                    const obj = CSParse.json(cleaned);
                    if (obj && Array.isArray(obj.steps)) {
                        obj.steps.slice(0, 7).forEach((s, i) => {
                            const txt = typeof s === 'string' ? s : (s && (s.task || s.text || s.title)) || '';
                            if (txt.trim()) steps.push({ id: i + 1, text: txt.trim().slice(0, 180), file: (s && s.file) ? String(s.file) : '', status: 'pending' });
                        });
                        if (steps.length) return steps;
                    }
                }
                cleaned.split('\n').forEach(line => {
                    const l = line.trim();
                    const m = /^(\d+)[.)]\s+(.+)$/.exec(l) || /^[-*•]\s+(.+)$/.exec(l);
                    if (!m) return;
                    const txt = (m[2] || m[1] || '').trim();
                    if (!txt || /^soru\s*:/i.test(txt)) return;
                    if (steps.length < 7) steps.push({ id: steps.length + 1, text: txt.slice(0, 180), file: '', status: 'pending' });
                });
                return steps;
            }
            load(rawText, note) {
                this.raw = String(rawText || '').trim().slice(0, 1000);
                this.note = String(note || '').trim().slice(0, 300);
                this.steps = CSPlanner.parse(this.raw);
                if (this.steps.length && this.steps[0].status === 'pending') this.steps[0].status = 'active';
                return this.steps;
            }
            mark(stepId, status) {
                const allowed = ['pending', 'active', 'done', 'skipped'];
                const st = allowed.includes(status) ? status : 'done';
                const id = parseInt(stepId, 10);
                const it = this.steps.find(s => s.id === id);
                if (!it) return null;
                it.status = st;
                // Bir adım tamamlandıysa sıradaki bekleyen adımı aktif yap
                if (st === 'done' || st === 'skipped') {
                    const nxt = this.steps.find(s => s.status === 'pending');
                    if (nxt && !this.steps.some(s => s.status === 'active')) nxt.status = 'active';
                }
                return it;
            }
            counts() {
                const total = this.steps.length;
                const done = this.steps.filter(s => s.status === 'done' || s.status === 'skipped').length;
                return { done, total };
            }
            promptBlock() {
                if (!this.raw && !this.steps.length) return '';
                const body = this.steps.length
                    ? this.steps.map(s => s.id + '. [' + (s.status === 'done' ? 'x' : s.status === 'active' ? '>' : ' ') + '] ' + s.text).join('\n')
                    : this.raw;
                return body + (this.note ? '\nKULLANICI NOTU: ' + this.note : '');
            }
        }
