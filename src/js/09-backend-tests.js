        /* ---------------- v91: sunucu fonksiyonu (Supabase Edge Function) ---------------- */
        const EF_HEAD = [
            "// CodeStudio — Supabase Edge Function \"@NAME@\".",
            "// Bu kod SUNUCUDA çalışır: gizli anahtarlar burada (Secrets) durur, uygulamaya ASLA girmez.",
            "const CORS = {",
            "  'Access-Control-Allow-Origin': '*',",
            "  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',",
            "  'Access-Control-Allow-Methods': 'POST, OPTIONS',",
            "};",
            "function json(body: unknown, status = 200): Response {",
            "  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });",
            "}",
            "Deno.serve(async (req: Request): Promise<Response> => {",
            "  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });",
            "  if (req.method !== 'POST') return json({ hata: 'Yalnız POST kabul edilir.' }, 405);",
            "  let girdi: Record<string, unknown>;",
            "  try { girdi = await req.json(); } catch (_) { return json({ hata: 'Geçersiz istek.' }, 400); }",
            "  if (JSON.stringify(girdi).length > 50000) return json({ hata: 'İstek çok büyük.' }, 413);",
            "  try {"
        ].join('\n') + '\n';
        const EF_TAIL = [
            "  } catch (e) {",
            "    console.error('@NAME@ hatası:', e);",
            "    return json({ hata: 'Sunucuda bir sorun oluştu.' }, 500);",
            "  }",
            "});"
        ].join('\n') + '\n';
        const EF_TPL = {
            'dis-api': {
                label: 'Dış servis (gizli anahtarı sunucuda sakla)', secrets: ['DIS_API_ANAHTARI', 'DIS_API_ADRES'],
                body: [
                    "    const anahtar = Deno.env.get('DIS_API_ANAHTARI');",
                    "    const adres = Deno.env.get('DIS_API_ADRES'); // örn. https://api.ornek.com/v1/islem — adresi uygulamadan ALMA (güvenlik)",
                    "    if (!anahtar || !adres) return json({ hata: 'Sunucu ayarı eksik: DIS_API_ANAHTARI ve DIS_API_ADRES gizli değerlerini ekle.' }, 500);",
                    "    const ctl = new AbortController();",
                    "    const zaman = setTimeout(() => ctl.abort(), 20000);",
                    "    const r = await fetch(adres, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + anahtar }, body: JSON.stringify(girdi), signal: ctl.signal });",
                    "    clearTimeout(zaman);",
                    "    const metin = await r.text();",
                    "    return new Response(metin, { status: r.status, headers: { ...CORS, 'Content-Type': r.headers.get('Content-Type') || 'application/json' } });"
                ].join('\n') + '\n'
            },
            'hesap': {
                label: 'Sunucuda hesapla (örnek: sepet toplamı)', secrets: [],
                body: [
                    "    // ÖRNEK: sepet toplamı. Kendi hesabınla değiştir; gelen veriyi HER ZAMAN doğrula.",
                    "    const kalemler = Array.isArray(girdi.kalemler) ? (girdi.kalemler as Array<Record<string, unknown>>) : null;",
                    "    if (!kalemler || kalemler.length < 1 || kalemler.length > 200) return json({ hata: 'kalemler listesi gerekli (1-200 eleman).' }, 400);",
                    "    let ara = 0;",
                    "    for (const k of kalemler) {",
                    "      const adet = Number(k.adet), fiyat = Number(k.fiyat);",
                    "      if (!Number.isFinite(adet) || !Number.isFinite(fiyat) || adet <= 0 || adet > 1000 || fiyat < 0 || fiyat > 1e7) return json({ hata: 'Geçersiz adet ya da fiyat.' }, 400);",
                    "      ara += adet * fiyat;",
                    "    }",
                    "    const kdv = Math.round(ara * 0.2 * 100) / 100;",
                    "    return json({ ara: Math.round(ara * 100) / 100, kdv, toplam: Math.round((ara + kdv) * 100) / 100 });"
                ].join('\n') + '\n'
            },
            'skor': {
                label: 'Güvenli skor kaydı (hile sınırlı, oyunlar için)', secrets: [],
                body: [
                    "    const MAX_SKOR = 100000; // oyununun ulaşabileceği makul en yüksek skor; üstü hile sayılır",
                    "    const oyun = String(girdi.oyun ?? '').slice(0, 40);",
                    "    const ad = String(girdi.ad ?? 'Oyuncu').replace(/[<>&\"]/g, '').trim().slice(0, 14) || 'Oyuncu';",
                    "    const skor = Math.floor(Number(girdi.skor));",
                    "    if (!/^[a-z0-9._-]+$/i.test(oyun)) return json({ hata: 'Geçersiz oyun.' }, 400);",
                    "    if (!Number.isFinite(skor) || skor <= 0 || skor > MAX_SKOR) return json({ hata: 'Geçersiz skor.' }, 400);",
                    "    const url = Deno.env.get('SUPABASE_URL');",
                    "    const anahtar = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); // Supabase bu ikisini fonksiyona kendisi verir",
                    "    if (!url || !anahtar) return json({ hata: 'Sunucu ayarı eksik.' }, 500);",
                    "    const r = await fetch(url + '/rest/v1/skorlar', { method: 'POST', headers: { apikey: anahtar, Authorization: 'Bearer ' + anahtar, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ data: { oyun, ad, skor } }) });",
                    "    if (!r.ok) return json({ hata: 'Kayıt yapılamadı.' }, 502);",
                    "    return json({ tamam: true });"
                ].join('\n') + '\n'
            }
        };
        const EF_SCORE_SQL = '-- Skor tablosuna doğrudan yazmayı kapatır: skorlar yalnız sunucu fonksiyonu üzerinden eklenir (herkes yine okuyabilir).\n-- Supabase > SQL Editor içine yapıştırıp Run de.\ndrop policy if exists "skorlar_insert" on public.skorlar;\n';
        function efValidName(n) { return /^[a-z][a-z0-9-]{1,39}$/.test(String(n || '')); }
        function efSource(tpl, name) { const t = EF_TPL[tpl]; return (EF_HEAD + t.body + EF_TAIL).replace(/@NAME@/g, name); }
        function efReadme(tpl, name) {
            const t = EF_TPL[tpl];
            return '# Sunucu fonksiyonu: ' + name + '\n\nBu fonksiyon Supabase sunucusunda çalışır. Gizli değerler uygulamaya değil, sunucuya konur.\n\n## Kurulum (bir kez)\n1. supabase.com → projen → sol menüden **Edge Functions** → **Deploy a new function** → **Via Editor**.\n2. Fonksiyon adı olarak tam şunu yaz: `' + name + '`\n3. `index.ts` dosyasının içeriğini kopyalayıp editöre yapıştır → **Deploy**.\n   (İstersen komut satırıyla: `supabase functions deploy ' + name + '`)\n' +
                (t.secrets.length ? '4. **Edge Functions → Secrets** bölümünde şu gizli değerleri ekle: ' + t.secrets.map(x => '`' + x + '`').join(', ') + '.\n' : '4. Bu fonksiyon için elle gizli değer eklemen gerekmez.\n') +
                (tpl === 'skor' ? '5. Supabase **SQL Editor**\'de `veri/skor-guvenli.sql` dosyasını çalıştır (skor tablosuna doğrudan yazmayı kapatır; yazma yalnız bu fonksiyondan geçer).\n6. `index.ts` içindeki `MAX_SKOR` değerini oyununun ulaşabileceği makul en yüksek skora göre ayarla; ardından fonksiyonu yeniden Deploy et.\n' : '') +
                '\n## Uygulamada kullanım\n```js\nconst cevap = await CSData.fn("' + name + '", { /* gönderilecek veri */ });\n```\n' + (tpl === 'skor' ? 'Oyun motoru skoru bu fonksiyona kendisi gönderir; ayrıca kod yazmana gerek yok.\n' : '') +
                '\n## Sorun giderme\n- **401 / "giriş yapman gerekiyor"**: fonksiyon ayarlarında **Verify JWT** seçeneğini kapat (yeni tip "publishable" anahtarlar JWT değildir).\n- **404**: fonksiyonu Deploy etmedin ya da adı farklı.\n- Ücretsiz planın aylık çağrı sınırı vardır; güncel sınırı Supabase fiyat sayfasından kontrol et.\n- Gizli anahtarı ASLA `cs-config.js` ya da uygulama koduna yazma.\n';
        }
        function dvFnRender() {
            const d = dvSt(), box = $('dvFnBox'); if (!box) return;
            box.classList.toggle('hidden', dvMode() !== 'supabase');
            const l = $('dvFnList'); if (l) l.textContent = d && d.fns && d.fns.length ? 'Projede: ' + d.fns.map(f => f.name).join(', ') : '';
        }
        function dvFnAdd() {
            const d = dvSt(); if (!d || d.mode !== 'supabase') return dvMsg('Önce bulutu açıp "Projeye ekle" de.', true);
            const tpl = $('dvFnTpl').value, name = $('dvFnName').value.trim().toLowerCase();
            if (!EF_TPL[tpl]) return dvMsg('Bir tür seç.', true);
            if (!efValidName(name)) return dvMsg('Fonksiyon adı küçük harfle başlamalı; küçük harf, rakam ve - içerebilir (örn: skor-kaydet).', true);
            if (has(project.files, 'supabase/functions/' + name + '/index.ts')) return dvMsg('Bu adla bir fonksiyon zaten var; başka ad seç ya da dosyayı elle düzenle.', true);
            putFile('supabase/functions/' + name + '/index.ts', efSource(tpl, name)); putFile('supabase/functions/' + name + '/KURULUM.md', efReadme(tpl, name));
            d.fns = (d.fns || []).concat([{ name, tpl }]);
            if (tpl === 'skor') { d.scoreFn = name; putFile('veri/skor-guvenli.sql', EF_SCORE_SQL); putFile('cs-config.js', dvConfigSource(d)); }
            project.data = d; renderFiles(); scheduleSave(); dvRender();
            dvMsg('✓ Eklendi: supabase/functions/' + name + '/index.ts. Kurulum adımları için KURULUM.md dosyasını aç.', false);
            try { switchFile('supabase/functions/' + name + '/KURULUM.md'); } catch (e) {}
        }

        /* ---------------- v91: otomatik testler (AI yazar, uygulama içinde ve derleme öncesi çalışır) ---------------- */
        const TS_RE = /(^|\/)tests?\/.*\.test\.[cm]?js$/;
        function tsFiles() { return Object.keys(project.files).filter(n => TS_RE.test(n)); }
        function tsWorkerMain(P) {   // Worker içinde çalışır (DOM yok); kendi içinde eksiksiz olmalı
            var FILES = P.files, cache = {}, queue = [], stack = [], hooks = { be: [], ae: [], b: [], a: [] };
            function AErr(m) { var e = new Error(m); e.name = 'AssertionError'; return e; }
            function show(v) { try { return typeof v === 'string' ? JSON.stringify(v) : (typeof v === 'object' && v) ? JSON.stringify(v) : String(v); } catch (e) { return String(v); } }
            function deep(a, b, st) {
                if (st ? Object.is(a, b) : (a == b || (a !== a && b !== b))) return true;
                if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
                if (st && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
                if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
                if (a instanceof Map && b instanceof Map) { if (a.size !== b.size) return false; var ok = true; a.forEach(function (v, k) { if (!b.has(k) || !deep(v, b.get(k), st)) ok = false; }); return ok; }
                if (a instanceof Set && b instanceof Set) { if (a.size !== b.size) return false; var ok2 = true; a.forEach(function (v) { if (!b.has(v)) ok2 = false; }); return ok2; }
                if (Array.isArray(a) !== Array.isArray(b)) return false;
                var ka = Object.keys(a), kb = Object.keys(b); if (ka.length !== kb.length) return false;
                for (var i = 0; i < ka.length; i++) { if (!Object.prototype.hasOwnProperty.call(b, ka[i]) || !deep(a[ka[i]], b[ka[i]], st)) return false; }
                return true;
            }
            function expMatch(e, x) {
                if (x == null) return true;
                if (x instanceof RegExp) return x.test(String(e && e.message != null ? e.message : e));
                if (typeof x === 'function') { if (x.prototype !== undefined && e instanceof x) return true; if (Error.isPrototypeOf(x)) return false; return x(e) === true; }
                if (typeof x === 'object') return Object.keys(x).every(function (k) { return x[k] instanceof RegExp ? x[k].test(String(e && e[k])) : deep(e && e[k], x[k], true); });
                return true;
            }
            function mkAssert(strict) {
                function ok(v, m) { if (!v) throw AErr(m || 'Beklenen: doğru değer, gelen: ' + show(v)); }
                var A = function (v, m) { ok(v, m); };
                A.ok = ok;
                A.equal = function (a, b, m) { if (strict ? !Object.is(a, b) : !(a == b || (a !== a && b !== b))) throw AErr(m || show(a) + ' ile ' + show(b) + ' eşit değil'); };
                A.notEqual = function (a, b, m) { if (strict ? Object.is(a, b) : (a == b)) throw AErr(m || show(a) + ' ile ' + show(b) + ' eşit olmamalıydı'); };
                A.strictEqual = function (a, b, m) { if (!Object.is(a, b)) throw AErr(m || show(a) + ' !== ' + show(b)); };
                A.notStrictEqual = function (a, b, m) { if (Object.is(a, b)) throw AErr(m || show(a) + ' !== ' + show(b) + ' olmalıydı'); };
                A.deepEqual = function (a, b, m) { if (!deep(a, b, strict)) throw AErr(m || show(a) + ' ile ' + show(b) + ' aynı yapıda değil'); };
                A.notDeepEqual = function (a, b, m) { if (deep(a, b, strict)) throw AErr(m || 'Yapılar aynı olmamalıydı'); };
                A.deepStrictEqual = function (a, b, m) { if (!deep(a, b, true)) throw AErr(m || show(a) + ' ile ' + show(b) + ' aynı yapıda değil'); };
                A.notDeepStrictEqual = function (a, b, m) { if (deep(a, b, true)) throw AErr(m || 'Yapılar aynı olmamalıydı'); };
                A.throws = function (fn, x, m) { var t = false, err; try { fn(); } catch (e) { t = true; err = e; } if (!t) throw AErr(typeof x === 'string' ? x : (m || 'Hata fırlatması beklenirdi')); if (typeof x !== 'string' && !expMatch(err, x)) throw AErr(m || 'Fırlatılan hata beklenene uymadı: ' + String(err && err.message)); };
                A.doesNotThrow = function (fn, m) { try { fn(); } catch (e) { throw AErr('Hata fırlatılmamalıydı: ' + String(e && e.message)); } };
                A.rejects = async function (p, x, m) { var t = false, err; try { await (typeof p === 'function' ? p() : p); } catch (e) { t = true; err = e; } if (!t) throw AErr(typeof x === 'string' ? x : (m || 'Promise reddedilmeliydi')); if (typeof x !== 'string' && !expMatch(err, x)) throw AErr(m || 'Reddedilme nedeni beklenene uymadı: ' + String(err && err.message)); };
                A.doesNotReject = async function (p) { try { await (typeof p === 'function' ? p() : p); } catch (e) { throw AErr('Reddedilmemeliydi: ' + String(e && e.message)); } };
                A.match = function (s, re, m) { if (!(re instanceof RegExp) || !re.test(String(s))) throw AErr(m || show(s) + ' ' + String(re) + ' ile eşleşmedi'); };
                A.doesNotMatch = function (s, re, m) { if (re instanceof RegExp && re.test(String(s))) throw AErr(m || show(s) + ' eşleşmemeliydi'); };
                A.fail = function (m) { throw AErr(m || 'Başarısız'); };
                A.ifError = function (v) { if (v != null) throw AErr('Hata beklenmiyordu: ' + String(v && v.message || v)); };
                A.AssertionError = Error; A.strict = A;
                return A;
            }
            var assertLoose = mkAssert(false), assertStrict = mkAssert(true); assertLoose.strict = assertStrict;
            function prefix() { return stack.length ? stack.join(' › ') + ' › ' : ''; }
            function reg(name, opts, fn, skip) { if (typeof opts === 'function') { fn = opts; opts = {}; } opts = opts || {}; queue.push({ name: prefix() + name, fn: fn, skip: !!(skip || opts.skip || opts.todo || typeof fn !== 'function'), file: curFile, be: hooks.be.slice(), ae: hooks.ae.slice() }); }
            var curFile = '';
            function test(n, o, f) { reg(n, o, f); }
            test.skip = function (n, o, f) { reg(n, o, f, true); }; test.todo = function (n) { reg(n, {}, null, true); }; test.only = test; test.test = test;
            function describe(n, o, f) { if (typeof o === 'function') f = o; stack.push(n); try { if (typeof f === 'function') f(); } finally { stack.pop(); } }
            describe.skip = function () { }; describe.only = describe;
            var nodeTest = test; nodeTest.describe = describe; nodeTest.it = test; nodeTest.suite = describe;
            nodeTest.before = function (f) { hooks.b.push(f); }; nodeTest.after = function (f) { hooks.a.push(f); };
            nodeTest.beforeEach = function (f) { hooks.be.push(f); }; nodeTest.afterEach = function (f) { hooks.ae.push(f); };
            nodeTest.default = nodeTest;
            function norm(p) { var o = []; p.split('/').forEach(function (s) { if (s === '..') o.pop(); else if (s && s !== '.') o.push(s); }); return o.join('/'); }
            function resolve(from, spec) {
                var dir = from.indexOf('/') >= 0 ? from.slice(0, from.lastIndexOf('/') + 1) : '', base = norm(dir + spec), c = [base, base + '.js', base + '.mjs', base + '.cjs', base + '/index.js'];
                for (var i = 0; i < c.length; i++) if (Object.prototype.hasOwnProperty.call(FILES, c[i])) return c[i];
                return null;
            }
            function transform(src) {
                var tail = [], n = 0, used = false;
                src = src.replace(/^[ \t]*import\s+([^'";]+?)\s+from\s+['"]([^'"]+)['"][ \t]*;?/gm, function (m, what, spec) {
                    var id = '__m' + (n++), out = 'const ' + id + ' = require(' + JSON.stringify(spec) + ');', mm;
                    what = what.trim();
                    if ((mm = /^\*\s+as\s+(\w+)$/.exec(what))) return out + ' const ' + mm[1] + ' = ' + id + ';';
                    var def = /^(\w+)\s*(?:,\s*(.*))?$/.exec(what), rest = what;
                    if (def && !/^\{/.test(what)) { out += ' const ' + def[1] + ' = (' + id + ' && ' + id + '.__esModule) ? ' + id + '.default : ' + id + ';'; rest = def[2] || ''; }
                    if ((mm = /^\{([\s\S]*)\}$/.exec(rest.trim()))) out += ' const {' + mm[1].replace(/\b(\w+)\s+as\s+(\w+)/g, '$1: $2') + '} = ' + id + ';';
                    else if ((mm = /^\*\s+as\s+(\w+)$/.exec(rest.trim()))) out += ' const ' + mm[1] + ' = ' + id + ';';
                    return out;
                });
                src = src.replace(/^[ \t]*import\s+['"]([^'"]+)['"][ \t]*;?/gm, function (m, spec) { return 'require(' + JSON.stringify(spec) + ');'; });
                src = src.replace(/^([ \t]*)export\s+default\s+(async\s+)?(function|class)\s+(\w+)/gm, function (m, ind, as, kw, nm) { used = true; tail.push('exports.default = ' + nm + ';'); return ind + (as || '') + kw + ' ' + nm; });
                src = src.replace(/^([ \t]*)export\s+default\s+/gm, function (m, ind) { used = true; return ind + 'exports.default = '; });
                src = src.replace(/^([ \t]*)export\s+((?:async\s+)?function\*?\s+(\w+)|class\s+(\w+)|(?:const|let|var)\s+(\w+))/gm, function (m, ind, decl, f, c, v) { used = true; tail.push('exports.' + (f || c || v) + ' = ' + (f || c || v) + ';'); return ind + decl; });
                src = src.replace(/^[ \t]*export\s*\{([^}]*)\}\s*(?:from\s+['"]([^'"]+)['"])?[ \t]*;?/gm, function (m, list, from) {
                    used = true; var id = '__m' + (n++), o = from ? 'const ' + id + ' = require(' + JSON.stringify(from) + ');' : '';
                    list.split(',').forEach(function (p) { p = p.trim(); if (!p) return; var mm = /^(\w+)(?:\s+as\s+(\w+))?$/.exec(p); if (mm) tail.push('exports.' + (mm[2] || mm[1]) + ' = ' + (from ? id + '.' + mm[1] : mm[1]) + ';'); });
                    return o;
                });
                return (used ? 'Object.defineProperty(exports, "__esModule", { value: true });\n' : '') + src + '\n' + tail.join('\n');
            }
            function load(p) {
                if (cache[p]) return cache[p].exports;
                var m = { exports: {} }; cache[p] = m;
                var prev = curFile; curFile = p;
                try { new Function('module', 'exports', 'require', transform(FILES[p]))(m, m.exports, function (s) { return req(p, s); }); } finally { curFile = prev; }
                return m.exports;
            }
            function req(from, spec) {
                if (spec === 'node:test' || spec === 'test') return nodeTest;
                if (spec === 'node:assert' || spec === 'assert') return assertLoose;
                if (spec === 'node:assert/strict' || spec === 'assert/strict') return assertStrict;
                if (spec.charAt(0) !== '.') throw new Error('"' + spec + '" paketi testte kullanılamaz (yalnız node:test, node:assert ve proje dosyaları).');
                var p = resolve(from, spec); if (!p) throw new Error('"' + spec + '" dosyası bulunamadı (' + from + ' içinden).');
                return load(p);
            }
            function withTimeout(f, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('Zaman aşımı: ' + (ms / 1000) + ' sn içinde bitmedi')); }, ms); Promise.resolve().then(f).then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }
            async function main() {
                var results = [];
                P.tests.forEach(function (tf) { hooks.be = []; hooks.ae = []; try { load(tf); } catch (e) { results.push({ name: tf + ' (dosya yüklenemedi)', ok: false, err: String(e && e.message || e) }); } });
                try { for (var i = 0; i < hooks.b.length; i++) await withTimeout(hooks.b[i], 5000); } catch (e) { results.push({ name: 'before', ok: false, err: String(e && e.message || e) }); }
                for (var k = 0; k < queue.length; k++) {
                    var q = queue[k], t0 = Date.now();
                    if (q.skip) { results.push({ name: q.name, skip: true, ok: true, ms: 0 }); continue; }
                    try {
                        for (var a = 0; a < q.be.length; a++) await withTimeout(q.be[a], 5000);
                        await withTimeout(function () { return q.fn({ name: q.name, diagnostic: function () { }, skip: function () { } }); }, 5000);
                        for (var b = 0; b < q.ae.length; b++) await withTimeout(q.ae[b], 5000);
                        results.push({ name: q.name, ok: true, ms: Date.now() - t0 });
                    } catch (e) { results.push({ name: q.name, ok: false, ms: Date.now() - t0, err: String(e && e.message || e) }); }
                }
                try { for (var j = 0; j < hooks.a.length; j++) await withTimeout(hooks.a[j], 5000); } catch (e) { results.push({ name: 'after', ok: false, err: String(e && e.message || e) }); }
                if (!queue.length && !results.length) results.push({ name: 'Hiç test bulunamadı', ok: false, err: 'Test dosyalarında test("...", () => {...}) çağrısı yok.' });
                return results;
            }
            main().then(function (r) { postMessage({ done: true, results: r }); }, function (e) { postMessage({ done: true, results: [{ name: 'Çalıştırıcı', ok: false, err: String(e && e.message || e) }] }); });
        }
        function tsRun(opt) {   // -> Promise<{results}|{error}>
            return new Promise(resolve => {
                const tests = opt && opt.only ? tsFiles().filter(x => opt.only.includes(x)) : tsFiles(); if (!tests.length) return resolve({ error: 'Projede test yok (tests/*.test.js).' });
                const files = {}; Object.keys(project.files).forEach(n => { if (/\.(?:[cm]?js)$/.test(n) && n.indexOf('node_modules/') < 0) files[n] = String(fileText(n)); });
                let w, url, done = false;
                const fin = r => { if (done) return; done = true; try { w && w.terminate(); } catch (e) {} try { url && URL.revokeObjectURL(url); } catch (e) {} clearTimeout(tm); resolve(r); };
                const tm = setTimeout(() => fin({ error: 'Testler 20 saniyede bitmedi (sonsuz döngü olabilir); durduruldu.' }), 20000);
                try {
                    url = URL.createObjectURL(new Blob(['(' + tsWorkerMain.toString() + ')(' + JSON.stringify({ files, tests }) + ');'], { type: 'text/javascript' }));
                    w = new Worker(url);
                    w.onmessage = e => { if (e.data && e.data.done) fin({ results: e.data.results }); };
                    w.onerror = e => fin({ error: 'Çalıştırıcı hatası: ' + (e && e.message || 'bilinmiyor') });
                } catch (e) { fin({ error: 'Test ortamı açılamadı: ' + (e && e.message || e) }); }
            });
        }
        async function tsRunUi() {
            const out = $('prepTestOut'); if (!out) return; out.textContent = 'Testler çalışıyor…'; out.className = 'text-gray-300 whitespace-pre-wrap';
            const r = await tsRun();
            if (r.error) { out.textContent = r.error; out.className = 'text-amber-300 whitespace-pre-wrap'; return r; }
            const res = r.results, bad = res.filter(x => !x.ok), skip = res.filter(x => x.skip).length, pass = res.length - bad.length - skip;
            out.textContent = (bad.length ? '✗ ' + bad.length + ' test kaldı · ' : '✓ ') + pass + ' test geçti' + (skip ? ' · ' + skip + ' atlandı' : '') + (bad.length ? '\n' + bad.slice(0, 12).map(x => '• ' + x.name + ' → ' + x.err).join('\n') : '');
            out.className = (bad.length ? 'text-red-300' : 'text-emerald-300') + ' whitespace-pre-wrap'; out.dataset.bad = String(bad.length);
            return r;
        }
        function tsAskAi() {
            const f = project.files, esm = has(f, 'package.json') && /"type"\s*:\s*"module"/.test(f['package.json']) || !has(f, 'package.json');
            prepClose(); switchTab('ai');
            aiSend('Bu uygulama için otomatik testler yaz. KURALLAR: (1) Test edilebilir saf mantığı (hesaplama, doğrulama, listeleme, skor/puan, tarih/para biçimleme, durum geçişleri) DOM/ekran/fetch kodundan ayırıp src/mantik.js dosyasına taşı (gerekirse birden çok dosya) ve uygulama kodu bu dosyayı kullansın; görünümü ve özellikleri bozma. ' + (esm ? 'Dosyalarda ES modül (import/export) kullan.' : 'Dosyalarda CommonJS kullan; tarayıcıda da çalışsın diye dosyanın sonuna: if (typeof module !== "undefined") module.exports = { ... }; ekle.') + ' (2) tests/ klasörüne tests/mantik.test.js yaz: EN AZ 6 test; normal durumlar, sınır değerler (0, boş, çok büyük), hatalı girdi. (3) YALNIZ yerleşik "node:test" (test, describe) ve "node:assert/strict" kullan; jest, vitest, mocha ya da başka paket YASAK; testte DOM, window, localStorage, ağ çağrısı olmasın. (4) Her test küçük ve bağımsız olsun, test adları Türkçe olsun. (5) Yazdıktan sonra Hazırlık ekranındaki "Testleri çalıştır" ile kontrol edeceğimi söyle; testler derlemeden önce GitHub Actions\'ta da çalışır, o yüzden bilerek hata veren test bırakma.');
        }
        function tsStep() {   // GitHub Actions adımı (node kurulu olmalı)
            return [
                "      - name: Testler (tests/ klasörü varsa çalıştır)",
                "        shell: bash",
                "        run: |",
                "          if [ -d tests ] && find tests -name '*.test.*js' | grep -q .; then",
                "            node --test \"tests/**/*.test.*js\"",
                "          else",
                "            echo \"tests/ klasöründe test yok, atlandi.\"",
                "          fi",
                ""
            ].join('\n') + '\n';
        }

        /* ---------------- v92: bölüm temaları (game/stages.js) + adım adım oyun yolu ---------------- */
        const GM_ST_FILE = 'game/stages.js';
        const GM_ST_PRESET = [
            { title: 'Güneşli çayır', intro: 'Altınları topla, bombalardan kaç!', bg: 'gokyuzu', music: 'muzik_neseli' },
            { title: 'Gün batımı', intro: 'Hava kararıyor, hızlan!', bg: 'gokyuzu', tone: '#ff9a3c', toneA: 0.22, music: 'muzik_macera' },
            { title: 'Orman', intro: 'Ağaçların arasında dikkatli ol.', bg: 'gokyuzu', tone: '#1f7a3a', toneA: 0.25, music: 'muzik_macera' },
            { title: 'Karanlık mağara', intro: 'Her yer karanlık, bombalar yaklaşıyor.', bg: 'gokyuzu', tone: '#120a30', toneA: 0.5, music: 'muzik_gerilim' },
            { title: 'Yıldızlı zirve', intro: 'Son bölüm! Hepsini topla.', bg: 'uzay', music: 'muzik_zafer' }
        ];
        let gmStRows = [], gmStCard = true;
        function gmStClean(a) {
            const col = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9 ,.%]+\))$/, nm = /^[A-Za-z0-9_]{1,40}$/;
            return (Array.isArray(a) ? a : []).slice(0, 60).map(x => {
                const t = {}; if (!x || typeof x !== 'object') return t;
                if (typeof x.title === 'string' && x.title.trim()) t.title = x.title.trim().slice(0, 40);
                if (typeof x.intro === 'string' && x.intro.trim()) t.intro = x.intro.trim().slice(0, 90);
                if (typeof x.bg === 'string' && (nm.test(x.bg) || col.test(x.bg))) t.bg = x.bg;
                if (typeof x.tone === 'string' && col.test(x.tone)) { t.tone = x.tone; t.toneA = Math.max(0, Math.min(0.8, +x.toneA || 0.25)); }
                if (typeof x.music === 'string' && nm.test(x.music)) t.music = x.music;
                if (typeof x.scene === 'string' && nm.test(x.scene)) t.scene = x.scene;
                if (x.card === false) t.card = false;
                return t;
            });
        }
        function gmStSource(rows) {
            return '// game/stages.js: bölüm temaları (sırayla 1. bölüm, 2. bölüm…). CodeStudio "Oyun stüdyosu > ④ Bölümler"den yönetilir.\n// title = bölüm adı, intro = geçiş ekranı yazısı, bg = arka plan varlığı ya da renk (kodda g.stageBg("varsayılan") ile çizilir),\n// tone = tüm sahneye binen renk katmanı (toneA = 0-0.8 koyuluk), music = bölüm müziği, scene = bu bölüme özel sahne adı, card:false = geçiş ekranı yok.\nCSGame.setStageThemes([\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]);\n';
        }
        function gmStRead() {
            if (!has(project.files, GM_ST_FILE)) return { rows: [] };
            const m = /CSGame\.setStageThemes\((\[[\s\S]*\])\);?\s*$/.exec(String(fileText(GM_ST_FILE)).trim());
            if (!m) return { err: 'game/stages.js biçimi bozulmuş (CSGame.setStageThemes([...]); olmalı).' };
            try { const o = JSON.parse(m[1]); if (!Array.isArray(o)) throw 0; return { rows: gmStClean(o) }; } catch (e) { return { err: 'game/stages.js geçerli JSON değil; Sürüm geçmişinden eski hâline dönebilirsin.' }; }
        }
        function gmStGuess(js) {
            js = String(js || ''); let m;
            if ((m = /\.stages\(\s*(\d+)/.exec(js))) return Math.max(1, Math.min(60, +m[1]));
            if ((m = /\.stages\(\s*\[([^\]]*)\]/.exec(js))) return Math.max(1, Math.min(60, m[1].split(',').filter(x => x.trim()).length));
            if ((m = /(?:var|let|const)\s+BOLUMLER\s*=\s*\[([\s\S]*?)\n\s*\];/.exec(js))) { const n = (m[1].match(/name\s*:/g) || []).length; if (n) return Math.min(60, n); }
            return 0;
        }
        function gmStScenes() { const js = String(fileText('game.js') || ''), out = new Set(); js.replace(/\.scene\(\s*['"]([A-Za-z0-9_]{1,40})['"]/g, (m, n) => { out.add(n); return m; }); return Array.from(out); }
        function gmStWire() {
            if (!has(project.files, 'index.html')) return; const h = String(fileText('index.html')); if (/game\/stages\.js/.test(h)) return;
            if (/<script[^>]*src=["']game\.js["']/i.test(h)) putFile('index.html', h.replace(/(<script[^>]*src=["']game\.js["'])/i, '<script src="game/stages.js"><\/script>\n$1'));
            else putFile('index.html', h.replace(/<\/body>/i, '<script src="game/stages.js"><\/script>\n</body>'));
        }
        function gmStNeed(rows) {   // temalarda geçen hazır paket varlıkları/sesleri projeye ekle
            const ra = gmReadAssets(), rs = gmReadSounds(); let na = 0, ns = 0;
            if (ra.map) { rows.forEach(r => { if (r.bg && GM_PACK[r.bg] && !ra.map[r.bg]) { ra.map[r.bg] = GM_PACK[r.bg]; na++; } }); if (na) putFile(GM_ASSET_FILE, gmAssetsSource(ra.map)); }
            if (rs.map) { rows.forEach(r => { if (r.music && GM_SPACK[r.music] && !rs.map[r.music]) { rs.map[r.music] = GM_SPACK[r.music]; ns++; } }); if (ns) { putFile(GM_SND_FILE, gmSoundsSource(rs.map)); gmSndWire(); } }
            return { na, ns };
        }
        function gmStLoad() {
            const r = gmStRead(); if (r.err) { gmStRows = []; return r; }
            gmStRows = r.rows.slice(); if (!gmStRows.length) { const n = gmStGuess(fileText('game.js')) || 5; gmStRows = Array.from({ length: n }, () => ({})); }
            gmStCard = !gmStRows.some(x => x.card === false); return r;
        }
        function gmStOpts(sel, list, cur, empty) {
            sel.textContent = ''; const o0 = document.createElement('option'); o0.value = ''; o0.textContent = empty; sel.appendChild(o0);
            list.forEach(x => { const o = document.createElement('option'); o.value = x[0]; o.textContent = x[1]; sel.appendChild(o); });
            if (cur && !list.some(x => x[0] === cur)) { const o = document.createElement('option'); o.value = cur; o.textContent = cur; sel.appendChild(o); }
            sel.value = cur || '';
        }
        function gmStCollect() {
            gmStCard = $('gmStCardChk').checked; const rows = []; document.querySelectorAll('#gmStList [data-st]').forEach(el => {
                const q = c => el.querySelector('.' + c), t = {};
                t.title = q('st-title').value; t.intro = q('st-intro').value; t.bg = q('st-bg').value; t.music = q('st-music').value; t.scene = q('st-scene').value;
                if (!q('st-tone-off').checked) { t.tone = q('st-tone').value; t.toneA = (+q('st-tonea').value) / 100; }
                if (!gmStCard) t.card = false; rows.push(t);
            }); gmStRows = gmStClean(rows); return gmStRows;
        }
        function gmRenderStages() {
            const none = $('gmStNone'), box = $('gmStBox'), msg = $('gmStInfo');
            if (!project.game) { none.classList.remove('hidden'); box.classList.add('hidden'); return; }
            none.classList.add('hidden'); box.classList.remove('hidden');
            const cardKeep = gmStFill ? $('gmStCardChk').checked : null; const r = gmStLoad(); if (gmStFill) { gmStRows = gmStFill; gmStFill = null; gmStCard = cardKeep; } msg.textContent = r.err || ''; if (r.err) { $('gmStList').textContent = ''; return; }
            const hasStages = /\.stages\(/.test(String(fileText('game.js') || ''));
            $('gmStNoSys').classList.toggle('hidden', hasStages); $('gmStCardChk').checked = gmStCard; $('gmStN').textContent = gmStRows.length + ' bölüm';
            const ra = gmReadAssets().map || {}, rs = gmReadSounds().map || {};
            const bgs = Object.keys(ra).filter(n => ra[n].k === 'svg' || /gokyuzu|uzay|dag|bg|arka/.test(n)).map(n => [n, n]);
            Object.keys(GM_PACK).filter(n => GM_PACK[n].k === 'svg' && !ra[n] && !bgs.some(b => b[0] === n)).forEach(n => bgs.push([n, n + ' (pakette)']));
            const mus = Object.keys(rs).filter(n => rs[n].k === 'music').map(n => [n, n]);
            Object.keys(GM_SPACK).filter(n => GM_SPACK[n].k === 'music' && !rs[n]).forEach(n => mus.push([n, n + ' (pakette)']));
            const scs = gmStScenes().map(n => [n, n]), list = $('gmStList'); list.textContent = '';
            gmStRows.forEach((t, i) => {
                const card = document.createElement('div'); card.setAttribute('data-st', String(i)); card.className = 'border border-vscode-border rounded-lg p-2 space-y-1.5';
                const h = document.createElement('div'); h.className = 'text-gray-100 font-semibold'; h.textContent = 'Bölüm ' + (i + 1); card.appendChild(h);
                const mk = (lab, cls, el) => { const w = document.createElement('label'); w.className = 'block text-gray-300'; w.textContent = lab; el.className = cls + ' mt-0.5 w-full bg-vscode-bg border border-vscode-border rounded px-2 py-1.5 text-gray-100'; w.appendChild(el); return w; };
                const ti = document.createElement('input'); ti.maxLength = 40; ti.value = t.title || ''; ti.placeholder = 'Örn: Karanlık mağara'; const ii = document.createElement('input'); ii.maxLength = 90; ii.value = t.intro || ''; ii.placeholder = 'Bölüm başında görünen yazı';
                const bg = document.createElement('select'), mu = document.createElement('select'), sc = document.createElement('select');
                card.appendChild(mk('Bölüm adı', 'st-title', ti)); card.appendChild(mk('Giriş yazısı', 'st-intro', ii));
                const g1 = document.createElement('div'); g1.className = 'grid grid-cols-1 sm:grid-cols-3 gap-1.5';
                g1.appendChild(mk('Arka plan', 'st-bg', bg)); g1.appendChild(mk('Müzik', 'st-music', mu)); g1.appendChild(mk('Sahne (ileri düzey)', 'st-scene', sc)); card.appendChild(g1);
                gmStOpts(bg, bgs, t.bg || '', 'Oyunun kendi arka planı'); gmStOpts(mu, mus, t.music || '', 'Müzik değişmesin'); gmStOpts(sc, scs, t.scene || '', 'Ortak oyun sahnesi');
                const tw = document.createElement('div'); tw.className = 'flex flex-wrap items-center gap-2 text-gray-300';
                const tc = document.createElement('input'); tc.type = 'color'; tc.className = 'st-tone'; tc.value = t.tone && /^#[0-9a-f]{6}$/i.test(t.tone) ? t.tone : '#102040'; tc.setAttribute('aria-label', 'Bölüm ' + (i + 1) + ' ton rengi');
                const ta = document.createElement('input'); ta.type = 'range'; ta.min = '5'; ta.max = '80'; ta.className = 'st-tonea w-28'; ta.value = String(Math.round((t.toneA || 0.25) * 100)); ta.setAttribute('aria-label', 'Bölüm ' + (i + 1) + ' ton yoğunluğu');
                const to = document.createElement('label'); to.className = 'flex items-center gap-1'; const tk = document.createElement('input'); tk.type = 'checkbox'; tk.className = 'st-tone-off'; tk.checked = !t.tone; to.appendChild(tk); to.appendChild(document.createTextNode('Ton katmanı yok'));
                const lab = document.createElement('span'); lab.textContent = 'Ton katmanı (gece, mağara, gün batımı…)'; tw.appendChild(lab); tw.appendChild(tc); tw.appendChild(ta); tw.appendChild(to); card.appendChild(tw);
                list.appendChild(card);
            });
        }
        function gmStAdd() { gmStCollect(); if (gmStRows.length >= 60) return gmMsg('En fazla 60 bölüm.', true); gmStRows.push({}); gmStFill = gmStRows.slice(); gmRenderStages(); }
        function gmStDel() { gmStCollect(); if (gmStRows.length <= 1) return gmMsg('En az 1 bölüm kalmalı.', true); gmStRows.pop(); gmStFill = gmStRows.slice(); gmRenderStages(); }
        let gmStFill = null;
        function gmStPreset() {
            gmStCollect(); const n = Math.max(gmStRows.length, 1);
            gmStRows = Array.from({ length: n }, (_, i) => Object.assign({}, GM_ST_PRESET[n > 1 && i === n - 1 ? GM_ST_PRESET.length - 1 : Math.min(i, GM_ST_PRESET.length - 2)]));
            gmStFill = gmStRows.slice(); gmRenderStages(); gmMsg('Örnek temalar dolduruldu. Beğenmediğini değiştir, sonra "Kaydet" de.', false);
        }
        function gmStSave() {
            if (!project.game) return gmMsg('Önce bir oyun başlat.', true);
            const rows = gmStCollect(); gmStCard = $('gmStCardChk').checked; rows.forEach(r => { if (!gmStCard) r.card = false; else delete r.card; });
            const need = gmStNeed(rows); putFile(GM_ST_FILE, gmStSource(rows)); gmStWire(); if (gmLibOld()) putFile('cs-game.js', gmLibSource()); else gmEnsureSndLib();
            renderFiles(); scheduleSave(); try { runOrCompileCode({ manual: false }); } catch (e) {}
            const used = /\.stages\(/.test(String(fileText('game.js') || '')), bgUse = /stageBg\(/.test(String(fileText('game.js') || '')) || rows.every(r => !r.bg);
            gmMsg('✓ Kaydedildi (' + rows.length + ' bölüm)' + (need.na + need.ns ? ' · pakete bakıp ' + (need.na ? need.na + ' arka plan' : '') + (need.na && need.ns ? ' ve ' : '') + (need.ns ? need.ns + ' müzik' : '') + ' projeye eklendi' : '') + '.' + (!used ? ' ⚠ Bu oyunda henüz bölüm sistemi yok; "Bölüm sistemi ekle" düğmesini kullan.' : (!bgUse ? ' ℹ Arka plan değişimi için oyunun arka planı g.stageBg ile çizilmeli: "AI arka planı bağlasın" düğmesine bas (ton, müzik ve giriş yazısı hemen çalışır).' : '')), false);
            gmStUpdateMarks();
        }
        async function gmStAi(kind) {
            if (!project.game) return gmMsg('Önce bir oyun başlat.', true); if (!aiHasKeyNow()) return gmMsg('Önce ücretsiz AI anahtarını bağla (AI sekmesi).', true);
            const q = kind === 'sys' ? 'Bu oyuna bölümler ekle: g.stages(N, "oyun") ile N bölüm tanımla, bölüm bitince g.completeStage(yıldız, skor) çağır, sonraki bölüme g.nextStage() ve g.go("oyun") ile geç; bölüm numarasına (g.stage) göre zorluk artsın. Mevcut oyunu bozma; yalnızca game.js dosyasını TAM ver.' : 'Bu oyunun game.js dosyasında arka planı çizen satır(lar)ı bul ve g.stageBg("mevcut_arka_plan_varlığı") çağrısıyla değiştir (stageBg bölüm temasındaki arka planı çizer; tema yoksa verilen varsayılanı çizer). Başka hiçbir şeyi değiştirme; yalnızca game.js dosyasını TAM ver.';
            gmMsg('AI uyguluyor…', false);
            const r = await gmAiDo(q, { auto: false, busyText: '🧩 AI oyunu bölüm temalarına bağlıyor… (20–60 sn)' }); if (!r) return; if (r.skipped) return gmMsg(r.err, true);
            gmMsg(r.ok ? '✓ Yapıldı. "▶ Oyunu dene" ile bak.' : '⚠ ' + (r.err || 'Olmadı'), !r.ok); try { gmRenderStages(); } catch (e) {}
        }
        function gmStUsageDoc() {
            if (!project.game || !has(project.files, GM_ST_FILE)) return '';
            return 'BÖLÜM TEMALARI: game/stages.js (CSGame.setStageThemes) her bölüm için title, intro, bg, tone, music, scene, card tanımlar; DOSYAYI DEĞİŞTİRME (Oyun stüdyosu > Bölümler\'den yönetilir). Motor müziği, ton katmanını ve giriş ekranını otomatik uygular. Oyun kodunda arka planı g.stageBg("varsayılan_varlık") ile çiz (tema arka planı varsa onu çizer). Bölüm geçişinde g.nextStage(); g.go("oyun") kullan; bölüm bilgisi g.stageTheme(). Yeni bölüm eklersen kullanıcıdan Bölümler sekmesinde tema eklemesini iste.\n';
        }
        /* adım adım yol: sekmelerde ✓ işaretleri + "sonraki adım" */
        const GM_STEPS = [['sablon', '① Başla'], ['varlik', '② Görseller'], ['ses', '③ Sesler'], ['bolum', '④ Bölümler'], ['ayar', '⑤ Dene ve yayınla']];
        const GM_STEP_HINT = { sablon: 'Adım 1: Bir şablon seç ya da tek cümleyle oyununu anlat. Sonra ② Görseller\'e geç.', varlik: 'Adım 2: Oyundaki resimleri (kahraman, düşman, arka plan) ekle ya da değiştir. Yerleşimi üstteki 🧩 Sahne düzenleyici ile yaparsın.', ses: 'Adım 3: Ses efektlerini ve müziği ekle. İstersen "AI sesleri koda yerleştirsin" de.', bolum: 'Adım 4: Her bölüm için ad, arka plan, müzik ve geçiş yazısı seç. Bölüm geçince sahne kendiliğinden değişir.', ayar: 'Adım 5: Oyunun adı, ekran yönü ve skor yeri; sonra ▶ Dene ve 📦 Yayına hazırla.' };
        function gmStepDone(k) {
            if (!project.game) return false;
            try {
                if (k === 'sablon') return true;
                if (k === 'varlik') return Object.keys(gmReadAssets().map || {}).length > 0;
                if (k === 'ses') return Object.keys(gmReadSounds().map || {}).length > 0;
                if (k === 'bolum') return (gmStRead().rows || []).length > 0;
            } catch (e) {}
            return false;
        }
        function gmStUpdateMarks() {
            GM_STEPS.forEach(s => { const b = $('gmT_' + s[0]); if (!b) return; const d = gmStepDone(s[0]); b.textContent = s[1] + (d && s[0] !== 'sablon' ? ' ✓' : ''); b.setAttribute('aria-label', s[1].replace(/^\S+\s/, 'Adım ' + (GM_STEPS.indexOf(s) + 1) + ': ') + (d ? ' (tamamlandı)' : '')); });
            const h = $('gmHint'); if (h) h.textContent = GM_STEP_HINT[gmTabName] || '';
            const nx = $('gmNextBtn'); if (nx) { const i = GM_STEPS.findIndex(s => s[0] === gmTabName); nx.classList.toggle('hidden', !project.game || i < 0 || i >= GM_STEPS.length - 1); if (i >= 0 && i < GM_STEPS.length - 1) nx.textContent = 'Sonraki adım: ' + GM_STEPS[i + 1][1] + ' ➜'; }
        }
        function gmNext() { const i = GM_STEPS.findIndex(s => s[0] === gmTabName); if (i >= 0 && i < GM_STEPS.length - 1) gmTab(GM_STEPS[i + 1][0]); }

        /* ---------------- v93: Supabase otomatik kurulum + otomatik yayın sihirbazı ---------------- */
        const SBM_BASE = 'https://api.supabase.com';
        let sbmTokMem = null, sbmRoute = '';
        async function sbmTokSave(t) { const key = await secureKey(true), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(t)); return idbPut('sbToken', { iv, ct }, 'secure'); }
        async function sbmTokLoad() {
            if (sbmTokMem) return sbmTokMem;
            try { const rec = await idbGet('sbToken', 'secure'), key = await secureKey(false); if (!rec || !key) return ''; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, key, rec.ct)); } catch (e) { return ''; }
        }
        async function sbmTokDel() { sbmTokMem = null; try { await idbDel('sbToken', 'secure'); } catch (e) {} }
        function sbmRef(url) { const m = /^https:\/\/([a-z0-9]{10,40})\.supabase\.co\/?$/.exec(String(url || '').trim()); return m ? m[1] : ''; }
        function sbmErr(s, j) {
            const m = j && (j.message || j.error || j.msg) ? String(j.message || j.error || j.msg).slice(0, 300) : '';
            const t = s === 401 ? 'Supabase erişim anahtarı geçersiz ya da süresi dolmuş. supabase.com/dashboard/account/tokens adresinden yenisini oluştur.'
                : s === 403 ? 'Bu anahtarın bu projeye yazma izni yok. Anahtarı oluştururken ilgili projeye "okuma ve yazma" izni ver.'
                    : s === 404 ? 'Proje ya da kaynak bulunamadı; Supabase proje adresi doğru mu?'
                        : s === 429 ? 'Supabase çok fazla istek aldı; birkaç dakika sonra tekrar dene.'
                            : s >= 500 ? 'Supabase şu an cevap vermiyor; sonra tekrar dene.' : 'Supabase isteği reddetti (' + s + ').';
            return t + (m && s !== 401 && s !== 429 ? ' Ayrıntı: ' + m : '');
        }
        function sbmNoRoute(msg) { const e = new Error(msg); e.noRoute = true; return e; }
        async function sbmVia(direct, proxy) {
            const order = sbmRoute === 'proxy' ? ['proxy'] : ['direct', 'proxy']; let last = null, pmsg = '';
            for (const k of order) {
                try { const r = await (k === 'direct' ? direct() : proxy()); sbmRoute = k; return r; }
                catch (e) { last = e; if (k === 'proxy') pmsg = e.message || ''; if (!(e instanceof TypeError) && !e.noRoute) throw e; }
            }
            sbmRoute = ''; throw sbmNoRoute('Supabase\'e tarayıcıdan doğrudan ulaşılamadı (tarayıcı engeli) ve yardımcı sunucu da kullanılamadı' + (pmsg ? ': ' + pmsg : '.'));
        }
        async function sbmCall(tok, method, path, json) {
            return sbmVia(async () => {
                const r = await fetch(SBM_BASE + path, { method, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: json !== undefined ? JSON.stringify(json) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j };
            }, async () => {
                let r; try { r = await glReq('/supa/call', { method: 'POST', body: { method, path, json }, headers: { 'x-supa-token': tok } }); } catch (e) { throw sbmNoRoute(e.message); }
                if (r.s === 404 || r.s === 405) throw sbmNoRoute('Sunucun eski sürümde (v4 gerekir). Sunucu paketini güncelle.');
                if (r.s === 429) throw sbmNoRoute('Yardımcı sunucu çok fazla istek aldı; biraz bekle.');
                if (r.s !== 200 || !r.j) throw sbmNoRoute('Yardımcı sunucu isteği işleyemedi (' + r.s + ').');
                return { s: r.j.status, j: r.j.json };
            });
        }
        async function sbmDeploy(tok, ref, slug, source) {
            return sbmVia(async () => {
                const fd = new FormData(); fd.append('metadata', JSON.stringify({ entrypoint_path: 'index.ts', name: slug, verify_jwt: false })); fd.append('file', new Blob([source], { type: 'application/typescript' }), 'index.ts');
                const r = await fetch(SBM_BASE + '/v1/projects/' + ref + '/functions/deploy?slug=' + encodeURIComponent(slug), { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j };
            }, async () => {
                let r; try { r = await glReq('/supa/deploy', { method: 'POST', body: { ref, slug, source, verify_jwt: false }, headers: { 'x-supa-token': tok } }); } catch (e) { throw sbmNoRoute(e.message); }
                if (r.s === 404 || r.s === 405) throw sbmNoRoute('Sunucun eski sürümde (v4 gerekir). Sunucu paketini güncelle.');
                if (r.s !== 200 || !r.j) throw sbmNoRoute('Yardımcı sunucu isteği işleyemedi (' + r.s + ').');
                return { s: r.j.status, j: r.j.json };
            });
        }
        function dvSqlIdem(cols, access) { return dvSql(cols, access).replace(/^create policy "([^"]+)" on (public\.[a-z0-9_]+) /gm, 'drop policy if exists "$1" on $2;\ncreate policy "$1" on $2 '); }

        const AP = { steps: [], i: 0, busy: false, auto: false, ctx: {}, state: [], res: [] };
        function apCloud() { const d = dvSt(); return !!(d && d.mode === 'supabase' && d.url && d.anonKey); }
        function apPlan() {
            const st = [{ id: 'analiz', title: 'Projeyi inceliyorum', desc: 'Hangi dosya ön yüz, hangisi arka yüz, hangisi bulutta çalışacak belirlerim.', run: apStAnaliz }];
            if (apCloud()) {
                st.push({ id: 'baglan', title: 'Supabase hesabına bağlanıyorum', desc: 'Supabase kişisel erişim anahtarınla projene bağlanırım. Anahtar şifreli saklanır, uygulamaya girmez.', need: () => (AP.ctx.tok || AP.ctx.hasSaved ? [] : [{ id: 'token', label: 'Supabase erişim anahtarı (sbp_ ile başlar)', type: 'password', help: 'supabase.com/dashboard/account/tokens → "Generate new token". Bu projeye okuma-yazma izni ver.' }]), run: apStConnect });
                const d = dvSt(); st.push({ id: 'tablo', title: 'Bulut tablolarını kuruyorum', desc: 'Tablolar: ' + (d.cols || []).join(', ') + '. Erişim kuralları (RLS) da kurulur; tekrar çalıştırmak güvenlidir.', run: apStTables });
                if (d.fns && d.fns.length) st.push({ id: 'fonk', title: 'Sunucu fonksiyonlarını yüklüyorum', desc: 'Fonksiyonlar: ' + d.fns.map(f => f.name).join(', ') + '. Hata olursa AI düzeltip yeniden dener.', need: () => apSecretFields(), run: apStFns });
                st.push({ id: 'dogrula', title: 'Bulut bağlantısını doğruluyorum', desc: 'Tablolara ve fonksiyonlara uygulamanın kullanacağı anahtarla gerçekten ulaşılıyor mu bakarım; ayar dosyasını eşitlerim.', run: apStVerify });
            }
            st.push({ id: 'yayin', title: 'Gönderip yayınlıyorum', desc: 'Testleri çalıştırır, dosyaları GitHub\'a gönderir; APK / web / masaüstü / sunucu derlemesini izler, hata olursa AI düzeltir.', run: apStPublish });
            st.push({ id: 'canli', title: 'Canlıda deniyorum', desc: 'Yayınlanan adresi açıp sitenin gerçekten yayında olduğunu, bulut ayarının doğru gittiğini ve (istersen) bulutta kayıt yazılıp okunduğunu kontrol ederim.', need: () => apLiveFields(), run: apStLive });
            return st;
        }
        function apSecretFields() {
            const d = dvSt(); if (!d || !d.fns || AP.ctx.secretsDone || AP.ctx.skipSecrets) return [];
            if (!d.fns.some(f => f.tpl === 'dis-api')) return [];
            return [{ id: 'DIS_API_ANAHTARI', label: 'Dış servisin gizli anahtarı (yalnızca sunucuya gider)', type: 'password' }, { id: 'DIS_API_ADRES', label: 'Dış servis adresi (https://…)', type: 'text' }];
        }
        async function apStAnaliz() {
            const a = depAnalyze(project.files), d = dvSt(), L = [];
            if (a.front) L.push('Ön yüz (' + (a.front.mode === 'vite' ? 'Vite/React' : 'düz web') + (a.front.dir ? ', ' + a.front.dir + '/' : '') + ') → ' + (a.kind === 'single' ? 'Render' : 'GitHub Pages'));
            if (a.back) L.push('Arka yüz (' + (a.back.lang === 'python' ? 'Python' : 'Node') + (a.back.dir ? ', ' + a.back.dir + '/' : '') + ') → Render ücretsiz web servisi');
            if (!a.front && !a.back) L.push('Web/sunucu dosyası bulunamadı; APK ya da masaüstü derlemesi yapılacak.');
            if (d && d.mode === 'supabase') { L.push('Veri: bulut (Supabase) → tablolar ' + (d.cols || []).join(', ')); (d.fns || []).forEach(f => L.push('supabase/functions/' + f.name + '/index.ts → Supabase Edge Function')); } else L.push('Veri: bu cihazda (yerel); bulut kurulumu gerekmiyor.');
            const t = tsFiles().length; L.push(t ? 'Testler: ' + t + ' dosya, derlemeden önce çalışır.' : 'Test dosyası yok (istersen Hazırlık → Testler\'den AI yazdırabilirsin).');
            L.push('Hedef: ' + (typeof platform === 'string' ? ({ apk: 'APK', web: 'Web', desktop: 'Masaüstü', game: 'Oyun', sensor: 'Sensör paneli' }[platform] || platform) : 'Web'));
            AP.ctx.a = a; return { ok: true, msg: L.join('\n') };
        }
        async function apStConnect(v) {
            const d = dvSt(), ref = sbmRef(d.url); AP.ctx.ref = ref;
            if (!ref) return { ok: false, msg: 'Supabase adresi https://<proje>.supabase.co biçiminde olmalı (Veri panelinde düzelt).' };
            let tok = (v && v.token || '').trim() || AP.ctx.tok || await sbmTokLoad();
            if (!tok) return { ok: false, msg: 'Erişim anahtarı gerekli.' };
            if (!/^sbp_[A-Za-z0-9_]{20,200}$/.test(tok)) return { ok: false, msg: 'Bu anahtar sbp_ ile başlayan bir "kişisel erişim anahtarı" gibi görünmüyor (proje anahtarı ya da service_role olmamalı).' };
            let r; try { r = await sbmCall(tok, 'GET', '/v1/projects/' + ref + '/api-keys'); }
            catch (e) { if (e.noRoute) { AP.ctx.noApi = true; AP.ctx.tok = ''; return { ok: true, warn: true, msg: 'Otomatik bağlantı kurulamadı: ' + e.message + '\nSonraki adımlarda SQL ve fonksiyon kodlarını sana vereceğim; Supabase\'e kendin yapıştıracaksın.' }; } throw e; }
            if (r.s !== 200) { if (r.s === 401) { AP.ctx.hasSaved = false; AP.ctx.tok = ''; sbmTokMem = null; } return { ok: false, msg: sbmErr(r.s, r.j) }; }
            AP.ctx.tok = tok; sbmTokMem = tok; if (v && v.token && v.save !== false) { try { if (!(await sbmTokSave(tok))) sbmTokMem = tok; else sbmTokMem = null; } catch (e) {} }
            const keys = Array.isArray(r.j) ? r.j : [], same = keys.some(k => k && k.api_key === d.anonKey);
            return { ok: true, msg: 'Projeye bağlandım (' + ref + ', yol: ' + (sbmRoute === 'proxy' ? 'yardımcı sunucu' : 'doğrudan') + ').' + (keys.length && !same ? '\n⚠ Veri panelindeki anon anahtar projenin anahtarlarıyla eşleşmedi; doğru projeyi seçtiğinden emin ol.' : '') };
        }
        function apManualText(items) { return items; }
        async function apStTables() {
            const d = dvSt(), sql = dvSqlIdem(d.cols || [], d.access), ref = AP.ctx.ref || sbmRef(d.url);
            if (AP.ctx.noApi) return { ok: false, manual: [{ title: 'Bu SQL\'i Supabase > SQL Editor içine yapıştırıp "Run" de', text: sql, link: 'https://supabase.com/dashboard/project/' + ref + '/sql/new' }], msg: 'Elle yapman gereken adım:' };
            const r = await sbmCall(AP.ctx.tok, 'POST', '/v1/projects/' + ref + '/database/query', { query: sql });
            if (r.s < 200 || r.s >= 300) return { ok: false, msg: sbmErr(r.s, r.j) };
            const q = "select table_name from information_schema.tables where table_schema='public' and table_name in (" + (d.cols || []).map(c => "'" + c + "'").join(',') + ")";
            const v = await sbmCall(AP.ctx.tok, 'POST', '/v1/projects/' + ref + '/database/query', { query: q });
            const have = Array.isArray(v.j) ? v.j.map(x => x.table_name) : null;
            if (have && (d.cols || []).some(c => !have.includes(c))) return { ok: false, msg: 'SQL çalıştı ama şu tablolar görünmüyor: ' + (d.cols || []).filter(c => !have.includes(c)).join(', ') };
            return { ok: true, msg: (have ? have.length : (d.cols || []).length) + ' tablo hazır (' + (d.cols || []).join(', ') + ') ve erişim kuralları kuruldu.' };
        }
        async function apAiFixFn(path, err) {
            if (!aiHasKeyNow()) return false;
            const user = 'Bu Supabase Edge Function (Deno, TypeScript) yüklenirken hata aldı.\n\nDOSYA: ' + path + '\n' + AI_FENCE + '\n' + String(fileText(path)) + '\n' + AI_FENCE + '\n\nHATA:\n' + AI_FENCE + '\n' + String(err).slice(0, 1500) + '\n' + AI_FENCE + '\n\nHatayı düzelt. Yalnızca bu dosyayı TAM ve file:' + path + ' etiketli kod bloğuyla ver. Gizli anahtarı koda yazma; Deno.env.get kullan.';
            const r = await aiComplete({ purpose: 'hata_duzelt', system: aiSystem(), turns: [{ role: 'user', text: user }], temperature: 0.2 });
            const f = aiParse(r.text).find(p => p.t === 'code' && p.path === path); if (!f || !String(f.v).trim()) return false;
            const ok = await FILE_POLICY.gate([{ path, v: f.v }]); if (!ok.length) return false; putFile(path, f.v); renderFiles(); scheduleSave(); return true;
        }
        async function apStFns(v) {
            const d = dvSt(), ref = AP.ctx.ref || sbmRef(d.url), fns = d.fns || [], out = [];
            if (AP.ctx.noApi) return { ok: false, manual: fns.map(f => ({ title: '"' + f.name + '" fonksiyonunu Supabase > Edge Functions > Deploy a new function > Via Editor ile yükle (ad: ' + f.name + ')', text: String(fileText('supabase/functions/' + f.name + '/index.ts')), link: 'https://supabase.com/dashboard/project/' + ref + '/functions' })).concat(fns.some(f => f.tpl === 'skor') ? [{ title: 'Sonra bu SQL\'i çalıştır (skora doğrudan yazmayı kapatır)', text: EF_SCORE_SQL, link: 'https://supabase.com/dashboard/project/' + ref + '/sql/new' }] : []), msg: 'Elle yapman gereken adımlar (ayrıntı: her fonksiyonun KURULUM.md dosyası):' };
            for (const f of fns) {
                const path = 'supabase/functions/' + f.name + '/index.ts'; let done = false, lastErr = '';
                for (let n = 0; n < 3 && !done; n++) {
                    const r = await sbmDeploy(AP.ctx.tok, ref, f.name, String(fileText(path)));
                    if (r.s >= 200 && r.s < 300) { done = true; out.push('✓ ' + f.name + ' yüklendi' + (n ? ' (AI ' + n + ' düzeltmeyle)' : '')); break; }
                    lastErr = sbmErr(r.s, r.j) + (r.j && r.j.message ? '' : ''); if (r.s === 401 || r.s === 403 || r.s === 429 || r.s >= 500) return { ok: false, msg: lastErr };
                    if (n < 2) { const fixed = await apAiFixFn(path, lastErr); if (!fixed) break; }
                }
                if (!done) return { ok: false, msg: f.name + ' yüklenemedi: ' + lastErr + (aiHasKeyNow() ? '' : '\n(AI anahtarı bağlı olsaydı kodu kendim düzeltip tekrar denerdim.)'), canSkip: true };
            }
            const sec = fns.filter(f => f.tpl === 'dis-api');
            if (sec.length && !AP.ctx.secretsDone && !AP.ctx.skipSecrets) {
                const key = (v && v.DIS_API_ANAHTARI || '').trim(), adr = (v && v.DIS_API_ADRES || '').trim();
                if (!key || !/^https:\/\/[^\s]+$/.test(adr)) return { ok: false, msg: 'Gizli anahtarı ve https:// ile başlayan servis adresini yaz (ya da "Atla" de, sonra elle eklersin).', canSkip: true, keepAsk: true };
                const r = await sbmCall(AP.ctx.tok, 'POST', '/v1/projects/' + ref + '/secrets', [{ name: 'DIS_API_ANAHTARI', value: key }, { name: 'DIS_API_ADRES', value: adr }]);
                if (r.s < 200 || r.s >= 300) return { ok: false, msg: sbmErr(r.s, r.j) };
                AP.ctx.secretsDone = true; out.push('✓ Gizli değerler sunucuya yazıldı (uygulamaya girmedi)');
            }
            if (fns.some(f => f.tpl === 'skor')) { const r = await sbmCall(AP.ctx.tok, 'POST', '/v1/projects/' + ref + '/database/query', { query: EF_SCORE_SQL }); out.push(r.s >= 200 && r.s < 300 ? '✓ Skor tablosuna doğrudan yazma kapatıldı (yalnız fonksiyon yazar)' : '⚠ Skor tablosu kilidi uygulanamadı: ' + sbmErr(r.s, r.j)); }
            return { ok: true, msg: out.join('\n') };
        }
        async function apStVerify() {
            const d = dvSt(), url = String(d.url).replace(/\/+$/, ''), L = [], bad = [], H = { apikey: d.anonKey, Authorization: 'Bearer ' + d.anonKey };
            for (const c of (d.cols || [])) {
                try { const r = await fetch(url + '/rest/v1/' + c + '?select=id&limit=1', { headers: H }); if (r.status === 200) L.push('✓ tablo ' + c + ': okunabiliyor'); else { bad.push(c); L.push('✗ tablo ' + c + ': ' + (r.status === 404 ? 'bulunamadı (tablo adımı çalıştı mı?)' : r.status === 401 ? 'anahtar reddedildi' : 'HTTP ' + r.status)); } }
                catch (e) { bad.push(c); L.push('✗ tablo ' + c + ': ulaşılamadı (internet?)'); }
            }
            for (const f of (d.fns || [])) {
                try { const r = await fetch(url + '/functions/v1/' + f.name, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: '{}' }); let j = null; try { j = await r.json(); } catch (e) {}
                    if (r.status === 404) { bad.push(f.name); L.push('✗ fonksiyon ' + f.name + ': yok (yüklenmemiş)'); }
                    else if (r.status === 401 || r.status === 403) { bad.push(f.name); L.push('✗ fonksiyon ' + f.name + ': izin yok. Fonksiyon ayarında "Verify JWT" kapalı olmalı.'); }
                    else if (r.status === 500 && j && /ayar|eksik/i.test(String(j.hata || ''))) L.push('⚠ fonksiyon ' + f.name + ': çalışıyor ama gizli değerler eksik (Secrets).');
                    else L.push('✓ fonksiyon ' + f.name + ': yanıt veriyor (' + r.status + ')'); }
                catch (e) { bad.push(f.name); L.push('✗ fonksiyon ' + f.name + ': ulaşılamadı. Not: tarayıcı engeli (CORS) olabilir; fonksiyonda CORS başlıkları şablondaki gibi kalmalı.'); }
            }
            const want = dvConfigSource(d); if (!has(project.files, 'cs-config.js') || String(fileText('cs-config.js')) !== want) { putFile('cs-config.js', want); renderFiles(); scheduleSave(); L.push('✓ cs-config.js bulut ayarlarıyla eşitlendi'); } else L.push('✓ cs-config.js güncel');
            L.push('ℹ Yazma denemesi yapılmadı (veritabanına sahte kayıt bırakmamak için); uygulamada bir kayıt ekleyerek son kez dene.');
            return { ok: !bad.length, msg: L.join('\n'), canSkip: true };
        }
        async function apStPublish() {
            if (tsFiles().length) { const t = await tsRun(); if (t.error) return { ok: false, msg: t.error, canSkip: true }; const bad = (t.results || []).filter(x => !x.ok); if (bad.length) return { ok: false, msg: bad.length + ' test kaldı: ' + bad.slice(0, 3).map(x => x.name + ' → ' + x.err).join(' | ') + '\nTestleri Hazırlık → Testler\'den inceleyebilirsin.', canSkip: true }; }
            const a = AP.ctx.a || depAnalyze(project.files), before = lastBuildFail;
            if (a.back) { depOpen(); await depApply(true); }
            else if (platform === 'apk') await oneClickBuild();
            else if (platform === 'desktop') await publishDesktop();
            else await publishWeb();
            if (lastBuildFail && lastBuildFail !== before) return { ok: false, msg: 'Derleme başarısız oldu: ' + (lastBuildFail.ex && lastBuildFail.ex.title || 'ayrıntı Yayın/APK sekmesinde') + '. Hata kutusundaki "AI düzeltsin" ile devam edebilirsin.', canSkip: true };
            return { ok: true, msg: 'Gönderme ve derleme akışı tamamlandı. Ayrıntılar ve bağlantılar Yayın/APK sekmesindeki günlükte.' };
        }
        async function apOpen() { AP.steps = apPlan(); AP.i = 0; AP.busy = false; AP.auto = false; AP.ctx = {}; AP.state = AP.steps.map(() => 'wait'); AP.res = []; const m = $('apPanel'); m.classList.remove('hidden'); m.classList.add('flex'); try { AP.ctx.hasSaved = !!(await sbmTokLoad()); } catch (e) {} apRender(); }
        function apClose() { if (AP.busy) return toast('Bir adım çalışıyor; bitmesini bekle.'); const m = $('apPanel'); m.classList.add('hidden'); m.classList.remove('flex'); }
        function apReadAsk() { const v = {}; document.querySelectorAll('#apAsk input').forEach(el => { v[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; }); return v; }
        function apClearAsk() { document.querySelectorAll('#apAsk input').forEach(el => { el.value = ''; }); }
        function apRender() {
            const ul = $('apSteps'); ul.textContent = '';
            AP.steps.forEach((s, i) => {
                const li = document.createElement('li'), st = AP.state[i], icon = st === 'ok' ? '✅' : st === 'run' ? '⏳' : st === 'err' ? '❌' : st === 'skip' ? '⏭' : (i === AP.i ? '👉' : '○');
                li.className = 'rounded-lg border p-2 ' + (i === AP.i ? 'border-sky-500 bg-sky-500/5' : 'border-vscode-border'); li.setAttribute('data-ap', s.id); li.setAttribute('data-state', st);
                const h = document.createElement('div'); h.className = 'font-semibold text-gray-100'; h.textContent = icon + ' ' + (i + 1) + '. ' + s.title; li.appendChild(h);
                if (i === AP.i && st !== 'ok' && st !== 'skip') { const dsc = document.createElement('div'); dsc.className = 'text-gray-400 mt-0.5'; dsc.textContent = s.desc; li.appendChild(dsc); }
                const r = AP.res[i]; if (r && r.msg) { const m = document.createElement('div'); m.className = 'mt-1 whitespace-pre-wrap ' + (r.ok ? (r.warn ? 'text-amber-300' : 'text-emerald-300') : 'text-red-300'); m.textContent = r.msg; li.appendChild(m); }
                if (r && r.manual && i === AP.i) r.manual.forEach(it => { const b = document.createElement('div'); b.className = 'mt-1.5 space-y-1'; const t = document.createElement('div'); t.className = 'text-gray-200'; t.textContent = it.title; b.appendChild(t); const ta = document.createElement('textarea'); ta.readOnly = true; ta.rows = 5; ta.value = it.text; ta.className = 'w-full bg-vscode-bg border border-vscode-border rounded p-1.5 font-mono text-[11px] text-gray-200'; ta.setAttribute('aria-label', it.title); b.appendChild(ta); const row = document.createElement('div'); row.className = 'flex gap-2'; const cb = document.createElement('button'); cb.type = 'button'; cb.className = 'px-2.5 py-1.5 rounded bg-vscode-border text-gray-100'; cb.textContent = '📋 Kopyala'; cb.onclick = () => { try { navigator.clipboard.writeText(it.text); toast('Kopyalandı'); } catch (e) { ta.select(); } }; row.appendChild(cb); if (it.link) { const a = document.createElement('a'); a.href = it.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'px-2.5 py-1.5 rounded bg-sky-700 text-white'; a.textContent = '↗ Supabase\'i aç'; row.appendChild(a); } b.appendChild(row); li.appendChild(b); });
                ul.appendChild(li);
            });
            const ask = $('apAsk'); ask.textContent = ''; const cur = AP.steps[AP.i], fin = AP.i >= AP.steps.length, r0 = AP.res[AP.i];
            if (cur && !AP.busy && AP.state[AP.i] !== 'ok') {
                const need = cur.need ? cur.need() : [];
                need.filter(f => f.type === 'checkbox').forEach(f => { const l = document.createElement('label'); l.className = 'flex items-start gap-2 text-gray-300 mt-1'; const c = document.createElement('input'); c.type = 'checkbox'; c.dataset.k = f.id; l.appendChild(c); l.appendChild(document.createTextNode(f.label)); ask.appendChild(l); });
                need.filter(f => f.type !== 'checkbox').forEach(f => { const w = document.createElement('label'); w.className = 'block text-gray-300 mt-1'; w.textContent = f.label; const inp = document.createElement('input'); inp.type = f.type; inp.dataset.k = f.id; inp.autocomplete = 'off'; inp.spellcheck = false; inp.className = 'mt-0.5 w-full bg-vscode-bg border border-vscode-border rounded px-2 py-1.5 text-gray-100'; w.appendChild(inp); if (f.help) { const hp = document.createElement('div'); hp.className = 'text-gray-500 text-[11px]'; hp.textContent = f.help; w.appendChild(hp); } ask.appendChild(w); });
                if (need.some(f => f.id === 'token')) { const l = document.createElement('label'); l.className = 'flex items-center gap-2 text-gray-300 mt-1'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.dataset.k = 'save'; c.id = 'apSave'; l.appendChild(c); l.appendChild(document.createTextNode('Bu cihazda şifreli sakla')); ask.appendChild(l); }
            }
            $('apNext').classList.toggle('hidden', fin || AP.busy); $('apNext').textContent = !cur ? '' : (AP.state[AP.i] === 'err' ? '🔁 Tekrar dene' : (AP.i === 0 ? '▶ Başla' : 'Devam ▶'));
            $('apAll').classList.toggle('hidden', fin || AP.busy || AP.auto); $('apSkip').classList.toggle('hidden', fin || AP.busy || !(r0 && !r0.ok && r0.canSkip)); $('apManualOk').classList.toggle('hidden', fin || AP.busy || !(r0 && r0.manual));
            $('apNext').classList.toggle('hidden', fin || AP.busy || !!(r0 && r0.manual)); $('apDone').classList.toggle('hidden', !fin);
            if (fin) $('apDone').textContent = AP.state.some(s => s === 'err' || s === 'skip') ? 'Bitti (atlanan / hatalı adımlar var; yukarıya bak). Kapat' : '🎉 Hepsi tamam. Kapat';
        }
        async function apRunCur() {
            if (AP.busy || AP.i >= AP.steps.length) return; const s = AP.steps[AP.i], v = apReadAsk();
            AP.busy = true; AP.state[AP.i] = 'run'; apRender(); let r;
            try { r = await s.run(v); } catch (e) { r = { ok: false, msg: String(e && e.message || e), canSkip: true }; }
            apClearAsk(); AP.busy = false; AP.res[AP.i] = r;
            if (r.ok || r.skip) { AP.state[AP.i] = r.skip ? 'skip' : 'ok'; AP.i++; } else AP.state[AP.i] = 'err';
            apRender();
            if (AP.auto && (r.ok || r.skip) && AP.i < AP.steps.length) { const n = AP.steps[AP.i], need = n.need ? n.need() : []; if (!need.length) return apRunCur(); AP.auto = false; apRender(); }
            else if (AP.auto) { AP.auto = false; apRender(); }
        }
        function apAll() { AP.auto = true; apRunCur(); }
        function apSkip() { if (AP.busy) return; if (AP.steps[AP.i].id === 'fonk') AP.ctx.skipSecrets = true; AP.state[AP.i] = 'skip'; AP.res[AP.i] = Object.assign({}, AP.res[AP.i], { ok: false, canSkip: false, manual: null, msg: (AP.res[AP.i] && AP.res[AP.i].msg || '') + '\n(atlandı)' }); AP.i++; apRender(); }
        function apManualOk() { if (AP.busy) return; AP.state[AP.i] = 'ok'; AP.res[AP.i] = { ok: true, msg: 'Elle yaptığını işaretledin. (Sonraki "doğrulama" adımı gerçekten çalışıp çalışmadığını kontrol eder.)' }; if (AP.steps[AP.i].id === 'fonk') AP.ctx.secretsDone = true; AP.i++; apRender(); }

        /* ---------------- v94: canlı deneme adımı ---------------- */
        function apLiveFields() {
            const f = [], d = dvSt(); if (!wpSiteUrl() && !AP.ctx.liveUrl) f.push({ id: 'liveUrl', label: 'Yayınlanan sitenin adresi (https://…)', type: 'text', help: 'GitHub Pages dışında bir yere yayınladıysan adresi yaz. Yoksa boş bırakıp "Devam" de; bu adım atlanır.' });
            if (d && d.mode === 'supabase' && ((d.cols && d.cols.length && d.access !== 'private') || (d.fns || []).some(x => x.tpl === 'skor'))) f.push({ id: 'writeTest', label: 'Bulutta deneme kaydı da yazılsın (tabloda 1 küçük "canlı deneme" kaydı kalabilir)', type: 'checkbox' });
            return f;
        }
        async function apLiveFetch(url) { const r = await fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 'cs=' + Date.now(), { cache: 'no-store' }); return { s: r.status, ct: r.headers.get('content-type') || '', t: await r.text() }; }
        async function apStLive(v) {
            let url = (v && v.liveUrl || '').trim() || AP.ctx.liveUrl || wpSiteUrl(); const L = [], bad = [], d = dvSt();
            if (!url) return { skip: true, msg: (typeof platform === 'string' && platform === 'apk' ? 'APK için canlı web adresi yok; APK dosyasını Yayın sekmesindeki indirme bağlantısından telefonda dene.' : 'Canlı adres verilmediği için bu adım atlandı.') };
            if (!/^https:\/\/[^\s]+$/.test(url)) return { ok: false, msg: 'Adres https:// ile başlamalı.', canSkip: true };
            if (!/\/$/.test(url) && !/\.[a-z0-9]{2,5}$/i.test(url)) url += '/'; AP.ctx.liveUrl = url;
            const tries = window.__AP_POLL_N || 24, gap = window.__AP_POLL_MS || 8000; let page = null, last = '';
            for (let i = 0; i < tries && !page; i++) {
                try { const r = await apLiveFetch(url); if (r.s === 200 && /html/i.test(r.ct + r.t.slice(0, 200))) page = r; else last = 'HTTP ' + r.s; } catch (e) { last = 'ulaşılamadı'; }
                if (!page) { AP.res[AP.i] = { ok: true, warn: true, msg: 'Site henüz yayında değil (' + last + '). GitHub Pages ilk yayında birkaç dakika sürebilir; bekliyorum… (' + (i + 1) + '/' + tries + ')' }; apRender(); await new Promise(r => setTimeout(r, gap)); }
            }
            if (!page) return { ok: false, msg: 'Site ' + tries + ' denemede açılmadı (' + last + '). Pages açık mı? Depo Ayarları → Pages bölümüne bak; derleme günlüğünü de kontrol et.', canSkip: true };
            L.push('✓ Site açılıyor: ' + url); if (!/<title>[^<]+<\/title>/i.test(page.t)) L.push('⚠ Sayfada başlık (title) yok.');
            if (d && d.mode === 'supabase') {
                try { const c = await apLiveFetch(url + 'cs-config.js'); if (c.s !== 200) { bad.push('cfg'); L.push('✗ Yayındaki cs-config.js bulunamadı (' + c.s + '): bulut ayarı canlıya gitmemiş olabilir.'); } else if (!c.t.includes(String(d.url).replace(/\/+$/, ''))) { bad.push('cfg'); L.push('✗ Yayındaki cs-config.js başka bir Supabase adresi gösteriyor; eski sürüm yayında olabilir.'); } else if (/service_role|sb_secret/i.test(c.t.replace(/GİZLİ[^\n]*/g, ''))) { bad.push('key'); L.push('✗ Yayındaki ayar dosyasında gizli anahtar var gibi görünüyor! Hemen kaldır ve anahtarı yenile.'); } else L.push('✓ Yayındaki bulut ayarı (cs-config.js) doğru ve gizli anahtar içermiyor'); } catch (e) { L.push('⚠ cs-config.js kontrol edilemedi.'); }
                if (v && v.writeTest) {
                    const H = { apikey: d.anonKey, Authorization: 'Bearer ' + d.anonKey, 'Content-Type': 'application/json' }, base = String(d.url).replace(/\/+$/, ''), col = (d.cols || []).find(c => c !== 'skorlar') || (d.cols || [])[0];
                    if (d.access !== 'private' && col) {
                        try {
                            const w = await fetch(base + '/rest/v1/' + col, { method: 'POST', headers: Object.assign({ Prefer: 'return=representation' }, H), body: JSON.stringify({ data: { canli_deneme: true, t: Date.now() } }) });
                            if (w.status !== 201) { bad.push('w'); L.push('✗ Deneme kaydı yazılamadı (' + w.status + '): erişim kuralları (RLS) kurulmamış olabilir.'); }
                            else { const row = (await w.json().catch(() => []))[0] || {}, rd = await fetch(base + '/rest/v1/' + col + '?id=eq.' + encodeURIComponent(row.id || '') + '&select=id,data', { headers: H }), arr = await rd.json().catch(() => []);
                                if (rd.status === 200 && arr.length && arr[0].data && arr[0].data.canli_deneme) L.push('✓ Bulut yazma ve okuma çalışıyor (' + col + ')'); else { bad.push('r'); L.push('✗ Yazılan kayıt geri okunamadı (' + rd.status + ').'); }
                                if (row.id) { const dl = await fetch(base + '/rest/v1/' + col + '?id=eq.' + encodeURIComponent(row.id), { method: 'DELETE', headers: H }); L.push(dl.status === 204 || dl.status === 200 ? 'ℹ Deneme kaydı silindi.' : 'ℹ Deneme kaydı tabloda kaldı (bu erişim türünde silme kapalı); istersen Supabase\'den sil.'); } }
                        } catch (e) { bad.push('w'); L.push('✗ Bulut yazma denemesi başarısız (ağ/CORS).'); }
                    } else L.push('ℹ Özel erişimde kayıt için kullanıcı girişi gerekir; yazma denemesi yapılmadı.');
                    const sf = (d.fns || []).find(x => x.tpl === 'skor');
                    if (sf) { try { const r = await fetch(base + '/functions/v1/' + sf.name, { method: 'POST', headers: H, body: JSON.stringify({ oyun: 'canli-deneme', ad: 'Deneme', skor: 1 }) }); L.push(r.status === 200 ? '✓ Skor fonksiyonu kayıt aldı (tabloda "canli-deneme" skoru kaldı).' : '✗ Skor fonksiyonu ' + r.status + ' döndü.'); if (r.status !== 200) bad.push('fn'); } catch (e) { bad.push('fn'); L.push('✗ Skor fonksiyonuna ulaşılamadı.'); } }
                }
            }
            return { ok: !bad.length, msg: L.join('\n'), canSkip: true };
        }
