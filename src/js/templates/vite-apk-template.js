        /* ---------------- APK'YE HAZIR VITE PROJESİ ---------------- */
        function makeCapConfig(i, webDir) {
            return JSON.stringify({ appId: i.appId, appName: i.name, webDir: webDir || 'dist', server: { androidScheme: 'https' } }, null, 2);
        }

        const PLAIN_BUILD = [
            "import fs from 'node:fs';",
            "import path from 'node:path';",
            "// Düz HTML projesini www/ klasörüne kopyalar (Capacitor'un webDir'i).",
            "// Web görsellerini assets/ DIŞINDA tut (assets/ yalnızca simge ve açılış ekranı içindir).",
            "const skipDirs = new Set(['node_modules', 'android', 'ios', 'www', '.git', '.github', 'assets', 'scripts', 'dist', 'build']);",
            "const skipFiles = new Set(['package.json', 'package-lock.json', 'capacitor.config.json', '.gitignore', 'README.md']);",
            "fs.rmSync('www', { recursive: true, force: true });",
            "fs.mkdirSync('www');",
            "for (const e of fs.readdirSync('.', { withFileTypes: true })) {",
            "  if (e.isDirectory() ? skipDirs.has(e.name) : skipFiles.has(e.name)) continue;",
            "  fs.cpSync(e.name, path.join('www', e.name), { recursive: true });",
            "}",
            "if (!fs.existsSync('www/index.html')) { console.error('index.html bulunamadi'); process.exit(1); }",
            "console.log('www hazir:', fs.readdirSync('www').join(', '));",
            ""
        ].join('\n');

        function makePackageJson(i, plain) {
            if (plain) return JSON.stringify({
                name: i.pkg, private: true, version: '1.0.0', type: 'module',
                scripts: { build: 'node scripts/build-www.mjs' },
                dependencies: { '@capacitor/android': '^7.0.0', '@capacitor/core': '^7.0.0' },
                devDependencies: { '@capacitor/assets': '^3.0.5', '@capacitor/cli': '^7.0.0' }
            }, null, 2);
            return JSON.stringify({
                name: i.pkg, private: true, version: '1.0.0', type: 'module',
                scripts: { dev: 'vite', build: 'vite build' },
                dependencies: {
                    '@capacitor/android': '^7.0.0',
                    '@capacitor/core': '^7.0.0',
                    'react': '^18.3.1',
                    'react-dom': '^18.3.1'
                },
                devDependencies: {
                    '@capacitor/assets': '^3.0.5',
                    '@capacitor/cli': '^7.0.0',
                    '@vitejs/plugin-react': '^4.3.0',
                    'autoprefixer': '^10.4.20',
                    'postcss': '^8.4.47',
                    'tailwindcss': '^3.4.14',
                    'vite': '^5.4.0'
                }
            }, null, 2);
        }

        function page16Step(apkPath) {
            return [
                "      - name: 16 KB bellek hizalama kontrolü (Google Play)",
                "        continue-on-error: true",
                "        run: |",
                "          APK=$(ls " + apkPath + " | head -1)",
                "          rm -rf _chk16 && mkdir _chk16 && unzip -q -o \"$APK\" 'lib/*' -d _chk16 2>/dev/null || true",
                "          N=0; BAD=0",
                "          for f in $(find _chk16 -name '*.so' | grep -E 'arm64-v8a|x86_64'); do",
                "            N=$((N+1))",
                "            for a in $(readelf -lW \"$f\" | awk '$1==\"LOAD\"{print $NF}'); do",
                "              if [ $((a)) -lt 16384 ]; then BAD=$((BAD+1)); echo \"::warning::$(basename \"$f\") 16 KB hizali degil (hizalama $a)\"; break; fi",
                "            done",
                "          done",
                "          if [ $N -eq 0 ]; then MSG=\"Yerel (.so) kutuphane yok: 16 KB uyumsuzlugu riski yok.\"; elif [ $BAD -eq 0 ]; then MSG=\"$N yerel kutuphane kontrol edildi: hepsi 16 KB uyumlu.\"; else MSG=\"UYARI: $BAD / $N yerel kutuphane 16 KB uyumlu DEGIL. Google Play yuklemeyi reddedebilir; ilgili eklentiyi guncelle.\"; fi",
                "          echo \"$MSG\"",
                "          { echo '### 16 KB bellek hizalama'; echo \"$MSG\"; } >> \"${GITHUB_STEP_SUMMARY:-/dev/null}\"",
                ""
            ].join('\n') + '\n';
        }
        function versionStep(i) {
            i = i || {};
            const perms = (i.perms || []).filter(p => /^[A-Z_]+$/.test(p));
            const code = parseInt(i.verCode, 10) > 0 ? parseInt(i.verCode, 10) : 1;
            const name = /^[\w.\-]+$/.test(i.verName || '') ? i.verName : '1.0.0';
            let t = `      - name: Surum ve izinleri uygula
        run: |
          sed -i -E 's/versionCode [0-9]+/versionCode ${code}/; s/versionName "[^"]*"/versionName "${name}"/' android/app/build.gradle`;
            if (perms.length) t += `
          M=android/app/src/main/AndroidManifest.xml
          for P in ${perms.join(' ')}; do
            grep -q "android.permission.$P" $M || sed -i -E '0,/<application/s#^([[:space:]]*)<application#\\1<uses-permission android:name="android.permission.'"$P"'" />\\n\\1<application#' $M
          done`;
            if (i.full) t += `
          S=android/app/src/main/res/values/styles.xml
          if [ -f $S ] && ! grep -q windowFullscreen $S; then sed -i -E '/<style name="AppTheme.NoActionBar"/a\\        <item name="android:windowFullscreen">true</item>' $S; fi`;
            if (i.orient === 'portrait' || i.orient === 'landscape') t += `
          M=android/app/src/main/AndroidManifest.xml
          grep -q 'android:screenOrientation' $M || sed -i -E '0,/<activity /s#<activity #<activity android:screenOrientation="${i.orient}" #' $M`;
            return t + '\n\n';
        }

        function makeWorkflow(i) {
            return `name: Android APK Derle
on:
  push:
    branches: [ main ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21

${tsStep()}      - name: Bağımlılıkları kur ve web'i derle
        run: |
          npm install
          npm run build

      - name: Android platformunu hazırla
        run: |
          [ -d android ] || npx cap add android
          [ ! -d assets ] || npx capacitor-assets generate --android
          npx cap sync android

${versionStep(i)}      - name: Debug APK derle
        working-directory: android
        run: |
          chmod +x ./gradlew
          ./gradlew assembleDebug

${page16Step('android/app/build/outputs/apk/debug/app-debug.apk')}      - uses: actions/upload-artifact@v4
        with:
          name: app-debug-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk

      - name: APK'yı Release olarak yayınla (QR / indirme bağlantısı)
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          TAG="apk-\${{ github.run_number }}"
          cp android/app/build/outputs/apk/debug/app-debug.apk app-debug.apk
          gh release create "$TAG" app-debug.apk --repo "\${{ github.repository }}" --target "\${{ github.sha }}" --title "APK $TAG" --notes "CodeStudio ile derlendi" || gh release upload "$TAG" app-debug.apk --repo "\${{ github.repository }}" --clobber`;
        }

        function makeReleaseWorkflow(i) {
            return `# CodeStudio tarafından üretildi. İmza anahtarı CodeStudio'daki "İmzalı APK / AAB" panelinden otomatik üretilir
# ve GitHub secret olarak yüklenir (KEYSTORE_BASE64, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD). Anahtarı KAYBETME.
name: Android Release (imzali)
on:
  workflow_dispatch:
  push:
    tags: [ 'v*' ]

permissions:
  contents: write

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 21

${tsStep()}      - name: Web'i derle ve Android'i hazirla
        run: |
          npm install
          npm run build
          [ -d android ] || npx cap add android
          [ ! -d assets ] || npx capacitor-assets generate --android
          npx cap sync android

${versionStep(i)}      - name: Release APK ve AAB derle (imzasiz)
        working-directory: android
        run: |
          chmod +x ./gradlew
          ./gradlew assembleRelease bundleRelease

${page16Step('android/app/build/outputs/apk/release/*.apk')}      - name: Imzala
        env:
          KEYSTORE_BASE64: \${{ secrets.KEYSTORE_BASE64 }}
          KS_PASS: \${{ secrets.KEYSTORE_PASSWORD }}
          KEY_ALIAS: \${{ secrets.KEY_ALIAS }}
          KEY_PASS: \${{ secrets.KEY_PASSWORD }}
        run: |
          [ -n "$KEYSTORE_BASE64" ] || { echo "KEYSTORE_BASE64 secret tanimli degil"; exit 1; }
          echo "$KEYSTORE_BASE64" | base64 -d > "$RUNNER_TEMP/release.jks"
          BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
          UNSIGNED=$(ls android/app/build/outputs/apk/release/*.apk | head -1)
          mkdir -p out
          if "$BT/zipalign" 2>&1 | grep -q -- "-P "; then PAGE="-P 16"; else PAGE="-p"; fi
          "$BT/zipalign" $PAGE -f 4 "$UNSIGNED" out/aligned.apk
          "$BT/apksigner" sign --ks "$RUNNER_TEMP/release.jks" --ks-pass env:KS_PASS --key-pass env:KEY_PASS --ks-key-alias "$KEY_ALIAS" --out out/app-release.apk out/aligned.apk
          "$BT/apksigner" verify out/app-release.apk
          rm out/aligned.apk
          cp android/app/build/outputs/bundle/release/app-release.aab out/app-release.aab
          jarsigner -keystore "$RUNNER_TEMP/release.jks" -storepass:env KS_PASS -keypass:env KEY_PASS out/app-release.aab "$KEY_ALIAS"
          rm "$RUNNER_TEMP/release.jks"

      - uses: actions/upload-artifact@v4
        with:
          name: release-imzali
          path: out/

      - name: Release olarak yayinla
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          TAG="release-\${{ github.run_number }}"
          gh release create "$TAG" out/* --repo "\${{ github.repository }}" --target "\${{ github.sha }}" --title "Imzali surum $TAG" --notes "CodeStudio ile derlendi" || gh release upload "$TAG" out/* --repo "\${{ github.repository }}" --clobber`;
        }

        const VITE_INDEX = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Mobil Uygulama</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.jsx"><\/script>
