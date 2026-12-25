# CodeStudio Mobile IDE (Modüler Yapı + AI Agent v4)

Tek parça **18.921 satırlık** (`CodeStudio-Mobile-IDE-v105-ajan-yama.html`) proje, sıfır kayıpla (byte-for-byte / exact round-trip doğrulanarak) **59 modüllü** kaynak yapısına ayrıldı ve AI ajan sistemi **ReAct v4**'e yükseltildi.

> Orijinal `CodeStudio-Mobile-IDE-v105-ajan-yama.html` dosyası yedek/referans olarak olduğu gibi korunmuştur.

## Dizin Yapısı

- `src/index.template.html` — HTML kabuğu ve enjeksiyon noktaları
- `src/manifest.json` — Derleme sırasındaki 59 JS modülünün listesi
- `src/styles/` — `tw-pre.css`, `app.css`, `a11y.css`
- `src/vendor/` — `ace-embed.js`, `qrcode.js`
- `src/js/` — Çekirdek/araç modülleri (`00-init.js`, `05-ide-core.js`, `09-backend-tests.js`, `10-agent-context.js`, `12-ai-providers.js`, `13-file-policy.js`)
- `src/js/templates/` — Şablonlar, Vite/APK üreticisi, önizleme çalışma zamanı (3 modül)
- `src/js/core/` — Proje yardımcıları, ZIP, GitHub/Electron, derleme hata açıklayıcı (4 modül)
- `src/js/pm/` — Proje yöneticisi, bulut derleme, AI düzen/eleştirmen, ajan adım paneli (4 modül)
- `src/js/hardware/` — Web Serial/STK500 yükleyici, galeri/çevrimdışı/erişilebilirlik, pin rehberi, seri çizici (4 modül)
- `src/js/brand/` — Capacitor/marka, yayın öncesi kontrol, web/imzalı sürüm, Play Store kiti (4 modül)
- `src/js/publish/` — GitHub giriş, Yayın Merkezi, Yayın Sihirbazı, AI geri dönüt, planlama/hesaplar, kalite/i18n/tema (6 modül)
- `src/js/game/` — 2D oyun motoru, varlık/sesler, sesli kontrol, dosya/sahne düzenleyici, sahne AI ajanı (5 modül)
- `src/js/workspace/` — Donanım/düzen, oyun stüdyosu, sesli mod/ağ/ajan UI, ekler/arama/zen (4 modül)
- `src/js/features/` — Telemetri/AI dock, devre sihirbazı, sohbet/rehber/onarım, uygulama sihirbazı/sürümler, mobil/sanal kart, lint/market/deploy (6 modül)
- `src/js/agent/` — Modüler AI Agent v4 sistemi (13 modül):
  - `diff.js` — `CSDiff`: satır ve proje bazlı değişiklik özeti ve kısa unified diff snippet
  - `checkpoint.js` — `CSCheckpoint`: anlık yedek, `capture()`, `diffSummary()` ve geri alma
  - `parser.js` — `CSParse`: `<think>` temizliği, trailing comma onarımı, iç içe çit kurtarma, çoklu eylem (`actions`) ayrıştırma
  - `libguard.js` — `CSLibGuard`: eksik Arduino `#include` tamamlama
  - `planner.js` — `CSPlanner`: yapılandırılmış plan üretimi ve adım takibi
  - `verifier.js` — `CSVerifier`: bağımsız doğrulama kapısı (önizleme, çevrimdışı söz dizimi, Arduino, pin, parça ve genel testler)
  - `tools.js` — `CSTools`: 29 araç (`createFiles`, `batchRead`, `readOutline`, `findReferences`, `runChecks`, `showDiff`, `updatePlan` dahil), girinti toleranslı `patchFile`, hash tabanlı `readCache` ve satır delta bildirimi
  - `workspace.js` — `CSWorkspace`: canlı durum rozeti, düşünce, plan, süre, gerçek/tahmini token, önbellek isabeti, `Δ Farkı gör` ve `📋 Günlük` düğmeleri
  - `memory.js` — `CSMemory`: ders defteri, `patchFile` kuralları ve model başarı takibi
  - `engine.js` — `CSAgent`: ReAct v4 döngüsü, anında iptal (`abort()`), token kesilme kurtarma (`truncated`), çoklu salt-okunur araç, tekrar/salınım kırıcı, bağlam sıkıştırma
  - `selfheal.js` — `CSSelfHeal` & `CSCircuitSync`: öz-onarım ve devre senkronu
  - `ui.js` — `CSA` örneği, `csaShowDiff()`, `csaExportLog()` ve arayüz köprüleri
- `build.mjs` — Sıfır bağımlılıklı Node.js bundle/derleme betiği
- `tests/agent.test.mjs` — AI Agent v4 birim ve uçtan uca simülasyon testleri (14 test)
- `dist/CodeStudio-Mobile-IDE.html` — Kullanıma hazır tek dosya çıktı

## Komutlar

```bash
npm run build        # src/ -> dist/CodeStudio-Mobile-IDE.html derler ve söz dizimini kontrol eder
npm test             # AI Agent v4 birim testlerini çalıştırır
npm run check        # Build + testleri birlikte çalıştırır
```
