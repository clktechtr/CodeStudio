        /* ---------------- AI ASİSTAN ---------------- */
        const AI_FENCE = '```';
        function aiContext() {
            const sel = editor.getSelectedText();
            const picked = !!(sel && sel.trim());
            let code = picked ? sel : editor.getValue();
            if (code.length > 14000) code = code.slice(0, 14000) + '\n// ... (devamı kısaltıldı)';
            const ext = extOf(project.active);
            return { code, picked, file: project.active, ext, lang: MODE_MAP[ext] || 'metin' };
        }
        function aiRules(ext) {
            if (ext === 'jsx' || ext === 'tsx') return 'Kurallar: Tek dosyalık React (JSX) uygulaması yaz. "import" kullanma; React\'i React.useState gibi global olarak kullan. Stil için Tailwind CSS sınıfları kullan. Dosyanın sonunda ReactDOM.createRoot(document.getElementById("root")).render(<App />); satırı olsun. Telefonda rahat kullanılacak, büyük dokunma alanlı bir arayüz yap. Performans: durumu (useState) onu kullanan bileşende tut; küçük bir değişiklik bütün ekranı yeniden çizmesin (büyük ekranı küçük bileşenlere böl, liste elemanlarını React.memo ile sar ve her elemana benzersiz key ver, pahalı hesapları React.useMemo ile, alt bileşene verdiğin fonksiyonları gerekirse React.useCallback ile sabitle); aynı veriyi tekrar tekrar çekme, bir kez çekip bellekte tut. Kodun içine Türkçe açıklama satırları ekle.';
            if (ext === 'html') return 'Kurallar: Tek bir HTML dosyası ver (CSS ve JavaScript dosyanın içinde olsun). Tailwind CDN kullanabilirsin. Telefon ekranına uygun olsun. Performans: ekranı her değişiklikte innerHTML ile baştan yazma; yalnız değişen parçayı güncelle, büyük listelerde tek seferde çok eleman çizme. Türkçe açıklama satırları ekle.';
            if (ext === 'py') return 'Kurallar: Tarayıcıda (Pyodide) çalışacak sade Python yaz ve Türkçe açıklama satırları ekle.';
            return 'Kodun içine Türkçe açıklama satırları ekle.';
        }
        const AI_PROMPTS = [
            { key: 'explain', title: 'Seçili Kodu Türkçe Açıkla', note: 'Kodlama bilmeyenler için adım adım anlatım' },
            { key: 'fix', title: 'Bu koddaki hatayı bul ve düzelt', note: 'Son konsol hatası da isteme eklenir' },
            { key: 'addButton', title: 'Bu koda yeni bir buton ve sayaç ekle', note: 'Mevcut tasarımı bozmadan ekler' },
            { key: 'mcu', title: 'Elektronik/Mikrodenetleyici mantığıyla bu kodu analiz et', note: 'Giriş/çıkış, durum, ESP32 bağlantısı' }
        ];
        function buildAiPrompt(key, errText) {
            const c = aiContext();
            const what = c.picked ? 'Seçili kod' : 'Dosya (' + c.file + ')';
            const block = what + ':\n' + AI_FENCE + '\n' + c.code + '\n' + AI_FENCE;
            if (key === 'explain') return 'Sen sabırlı bir Türkçe programlama öğretmenisin. Aşağıdaki ' + c.lang + ' kodunu, kod bilmeyen ama elektronik / Arduino mantığına aşina birine anlat.\n- Önce kodun ne yaptığını 2-3 cümleyle özetle.\n- Sonra bölüm bölüm ne işe yaradığını günlük hayattan benzetmelerle açıkla.\n- Teknik terimleri ilk geçtiğinde kısaca tanımla.\n\n' + block;
            if (key === 'fix') {
                const err = errText || lastErrorText;
                return 'Aşağıdaki ' + c.lang + ' kodunda bir hata var. Önce hatanın ne olduğunu ve nedenini Türkçe, 2-3 cümleyle açıkla. Sonra DÜZELTİLMİŞ KODUN TAMAMINI tek bir kod bloğu içinde ver (parça değil, tüm dosya). Değiştirdiğin yerlere Türkçe açıklama satırı ekle.\n' + aiRules(c.ext) + (err ? '\n\nKonsolda görülen hata:\n' + AI_FENCE + '\n' + err + '\n' + AI_FENCE : '') + '\n\n' + block;
            }
            if (key === 'addButton') return 'Aşağıdaki kodu bozmadan, ekrana yeni bir buton ve o butona basıldıkça artan bir sayaç ekle. Mevcut tasarımla uyumlu olsun. Kodun TAMAMINI tek bir kod bloğunda ver ve eklediğin her parçanın üstüne Türkçe açıklama satırı yaz (ör. "// Bu buton sayıyı bir artırır").\n' + aiRules(c.ext) + '\n\n' + block;
            if (key === 'mcu') return 'Bu kodu elektronik / mikrodenetleyici (Arduino, ESP32) mantığıyla analiz et ve Türkçe anlat:\n1) Butonlar ve girişler hangi dijital/analog girişe benzer?\n2) Ekrandaki durumlar (state) ve çıkışlar LED, röle, sensör gibi hangi donanıma karşılık gelir?\n3) Bu uygulamayı gerçek bir ESP32 veya Arduino ile konuşturmak için en kolay yol nedir (HTTP isteği, WebSocket veya Web Serial)? Kodda hangi satırları değiştirmem gerekir? Kısa örnek kod ver.\n4) Ekleyebileceğim 3 kolay donanım fikri öner.\n\n' + block;
            if (key === 'build') {
                const idea = (document.getElementById('aiIdea').value || '').trim() || '(buraya ne istediğini yaz)';
                return 'Ben kodlama bilmeyen biriyim. Aşağıdaki isteğime uygun, eksiksiz ve çalışan bir mobil uygulama kodu yaz.\n\nİstek: ' + idea + '\n\n' + aiRules(c.ext === 'html' || c.ext === 'py' ? c.ext : 'jsx') + '\nKodun tamamını tek bir kod bloğunda ver; sonra kısaca nasıl kullanılacağını Türkçe anlat.';
            }
            return '';
        }
        async function copyText(t) {
            try { await navigator.clipboard.writeText(t); return true; }
            catch (e) {
                try {
                    const ta = document.createElement('textarea');
                    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
                    document.body.appendChild(ta); ta.focus(); ta.select();
                    const ok = document.execCommand('copy');
                    ta.remove();
                    return ok;
                } catch (e2) { return false; }
            }
        }
        let lastErrorText = '';
        async function aiCopyPrompt(key, openSite, errText) {
            const p = buildAiPrompt(key, errText);
            document.getElementById('aiPromptPreview').value = p;
            const ok = await copyText(p);
            toast(ok ? 'İstem kopyalandı. AI sohbetine yapıştır.' : 'Otomatik kopyalanamadı; "Son istem" kutusundan elle kopyala.');
            if (openSite) window.open(document.getElementById('aiSite').value, '_blank', 'noopener');
        }
        function aiAskError(text) {
            lastErrorText = text;
            switchTab('ai');
            if (aiHasKeyNow()) { aiSend('Konsolda şu hata çıktı. Nedenini kısaca açıkla ve düzelt (düzelttiğin dosyaları tam içerikle ver):\n' + text); return; }
            aiCopyPrompt('fix', true, text);
        }
        function renderAiPrompts() {
            const box = document.getElementById('aiPromptList');
            AI_PROMPTS.forEach(p => {
                const d = document.createElement('div');
                d.className = 'bg-vscode-bg border border-vscode-border rounded-lg p-2.5';
                d.innerHTML = '<div class="text-white font-medium"></div><div class="text-gray-500 text-[11px] mb-2"></div><div class="flex flex-wrap gap-2"></div>';
                d.children[0].textContent = p.title;
                d.children[1].textContent = p.note;
                [['Kopyala', false, 'bg-vscode-border hover:bg-gray-600'], ["Kopyala + AI'ı aç", true, 'bg-pink-600 hover:bg-pink-500']].forEach(b => {
                    const btn = document.createElement('button');
                    btn.className = b[2] + ' text-white px-3 py-1.5 rounded';
                    btn.textContent = b[0];
                    btn.onclick = () => aiCopyPrompt(p.key, b[1]);
                    d.children[2].appendChild(btn);
                });
                box.appendChild(d);
            });
        }
        function extractCode(txt) {
            const re = /```[^\n]*\n([\s\S]*?)```/g;
            let m, best = '';
            while ((m = re.exec(txt))) if (m[1].length > best.length) best = m[1];
            return (best || txt).replace(/\s+$/, '') + '\n';
        }
        async function aiApply(mode) {
            const t = document.getElementById('aiAnswer').value;
            if (!t.trim()) return toast('Önce AI cevabını yapıştır');
            const code = extractCode(t);
            if (mode === 'selection') {
                if (!editor.getSelectedText()) return toast('Önce editörde değiştirilecek bölümü seç');
                editor.session.replace(editor.getSelectionRange(), code.replace(/\n$/, ''));
            } else {
                if (!(await askConfirm('Dosyayı değiştir', baseOf(project.active) + ' dosyasının tamamı AI kodu ile değiştirilecek. Geri almak için "Geri al" düğmesini kullanabilirsin.', 'Değiştir'))) return;
                editor.session.getDocument().setValue(code);
            }
            toast('Kod uygulandı');
            runOrCompileCode({ manual: false });
        }

        /* ---------------- AI SOHBET (Gemini API, ücretsiz anahtar) ---------------- */
        const AI_PROVIDERS = {
            gemini: {
                name: 'Google Gemini', kind: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta', keyName: 'aiKey', defModel: 'gemini-2.5-flash', group: 'free',
                steps: ['<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" class="text-sky-400 underline">aistudio.google.com/apikey</a> adresini aç ve Google hesabınla giriş yap.',
                        '"Create API key" düğmesine bas; çıkan anahtarı kopyala (AIza... ile başlar).',
                        'Aşağıdaki kutuya yapıştırıp "Bağlan"a bas. Bir kez yeterli; şifreli saklanır.'],
                note: 'Ücretsiz katmanda kart gerekmez. Dakikalık ve günlük sınırlar vardır; model yoğunsa 503 gelebilir, uygulama kendisi yeniden dener.'
            },
            openrouter: {
                name: 'OpenRouter', kind: 'openai', base: 'https://openrouter.ai/api/v1', keyName: 'aiKey_openrouter', defModel: 'openrouter/free', group: 'free',
                steps: ['<a href="https://openrouter.ai/keys" target="_blank" rel="noopener" class="text-sky-400 underline">openrouter.ai/keys</a> adresini aç; hesabın yoksa Google ile hızlıca oluştur.',
                        '"Create Key" düğmesine bas; çıkan anahtarı kopyala (sk-or- ile başlar).',
                        'Aşağıya yapıştırıp "Bağlan"a bas. Yalnızca ":free" ile biten ücretsiz modeller listelenir.'],
                note: 'Ücretsiz modellerde günlük istek sınırı düşüktür (yaklaşık 50). Kod yazma kalitesi modele göre değişir.'
            },
            groq: {
                name: 'Groq', kind: 'openai', base: 'https://api.groq.com/openai/v1', keyName: 'aiKey_groq', defModel: 'openai/gpt-oss-120b', group: 'free',
                steps: ['<a href="https://console.groq.com/keys" target="_blank" rel="noopener" class="text-sky-400 underline">console.groq.com/keys</a> adresini aç ve hesap oluştur.',
                        '"Create API Key" düğmesine bas; çıkan anahtarı kopyala (gsk_ ile başlar).',
                        'Aşağıya yapıştırıp "Bağlan"a bas.'],
                note: 'Çok hızlıdır; ücretsiz katmanda dakikalık/günlük sınırlar vardır. Tarayıcıdan çağrı bölgene göre engellenebilir; çalışmazsa Gemini\'yi seç.'
            },
            mistral: {
                name: 'Mistral', kind: 'openai', base: 'https://api.mistral.ai/v1', keyName: 'aiKey_mistral', defModel: 'mistral-small-latest', group: 'free',
                steps: ['<a href="https://console.mistral.ai/api-keys" target="_blank" rel="noopener" class="text-sky-400 underline">console.mistral.ai</a> adresini aç; hesap oluştur ve ücretsiz ("Experiment") planı seç.',
                        '"API Keys" bölümünden yeni anahtar oluştur ve kopyala.',
                        'Aşağıya yapıştırıp "Bağlan"a bas.'],
                note: 'Ücretsiz plan telefon doğrulaması ve veri kullanımı onayı isteyebilir; kota ve koşullar değişebilir. Kod yazma için "codestral" ve "mistral-large" iyidir.'
            },
            cerebras: {
                name: 'Cerebras', kind: 'openai', base: 'https://api.cerebras.ai/v1', keyName: 'aiKey_cerebras', defModel: 'gpt-oss-120b', group: 'free',
                steps: ['<a href="https://cloud.cerebras.ai" target="_blank" rel="noopener" class="text-sky-400 underline">cloud.cerebras.ai</a> adresini aç ve hesap oluştur.',
                        '"API Keys" bölümünden anahtar oluştur ve kopyala.',
                        'Aşağıya yapıştırıp "Bağlan"a bas.'],
                note: 'Çok hızlıdır. Ücretsiz kota / deneme kredisi koşulları değişebilir (kredi ya da kart istenebilir). Tarayıcıdan çağrı engellenirse Gemini\'yi seç.'
            },
            huggingface: {
                name: 'Hugging Face', kind: 'openai', base: 'https://router.huggingface.co/v1', keyName: 'aiKey_huggingface', defModel: 'openai/gpt-oss-120b', group: 'free',
                steps: ['<a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener" class="text-sky-400 underline">huggingface.co/settings/tokens</a> adresini aç; gerekirse hesap oluştur.',
                        '"Create new token" → "Fine-grained" seç; "Make calls to Inference Providers" iznini işaretle; oluştur ve kopyala (hf_ ile başlar).',
                        'Aşağıya yapıştırıp "Bağlan"a bas.'],
                note: 'Ücretsiz hesaplara aylık küçük bir kredi tanımlıdır; bitince model cevap vermez. Çok model listelenir, en iyi kodlayıcılar üste alınır.'
            },
            ollama: {
                name: 'Ollama (kendi bilgisayarın)', kind: 'openai', base: 'http://localhost:11434/v1', keyName: 'aiKey_ollama', defModel: 'qwen2.5-coder', group: 'own', cfgBase: true, keyOptional: true,
                steps: ['<a href="https://ollama.com" target="_blank" rel="noopener" class="text-sky-400 underline">ollama.com</a> adresinden Ollama\'yı kur ve bir model indir: <code>ollama pull qwen2.5-coder</code>',
                        'Tarayıcının erişebilmesi için Ollama\'yı <code>OLLAMA_ORIGINS=*</code> ayarıyla başlat (Ollama ayarlarında ya da ortam değişkeni olarak).',
                        'Aşağıda adres doğruysa anahtar kutusunu boş bırakıp "Bağlan"a bas.'],
                note: 'Tamamen kendi bilgisayarında çalışır: ücretsiz, kota yok, kodların dışarı çıkmaz. Telefondan ulaşmak için Ollama aynı cihazda olmalı; https sayfadan başka cihazdaki http adrese tarayıcı izin vermez.'
            },
            custom: {
                name: 'Özel (OpenAI uyumlu adres)', kind: 'openai', base: 'https://', keyName: 'aiKey_custom', defModel: 'model-adi', group: 'own', cfgBase: true, keyOptional: true,
                steps: ['Kullanmak istediğin hizmetin "OpenAI uyumlu" adresini öğren (genelde <code>.../v1</code> ile biter). Örnek: LM Studio, llama.cpp sunucusu, başka bir ücretsiz ağ geçidi.',
                        'Aşağıdaki "Adres" kutusuna yaz ve kaydet; anahtarı varsa yapıştır (yoksa boş bırak).',
                        '"Bağlan"a bas; model listesi geliyorsa hazırdır.'],
                note: 'Yalnızca güvendiğin adresi gir: kodların ve anahtarın o sunucuya gider. Düz http yalnızca yerel adreslerde (localhost, 192.168.x.x…) kabul edilir.'
            }
        };
        let aiProv = 'gemini';
        try { aiProv = localStorage.getItem('codestudio_aiprov') || 'gemini'; } catch (e) {}
        if (!AI_PROVIDERS[aiProv]) aiProv = 'gemini';
        let aiKeyMem = {}, aiHasKeyMap = {}, aiModelsCache = {}, aiMsgs = [], aiBusy = false, aiAttach = [], aiUndoStack = [];
        function aiHasKeyNow() { return !!aiHasKeyMap[aiProv]; }
        function aiBase(prov) {
            const P = AI_PROVIDERS[prov];
            if (P.cfgBase) { try { const v = localStorage.getItem('codestudio_aibase_' + prov); if (v) return v; } catch (e) {} }
            return P.base;
        }
        // Adres güvenli mi? https her yerde; düz http yalnızca yerel/özel ağ adreslerinde (anahtar açık metin gitmesin).
        function aiBaseCheck(raw) {
            let u; try { u = new URL(String(raw || '').trim()); } catch (e) { return { err: 'Adres geçersiz. Örnek: http://localhost:11434/v1' }; }
            const h = u.hostname;
            const local = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^.]+\.local)$/i.test(h);
            if (u.protocol === 'https:') return { url: u.origin + u.pathname.replace(/\/+$/, '') };
            if (u.protocol === 'http:' && local) return { url: u.origin + u.pathname.replace(/\/+$/, '') };
            return { err: 'Düz http yalnızca yerel adreslerde (localhost, 192.168.x.x) kabul edilir; başka sunucu için https:// kullan.' };
        }

        async function aiCryptoKey(create) {
            let k = await idbGet('aiCryptoKey', 'secure');
            if (!k && create) {
                k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
                if (!(await idbPut('aiCryptoKey', k, 'secure'))) throw new Error('anahtar saklanamadı');
            }
            return k;
        }
        async function aiSaveKey(prov, key) {
            const k = await aiCryptoKey(true), iv = crypto.getRandomValues(new Uint8Array(12));
            const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(key));
            if (!(await idbPut(AI_PROVIDERS[prov].keyName, { iv, ct }, 'secure'))) throw new Error('anahtar saklanamadı');
        }
        async function aiLoadKey(prov) {
            prov = prov || aiProv;
            if (aiKeyMem[prov]) return aiKeyMem[prov];
            try {
                const rec = await idbGet(AI_PROVIDERS[prov].keyName, 'secure'), k = await aiCryptoKey(false);
                if (!rec || !k) return null;
                aiKeyMem[prov] = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, k, rec.ct));
                return aiKeyMem[prov];
            } catch (e) { return null; }
        }

        function aiExplain(status, msg, prov) {
            msg = msg || '';
            if (status === 400 && /api key/i.test(msg)) return 'Anahtar geçersiz görünüyor. Anahtarı baştan kopyalayıp yapıştır.';
            if (status === 400) return 'İstek reddedildi (400): ' + msg;
            if (status === 401 || status === 403) return 'Erişim reddedildi (' + status + '): ' + msg + ' Anahtar yanlış olabilir ya da bölgende bu ücretsiz hizmet kapalı olabilir; başka bir sağlayıcı dene.';
            if (status === 404) return prov === 'openrouter'
                ? 'Model bulunamadı (404). OpenRouter bu modeli artık sunmuyor ya da gizlilik ayarın ücretsiz modellere izin vermiyor (openrouter.ai/settings/privacy → ücretsiz uç noktalara izin ver). Model listesi yenileniyor; listeden başka bir model seç.'
                : 'Model bulunamadı (404). Listeden başka bir model seç.';
            if (status === 429) return 'Ücretsiz kota doldu (429). Birkaç dakika bekle, başka bir model seç ya da başka bir sağlayıcıya geç.';
            if (status >= 500) return 'Sağlayıcı sunucusu şu an yanıt vermiyor (' + status + '). Biraz sonra tekrar dene.';
            return 'Hata ' + status + ': ' + msg;
        }
        async function aiHttp(prov, method, path, key, body, signal) {
            const P = AI_PROVIDERS[prov];
            const headers = P.kind === 'gemini' ? { 'x-goog-api-key': key } : { 'Authorization': 'Bearer ' + key };
            if (body) headers['Content-Type'] = 'application/json';
            let r;
            try { r = await fetch(aiBase(prov) + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal }); }
            catch (e) {
                if (e && e.name === 'AbortError') throw e;
                const er = new Error(prov === 'ollama' ? 'Ollama\'ya ulaşılamadı. Çalışıyor mu? Adres doğru mu? Tarayıcı izni için Ollama\'yı OLLAMA_ORIGINS=* ile başlatıp yeniden aç.'
                    : prov === 'custom' ? 'Adrese ulaşılamadı. Adres doğru mu, sunucu açık mı, tarayıcıdan çağrıya (CORS) izin veriyor mu?'
                    : 'Bağlantı kurulamadı. İnternetini kontrol et' + (prov === 'gemini' ? '.' : ' ya da bu sağlayıcı tarayıcıdan çağrıya izin vermiyor olabilir; Gemini\'yi dene.'));
                er.network = true; throw er;
            }
            let j = null;
            try { j = await r.json(); } catch (e) {}
            if (!r.ok) {
                const m = j && j.error ? (j.error.message || (typeof j.error === 'string' ? j.error : '')) : '';
                const e = new Error(aiExplain(r.status, m, prov)); e.status = r.status; throw e;
            }
            return j;
        }
        async function aiListModels(prov, key) {
            const P = AI_PROVIDERS[prov];
            if (P.kind === 'gemini') {
                const j = await aiHttp(prov, 'GET', '/models?pageSize=200', key);
                const list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name) && !/embed|tts|image|live|audio|vision|thinking-exp|robotics|computer/i.test(m.name))
                    .map(m => m.name.replace(/^models\//, ''));
                const score = n => (/2\.5-flash$/.test(n) ? -1 : /flash/.test(n) ? 0 : /pro/.test(n) ? 2 : 1) + (/lite/.test(n) ? 0.5 : 0) + (/preview|exp/.test(n) ? 3 : 0);
                return list.sort((a, b) => score(a) - score(b) || b.localeCompare(a));
            }
            const j = await aiHttp(prov, 'GET', '/models', key);
            const data = (j.data || []).filter(m => m && m.id);
            let ids;
            if (prov === 'openrouter') {
                // Ücretsiz = ":free" ile biten VEYA istek/cevap fiyatı 0 olan (adı :free olmayan önizleme modelleri de dahil)
                const isFree = m => /:free$/.test(m.id) || (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0 && m.id !== 'openrouter/auto');
                const textOk = m => !(m.architecture && Array.isArray(m.architecture.output_modalities) && !m.architecture.output_modalities.includes('text'));
                ids = data.filter(m => isFree(m) && textOk(m)).map(m => m.id).filter(id => !AI_OR_SKIP.test(id));
                // Yalnız OpenRouter'ın CANLI listesinde bulunan modeller gösterilir (eski sabit liste kaldırıldı: var olmayan modeller 404 veriyordu).
                if (!ids.includes('openrouter/free')) ids.push('openrouter/free');
                ids = Array.from(new Set(ids)).sort((a, b) => aiOrScore(b) - aiOrScore(a) || a.localeCompare(b));
            } else {
                const BAD = /whisper|orpheus|guard|tts|embed|safeguard|moderation|ocr|rerank|image|audio|transcri|dall|sora/i;
                let rows = data;
                if (prov === 'mistral') rows = data.filter(m => !m.capabilities || m.capabilities.completion_chat !== false);
                ids = Array.from(new Set(rows.map(m => m.id).filter(id => !BAD.test(id))));
                const rank = {
                    groq: n => (/gpt-oss-120b/.test(n) ? 0 : /kimi-k2/.test(n) ? 1 : /llama-3\.3-70b/.test(n) ? 2 : /qwen/.test(n) ? 3 : 4),
                    mistral: n => (/codestral/.test(n) ? 0 : /large/.test(n) ? 1 : /devstral/.test(n) ? 2 : /medium/.test(n) ? 3 : /small/.test(n) ? 4 : 5),
                    cerebras: n => (/gpt-oss-120b/.test(n) ? 0 : /qwen.*(235|480)|glm/.test(n) ? 1 : /llama.*(70b|3\.3)/.test(n) ? 2 : 3)
                }[prov];
                if (rank) ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
                else if (prov === 'huggingface') ids = ids.filter(id => !AI_OR_SKIP.test(id)).sort((a, b) => aiOrScore(b) - aiOrScore(a) || a.localeCompare(b)).slice(0, 60);
                else ids.sort((a, b) => a.localeCompare(b));
                if (prov === 'ollama' && !ids.length) throw new Error('Ollama çalışıyor ama kurulu model yok. Terminalde şunu çalıştır: ollama pull qwen2.5-coder');
            }
            return ids;
        }
        /* OpenRouter ücretsiz modelleri: kodlama yeteneğine göre puan (yüksek = daha iyi). Bilinmeyenler model boyutuna göre sıralanır. */
        const AI_OR_SKIP = /guard|safety|lyria|embed|tts|whisper|image|audio|moderation|rerank|-vl\b|vision|\bvl\b|1b-|-1b|1\.2b|3b-|-3b/i;
        function aiOrScore(id) {
            const n = String(id).toLowerCase();
            const T = [[/kimi-k2/, 100], [/qwen3-coder/, 99], [/deepseek/, 96], [/glm-?(4\.[5-9]|5)/, 94], [/gpt-oss-120b/, 92], [/minimax/, 91], [/nemotron-3-ultra/, 90],
                [/laguna-m/, 89], [/devstral/, 88], [/qwen3-(235b|next|max)/, 86], [/nemotron-3-super/, 85], [/hermes-3-llama-3\.1-405b/, 82], [/llama-4/, 80],
                [/north-mini-code/, 78], [/llama-3\.3-70b/, 77], [/gemma-4-31b|gemma-3-27b/, 75], [/mistral-(small|large|medium)|mixtral/, 72], [/gpt-oss-20b/, 70],
                [/laguna-xs/, 69], [/gemma-4-26b/, 68], [/openrouter\/free/, 60], [/nemotron-3-nano|qwen/, 62]];
            for (const t of T) if (t[0].test(n)) return t[1];
            const m = /(\d+(?:\.\d+)?)b/.exec(n);
            return 30 + Math.min(m ? parseFloat(m[1]) : 20, 120) / 6 + (/cod(er|e)/.test(n) ? 4 : 0);
        }
        /* Cevap vermeyen modeller 6 saat boyunca listede alta alınır */
        function aiBadGet(prov) {
            try {
                const o = JSON.parse(localStorage.getItem('codestudio_aibad_' + prov) || '{}') || {}, now = Date.now();
                Object.keys(o).forEach(k => { if (now - o[k] > 21600000) delete o[k]; });
                return o;
            } catch (e) { return {}; }
        }
        function aiBadSet(prov, model, bad) {
            const o = aiBadGet(prov);
            if (bad) o[model] = Date.now(); else if (o[model]) delete o[model]; else return;
            try { localStorage.setItem('codestudio_aibad_' + prov, JSON.stringify(o)); } catch (e) {}
        }
        function aiOrder(prov, list) {
            const bad = aiBadGet(prov);
            return list.filter(m => !bad[m]).concat(list.filter(m => bad[m]));
        }
        function aiAutoTryOn() { const c = document.getElementById('aiAutoTry'); return !c || c.checked; }
        function aiAutoTryChanged() { try { localStorage.setItem('codestudio_aiautotry', document.getElementById('aiAutoTry').checked ? '1' : '0'); } catch (e) {} }
        function aiFail(msg) { const e = new Error(msg); e.modelFail = true; return e; }
        function aiCurrentModel() {
            const sel = document.getElementById('aiModel');
            return (sel && sel.value) || AI_PROVIDERS[aiProv].defModel;
        }
        /* ---------------- GİZLİ BİLGİ TEMİZLEME: anahtar/token benzeri değerler AI'ye gönderilmeden silinir ---------------- */
        const SECRET_RES = [/github_pat_[A-Za-z0-9_]{20,}/g, /\bgh[pousr]_[A-Za-z0-9]{30,}/g, /\bAIza[0-9A-Za-z_\-]{30,}/g, /\bsk-[A-Za-z0-9_\-]{20,}/g, /\bgsk_[A-Za-z0-9]{20,}/g, /\bhf_[A-Za-z0-9]{30,}/g, /\bcsk-[A-Za-z0-9]{30,}/g,
            /\bAKIA[0-9A-Z]{16}\b/g, /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
            /\b((?:api[_-]?key|secret|token|passw(?:or)?d|pwd)["']?\s*[:=]\s*["'])([^"'\s]{16,})(["'])/gi];
        function aiRedact(text) {
            let n = 0, t = String(text == null ? '' : text);
            SECRET_RES.forEach((re, i) => { t = t.replace(re, (...m) => { n++; return i === SECRET_RES.length - 1 ? m[1] + '[GİZLİ]' + m[3] : '[GİZLİ-ANAHTAR]'; }); });
            return { text: t, n };
        }
        let aiRedactAt = 0;
        function aiRedactTurns(system, turns) {
            let total = 0;
            const sr = aiRedact(system); total += sr.n;
            const tt = turns.map(t => { const r = aiRedact(t.text); total += r.n; return r.n ? Object.assign({}, t, { text: r.text }) : t; });
            if (total && Date.now() - aiRedactAt > 8000) { aiRedactAt = Date.now(); toast(total + ' gizli görünen değer (anahtar/token/parola) AI\'ye gönderilmeden silindi'); }
            return { system: sr.text, turns: tt, n: total };
        }
        async function aiCallOnce(prov, key, model, system, turns, temperature, signal, meta) {
            const P = AI_PROVIDERS[prov];
            { const rd = aiRedactTurns(system, turns); system = rd.system; turns = rd.turns; }
            if (P.kind === 'gemini') {
                const j = await aiHttp(prov, 'POST', '/models/' + encodeURIComponent(model) + ':generateContent', key, {
                    systemInstruction: { parts: [{ text: system }] },
                    contents: turns.map(t => ({ role: t.role === 'model' ? 'model' : 'user', parts: (t.img ? [{ inlineData: { mimeType: t.img.mime, data: t.img.b64 } }] : []).concat([{ text: t.text }]) })),
                    generationConfig: { temperature }
                }, signal);
                if (!j || typeof j !== 'object') throw aiFail('AI sunucusu boş cevap verdi (model yoğun olabilir). Tekrar dene ya da başka model seç.');
                if (j.error && !j.candidates) throw aiFail('AI hata döndürdü: ' + String(j.error.message || j.error).slice(0, 160));
                const cand = j.candidates && j.candidates[0];
                const text = cand && cand.content && cand.content.parts ? cand.content.parts.map(p => p.text || '').join('') : '';
                if (!text) throw aiFail(j.promptFeedback && j.promptFeedback.blockReason ? 'İstek güvenlik nedeniyle engellendi (' + j.promptFeedback.blockReason + ').' : 'AI boş cevap verdi. Tekrar dene.');
                if (meta && typeof meta === 'object') {
                    const um = j.usageMetadata;
                    if (um && typeof um === 'object') {
                        meta.usage = {
                            prompt: Number(um.promptTokenCount || 0),
                            completion: Number(um.candidatesTokenCount || 0),
                            total: Number(um.totalTokenCount || ((um.promptTokenCount || 0) + (um.candidatesTokenCount || 0)))
                        };
                    }
                    if (cand && cand.finishReason === 'MAX_TOKENS') meta.truncated = true;
                }
                return text;
            }
            const j = await aiHttp(prov, 'POST', '/chat/completions', key, {
                model, temperature,
                messages: [{ role: 'system', content: system }].concat(turns.map(t => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.img ? [{ type: 'text', text: t.text }, { type: 'image_url', image_url: { url: 'data:' + t.img.mime + ';base64,' + t.img.b64 } }] : t.text })))
            }, signal);
            if (!j || typeof j !== 'object') throw aiFail('AI sunucusu boş cevap verdi (model yoğun olabilir). Başka bir model seç ya da "Otomatik deneme"yi aç.');
            if (j.error && !j.choices) throw aiFail('AI hata döndürdü: ' + String(j.error.message || j.error).slice(0, 160));
            const ch0 = j.choices && j.choices[0];
            const c = ch0 && ch0.message && ch0.message.content;
            const text = Array.isArray(c) ? c.map(x => x.text || '').join('') : (c || '');
            if (!text) throw aiFail('AI boş cevap verdi. Tekrar dene ya da başka bir model seç.');
            if (meta && typeof meta === 'object') {
                const u = j.usage;
                if (u && typeof u === 'object') {
                    meta.usage = {
                        prompt: Number(u.prompt_tokens || 0),
                        completion: Number(u.completion_tokens || 0),
                        total: Number(u.total_tokens || ((u.prompt_tokens || 0) + (u.completion_tokens || 0)))
                    };
                }
                if (ch0 && ch0.finish_reason === 'length') meta.truncated = true;
            }
            return text;
        }
        const aiSleep = ms => new Promise(r => setTimeout(r, ms));
        // Hata olursa yeniden dener; "Otomatik deneme" açıksa cevap vermeyen modelden sıradakine geçer (en fazla 8 model).
        // Geri dönüş: { text, model, tried:[cevap vermeyen modeller], usage, truncated }
        const aiDead = new Set();   // v104: bu oturumda 404 veren (bulunamayan) modeller bir daha denenmez
        async function aiCompleteOne(o, prov) {
            const key = await aiLoadKey(prov);
            if (!key) throw new Error('Önce AI anahtarını bağla.');
            const auto = aiAutoTryOn();
            let sel = o.model || aiCurrentModel();
            if (prov !== aiProv) { let sv = null; try { sv = localStorage.getItem('codestudio_aimodel_' + prov); } catch (e) {} sel = sv || ((aiModelsCache[prov] || [])[0]) || AI_PROVIDERS[prov].defModel; }
            const rest = (aiModelsCache[prov] || []).filter(m => m !== sel);
            let pool = auto ? aiOrder(prov, [sel].concat(rest)).slice(0, 8) : [sel];
            if (o.vision && AI_PROVIDERS[prov].kind !== 'gemini') {
                pool = aiOrder(prov, [sel].concat(rest)).filter(m => /vision|vl\b|-vl|llava|pixtral|gemma-3|llama-4|llama-3\.2-(11|90)b|gpt-4o|gpt-4\.1|gemini|claude|maverick|scout|molmo/i.test(m)).slice(0, 8);
                if (!pool.length) throw new Error('Bu sağlayıcının model listesinde fotoğraf okuyabilen model yok. AI sağlayıcısını Gemini yap (ücretsiz) ve tekrar dene.');
            }
            if (auto) { const live = pool.filter(m => !aiDead.has(prov + '|' + m)); if (live.length) pool = live; }
            const temp = o.temperature == null ? 0.4 : o.temperature;
            const extSig = o.signal || null;
            let lastErr = null; const tried = [];
            for (let i = 0; i < pool.length; i++) {
                if (extSig && extSig.aborted) { const ae = new Error('Durduruldu'); ae.name = 'AbortError'; throw ae; }
                const model = pool[i];
                if (i > 0 && o.onTry) { try { o.onTry(model, pool[i - 1]); } catch (x) {} }
                for (let attempt = 0; attempt < 2; attempt++) {
                    const ctl = new AbortController();
                    let userAbort = false;
                    const onExtAbort = () => { userAbort = true; try { ctl.abort(); } catch (x) {} };
                    if (extSig) {
                        if (extSig.aborted) { const ae = new Error('Durduruldu'); ae.name = 'AbortError'; throw ae; }
                        extSig.addEventListener('abort', onExtAbort, { once: true });
                    }
                    const to = setTimeout(() => ctl.abort(), auto ? ((aiBadGet(prov) || {})[model] ? (o && /^agent/.test(String(o.purpose || '')) ? 30000 : 20000) : (o && /^agent/.test(String(o.purpose || '')) ? 60000 : 45000)) : 90000);   // daha önce cevap vermeyen modele kısa süre
                    const ta = Date.now();
                    const meta = {};
                    try {
                        const text = await aiCallOnce(prov, key, model, o.system, o.turns, temp, ctl.signal, meta);
                        try { if (o.__tr) o.__tr.push({ p: prov, m: model, s: 'ok', ms: Date.now() - ta }); } catch (x0) {}
                        aiBadSet(prov, model, false);
                        return { text, model, tried: tried.slice(), usage: meta.usage || null, truncated: !!meta.truncated };
                    } catch (e) {
                        if (userAbort || (extSig && extSig.aborted)) { const ae = new Error('Durduruldu'); ae.name = 'AbortError'; throw ae; }
                        lastErr = e;
                        try { if (o.__tr) o.__tr.push({ p: prov, m: model, s: e.status || (e.name === 'AbortError' ? 408 : e.network ? 'net' : 'x'), ms: Date.now() - ta }); } catch (x1) {}
                        if (e.name === 'AbortError') { lastErr = new Error('Zaman aşımı: ' + model + ' cevap vermedi.'); lastErr.status = 408; }
                        const st = lastErr.status;
                        if (e.network) throw e;
                        if (st === 401 || st === 403) throw lastErr;
                        if (st === 400 && /anahtar/i.test(lastErr.message)) throw lastErr;
                        if (st >= 500 && attempt === 0 && !o.maxFails) { await aiSleep(2500); continue; }
                        const skip = e.modelFail || st === 408 || st === 429 || st === 404 || st === 402 || st === 400 || st === 422 || st >= 500;
                        if (!skip) throw lastErr;
                        aiBadSet(prov, model, true); tried.push(model);
                        if (st === 404) aiDead.add(prov + '|' + model);
                        if (!auto) throw lastErr;
                        if (st === 429 && i < pool.length - 1) await aiSleep(Math.min(3000, 700 * tried.length));   // kota dolu: art arda saldırma, kısa bekle
                        if (o.maxFails && tried.length >= o.maxFails) { i = pool.length; }   // sağlayıcı topluca çökmüş görünüyor: yedeğe geç
                        break;
                    } finally {
                        clearTimeout(to);
                        if (extSig) extSig.removeEventListener('abort', onExtAbort);
                    }
                }
            }
            if (lastErr && lastErr.status === 404) { try { aiListModels(prov, key).then(m => { if (m.length) { aiSetModels(prov, m); if (aiProv === prov) aiRefreshUi(); } }).catch(() => {}); } catch (x) {} }
            const er = new Error((lastErr && lastErr.message || 'AI cevap vermedi.') + (lastErr && lastErr.status === 429 ? '\nÜcretsiz kota doldu: 1 dakika bekleyip tekrar dene ya da ayarlardan ikinci bir ücretsiz sağlayıcı (OpenRouter/Groq) anahtarı ekle; otomatik yedeğe geçer.' : '') + (tried.length > 1 ? '\n(Denenen modeller: ' + tried.join(', ') + ')' : ''));
            er.status = lastErr && lastErr.status; er.network = !!(lastErr && lastErr.network); throw er;
        }
        // Seçili sağlayıcı tamamen cevapsız kalırsa (kota, kesinti, engel) bağlı OTHER ücretsiz sağlayıcılara geçer.
        // Kendi sunucu adresleri (Ollama/Özel) yedek olarak kullanılmaz: kodlar kullanıcının seçmediği bir adrese gitmesin.
        async function aiComplete0(o) {
            const prov = aiProv;
            const nOther = Object.keys(AI_PROVIDERS).filter(p => p !== prov && AI_PROVIDERS[p].group === 'free' && aiHasKeyMap[p]).length;
            const fbOn = nOther > 0 && aiAutoTryOn() && aiFallbackOn() && !o.noFallback;
            try { const r = await aiCompleteOne(fbOn ? Object.assign({}, o, { maxFails: 3 }) : o, prov); r.prov = prov; return r; }
            catch (e) {
                if (e.name === 'AbortError' || o.noFallback || !aiAutoTryOn() || !aiFallbackOn()) throw e;
                const others = Object.keys(AI_PROVIDERS).filter(p => p !== prov && AI_PROVIDERS[p].group === 'free' && aiHasKeyMap[p]);
                if (!others.length) throw e;
                const notes = [AI_PROVIDERS[prov].name + ': ' + String(e.message || '').split('\n')[0].slice(0, 120)];
                for (const p of others) {
                    if (o.onTry) { try { o.onTry(AI_PROVIDERS[p].name, AI_PROVIDERS[prov].name); } catch (x) {} }
                    try { const r = await aiCompleteOne(Object.assign({}, o, { model: undefined, maxFails: 2 }), p); r.prov = p; r.model = AI_PROVIDERS[p].name + ' · ' + r.model; r.fellBack = true; return r; }
                    catch (e2) { if (e2.name === 'AbortError') throw e2; notes.push(AI_PROVIDERS[p].name + ': ' + String(e2.message || '').split('\n')[0].slice(0, 120)); }
                }
                const er = new Error((e.message || 'AI cevap vermedi.') + '\n\nYedek sağlayıcılar da denendi:\n• ' + notes.join('\n• ')); er.status = e.status; er.network = e.network; throw er;
            }
        }

        function aiHistoryTurns() {
            const src = aiMsgs.filter(m => m.role === 'user' || m.role === 'model'), turns = [];
            src.forEach((m, i) => {
                if (m.role === 'user' && !(src[i + 1] && src[i + 1].role === 'model')) return;
                const last = turns[turns.length - 1];
                if (last && last.role === m.role) last.text += '\n\n' + m.text; else turns.push({ role: m.role, text: m.text });
            });
            while (turns.length && turns[0].role !== 'user') turns.shift();
            return turns.slice(-12);
        }

        function aiRefreshUi() {
            const P = AI_PROVIDERS[aiProv], has = aiHasKeyNow();
            aiBuildProviderSelect();
            document.getElementById('aiProvider').value = aiProv;
            document.getElementById('aiSteps').innerHTML = P.steps.map((t, i) =>
                '<li class="flex gap-2"><span class="shrink-0 w-5 h-5 rounded-full bg-pink-600 text-white text-[11px] flex items-center justify-center font-bold">' + (i + 1) + '</span><span>' + t + '</span></li>').join('');
            document.getElementById('aiProvNote').textContent = P.note;
            document.getElementById('aiHelp').open = !has;
            document.getElementById('aiKeyBox').classList.toggle('hidden', has);
            document.getElementById('aiReady').classList.toggle('hidden', !has);
            const sel = document.getElementById('aiModel');
            sel.classList.toggle('hidden', !has);
            const more = document.getElementById('aiConnMore'); if (more) { more.classList.toggle('hidden', has && !aiMoreOpen); const g = document.getElementById('aiGear'); if (g) g.setAttribute('aria-expanded', String(!more.classList.contains('hidden'))); }
            const br = document.getElementById('aiBaseRow'); if (br) { br.classList.toggle('hidden', !P.cfgBase); const bi = document.getElementById('aiBase'); if (bi && P.cfgBase && document.activeElement !== bi) bi.value = aiBase(aiProv); }
            const ki = document.getElementById('aiKey'); if (ki) ki.placeholder = P.keyOptional ? 'Anahtar (yoksa boş bırak)' : 'Anahtarı buraya yapıştır';
            sel.textContent = '';
            const base = aiModelsCache[aiProv] && aiModelsCache[aiProv].length ? aiModelsCache[aiProv] : [P.defModel];
            const bad = aiBadGet(aiProv), models = aiOrder(aiProv, base);
            let star = 0;
            models.forEach(n => {
                const o = document.createElement('option'); o.value = n;
                o.textContent = bad[n] ? '⚠ ' + n + ' (yanıt vermedi)' : (aiProv === 'openrouter' && star++ < 3 ? '★ ' + n : n);
                sel.appendChild(o);
            });
            let saved = null; try { saved = localStorage.getItem('codestudio_aimodel_' + aiProv); } catch (e) {}
            if (saved && models.includes(saved)) sel.value = saved;
            const at = document.getElementById('aiAutoTry');
            if (at) { let v = '1'; try { v = localStorage.getItem('codestudio_aiautotry') || '1'; } catch (e) {} at.checked = v !== '0'; }
            if (typeof aiRenderSuggest === 'function') aiRenderSuggest();
        }
        let aiMoreOpen = false;
        function aiToggleMore() { aiMoreOpen = !aiMoreOpen; aiRefreshUi(); }
        // Sağlayıcı listesi: ücretsiz katmanlar ve "kendi sunucun" ayrı gruplarda
        function aiBuildProviderSelect() {
            const sel = document.getElementById('aiProvider'); if (!sel || sel.dataset.built === '1') return;
            sel.dataset.built = '1'; sel.textContent = '';
            const labels = { gemini: 'Gemini ★', openrouter: 'OpenRouter', groq: 'Groq', mistral: 'Mistral', cerebras: 'Cerebras', huggingface: 'Hugging Face', ollama: 'Ollama (yerel)', custom: 'Özel adres' };
            [['free', 'Ücretsiz katman (anahtar gerekir)'], ['own', 'Kendi sunucun']].forEach(([g, title]) => {
                const og = document.createElement('optgroup'); og.label = title;
                Object.keys(AI_PROVIDERS).filter(k => AI_PROVIDERS[k].group === g).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = labels[k] || AI_PROVIDERS[k].name; og.appendChild(o); });
                sel.appendChild(og);
            });
        }
        function aiBaseApplyRead(prov) {
            const v = (document.getElementById('aiBase') || {}).value || AI_PROVIDERS[prov].base;
            const r = aiBaseCheck(v); if (r.err) return r;
            try { localStorage.setItem('codestudio_aibase_' + prov, r.url); } catch (e) {}
            return r;
        }
        async function aiBaseSave() {
            const prov = aiProv, r = aiBaseApplyRead(prov); if (r.err) return toast(r.err);
            document.getElementById('aiBase').value = r.url; toast('Adres kaydedildi');
            if (aiHasKeyNow()) { const key = await aiLoadKey(prov); if (key) aiListModels(prov, key).then(m => { if (m.length) { aiSetModels(prov, m); if (aiProv === prov) aiRefreshUi(); } }).catch(e => toast(e.message)); }
        }
        function aiFallbackOn() { const c = document.getElementById('aiFallback'); return !c || c.checked; }
        function aiFallbackChanged() { try { localStorage.setItem('codestudio_aifallback', document.getElementById('aiFallback').checked ? '1' : '0'); } catch (e) {} }
        function aiModelChanged() { try { localStorage.setItem('codestudio_aimodel_' + aiProv, document.getElementById('aiModel').value); } catch (e) {} }
        function aiSetModels(prov, list) {
            aiModelsCache[prov] = list;
            try { localStorage.setItem('codestudio_aimodels_' + prov, JSON.stringify(list.slice(0, 200))); } catch (e) {}
        }
        async function aiSetProvider(id) {
            if (!AI_PROVIDERS[id]) return;
            aiProv = id;
            try { localStorage.setItem('codestudio_aiprov', id); } catch (e) {}
            aiRefreshUi();
            if (aiHasKeyNow()) {
                const key = await aiLoadKey(id);
                if (key) aiListModels(id, key).then(m => { if (m.length) { aiSetModels(id, m); if (aiProv === id) aiRefreshUi(); } }).catch(() => {});
            }
        }
        async function aiConnect() {
            const inp = document.getElementById('aiKey'), btn = document.getElementById('aiKeyBtn'), prov = aiProv, P = AI_PROVIDERS[prov];
            let key = inp.value.trim();
            if (!key && P.keyOptional) key = 'local';
            if (!key) return toast('Önce anahtarı yapıştır');
            if (P.cfgBase) { const r = aiBaseApplyRead(prov); if (r.err) return toast(r.err); }
            btn.disabled = true; btn.textContent = 'Kontrol ediliyor...';
            try {
                const models = await aiListModels(prov, key);
                if (!models.length) throw new Error('Bu anahtarla kullanılabilir model bulunamadı.');
                await aiSaveKey(prov, key);
                aiKeyMem[prov] = key; aiHasKeyMap[prov] = true;
                aiSetModels(prov, models);
                inp.value = '';
                aiRefreshUi();
                aiRenderChat();
                toast('Bağlandı. Anahtar şifreli saklandı.');
            } catch (e) { toast(e.message || 'Bağlanılamadı'); }
            finally { btn.disabled = false; btn.textContent = 'Bağlan'; }
        }
        async function aiForgetKey() {
            if (!(await askConfirm('Anahtarı sil', AI_PROVIDERS[aiProv].name + ' anahtarı bu tarayıcıdan silinecek.', 'Sil'))) return;
            delete aiKeyMem[aiProv]; aiHasKeyMap[aiProv] = false;
            await idbDel(AI_PROVIDERS[aiProv].keyName, 'secure');
            aiRefreshUi();
            toast('Anahtar silindi');
        }
        var aiSugBusy = false, aiSugItems = [], aiSugSig = '', aiSugAt = 0, aiSugLoaded = false;
        async function aiInit() {
            for (const id of Object.keys(AI_PROVIDERS)) {
                aiHasKeyMap[id] = !!(await idbGet(AI_PROVIDERS[id].keyName, 'secure'));
                try { const c = JSON.parse(localStorage.getItem('codestudio_aimodels_' + id) || 'null'); if (Array.isArray(c) && c.length) aiModelsCache[id] = c; } catch (e) {}
            }
            try { aiMsgs = JSON.parse(localStorage.getItem('codestudio_aichat') || '[]') || []; } catch (e) { aiMsgs = []; }
            if (!Array.isArray(aiMsgs)) aiMsgs = [];
            aiMsgs = aiMsgs.filter(m => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string');
            try { const fb = document.getElementById('aiFallback'); if (fb) fb.checked = (localStorage.getItem('codestudio_aifallback') || '1') !== '0'; } catch (e) {}
            aiRefreshUi();
            aiRenderChat();
            if (aiHasKeyNow()) {
                const id = aiProv, key = await aiLoadKey(id);
                if (key) aiListModels(id, key).then(m => { if (m.length) { aiSetModels(id, m); if (aiProv === id) aiRefreshUi(); } }).catch(() => {});
            }
        }
        function aiSaveChat() {
            try { localStorage.setItem('codestudio_aichat', JSON.stringify(aiMsgs.filter(m => m.role !== 'error').slice(-40).map(m => ({ role: m.role, text: String(m.text).slice(0, 20000), shown: m.shown, via: m.via, tried: m.tried })))); } catch (e) {}
        }
        function aiNewChat() { aiArchiveCurrent(); aiMsgs = []; aiSaveChat(); aiRenderChat(); }

        function aiSystem() {
            const vite = has(project.files, 'package.json');
            return 'Sen CodeStudio mobil IDE\'sinin yapay zeka asistanısın. Kullanıcı kodlama bilmeyebilir; elektronik / Arduino / ESP32 mantığına aşinadır. Türkçe, kısa ve sade konuş; teknik terimleri basit anlat.\n' +
                'Kullanıcının projesinin dosyaları her mesajda "PROJE" bölümünde verilir; onları gerçekten oku.\n' +
                'KOD VERME KURALI: Bir dosyayı değiştirirsen ya da yeni dosya eklersen, o dosyanın TAM ve çalışır içeriğini bir kod bloğunda ver ve bloğun açılış satırına dosya yolunu şu biçimde yaz: ```jsx file:src/App.jsx (örnek). Parça ya da "..." kullanma; değişmeyen dosyaları tekrar verme.\n' +
                (vite ? 'Bu proje Vite + React projesi: normal import/export kullan, yeni bileşenleri src/ altında ayrı dosya yap.\n'
                      : 'Bu proje tarayıcı içinde çalışır: React JSX tek dosyada ise "import" kullanma, React\'i global (React.useState) kullan; stil için Tailwind sınıfları kullan; dosya sonunda ReactDOM.createRoot(document.getElementById("root")).render(<App />); olsun.\n') +
                AX_PROMPT.replace('@@LIBS@@', ckLibNames().join(', ')) + '\n' +
                'DOSYA İŞLEMLERİ: Dosya silmek, taşımak/yeniden adlandırmak ya da klasör açmak gerekirse ayrı bir ```ops bloğu yaz; her satır biri olsun: SIL yol | TASI eski -> yeni | KLASOR yol. Başka ne gerekiyorsa dosya bloklarıyla ver.\n' +
                'Kodun içine Türkçe açıklama satırları ekle. Cevabın sonunda neyi değiştirdiğini 1-3 maddeyle özetle. Emin olmadığın şeyi uydurma; gerekirse tek bir soru sor.' + gmChangeRules();
        }
        /* v105: oyun projelerinde AI, kullanıcının isteğinden uzaklaşıp başka bir oyun yazmasın */
        function gmChangeRules() {
            if (!project || !project.game) return '';
            const tid = project.game.tpl, note = (typeof GM_GENRE_NOTE !== 'undefined' && GM_GENRE_NOTE[tid]) || '';
            return '\nOYUN PROJESİ KURALLARI: Bu proje bir oyundur; game.js mevcut ÇALIŞAN oyundur. Kullanıcının son isteğini AYNEN yerine getir: yalnızca istenen değişikliği yap, istenmeyen mekanik/tema/düşman ekleme, oyunu başka bir türe ÇEVİRME (kullanıcı açıkça tür değiştirmeyi istemedikçe). Mevcut oyunun çalışan kontrol ve fizik kodunu koru, onun üzerine ekle. Dosyayı (game.js) her zaman TAM ver ve yalnızca ilgili dosyayı değiştir. İstek belirsizse tahmin edip başka oyun yazmak yerine tek kısa soru sor.' + (note ? ' Şu anki oyun türü: ' + note : '');
        }
        function aiContextText(opt) {
            const names = Object.keys(project.files);
            let out = (project.plan && project.plan.onay ? planPrompt(project.plan) + '\n' : '') + dvUsageDoc() + ufUsageDoc() + rnUsageDoc() + mlUsageDoc() + thUsageDoc() + gmUsageDoc() + gmStUsageDoc();
            if (opt ? opt.files : document.getElementById('aiCtxFiles').checked) {
              const axb = axFilesBlock();
              if (axb !== null) out += axb; else {
                const budget = 90000;
                const order = names.slice().sort((a, b) => (a === project.active ? -1 : b === project.active ? 1 : fileText(a).length - fileText(b).length));
                let used = 0; const skipped = [];
                out += 'PROJE: ' + project.name + '\nAçık dosya: ' + project.active + '\nDosya listesi: ' + names.join(', ') + '\n';
                if (Object.keys(project.bins || {}).length) out += 'Görseller: ' + Object.keys(project.bins).join(', ') + '\n';
                order.forEach(n => {
                    const t = fileText(n);
                    if (GM_HIDE.test(n)) return;
                    if (/(^|\/)package-lock\.json$/.test(n) || used + t.length > budget) { skipped.push(n); return; }
                    used += t.length;
                    out += '\n=== ' + n + ' ===\n' + AI_FENCE + '\n' + t + '\n' + AI_FENCE + '\n';
                });
                if (skipped.length) out += '\n(Uzunluk nedeniyle gönderilmeyen dosyalar: ' + skipped.join(', ') + ')\n';
              }
            }
            const sel = editor.getSelectedText();
            if (sel && sel.trim()) out += '\nKullanıcının editörde seçtiği kod (' + project.active + '):\n' + AI_FENCE + '\n' + sel.slice(0, 8000) + '\n' + AI_FENCE + '\n';
            if ((opt ? opt.err : document.getElementById('aiCtxErr').checked) && lastErrorText) out += '\nSon konsol hatası:\n' + AI_FENCE + '\n' + lastErrorText.slice(0, 3000) + '\n' + AI_FENCE + '\n';
            aiAttach.forEach(a => { out += '\nEkli dosya ' + a.name + ':\n' + AI_FENCE + '\n' + a.text + '\n' + AI_FENCE + '\n'; });
            return out;
        }
        function aiQuickText(k) {
            return ({
                explain: 'Bu projeyi (editörde kod seçiliyse sadece onu) kodlama bilmeyen birine, elektronik/Arduino benzetmeleriyle Türkçe, bölüm bölüm açıkla. Kod değiştirme.',
                fix: 'Projede hata var mı bak ve düzelt. Konsol hatası verildiyse onu çöz. Düzelttiğin dosyaları tam içerikle ver.',
                addButton: 'Mevcut tasarımı bozmadan ekrana yeni bir buton ve o butona basıldıkça artan bir sayaç ekle. Türkçe açıklama satırları ekle.',
                mcu: 'Bu uygulamayı elektronik / mikrodenetleyici mantığıyla analiz et: butonlar giriş, LED/röle çıkış, durumlar (state) nedir? Gerçek bir ESP32 veya Arduino ile konuşturmak için en kolay yol nedir, hangi satırları değiştirmeliyim? Kod değiştirme, sadece anlat.'
            })[k] || '';
        }
        function aiQuick(k) { aiSend(aiQuickText(k)); }
        async function aiAttachFiles(ev) {
            const list = Array.from(ev.target.files || []);
            ev.target.value = '';
            for (const f of list) {
                try {
                    const cv = await attToText(f);
                    if (cv) {
                        if (cv.err) { toast(f.name + ': ' + cv.err); continue; }
                        let t = cv.text, note = '';
                        if (t.length > ATT_MAX_CHARS) { t = t.slice(0, ATT_MAX_CHARS) + '\n[…kısaltıldı]'; note = ' (ilk ' + Math.round(ATT_MAX_CHARS / 1000) + ' bin karakter)'; }
                        aiAttach.push({ name: f.name, text: t }); toast('📎 ' + f.name + ' (' + cv.kind + ') metne çevrildi' + note);
                        continue;
                    }
                    if (f.size > 300000) { toast(f.name + ' çok büyük (en fazla 300 KB)'); continue; }
                    const t = decodeText(await f.arrayBuffer());
                    if (t === null) { toast(f.name + ' metin dosyası değil (desteklenenler: metin, PDF, DOCX, XLSX, PPTX)'); continue; }
                    aiAttach.push({ name: f.name, text: t });
                } catch (e) {}
            }
            aiRenderAttach();
        }
        function aiRenderAttach() {
            const box = document.getElementById('aiAttachList');
            box.textContent = '';
            aiAttach.forEach((a, i) => {
                const b = document.createElement('button');
                b.className = 'px-2 py-0.5 rounded-full bg-sky-600/30 text-sky-200 border border-sky-500/30';
                b.textContent = a.name + ' ✕';
                b.onclick = () => { aiAttach.splice(i, 1); aiRenderAttach(); };
                box.appendChild(b);
            });
        }
        async function aiSend(forcedText) {
            if (aiBusy) return;
            const inp = document.getElementById('aiInput');
            if (typeof forcedText !== 'string' && agentOn()) return agentRun(inp.value.trim());
            const userText = (typeof forcedText === 'string' ? forcedText : inp.value).trim();
            if (!userText) return toast('Bir şey yaz');
            if (!aiHasKeyNow()) return toast('Önce AI anahtarını bağla');
            AX.goal = userText; const ctx = aiContextText();
            const shown = userText + (aiAttach.length ? '\n[Ekler: ' + aiAttach.map(a => a.name).join(', ') + ']' : '');
            const turns = aiHistoryTurns();
            const pe = pickedEl;
            turns.push({ role: 'user', text: (ctx ? ctx + '\n\n' : '') + 'KULLANICI İSTEĞİ:\n' + userText + (pe ? '\n\n' + pickText(pe) : '') });
            aiMsgs.push({ role: 'user', text: userText, shown: pe ? shown + '\n[👆 Seçili öğe: ' + pickLabel(pe) + ']' : shown });
            if (pe) clearPick();
            if (typeof forcedText !== 'string') inp.value = '';
            aiAttach = []; aiRenderAttach();
            aiBusy = true; aiThink = ''; aiRenderChat(true);
            const sel0 = aiCurrentModel();
            try {
                const r = await aiComplete({ purpose: 'sohbet', system: aiSystem(), turns, temperature: 0.4, onTry: (m, prev) => { aiThink = prev + ' cevap vermedi → ' + m + ' deneniyor...'; aiRenderChat(true); } });
                aiMsgs.push({ role: 'model', text: r.text, rid: r.rid, via: r.model !== sel0 ? r.model : '', tried: r.tried && r.tried.length ? r.tried : undefined });
                try { const ps = aiParse(r.text); const nf = ps.filter(p => (p.t === 'code' && p.path) || p.t === 'ops').length, ny = ps.filter(p => p.t === 'code' && !p.path).length; aiQ('sohbet', nf ? 'dosya_onerisi' : ny ? 'yolsuz_kod' : 'metin', true, { rid: r.rid, files: nf, len: String(r.text).length }); } catch (x) {}
                if (r.model !== sel0) toast(r.model + ' ile cevaplandı (seçili model cevap vermedi)');
            } catch (e) {
                aiMsgs.push({ role: 'error', text: e.message || 'Bilinmeyen hata', retry: userText });
            } finally { aiBusy = false; aiThink = ''; aiSaveChat(); aiRefreshUi(); aiRenderChat(); }
        }
        let aiThink = '';
        function aiNextModel() {
            const prov = aiProv, cur = aiCurrentModel();
            aiBadSet(prov, cur, true);
            const list = aiOrder(prov, aiModelsCache[prov] || []), bad = aiBadGet(prov);
            const nxt = list.find(m => m !== cur && !bad[m]) || list.find(m => m !== cur);
            if (!nxt) return toast('Denenecek başka model yok');
            try { localStorage.setItem('codestudio_aimodel_' + prov, nxt); } catch (e) {}
            aiRefreshUi();
            toast('Model: ' + nxt);
        }
        // Hata mesajının altındaki düğmeler: kopyala / düzenle / tekrar gönder / sonraki model
        async function aiErrAct(i, act) {
            const m = aiMsgs[i];
            if (!m || m.role !== 'error') return;
            if (act === 'copyErr') return toast((await copyText(m.text)) ? 'Hata kopyalandı' : 'Kopyalanamadı');
            const u = aiMsgs[i - 1], hasU = u && u.role === 'user';
            const txt = hasU ? u.text : (m.retry || '');
            if (!txt) return toast('Tekrarlanacak mesaj bulunamadı');
            if (act === 'copy') return toast((await copyText(txt)) ? 'Mesaj kopyalandı' : 'Kopyalanamadı');
            if (aiBusy) return toast('AI şu an cevap yazıyor');
            aiMsgs.splice(hasU ? i - 1 : i, hasU ? 2 : 1);
            aiSaveChat();
            if (act === 'edit') {
                aiRenderChat();
                const inp = document.getElementById('aiInput'); inp.value = txt; inp.focus();
                toast('Mesaj kutuya konuldu; düzenleyip Gönder\'e bas');
                return;
            }
            if (act === 'next') aiNextModel();
            aiSend(txt);
        }

        // Cevabı metin ve kod bloklarına ayırır. file:yol bilgisi olan bloklar dosya kartı olur.
        function aiParse(text) {
            const parts = [], re = /```([^\n]*)\n([\s\S]*?)```/g;
            let last = 0, m;
            while ((m = re.exec(text))) {
                if (m.index > last) parts.push({ t: 'text', v: text.slice(last, m.index) });
                if (/^\s*ops\s*$/i.test(m[1])) { parts.push({ t: 'ops', list: aiParseOps(m[2]) }); last = re.lastIndex; continue; }
                if (/^\s*oku\s*$/i.test(m[1])) { parts.oku = (parts.oku || []).concat(String(m[2]).split('\n').map(x => x.trim().replace(/^[-*•]\s*/, '')).filter(Boolean).slice(0, 8)); last = re.lastIndex; continue; }
                if (/^\s*patch\b/i.test(m[1]) || (/file:/.test(m[1]) && /<<<<<<<[ \t]*SEARCH/.test(m[2]))) { const pf = /file:\s*([^\s`]+)/.exec(m[1]); parts.push({ t: 'patch', path: pf ? cleanPath(pf[1]) : '', edits: axParsePatch(m[2]) }); last = re.lastIndex; continue; }
                const fm = /file:\s*([^\s`]+)/.exec(m[1]);
                parts.push({ t: 'code', path: fm ? cleanPath(fm[1]) : '', lang: (m[1].split(/\s/)[0] || ''), v: m[2].replace(/\n$/, '') });
                last = re.lastIndex;
            }
            if (last < text.length) parts.push({ t: 'text', v: text.slice(last) });
            return axResolveParts(parts);
        }
        function aiApplyFiles(list, opt) {
            // 1) doğrulama (hiçbir şey değişmeden)
            const bad = [], seen = new Map(), lower = {};
            Object.keys(project.files).forEach(k => { lower[k.toLowerCase()] = k; });
            (list || []).forEach(f => {
                if (!f || !f.path) return;
                const p = opPath(f.path);
                if (!p) { bad.push(String(f.path).slice(0, 40) + ' (geçersiz yol)'); return; }
                if (typeof f.v !== 'string') { bad.push(p + ' (içerik yok)'); return; }
                const vd = FILE_POLICY.verdict(p);
                if (vd === 'deny') { bad.push(p + ' (korumalı)'); return; }
                if (vd === 'crit' && has(project.files, p) && !f.approved) { bad.push(p + ' (kritik dosya: onay gerekli)'); return; }
                if (f.v.length > FILE_POLICY.maxChars) { bad.push(p + ' (çok büyük)'); return; }
                if (!has(project.files, p) && lower[p.toLowerCase()]) { bad.push(p + ' (büyük/küçük harf farkıyla ' + lower[p.toLowerCase()] + ' ile çakışıyor)'); return; }
                if (!has(project.files, p) && pathConflict(project.files, p)) { bad.push(p + ' (klasörle çakışıyor)'); return; }
                seen.set(p, Object.assign({}, f, { path: p }));   // aynı yol tekrarlanırsa sonuncusu geçerli
            });
            const items = Array.from(seen.values());
            try { aiQ('uygulama', bad.length ? 'dogrulama_reddi' : 'uygulandi', !bad.length, { files: items.length, bad: bad.slice(0, 4).map(x => (/\(([^)]*)\)\s*$/.exec(x) || [0, 'diger'])[1]).join('|') }); } catch (x) {}
            if (items.length > FILE_POLICY.maxFiles) { toast('Tek seferde en fazla ' + FILE_POLICY.maxFiles + ' dosya uygulanır'); return; }
            if (!items.length) { if (bad.length) toast('Uygulanamadı: ' + bad.slice(0, 3).join(', ')); return; }
            snapshotVersion(window.__verLabel ? 'Öncesi: ' + window.__verLabel : 'AI değişikliğinden önce');
            window.__verLabel = '';
            // 2) uygulama: hata olursa hepsi geri alınır
            const group = [];
            const setText = (p, v) => { if (sessions[p]) sessions[p].getDocument().setValue(v); else project.files[p] = v; };
            try {
                items.forEach(f => {
                    const old = has(project.files, f.path) ? project.files[f.path] : null;
                    group.push({ path: f.path, old });
                    setText(f.path, f.v + '\n');
                });
            } catch (e) {
                group.slice().reverse().forEach(g => { try { if (g.old === null) { delete project.files[g.path]; aiKillSession(g.path); } else setText(g.path, g.old); } catch (x) {} });
                renderFiles(); toast('Dosyalar uygulanamadı, geri alındı: ' + (e.message || e)); return;
            }
            aiUndoStack.push(group);
            const first = items.find(f => has(project.files, f.path));
            renderFiles();
            if (first) switchFile(first.path);
            scheduleSave();
            runOrCompileCode({ manual: false });
            toast(items.length + ' dosya uygulandı' + (bad.length ? ' · atlanan: ' + bad.slice(0, 2).join(', ') + (bad.length > 2 ? ' …' : '') : ''));
            if (opt && opt.check) aiPostCheck(items.map(f => f.path));
        }
        function aiUndoApply() {
            const g = aiUndoStack.pop();
            if (!g) return toast('Geri alınacak AI değişikliği yok');
            try { aiQ('uygulama', 'geri_alindi', false, { files: g.length }); } catch (x) {}
            g.forEach(e => {
                if (e.old === null) {
                    delete project.files[e.path];
                    if (sessions[e.path]) { try { sessions[e.path].destroy(); } catch (x) {} delete sessions[e.path]; }
                } else if (sessions[e.path]) sessions[e.path].getDocument().setValue(e.old);
                else project.files[e.path] = e.old;
            });
            const names = Object.keys(project.files);
            if (!has(project.files, project.active)) project.active = names[0];
            switchFile(project.active);
            scheduleSave();
            runOrCompileCode({ manual: false });
            toast('Son AI değişikliği geri alındı');
        }
        function aiRenderChat(thinking) {
            const box = document.getElementById('aiChat');
            if (!box) return;
            box.textContent = '';
            if (!aiMsgs.length && !thinking) {
                const d = document.createElement('div');
                d.className = 'text-gray-500';
                d.textContent = 'Merhaba! Ne yapmak istediğini yaz ya da yukarıdaki kısayollardan birine bas. Proje dosyalarını görürüm; kodu yazınca "Uygula" ile projene işlersin.';
                box.appendChild(d);
            }
            aiMsgs.forEach(m => {
                if (m.role === 'check') { box.appendChild(aiCheckRow(m, aiMsgs.indexOf(m))); return; }
                const wrap = document.createElement('div');
                if (m.role === 'user') {
                    wrap.className = 'ml-6 bg-sky-600/25 border border-sky-500/30 rounded-lg p-2 text-gray-100 whitespace-pre-wrap break-words';
                    wrap.textContent = m.shown || m.text;
                } else if (m.role === 'error') {
                    wrap.className = 'bg-red-900/30 border border-red-500/40 rounded-lg p-2 text-red-300 space-y-2';
                    const et = document.createElement('div'); et.className = 'whitespace-pre-wrap break-words'; et.textContent = m.text; wrap.appendChild(et);
                    const row = document.createElement('div'); row.className = 'flex flex-wrap gap-1.5 text-[11px]';
                    const ei = aiMsgs.indexOf(m);
                    [['📋 Mesajı kopyala', 'copy', 'aiErrCopy'], ['✏️ Düzenle', 'edit', 'aiErrEdit'], ['🔁 Tekrar gönder', 'resend', 'aiErrResend'], ['⏭ Sonraki modelle dene', 'next', 'aiErrNext'], ['Hatayı kopyala', 'copyErr', 'aiErrCopyErr']].forEach(b => {
                        const bt = document.createElement('button');
                        bt.className = 'px-2 py-1 rounded bg-black/30 border border-red-400/30 text-red-100 hover:bg-black/50';
                        bt.textContent = b[0]; bt.dataset.act = b[1]; bt.id = b[2] + ei;
                        bt.onclick = () => aiErrAct(ei, b[1]);
                        row.appendChild(bt);
                    });
                    wrap.appendChild(row);
                } else {
                    wrap.className = 'mr-2 space-y-2';
                    const parts = aiParse(m.text), files = [];
                    parts.forEach(p => {
                        if (p.t === 'text') {
                            if (!p.v.trim()) return;
                            const d = document.createElement('div');
                            d.className = 'text-gray-200 whitespace-pre-wrap break-words';
                            d.textContent = p.v.trim();
                            wrap.appendChild(d);
                        } else if (p.t === 'ops') {
                            if (!p.list.length) return;
                            const card = document.createElement('div'); card.className = 'border border-amber-500/40 rounded-lg overflow-hidden';
                            const head = document.createElement('div'); head.className = 'flex items-center justify-between bg-vscode-header px-2 py-1.5 gap-2';
                            const ti = document.createElement('span'); ti.className = 'text-[11px] text-amber-300'; ti.textContent = 'Dosya işlemleri (' + p.list.length + ')'; head.appendChild(ti);
                            const bt = document.createElement('button'); bt.className = 'px-2 py-0.5 rounded text-white bg-amber-600 hover:bg-amber-500'; bt.textContent = 'Uygula'; bt.onclick = () => aiApplyOpsUi(p.list); head.appendChild(bt);
                            const body = document.createElement('div'); body.className = 'p-2 text-[11px] font-mono text-gray-300 bg-black/40 space-y-0.5';
                            p.list.forEach(o => { const d = document.createElement('div'); d.textContent = aiOpLabel(o); body.appendChild(d); });
                            card.appendChild(head); card.appendChild(body); wrap.appendChild(card);
                        } else {
                            const card = document.createElement('div');
                            card.className = 'border border-vscode-border rounded-lg overflow-hidden';
                            const head = document.createElement('div');
                            head.className = 'flex items-center justify-between bg-vscode-header px-2 py-1.5 gap-2';
                            const title = document.createElement('span');
                            title.className = 'font-mono text-[11px] text-sky-300 truncate';
                            const exists = p.path && has(project.files, p.path);
                            title.textContent = p.path ? p.path + (p.patch ? '  · yama (' + p.patch + ' değişiklik)' : exists ? '  · güncellenecek' : '  · yeni dosya') : (p.lang || 'kod');
                            head.appendChild(title);
                            const btns = document.createElement('span');
                            btns.className = 'flex gap-1.5 shrink-0';
                            const mk = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'px-2 py-0.5 rounded text-white ' + cls; b.textContent = label; b.onclick = fn; btns.appendChild(b); };
                            if (p.path) { files.push(p); mk('Uygula', 'bg-emerald-600 hover:bg-emerald-500', async () => aiApplyFiles(await FILE_POLICY.gate([p]), { check: true })); }
                            else mk('Açık dosyaya', 'bg-emerald-600 hover:bg-emerald-500', async () => {
                                if (await askConfirm('Dosyayı değiştir', baseOf(project.active) + ' dosyasının tamamı bu kodla değiştirilsin mi?', 'Değiştir')) aiApplyFiles(await FILE_POLICY.gate([{ path: project.active, v: p.v }]), { check: true });
                            });
                            mk('Kopyala', 'bg-vscode-border hover:bg-gray-600', async () => toast((await copyText(p.v)) ? 'Kopyalandı' : 'Kopyalanamadı'));
                            head.appendChild(btns);
                            const pre = document.createElement('pre');
                            pre.className = 'p-2 text-[11px] font-mono text-gray-300 overflow-x-auto max-h-40 bg-black/40';
                            pre.textContent = p.v.split('\n').slice(0, 12).join('\n') + (p.v.split('\n').length > 12 ? '\n… (' + p.v.split('\n').length + ' satır)' : '');
                            card.appendChild(head); card.appendChild(pre);
                            wrap.appendChild(card);
                        }
                    });
                    if (files.length > 1) {
                        const all = document.createElement('button');
                        all.className = 'w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium';
                        all.textContent = 'Hepsini uygula (' + files.length + ' dosya)';
                        all.onclick = async () => aiApplyFiles(await FILE_POLICY.gate(files), { check: true });
                        wrap.appendChild(all);
                    }
                    if (m.via) {
                        const cap = document.createElement('div');
                        cap.className = 'text-[11px] text-amber-300/90';
                        cap.textContent = '↪ ' + m.via + ' ile cevaplandı' + (m.tried && m.tried.length ? ' (' + m.tried.join(', ') + ' cevap vermedi)' : '');
                        wrap.appendChild(cap);
                    }
                    wrap.appendChild(aiRateRow(m, aiMsgs.indexOf(m)));
                }
                box.appendChild(wrap);
            });
            if (thinking) {
                const d = document.createElement('div');
                d.className = 'text-pink-300 animate-pulse';
                d.textContent = 'AI yazıyor...' + (aiThink ? ' ' + aiThink : '');
                box.appendChild(d);
            }
            box.scrollTop = box.scrollHeight;
        }
        document.getElementById('aiInput').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); aiSend(); } });
        aiInit();