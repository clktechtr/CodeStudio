        class CSSelfHeal {
            constructor(agent) { this.ag = agent; this.seen = new Map(); this.timer = null; }
            on() { const c = document.getElementById('aiSelfHeal'); return !!(c && c.checked); }
            onError(info) {
                if (!this.on() || !info || agent.running || aiBusy || fixBusy || !aiHasKeyNow()) return;
                const sig = (info.message || '') + '|' + (info.line || 0), now = Date.now();
                const e = this.seen.get(sig) || { n: 0, t: now }; if (now - e.t > 10 * 60000) { e.n = 0; e.t = now; }
                if (e.n >= 2) return;
                clearTimeout(this.timer);
                this.timer = setTimeout(() => {
                    if (agent.running || aiBusy) return;
                    e.n++; this.seen.set(sig, e);
                    this.ag.runAuto(this.task(info), { heal: true, max: Math.min(agentMax(), 6) });
                }, 1500);
            }
            task(info) {
                return 'Önizlemede JavaScript hatası oluştu. Hatayı bul ve düzelt.\nHata: ' + info.message + '\nDosya (iframe): ' + (info.file || '?') + ' · satır: ' + (info.line || '?') + (info.col ? ':' + info.col : '') + '\n' + (info.kind === 'promise' ? 'Tür: yakalanmamış Promise hatası\n' : '') + (info.stack ? 'Yığın:\n' + info.stack + '\n' : '') +
                    'Adımlar: ilgili dosyayı readFile (gerekirse findReferences) ile incele, patchFile/writeFile ile yalnız hatayı düzelt, runChecks ile doğrula, finish ver. Önizleme otomatik yenilenir.';
            }
        }

        class CSCircuitSync {
            constructor(agent) { this.ag = agent; }
            static hint(type, name) {
                const k = { relay: 'rel[ae]|r[öo]le|relay|out', led: 'led', ldr: 'ldr|light|isik|ışık|lux', button: 'btn|button|buton|switch', pir: 'pir|motion|hareket', buzzer: 'buzz|alarm|speaker', servo: 'servo', fan: 'fan', pump: 'pump|pompa', motor: 'motor', dht11: 'dht', dht22: 'dht', hcsr04: 'trig|echo|sonar|dist', ds18b20: 'ds18|onewire|temp', lm35: 'lm35|temp', pot: 'pot', soil: 'soil|nem|moist', dimmer: 'pwm|dim|led', neopixel: 'neo|strip|pixel' };
                const parts = [(k[type] || type)]; const n = cbSlug(name || ''); if (n) parts.push(n.replace(/_/g, '[_ ]?')); return new RegExp(parts.join('|'), 'i');
            }
            apply(oldCode, newCode, changes) {
                const files = arduinoFiles(); if (!files.length) return { total: 0, files: {}, reason: 'Projede Arduino dosyası yok' };
                const order = files.slice().sort((a, b) => (b === project.active) - (a === project.active));
                const oL = oldCode.split('\n'), nL = newCode.split('\n'), res = {}; let total = 0;
                order.forEach(f => {
                    let text = fileText(f), lines = text.split('\n'), cnt = 0; const used = new Set();
                    if (oL.length === nL.length) for (let j = 0; j < oL.length; j++) { if (oL[j] === nL[j]) continue; const k = lines.findIndex((l, i) => !used.has(i) && l === oL[j]); if (k >= 0) { lines[k] = nL[j]; used.add(k); cnt++; } }
                    if (!cnt) {
                        const board = cbBoard();
                        changes.forEach(c => c.old.forEach((op, i) => {
                            const np = c.nw[i]; if (np === undefined || op === np) return;
                            const oi = cbPinInfo(board, op), hint = CSCircuitSync.hint(c.type, c.name); if (!oi) return;
                            lines = lines.map(l => {
                                let m = /^(\s*#\s*define\s+(\w+)\s+)([A-Za-z]*\d+)(\b.*)$/.exec(l) || /^(\s*(?:const\s+)?(?:unsigned\s+)?(?:int|byte|uint8_t|short|long|gpio_num_t)\s+(\w+)\s*=\s*)([A-Za-z]*\d+)(\s*;.*)$/.exec(l);
                                if (!m || !hint.test(m[2])) return l; const vi = cbPinInfo(board, m[3]); if (!vi || vi.tok !== oi.tok) return l;
                                cnt++; return m[1] + np + m[4];
                            });
                        }));
                    }
                    if (cnt) { text = lines.join('\n'); const lg = CSLibGuard.complete(text); aiApplyFiles([{ path: f, v: lg.code.replace(/\n$/, '') }]); res[f] = cnt; total += cnt; }
                });
                return { total, files: res };
            }
            async pinChanged(i, raw) {
                const p = cbParts[i], d = CB_PARTS[p.type], pins = String(raw || '').split(/[\s,;]+/).filter(Boolean);
                if (pins.length !== d.p.length) return toast(d.n + ': ' + d.p.length + ' pin gerekli');
                if (pins.join(',') === p.pins.join(',')) return;
                const before = cbCheck(); const oldCode = before.err.length ? '' : cbBuild().code; const oldPins = p.pins.slice();
                p.pins = pins; const after = cbCheck();
                if (after.err.length) { p.pins = oldPins; cbRender(); return toast(after.err[0]); }
                const newCode = cbBuild().code; cbSuggestPin(); cbRender();
                const ch = [{ type: p.type, name: p.name, old: oldPins, nw: pins }];
                this.ag.ws.add('sync', '🔌 Devre değişti: ' + (p.name || d.n) + ' pin ' + oldPins.join(',') + ' → ' + pins.join(','));
                if (!arduinoFiles().length) return toast('Pin değişti. Projede Arduino dosyası yok; "Kodu ve paneli oluştur" ile yeniden üret.');
                if (!this.ag.cp.last() || Date.now() - this.ag.cp.last().t > 60000) this.ag.cp.save('Devre senkronu öncesi');
                const r = oldCode ? this.apply(oldCode, newCode, ch) : { total: 0, files: {} };
                if (r.total) { const t = '✓ ' + Object.keys(r.files).map(f => f + ': ' + r.files[f] + ' satır').join(', ') + ' güncellendi'; this.ag.ws.add('sync', t); toast(t); return; }
                this.ag.ws.add('sync', 'Kodda otomatik eşleşen satır bulunamadı');
                if (aiHasKeyNow() && !agent.running && await askConfirm('Kod senkronu', 'Kodda pin satırı otomatik bulunamadı. Ajan kodu okuyup "' + (p.name || d.n) + '" pinini ' + oldPins.join(',') + ' → ' + pins.join(',') + ' olarak güncellesin mi?', 'Ajan güncellesin')) {
                    closeCircuit(); openAiDock(); this.ag.runAuto('Devre sihirbazında "' + (p.name || d.n) + '" parçasının pini ' + oldPins.join(',') + ' yerine ' + pins.join(',') + ' oldu (kart: ' + cbB().n + '). Arduino kodundaki ilgili pin tanımını (#define / const int / pinMode) bul ve yeni pine göre güncelle; başka hiçbir şeyi değiştirme. Sonra lintArduino ile doğrula.', { max: 4, noRetry: true });
                } else toast('Pin değişti ama kod otomatik güncellenemedi; kodda elle değiştir');
            }
        }
