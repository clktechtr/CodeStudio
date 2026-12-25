import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createHarness(initialFiles = {}, opts = {}) {
  const store = new Map();
  const elements = new Map();
  const makeEl = (id = '') => ({
    id,
    textContent: '',
    innerText: '',
    value: '',
    checked: true,
    disabled: false,
    open: false,
    className: '',
    dataset: {},
    children: [],
    parentNode: null,
    scrollTop: 0,
    scrollHeight: 0,
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    insertBefore(n, ref) {
      n.parentNode = this;
      const i = this.children.indexOf(ref);
      if (i >= 0) this.children.splice(i, 0, n);
      else this.children.push(n);
      return n;
    },
    remove() {
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter(x => x !== this);
      }
      elements.delete(this.id);
    },
    setAttribute() {},
    addEventListener() {},
  });

  const csaLog = makeEl('csaLog');
  const csaContainer = makeEl('csaContainer');
  csaContainer.appendChild(csaLog);
  elements.set('csaLog', csaLog);
  elements.set('csaWs', makeEl('csaWs'));
  elements.set('csaRollback', makeEl('csaRollback'));

  const project = {
    name: opts.name || 'demo-app',
    active: opts.active || Object.keys(initialFiles)[0] || 'src/App.jsx',
    files: Object.assign({}, initialFiles),
    bins: {},
  };

  const toasts = [];
  const aiMsgs = [];
  const agent = { running: false, stop: false };
  const sessions = {};
  const aiReplies = (opts.aiReplies || []).slice();
  const aiCalls = [];

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Set,
    Map,
    Uint16Array,
    Error,
    Promise,
    AbortController,
    parseInt,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    document: {
      getElementById: id => elements.get(id) || null,
      createElement: tag => {
        const el = makeEl();
        el.tagName = tag;
        return el;
      },
      dispatchEvent: () => {},
    },
    project,
    sessions,
    aiMsgs,
    aiBusy: false,
    aiThink: '',
    aiProv: 'gemini',
    aiModelsCache: { gemini: ['gemini-2.5-flash', 'gemini-2.0-flash'] },
    agent,
    errorActive: !!opts.errorActive,
    lastErrorText: opts.lastErrorText || '',
    AI_PROT: /^(\.github\/|android\/|node_modules\/)/i,
    AR_RE: /\.(ino|pde|cpp|c|h|hpp)$/i,
    TEST_RE: /\.test\.[jt]sx?$/i,
    FMT_PARSER: { js: 'babel', jsx: 'babel', json: 'json', css: 'css', html: 'html' },
    FMT_CPP: ['ino', 'cpp', 'c', 'h'],
    has: (obj, k) => Object.prototype.hasOwnProperty.call(obj, k),
    fileText: p => (Object.prototype.hasOwnProperty.call(project.files, p) ? String(project.files[p]) : ''),
    opPath: raw => {
      const p = String(raw || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
      if (!p || p.includes('..')) return null;
      return p;
    },
    extOf: p => {
      const m = /\.([a-z0-9]+)$/i.exec(p || '');
      return m ? m[1].toLowerCase() : '';
    },
    pathConflict: () => false,
    criticOn: () => false,
    planOn: () => !!opts.planOn,
    autopilotOn: () => !!opts.autopilotOn,
    agentMax: () => opts.maxSteps || 6,
    agentModel: () => 'gemini-2.5-flash',
    agentSplit: g => ({ g, note: '' }),
    agentStatus: () => {},
    aiHasKeyNow: () => true,
    aiSaveChat: () => {},
    aiRefreshUi: () => {},
    aiRenderChat: () => {},
    aiKillSession: () => {},
    aiApplyOps: ops => {
      let n = 0;
      for (const o of ops) {
        if (o.op === 'del' && Object.prototype.hasOwnProperty.call(project.files, o.a)) {
          delete project.files[o.a]; n++;
        } else if (o.op === 'mv' && Object.prototype.hasOwnProperty.call(project.files, o.a)) {
          project.files[o.b] = project.files[o.a]; delete project.files[o.a]; n++;
        }
      }
      return n;
    },
    aiApplyFiles: list => {
      for (const f of list) project.files[f.path] = f.v;
    },
    FILE_POLICY: { gate: async list => list },
    clearError: () => { sandbox.errorActive = false; sandbox.lastErrorText = ''; },
    runOrCompileCode: () => {},
    renderFiles: () => {},
    switchFile: () => {},
    scheduleSave: () => {},
    toast: msg => toasts.push(msg),
    platLine: () => 'web-test',
    arduinoFiles: () => Object.keys(project.files).filter(n => /\.(ino|cpp|h)$/i.test(n)),
    arduinoLint: () => ({ errs: [], warns: [], libs: [] }),
    pinGuessBoard: () => 'uno',
    pinProjectReport: () => ({ items: [] }),
    pinReportText: () => 'Pinler temiz.',
    tsFiles: () => [],
    axFirstTurn: fn => fn(),
    axMapText: () => 'map',
    axDeps: () => [],
    axWho: () => [],
    axSymbols: () => [],
    axTestsFor: () => [],
    axRunRelated: async () => ({ ran: false, problems: [], pass: 0 }),
    axApplyEdits: (base, edits) => {
      let text = base, n = 0;
      for (const e of edits) {
        if (!text.includes(e.s)) return { ok: false, err: 'SEARCH bulunamadı: ' + e.s };
        text = text.replace(e.s, e.r);
        n++;
      }
      return { ok: true, text, n };
    },
    lintFile: opts.lintFile || (async () => []),
    fmtText: async (_p, c) => ({ out: c, how: 'none' }),
    csPlanWanted: g => String(g).length >= 60,
    agTlHook: () => {},
    aiBadGet: () => ({}),
    aiOrder: (_p, list) => list,
    CST: { event: () => {} },
    modal: async () => ({ index: 2, value: '' }),
    aiComplete: async req => {
      aiCalls.push(req);
      const next = aiReplies.shift();
      if (!next) throw new Error('Test mock: aiReplies bitti');
      return typeof next === 'function' ? next(req) : { text: next, model: 'mock-model' };
    },
  };

  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  const agentFiles = [
    'src/js/agent/diff.js',
    'src/js/agent/checkpoint.js',
    'src/js/agent/parser.js',
    'src/js/agent/libguard.js',
    'src/js/agent/planner.js',
    'src/js/agent/verifier.js',
    'src/js/agent/tools.js',
    'src/js/agent/workspace.js',
    'src/js/agent/memory.js',
    'src/js/agent/engine.js',
    'src/js/agent/selfheal.js',
  ];
  for (const rel of agentFiles) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  const classes = vm.runInContext('({ CSDiff, CSCheckpoint, CSParse, CSLibGuard, CSPlanner, CSVerifier, CSTools, CSWorkspace, CSMemory, CSAgent, CSSelfHeal, CSCircuitSync })', ctx);
  return { ctx, sandbox, project, aiMsgs, aiCalls, toasts, agent, ...classes };
}

