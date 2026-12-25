        class CSParse {
            // Düşünme/muhakeme etiketlerini (<think>...</think>) temizle
            static clean(text) {
                return String(text || '')
                    .replace(/<(?:think|thinking|reasoning|analysis)>[\s\S]*?<\/(?:think|thinking|reasoning|analysis)>/gi, '')
                    .trim();
            }
            static json(text) {
                // v106: <think> temizliği + çoklu kod çiti denemesi (çit içinde ``` geçen README vb. JSON'u kesmesin)
                const t0 = CSParse.clean(text);
                if (!t0) return null;
                const fenceRe = /```(?:json)?\s*\n([\s\S]*?)```/gi;
                let m;
                while ((m = fenceRe.exec(t0))) {
                    const inner = m[1].trim();
                    if (inner[0] === '{' || inner[0] === '[') {
                        const r = CSParse.json1(inner);
                        if (r) return r;
                    }
                }
                return CSParse.json1(t0);
            }
            static repairJson(raw) {
                // Tırnak içindeki gerçek satır sonlarını/sekmeleri kaçışla + trailing comma temizle
                let out = '', inStr = false, esc = false;
                for (let i = 0; i < raw.length; i++) {
                    const c = raw[i];
                    if (inStr) {
                        if (esc) { esc = false; out += c; }
                        else if (c === '\\') { esc = true; out += c; }
                        else if (c === '"') { inStr = false; out += c; }
                        else if (c === '\n') out += '\\n';
                        else if (c === '\r') { /* atla */ }
                        else if (c === '\t') out += '\\t';
                        else out += c;
                    } else {
                        if (c === '"') inStr = true;
                        out += c;
                    }
                }
                // Trailing comma (tırnak dışındaki ,} ve ,]) temizliği
                let cleaned = '';
                inStr = false; esc = false;
                for (let i = 0; i < out.length; i++) {
                    const c = out[i];
                    if (inStr) {
                        if (esc) { esc = false; cleaned += c; }
                        else if (c === '\\') { esc = true; cleaned += c; }
                        else if (c === '"') { inStr = false; cleaned += c; }
                        else cleaned += c;
                    } else {
                        if (c === '"') { inStr = true; cleaned += c; continue; }
                        if (c === ',') {
                            let j = i + 1;
                            while (j < out.length && /\s/.test(out[j])) j++;
                            if (out[j] === '}' || out[j] === ']') continue;
                        }
                        cleaned += c;
                    }
                }
                return cleaned;
            }
            static json1(t) {
                const a = t.indexOf('{'); if (a < 0) return null;
                let depth = 0, inStr = false, esc = false, end = -1;
                for (let i = a; i < t.length; i++) {
                    const c = t[i];
                    if (inStr) {
                        if (esc) esc = false;
                        else if (c === '\\') esc = true;
                        else if (c === '"') inStr = false;
                    } else if (c === '"') inStr = true;
                    else if (c === '{') depth++;
                    else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
                }
                if (end < 0) return null;
                const raw = t.slice(a, end + 1);
                try { return JSON.parse(raw); } catch (e) {}
                try { return JSON.parse(CSParse.repairJson(raw)); } catch (e) {}
                // Eğer ilk { bir sahte/örnek bloğuysa sonraki { nesnesini dene
                const nextA = t.indexOf('{', a + 1);
                if (nextA > a && end < t.length - 1) return CSParse.json1(t.slice(nextA));
                return null;
            }
            static _extractCodeFallback(text, args) {
                if (args.path && typeof args.content !== 'string') {
                    const idx = String(text).indexOf('}');
                    if (idx >= 0) {
                        const m = /```[^\n]*\n([\s\S]*?)```/.exec(String(text).slice(idx + 1));
                        if (m) args.content = m[1].replace(/\n$/, '');
                    }
                }
                return args;
            }
            // Geriye uyumlu tek adım (ilk eylemi döner)
            static step(text) {
                const list = CSParse.steps(text);
                return list && list.length ? list[0] : null;
            }
            // v3: Tekli {"action":...} VEYA çoklu {"thought":"...","actions":[{"action":...,"args":{...}}]} destekler
            static steps(text) {
                const cleaned = CSParse.clean(text);
                const o = CSParse.json(cleaned);
                if (!o || typeof o !== 'object') return null;
                const thought = String(o.thought || o.reasoning || '').slice(0, 600);
                if (Array.isArray(o.actions) && o.actions.length) {
                    const out = [];
                    o.actions.slice(0, 6).forEach(it => {
                        if (!it || typeof it !== 'object') return;
                        const act = typeof it.action === 'string' ? it.action.trim() : (typeof it.tool === 'string' ? it.tool.trim() : '');
                        if (!act) return;
                        const args = (it.args && typeof it.args === 'object') ? Object.assign({}, it.args) : {};
                        out.push({ thought: String(it.thought || thought).slice(0, 600), action: act, args });
                    });
                    return out.length ? out : null;
                }
                const actName = typeof o.action === 'string' ? o.action.trim() : (typeof o.tool === 'string' ? o.tool.trim() : '');
                if (!actName) return null;
                const args = (o.args && typeof o.args === 'object') ? Object.assign({}, o.args) : {};
                if (actName === 'writeFile') CSParse._extractCodeFallback(cleaned, args);
                return [{ thought, action: actName, args }];
            }
        }