</body>
</html>
`;

        const VITE_CONFIG = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' Capacitor (APK) içinde dosyaların doğru yüklenmesi için gereklidir.
export default defineConfig({
  plugins: [react()],
  base: './'
});
`;

        const TW_CSS = `@tailwind base;
@tailwind components;
@tailwind utilities;

body { margin: 0; }
`;
        const TW_CONFIG = `export default {
  content: ['./index.html', './*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  theme: { extend: {} },
  plugins: []
};
`;
        const POSTCSS_CONFIG = `export default { plugins: { tailwindcss: {}, autoprefixer: {} } };
`;
        const GLOBALS_JS = `// AI'ın yazdığı tek dosya React kodu React ve ReactDOM'u global olarak kullanır.
import React from 'react';
import * as ReactDOM from 'react-dom/client';
window.React = React;
window.ReactDOM = ReactDOM;
`;
        const GITIGNORE = `node_modules
dist
.DS_Store
`;

        function viteMain(appImport) {
            return `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '${appImport}';
import './index.css';

createRoot(document.getElementById('root')).render(<App />);
`;
        }

        function viteFiles(i) {
            return {
                'index.html': VITE_INDEX,
                'src/main.jsx': viteMain('./App.jsx'),
                'src/App.jsx': `import React, { useState } from 'react';
import Counter from './components/Counter.jsx';

export default function App() {
  const [todos, setTodos] = useState([
    { id: 1, text: 'Projeyi ZIP olarak indir', done: true },
    { id: 2, text: 'GitHub deposuna yükle', done: false },
    { id: 3, text: 'Actions sekmesinden APK dosyasını al', done: false }
  ]);
  const [input, setInput] = useState('');

  const addTodo = () => {
    const text = input.trim();
    if (!text) return;
    setTodos([...todos, { id: Date.now(), text, done: false }]);
    setInput('');
  };
  const toggle = (id) => setTodos(todos.map(t => (t.id === id ? { ...t, done: !t.done } : t)));
  const remove = (id) => setTodos(todos.filter(t => t.id !== id));

  return (
    <div className="app">
      <header>
        <h1>Mobil Uygulamam</h1>
        <p>React + Vite + Capacitor</p>
      </header>

      <Counter />

      <section className="card">
        <span className="label">Yapılacaklar</span>
        <div className="row">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addTodo()}
            placeholder="Yeni görev..."
          />
          <button className="primary" onClick={addTodo}>Ekle</button>
        </div>
        <ul>
          {todos.map(t => (
            <li key={t.id}>
              <button className={'link' + (t.done ? ' done' : '')} onClick={() => toggle(t.id)}>
                {(t.done ? '✓ ' : '○ ') + t.text}
              </button>
              <button className="danger" onClick={() => remove(t.id)}>Sil</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
`,
                'src/components/Counter.jsx': `import React, { useState } from 'react';

export default function Counter({ start = 0 }) {
  const [count, setCount] = useState(start);
  return (
    <section className="card center">
      <span className="label">Sayaç</span>
      <div id="counter-value" className="value">{count}</div>
      <div className="row center">
        <button id="btn-dec" onClick={() => setCount(count - 1)}>-1</button>
        <button id="btn-inc" className="primary" onClick={() => setCount(count + 1)}>+1</button>
      </div>
    </section>
  );
}
`,
                'src/components/Counter.test.jsx': `// "Test Et" ile önizlemede çalışır. Hiçbir dosya içe aktarmadığı için APK derlemesine girmez.
const val = () => document.getElementById('counter-value').textContent;

suite('Counter bileşeni', () => {
  test('başlangıç değeri 0 olmalı', () => {
    expect(val()).toBe('0');
  });

  test('+1 sayacı artırır', async () => {
    await click(document.getElementById('btn-inc'));
    expect(val()).toBe('1');
  });

  test('-1 sayacı azaltır', async () => {
    await click(document.getElementById('btn-dec'));
    expect(val()).toBe('0');
  });
});
`,
                'src/index.css': `* { box-sizing: border-box; }
html, body, #root { margin: 0; min-height: 100%; }
body {
  background: #020617;
  color: #f1f5f9;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom);
}
.app { max-width: 480px; margin: 0 auto; padding: 16px; }
header { padding-bottom: 12px; margin-bottom: 16px; border-bottom: 1px solid #1e293b; }
header h1 { margin: 0; font-size: 18px; color: #38bdf8; }
header p { margin: 2px 0 0; font-size: 12px; color: #94a3b8; }
.card { background: #0f172a; border: 1px solid #1e293b; border-radius: 14px; padding: 16px; margin-bottom: 16px; }
.center { text-align: center; }
.label { font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #94a3b8; }
.value { font-size: 40px; font-weight: 800; color: #38bdf8; margin: 6px 0; }
.row { display: flex; gap: 8px; margin-top: 8px; }
.row.center { justify-content: center; }
input { flex: 1; min-width: 0; background: #020617; color: #f1f5f9; border: 1px solid #334155; border-radius: 10px; padding: 8px 12px; font-size: 14px; }
input:focus { outline: none; border-color: #0ea5e9; }
button { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; border-radius: 10px; padding: 8px 14px; font-size: 14px; font-weight: 600; }
button.primary { background: #0ea5e9; border-color: #0ea5e9; color: #fff; }
button.danger { background: transparent; border: 0; color: #f87171; font-size: 12px; }
button.link { background: transparent; border: 0; text-align: left; flex: 1; padding: 0; font-weight: 400; }
button.link.done { color: #64748b; text-decoration: line-through; }
ul { list-style: none; margin: 12px 0 0; padding: 0; }
li { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #020617; border: 1px solid #1e293b; border-radius: 10px; padding: 8px 12px; margin-bottom: 6px; font-size: 14px; }
`,
                'package.json': makePackageJson(i),
                'vite.config.js': VITE_CONFIG,
                'capacitor.config.json': makeCapConfig(i),
                '.github/workflows/android.yml': makeWorkflow(i),
                '.gitignore': GITIGNORE,
                'README.md': [
                    '# ' + i.name,
                    '',
                    'React + Vite + Capacitor projesi (CodeStudio ile oluşturuldu).',
                    '',
                    'APK üretmek için:',
                    '1. CodeStudio\'da "ZIP indir" ile projeyi indir.',
                    '2. GitHub\'da yeni bir depo aç ve ZIP içindeki dosyaları depoya yükle (main dalı).',
                    '3. Depoda Actions sekmesine gir, "Android APK Derle" akışının bitmesini bekle.',
                    '4. Akışın sonundaki "app-debug-apk" çıktısını indir; içindeki app-debug.apk dosyasını telefona kur.',
                    '',
                    'Bilgisayarda denemek için: npm install, sonra npm run dev.',
                    ''
                ].join('\n')
            };
        }
