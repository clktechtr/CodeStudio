        class CSVerifier {
            constructor(agent) { this.a = agent; }
            async run(options) {
                const opt = options || {};
                const problems = [], warnings = [], notes = [], ran = [];
                const written = Array.from(this.a.written || []);
                if (!written.length && !opt.force) {
                    return { problems, warnings, notes: ['Dosya değişmediği için doğrulama atlandı'], ran };
                }
                // 1) Önizleme hatası
                const ge = await this.a.tools.getErrors(); ran.push('önizleme');
                if (/^HATA VAR/.test(ge)) problems.push(ge.replace(/\s+/g, ' ').slice(0, 400));
                else notes.push('önizleme hatasız');

                // 2) Değiştirilen dosyalarda çevrimdışı söz dizimi denetimi (kritik hata varsa yakala)
                if (typeof lintFile === 'function' && typeof FMT_PARSER !== 'undefined' && typeof FMT_CPP !== 'undefined') {
                    const lintTargets = written.filter(n => has(project.files, n) && (FMT_PARSER[extOf(n)] || FMT_CPP.includes(extOf(n))));
                    if (lintTargets.length) {
                        const o = {};
                        const hardErrs = [];
                        for (const n of lintTargets.slice(0, 8)) {
                            try {
                                const pr = await lintFile(n, fileText(n), o);
                                pr.forEach(p => {
                                    const txt = n + (p.line ? ':' + p.line : '') + ' — ' + p.msg;
                                    if (p.level === 'err') hardErrs.push(txt);
                                    else warnings.push(txt);
                                });
                            } catch (e) {}
                        }
                        ran.push('söz dizimi');
                        if (hardErrs.length) problems.push('Söz dizimi hatası: ' + hardErrs.slice(0, 3).join(' | '));
                        else notes.push('söz dizimi temiz');
                    }
                }

                // 3) Arduino ve pin denetimi
                if (written.some(n => AR_RE.test(n))) {
                    const l = arduinoLint(); ran.push('arduino');
                    if (l.errs.length) problems.push('Arduino denetimi: ' + l.errs.slice(0, 3).join(' | '));
                    else notes.push('Arduino denetimi temiz');
                    if (l.warns.length) { warnings.push(...l.warns.slice(0, 3)); notes.push(l.warns.length + ' Arduino uyarısı (engel değil)'); }
                    try {
                        const pr = pinProjectReport(pinGuessBoard()), hard = pr.items.filter(i => i.sev === 'err');
                        ran.push('pinler');
                        if (hard.length) problems.push('Pin denetimi: ' + hard.slice(0, 3).map(i => i.msg).join(' | '));
                        else notes.push('pin denetimi temiz');
                    } catch (e) {}
                }

                // 4) Parça testleri (değişen dosyaya bağlı v91 testleri)
                try {
                    const pt = await axRunRelated(written);
                    if (pt.ran) {
                        ran.push('parça testleri');
                        if (pt.problems.length) problems.push(...pt.problems);
                        else notes.push(pt.pass + ' parça testi geçti');
                    }
                } catch (e) {}

                // 5) Genel React/UI testleri
                if (Object.keys(project.files).some(n => TEST_RE.test(n) || /\b(suite|describe)\s*\(/.test(fileText(n)))) {
                    const t = await this.a.tools.runTests(); ran.push('testler');
                    const m = /(\d+) test: (\d+) geçti, (\d+) kaldı/.exec(t);
                    if (!m) problems.push('Testler çalışmadı: ' + t.slice(0, 200));
                    else if (+m[3] > 0) problems.push('Testler başarısız: ' + t.slice(0, 400));
                    else notes.push(m[2] + ' test geçti');
                    try { runOrCompileCode({ manual: false }); } catch (e) {}
                    await new Promise(r => setTimeout(r, 1200));
                    if (errorActive && !problems.length) problems.push('Testlerden sonra önizleme hatası: ' + String(lastErrorText).slice(0, 200));
                }

                return { problems, warnings, notes, ran };
            }
        }
