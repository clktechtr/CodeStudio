import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(ROOT, 'src', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function build() {
  const t0 = Date.now();
  const jsBundle = manifest.js.map(rel => read(rel)).join('\n');

  // Quick syntax verification of the combined application bundle
  try {
    new vm.Script(jsBundle, { filename: 'bundle.js' });
  } catch (err) {
    console.error('❌ JS söz dizimi hatası (bundle):', err.message);
    process.exit(1);
  }

  let html = read(manifest.template);
  html = html.replace(/\/\*@@INJECT:([^*]+)@@\*\//g, (_m, target) => {
    if (target === 'JS_BUNDLE') return jsBundle;
    return read(target);
  });

  const outArg = process.argv.find(a => a.startsWith('--out='));
  const outRel = outArg ? outArg.slice(6) : manifest.output;
  const outFull = path.join(ROOT, outRel);
  fs.mkdirSync(path.dirname(outFull), { recursive: true });
  fs.writeFileSync(outFull, html, 'utf8');

  const publicDir = path.join(ROOT, 'public');
  if (!outArg && fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, path.dirname(outFull), { recursive: true });
  }

  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`✅ Build tamamlandı: ${outRel} (${kb} KB, ${manifest.js.length} JS modülü, ${Date.now() - t0} ms)`);
  return outFull;
}

function checkParity() {
  const origPath = path.join(ROOT, 'CodeStudio-Mobile-IDE-v105-ajan-yama.html');
  if (!fs.existsSync(origPath)) {
    console.log('ℹ Orijinal referans HTML bulunamadı, parity atlandı.');
    return;
  }
  const built = fs.readFileSync(path.join(ROOT, manifest.output), 'utf8');
  const orig = fs.readFileSync(origPath, 'utf8');
  if (built === orig) {
    console.log('✅ BYTE-FOR-BYTE PARITY: %100 birebir eşleşiyor!');
  } else {
    console.error(`❌ Parity farkı: built=${built.length} orig=${orig.length}`);
    for (let i = 0; i < Math.min(built.length, orig.length); i++) {
      if (built[i] !== orig[i]) {
        console.error(`İlk fark offset=${i}`);
        console.error('BUILT:', JSON.stringify(built.slice(Math.max(0, i - 40), i + 60)));
        console.error('ORIG :', JSON.stringify(orig.slice(Math.max(0, i - 40), i + 60)));
        break;
      }
    }
    process.exit(1);
  }
}

build();
if (process.argv.includes('--verify-parity')) checkParity();