test('CSDiff: satır ve proje farkı özeti doğru hesaplanır', () => {
  const { CSDiff } = createHarness();
  const s = CSDiff.stats('a\nb\nc', 'a\nB\nc\nd');
  assert.equal(s.changed, true);
  assert.equal(s.added, 2);
  assert.equal(s.removed, 1);

  const proj = CSDiff.project(
    { 'a.js': 'line1\nline2', 'del.js': 'gone' },
    { 'a.js': 'line1\nline2-mod', 'new.js': 'x\ny' }
  );
  assert.equal(proj.added.length, 1);
  assert.equal(proj.deleted.length, 1);
  assert.equal(proj.modified.length, 1);
  assert.equal(proj.changedCount, 3);
  assert.match(proj.summary, /\+1 yeni/);
  assert.match(proj.summary, /~1 değişti/);
  assert.match(proj.summary, /-1 silindi/);

  const sn = CSDiff.snippet('a.js', '1\nold\n3', '1\nnew\n3');
  assert.match(sn, /- old/);
  assert.match(sn, /\+ new/);
});

test('CSParse: thinking temizliği, trailing comma, iç içe çit ve çoklu eylem', () => {
  const { CSParse } = createHarness();

  // <think> bloğu + trailing comma
  const r1 = CSParse.step('<think>Önce düşüneyim</think>\n{"thought":"ok","action":"readFile","args":{"path":"a.js",},}');
  assert.equal(r1.action, 'readFile');
  assert.equal(r1.args.path, 'a.js');

  // ```json içinde README backtick'i olan içerik
  const readmeJson = '```json\n{"thought":"yaz","action":"writeFile","args":{"path":"README.md","content":"Başlık\\n```js\\nconst x = 1;\\n```\\nBitiş"}}\n```';
  const r2 = CSParse.step(readmeJson);
  assert.equal(r2.action, 'writeFile');
  assert.equal(r2.args.path, 'README.md');
  assert.match(r2.args.content, /const x = 1/);

  // Çoklu eylem (actions dizisi) ve tool takma adı
  const multi = CSParse.steps('{"thought":"incele","actions":[{"action":"readOutline","args":{"path":"a.js"}},{"tool":"findReferences","args":{"symbol":"foo"}}]}');
  assert.equal(multi.length, 2);
  assert.equal(multi[0].action, 'readOutline');
  assert.equal(multi[1].action, 'findReferences');

  // Geçersiz yanıt
  assert.equal(CSParse.step('Sadece düz metin, JSON yok'), null);
});

test('CSPlanner: plan ayrıştırma, adım güncelleme ve promptBlock', () => {
  const { CSPlanner } = createHarness();
  const pl = new CSPlanner();
  pl.load('1. Dosyayı oku (src/App.jsx)\n2. Sayacı düzelt\n3. Kontrol et', 'Renkleri koru');
  assert.equal(pl.steps.length, 3);
  assert.equal(pl.steps[0].status, 'active');
  pl.mark(1, 'done');
  assert.equal(pl.steps[0].status, 'done');
  assert.equal(pl.steps[1].status, 'active');
  const c = pl.counts();
  assert.equal(c.done, 1);
  assert.equal(c.total, 3);
  assert.match(pl.promptBlock(), /Renkleri koru/);
});

test('CSMemory: ekleme, geri çağırma, dedup ve patchFile kuralı', () => {
  const { CSMemory } = createHarness();
  const m = new CSMemory();
  m.add('React bileşeninde key prop eklemeyi unutma', ['react', 'key'], 'error', 'auto');
  m.add('React bileşeninde key prop eklemeyi unutma', ['react', 'key'], 'error', 'auto');
  assert.equal(m.L.length, 1);
  assert.equal(m.L[0].n, 2);
  const rec = m.recall('react list key hatası', 3);
  assert.equal(rec.length, 1);
  const rule = CSMemory.toolRule('find metni App.jsx içinde bulunamadı');
  assert.match(rule[0], /patchFile/);
});

test('CSTools: yeni araçlar (batchRead, readOutline, findReferences, showDiff, updatePlan)', async () => {
  const h = createHarness({
    'src/App.jsx': 'export function App() {\n  const x = helper(1);\n  return x;\n}\n',
    'src/util.js': 'export function helper(n) {\n  return n + 1;\n}\nclass Calc {}\n',
  });
  const ag = new h.CSAgent();
  ag.baseline = h.CSCheckpoint.capture();
  ag.planner.load('1. App oku\n2. helper güncelle', '');

  const br = await ag.tools.call('batchRead', { paths: ['src/App.jsx', 'src/util.js', 'yok.js'] });
  assert.match(br, /src\/App\.jsx/);
  assert.match(br, /src\/util\.js/);
  assert.match(br, /DOSYA YOK/);

  const out = await ag.tools.call('readOutline', { path: 'src/util.js' });
  assert.match(out, /1: export function helper/);
  assert.match(out, /4: class Calc/);

  const refs = await ag.tools.call('findReferences', { symbol: 'helper' });
  assert.match(refs, /TANIMLAR \(1\)/);
  assert.match(refs, /src\/util\.js:1/);
  assert.match(refs, /KULLANIMLAR \(1\)/);
  assert.match(refs, /src\/App\.jsx:2/);

  await ag.tools.call('patchFile', { path: 'src/util.js', find: 'return n + 1;', replace: 'return n + 2;' });
  const diff = await ag.tools.call('showDiff', {});
  assert.match(diff, /~ src\/util\.js \(\+1\/-1\)/);

  const up = await ag.tools.call('updatePlan', { step: 1, status: 'done' });
  assert.match(up, /1\/2/);
});

test('CSVerifier: önizleme ve söz dizimi hatasını yakalar', async () => {
  const h = createHarness(
    { 'src/bad.js': 'function broken( {' },
    {
      errorActive: true,
      lastErrorText: 'SyntaxError: Unexpected token',
      lintFile: async () => [{ level: 'err', line: 1, msg: 'Unexpected token' }],
    }
  );
  const ag = new h.CSAgent();
  ag.tools.lastWriteAt = Date.now() - 5000;
  ag.written.add('src/bad.js');
  const vr = await ag.verifier.run();
  assert.ok(vr.problems.some(p => /HATA VAR/.test(p)));
  assert.ok(vr.problems.some(p => /Söz dizimi hatası/.test(p)));
});

test('CSAgent v3: çoklu salt-okunur adım, finish reddi, patch + doğrulama ve diff özeti', async () => {
  const h = createHarness(
    {
      'src/App.jsx': 'export function App() { return greet(); }\n',
      'src/greet.js': 'export function greet() { return "merhaba"; }\n',
    },
    {
      autopilotOn: true,
      maxSteps: 6,
      aiReplies: [
        // 1. adım: çoklu salt-okunur eylem
        JSON.stringify({
          thought: 'Önce iskelet ve referanslara bakalım',
          actions: [
            { action: 'readOutline', args: { path: 'src/App.jsx' } },
            { action: 'findReferences', args: { symbol: 'greet' } },
          ],
        }),
        // 2. adım: değişiklik yapmadan finish → reddedilmeli
        JSON.stringify({ thought: 'Bitti sanıyorum', action: 'finish', args: { summary: 'tamam' } }),
        // 3. adım: patchFile ile düzelt
        JSON.stringify({
          thought: 'Selamı güncelle',
          action: 'patchFile',
          args: { path: 'src/greet.js', find: '"merhaba"', replace: '"selam v3"' },
        }),
        // 4. adım: finish → doğrulanıp başarıyla bitmeli
        JSON.stringify({ thought: 'Doğrulandı', action: 'finish', args: { summary: 'Selam güncellendi.' } }),
      ],
    }
  );

  const ag = new h.CSAgent();
  ag.tools.lastWriteAt = Date.now() - 5000;
  const origGetErr = ag.tools.getErrors.bind(ag.tools);
  ag.tools.getErrors = async () => 'Hata yok (önizleme temiz).';
  assert.ok(origGetErr);

  const res = await ag.run('Selam mesajını selam v3 yap', { noPlan: true });
  assert.equal(res.ok, true);
  assert.equal(res.wrote, 1);
  assert.equal(h.project.files['src/greet.js'], 'export function greet() { return "selam v3"; }');
  assert.equal(res.diff.modified.length, 1);
  assert.equal(res.diff.modified[0].path, 'src/greet.js');
  // İlk yanıttaki 2 salt-okunur araç tek adımda çalıştı, finish reddi + patch + finish -> toplam 4 araç çağrısı
  assert.ok(ag.lastRun.toolCalls >= 3);
  assert.match(h.aiMsgs[h.aiMsgs.length - 1].text, /Değişiklik:/);
});

test('CSAgent v3: A->B->A->B salınımını tespit edip döngüyü kırar', async () => {
  const h = createHarness(
    { 'src/a.js': 'const a = 1;\n', 'src/b.js': 'const b = 2;\n' },
    {
      autopilotOn: true,
      maxSteps: 10,
      aiReplies: [
        JSON.stringify({ thought: 'a', action: 'readFile', args: { path: 'src/a.js' } }),
        JSON.stringify({ thought: 'b', action: 'readFile', args: { path: 'src/b.js' } }),
        JSON.stringify({ thought: 'a2', action: 'readFile', args: { path: 'src/a.js' } }),
        JSON.stringify({ thought: 'b2', action: 'readFile', args: { path: 'src/b.js' } }),
      ],
    }
  );
  const ag = new h.CSAgent();
  const res = await ag.run('Döngü testi', { noPlan: true });
  assert.equal(res.ok, false);
  assert.match(res.reason, /salınım/);
});

test('CSAgent v3: compress yinelenen readFile çıktılarını kısaltır', () => {
  const { CSAgent } = createHarness();
  const ag = new CSAgent();
  const big = 'x'.repeat(2000);
  const turns = [
    { role: 'user', text: 'GÖREV: test' },
    { role: 'user', text: 'GÖZLEM (readFile):\n--- src/App.jsx (50 satır) ---\n' + big },
    { role: 'model', text: '{}' },
    { role: 'user', text: 'GÖZLEM (readFile):\n--- src/App.jsx (50 satır) ---\n' + big },
    { role: 'model', text: '{}' },
    { role: 'user', text: 'GÖZLEM (getErrors):\nHata yok' },
    { role: 'model', text: '{}' },
    { role: 'user', text: 'GÖZLEM (getErrors):\nHata yok' },
    { role: 'model', text: '{}' },
  ];
  const comp = ag.compress(turns);
  assert.match(comp[1].text, /daha güncel okuma/);
  assert.ok(comp[1].text.length < turns[1].text.length);
  assert.ok(CSAgent.estimateTokens(comp, 'sys') > 0);
});

test('CSTools: readCache tekrar okumayı engeller ve yazma sonrası sıfırlanır', async () => {
  const bigBody = 'export function calc() {\n' + '  const x = 1;\n'.repeat(40) + '  return x;\n}';
  const h = createHarness({ 'src/calc.js': bigBody });
  const ag = new h.CSAgent();
  const r1 = await ag.tools.call('readFile', { path: 'src/calc.js' });
  assert.match(r1, /export function calc/);
  assert.equal(ag.tools.cacheHits, 0);

  const r2 = await ag.tools.call('readFile', { path: 'src/calc.js' });
  assert.match(r2, /değişmedi/);
  assert.equal(ag.tools.cacheHits, 1);

  const wr = await ag.tools.call('patchFile', { path: 'src/calc.js', find: 'return x;', replace: 'return x + 1;' });
  assert.match(wr, /\[\+1\/-1 satır\]/);

  const r3 = await ag.tools.call('readFile', { path: 'src/calc.js' });
  assert.match(r3, /return x \+ 1;/);
});

test('CSAgent v3.5: usage token sayacı, truncated uyarısı ve lastDiff snippet', async () => {
  const h = createHarness(
    { 'src/app.js': 'export const title = "eski";' },
    {
      autopilotOn: true,
      maxSteps: 6,
      aiReplies: [
        () => ({ text: '{"thought":"yarım","action":"writeFile","args":{"path":"src/app.js"', model: 'mock-m', usage: { total: 120 }, truncated: true }),
        () => ({ text: JSON.stringify({ thought: 'yama yap', action: 'patchFile', args: { path: 'src/app.js', find: '"eski"', replace: '"yeni"' } }), model: 'mock-m', usage: { total: 80 } }),
        () => ({ text: JSON.stringify({ thought: 'bitti', action: 'finish', args: { summary: 'Başlık güncellendi.' } }), model: 'mock-m', usage: { total: 50 } }),
      ],
    }
  );
  const ag = new h.CSAgent();
  ag.tools.getErrors = async () => 'Hata yok (önizleme temiz).';
  const res = await ag.run('Başlığı güncelle', { noPlan: true });
  assert.equal(res.ok, true);
  assert.equal(ag.lastRun.realTokens, 250);
  assert.ok(ag.lastDiff && ag.lastDiff.snippets.length >= 1);
  assert.match(ag.lastDiff.snippets[0], /- export const title = "eski";/);
  assert.match(ag.lastDiff.snippets[0], /\+ export const title = "yeni";/);
  assert.match(h.aiMsgs[h.aiMsgs.length - 1].text, /250 tok/);
});

test('CSAgent v3.5: abort() devam eden isteği anında iptal eder', async () => {
  let capturedSignal = null;
  const h = createHarness(
    { 'src/a.js': 'const a = 1;' },
    {
      autopilotOn: true,
      maxSteps: 4,
      aiReplies: [
        async req => {
          capturedSignal = req.signal;
          return new Promise((_res, rej) => {
            req.signal.addEventListener('abort', () => {
              const e = new Error('Durduruldu');
              e.name = 'AbortError';
              rej(e);
            });
          });
        },
      ],
    }
  );
  const ag = new h.CSAgent();
  const p = ag.run('Uzun görev', { noPlan: true });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(capturedSignal);
  h.agent.stop = true;
  ag.abort();
  const res = await p;
  assert.equal(capturedSignal.aborted, true);
  assert.equal(res.stopped, true);
});

test('CSTools v4: createFiles birden çok dosya yazar ve patchFile yedek toleransını kullanır', async () => {
  const h = createHarness({
    'src/main.js': 'function run() {\n    return 1;\n}',
  });
  const ag = new h.CSAgent();
  const cf = await ag.tools.call('createFiles', {
    files: [
      { path: 'src/a.js', content: 'export const a = 1;' },
      { path: 'src/b.js', content: 'export const b = 2;' },
    ],
  });
  assert.match(cf, /2\/2 dosya yazıldı/);
  assert.equal(h.project.files['src/a.js'], 'export const a = 1;');
  assert.equal(h.project.files['src/b.js'], 'export const b = 2;');

  // Girinti farkıyla yedek eşleşme (axApplyEdits devreye girer)
  h.sandbox.axApplyEdits = (base, edits) => ({
    ok: true,
    n: edits.length,
    text: base.replace('return 1;', 'return 42;'),
  });
  const pf = await ag.tools.call('patchFile', {
    path: 'src/main.js',
    find: 'function run() {\n  return 1;',
    replace: 'function run() {\n  return 42;',
  });
  assert.match(pf, /girinti toleransıyla uygulandı/);
  assert.match(h.project.files['src/main.js'], /return 42;/);
});

test('CSWorkspace v4: setStatus rozeti ve csaBar oluşturur', () => {
  const h = createHarness();
  const ws = new h.CSWorkspace();
  ws.setStatus('run', '● Çalışıyor');
  ws.setStatus('ok', '✓ Doğrulandı');
  const box = h.sandbox.document.getElementById('csaLog');
  assert.ok(box.parentNode.children.length >= 2);
});


