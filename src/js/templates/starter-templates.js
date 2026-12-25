        /* ---------------- ŞABLONLAR ---------------- */
        const templates = {
            serial: "// ============================================================\n//  USB SENSÖR PANELİ  (Arduino ile kablolu)\n// ============================================================\n// Bu panel gerçek bir karttan (Arduino / ESP32) gelen sensör\n// değerlerini canlı gösterir ve karta komut (röle aç/kapa) yollar.\n// Kart yoksa \"Sanal veri\" düğmesiyle deneyebilirsin: aynı ekran,\n// sahte verilerle çalışır.\n//\n// KART TARAFI: projedeki arduino/ klasöründeki .ino dosyasını\n// Arduino IDE ile karta yükle. Kartın yolladığı satır biçimi:\n//     sicaklik:24.5,nem:51        (anahtar:değer, virgülle ayrılmış)\n// Karta gönderilen komut biçimi:\n//     R1:1   (röle 1 aç)     R1:0   (röle 1 kapat)\n//\n// KAYIT VE OTOMASYON: \"CSV indir\" tüm ölçümleri zaman damgasıyla dosyaya\n// kaydeder (Excel/Sheets'te açılır). \"Otomasyon\" kuralları da şunu yapar:\n// ör. sicaklik > 30 olursa karta R1:1 gönder, normale dönünce R1:0.\n// (Kurallar yalnız bu uygulama açıkken çalışır; kalıcı otomasyon için kartın kendi koduna yaz.)\n//\n// NEREDE ÇALIŞIR:\n//  - Web (Chrome, https): USB ve Bluetooth doğrudan tarayıcıdan. Önizlemede\n//    izin verilmeyebilir; \"Web olarak yayınla\" ile yayınlayıp aç.\n//  - Android APK: Bluetooth (BLE) ve USB (OTG kablo ile) için derleme\n//    sırasında gerekli eklentiler OTOMATİK eklenir (window.CS_NATIVE).\n//  - Masaüstü programı: USB (seri port).\n//  - iPhone/Safari: desteklemez.\n\n// ---------------- AYARLAR ----------------\nconst BAGLANTI = \"usb\";      // \"usb\" (kablo) ya da \"ble\" (Bluetooth)\nconst BAUD = 9600;           // USB hızı (Arduino'daki Serial.begin ile aynı olmalı)\nconst ROLE_SAYISI = 2;    // Ekranda kaç röle düğmesi olsun\nconst MAKS_NOKTA = 60;           // Grafikte tutulacak en fazla ölçüm\nconst MAKS_KAYIT = 5000;         // CSV için hafızada tutulacak en fazla ölçüm (grafikten bağımsız)\n\n// ---------------- SATIR AYRIŞTIRICI ----------------\n// \"sicaklik:24.5,nem:51\" -> { sicaklik: 24.5, nem: 51 }   |   \"23.4\" -> { deger: 23.4 }\nfunction satirCoz(s) {\n  s = String(s).trim();\n  if (!s) return null;\n  if (/^-?\\d+([.,]\\d+)?$/.test(s)) return { deger: Number(s.replace(\",\", \".\")) };\n  const out = {};\n  s.split(/[,;]\\s*/).forEach(function (p) {\n    const m = /^\\s*([^:=\\s]+)\\s*[:=]\\s*(-?\\d+(?:[.,]\\d+)?)\\s*$/.exec(p);\n    if (m) out[m[1]] = Number(m[2].replace(\",\", \".\"));\n  });\n  return Object.keys(out).length ? out : null;\n}\n\n// ---------------- BAĞLANTI KATMANLARI ----------------\n// Her biri { gonder(metin), kapat() } döndürür; gelen satırları onSatir'a verir.\n// Android APK'da derleme hattı CS_NATIVE'i (Capacitor eklentileri) hazırlar; yoksa tarayıcı API'leri kullanılır.\nfunction yerel() { return window.CS_NATIVE && window.CS_NATIVE.isNative ? window.CS_NATIVE : null; }\n\n// APK: USB (OTG) seri port - capacitor-plugin-usb-serial\nasync function yerelUsbBaglan(onSatir, onKapandi) {\n  const U = yerel().UsbSerial;\n  const liste = ((await U.connectedDevices()) || {}).devices || [];\n  if (!liste.length) {\n    throw new Error(\"Telefona bağlı USB cihaz bulunamadı. OTG kablosunu ve Arduino'yu kontrol et.\");\n  }\n  const d = liste[0];\n  const tutamaclar = [];\n  let acildi = false, dur = false, zaman = null;\n  const bekle = new Promise(function (coz, red) {\n    tutamaclar.push(U.addListener(\"connected\", function (v) { if (v && v.did !== undefined) { acildi = true; clearTimeout(zaman); coz(); } else if (acildi && !dur) { onKapandi(); } }));\n    tutamaclar.push(U.addListener(\"error\", function (v) { if (!acildi) { clearTimeout(zaman); red(new Error(\"USB hatası: \" + ((v && v.error) || \"bilinmiyor\"))); } }));\n    zaman = setTimeout(function () { red(new Error(\"USB izni verilmedi ya da cihaz açılamadı. Çıkan izin penceresinde 'Tamam' de ve tekrar dene.\")); }, 20000);\n  });\n  tutamaclar.push(U.addListener(\"data\", function (v) { onSatir(String((v && v.data) || \"\").replace(/[\\r\\n]+$/, \"\")); }));\n  tutamaclar.push(U.addListener(\"detached\", function () { if (!dur) onKapandi(); }));\n  async function temizle() { for (let i = 0; i < tutamaclar.length; i++) { try { (await tutamaclar[i]).remove(); } catch (e) {} } }\n  try {\n    await U.openSerial({ deviceId: d.device.deviceId, portNum: d.port || 0, baudRate: BAUD, dataBits: 8, stopBits: 1, parity: 0 });\n    await bekle;          // izin penceresi çıkarsa açılış olayını bekler\n  } catch (e) { dur = true; clearTimeout(zaman); try { await U.closeSerial(); } catch (x) {} await temizle(); throw e; }\n  return {\n    gonder: async function (t) { await U.writeSerial({ data: t }); },    // eklenti satır sonunu kendisi ekler\n    kapat: async function () { dur = true; try { await U.closeSerial(); } catch (e) {} await temizle(); }\n  };\n}\n\n// APK: Bluetooth LE - @capacitor-community/bluetooth-le\nasync function yerelBleBaglan(onSatir, onKapandi) {\n  const B = yerel().BleClient;\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\", NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\", NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\", HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  await B.initialize();                      // Android izin pencerelerini (Bluetooth / konum) burada ister\n  const aygit = await B.requestDevice({ optionalServices: [NUS, HM] });\n  let dur = false;\n  await B.connect(aygit.deviceId, function () { if (!dur) onKapandi(); });\n  const servisler = await B.getServices(aygit.deviceId);\n  const var_ = function (u) { return servisler.some(function (s) { return String(s.uuid).toLowerCase() === u; }); };\n  let svc, bildirim, yazma;\n  if (var_(NUS)) { svc = NUS; bildirim = NUS_TX; yazma = NUS_RX; }\n  else if (var_(HM)) { svc = HM; bildirim = HM_CH; yazma = HM_CH; }\n  else { dur = true; try { await B.disconnect(aygit.deviceId); } catch (e) {} throw new Error(\"Bu cihazda desteklenen UART servisi yok (ESP32 'UART' ya da HM-10 modülü gerekir).\"); }\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  await B.startNotifications(aygit.deviceId, svc, bildirim, function (v) {\n    tampon += cozucu.decode(v);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await B.write(aygit.deviceId, svc, yazma, new DataView(b.slice(i, i + 20).buffer));   // BLE paketi 20 bayt\n    },\n    kapat: async function () {\n      dur = true;\n      try { await B.stopNotifications(aygit.deviceId, svc, bildirim); } catch (e) {}\n      try { await B.disconnect(aygit.deviceId); } catch (e) {}\n    }\n  };\n}\n\nasync function usbBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelUsbBaglan(onSatir, onKapandi);\n  if (!(\"serial\" in navigator)) throw new Error(\"Bu tarayıcı USB seri bağlantıyı desteklemiyor. Chrome kullan.\");\n  const port = await navigator.serial.requestPort();\n  await port.open({ baudRate: BAUD });\n  const enc = new TextEncoderStream();\n  const yazKapandi = enc.readable.pipeTo(port.writable).catch(function () {});\n  const yazici = enc.writable.getWriter();\n  const dec = new TextDecoderStream();\n  const okuKapandi = port.readable.pipeTo(dec.writable).catch(function () {});\n  const okuyucu = dec.readable.getReader();\n  let tampon = \"\", dur = false;\n  (async function () {\n    try {\n      while (!dur) {\n        const r = await okuyucu.read();\n        if (r.done) break;\n        tampon += r.value;\n        let i;\n        while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n      }\n    } catch (e) {}\n    if (!dur) onKapandi();\n  })();\n  return {\n    gonder: async function (t) { await yazici.write(t + \"\\n\"); },\n    kapat: async function () {\n      dur = true;\n      try { await okuyucu.cancel(); } catch (e) {}\n      await okuKapandi;\n      try { await yazici.close(); } catch (e) {}\n      await yazKapandi;\n      try { await port.close(); } catch (e) {}\n    }\n  };\n}\n\nasync function bleBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelBleBaglan(onSatir, onKapandi);\n  if (!navigator.bluetooth) throw new Error(\"Bu tarayıcı Bluetooth'u desteklemiyor. Android ya da bilgisayarda Chrome kullan.\");\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\";      // ESP32 / nRF \"UART\" servisi\n  const NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\";   // telefon -> kart\n  const NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";   // kart -> telefon\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\";       // HM-10 modülü\n  const HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  const aygit = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [NUS, HM] });\n  let dur = false;\n  aygit.addEventListener(\"gattserverdisconnected\", function () { if (!dur) onKapandi(); });\n  const sunucu = await aygit.gatt.connect();\n  let bildirim, yazma;\n  try {\n    const s = await sunucu.getPrimaryService(NUS);\n    bildirim = await s.getCharacteristic(NUS_TX);\n    yazma = await s.getCharacteristic(NUS_RX);\n  } catch (e) {\n    const s = await sunucu.getPrimaryService(HM);\n    bildirim = await s.getCharacteristic(HM_CH);\n    yazma = bildirim;\n  }\n  await bildirim.startNotifications();\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  bildirim.addEventListener(\"characteristicvaluechanged\", function (e) {\n    tampon += cozucu.decode(e.target.value);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await yazma.writeValue(b.slice(i, i + 20));   // BLE paketi 20 bayt\n    },\n    kapat: async function () { dur = true; try { aygit.gatt.disconnect(); } catch (e) {} }\n  };\n}\n\n// Kart yokken: sahte sensör verisi üretir, röle komutlarına cevap verir\nasync function simBaglan(onSatir) {\n  let t = 24, n = 50, l = 300;\n  const id = setInterval(function () {\n    t += (Math.random() - 0.5) * 0.8; n += (Math.random() - 0.5) * 2; l += (Math.random() - 0.5) * 30;\n    onSatir(\"sicaklik:\" + t.toFixed(1) + \",nem:\" + Math.round(n) + \",isik:\" + Math.round(l));\n  }, 1000);\n  return {\n    gonder: async function (c) { const m = /^R(\\d):([01])$/.exec(c.trim()); if (m) onSatir(\"R\" + m[1] + \":\" + m[2]); },\n    kapat: async function () { clearInterval(id); }\n  };\n}\n\n// ---------------- UYGULAMA ----------------\nfunction App() {\n  const [durum, setDurum] = React.useState(\"kapali\");        // kapali | usb | ble | sanal\n  const [hata, setHata] = React.useState(\"\");\n  const [degerler, setDegerler] = React.useState({});        // son değerler\n  const [gecmis, setGecmis] = React.useState({});            // anahtar -> [sayılar]\n  const [secili, setSecili] = React.useState(\"\");\n  const [esik, setEsik] = React.useState(\"\");\n  const [roleler, setRoleler] = React.useState({});          // R1 -> 0/1\n  const [ham, setHam] = React.useState([]);\n  const [komut, setKomut] = React.useState(\"\");\n  const [kopya, setKopya] = React.useState(false);\n  const bag = React.useRef(null);\n  const kayit = React.useRef([]);                        // CSV için tam kayıt: { t, d }\n  const [kayitSay, setKayitSay] = React.useState(0);\n  const [csvTur, setCsvTur] = React.useState(\"excel\");        // excel (TR: ; ve virgül) | standart (, ve nokta)\n  const [kurallar, setKurallar] = React.useState(function () { try { const j = JSON.parse(localStorage.getItem(\"cs_kurallar\") || \"[]\"); return Array.isArray(j) ? j : []; } catch (e) { return []; } });\n  const kurRef = React.useRef(kurallar); kurRef.current = kurallar;\n  const kurDurum = React.useRef({});                      // kural id -> tetiklendi mi\n  const [olaylar, setOlaylar] = React.useState([]);\n  const [yeniK, setYeniK] = React.useState({ k: \"\", op: \">\", v: \"\", komut: \"R1:1\", geri: \"R1:0\" });\n  React.useEffect(function () { try { localStorage.setItem(\"cs_kurallar\", JSON.stringify(kurallar)); } catch (e) {} }, [kurallar]);\n\n  // ---- Kayıt (CSV) ve otomasyon kuralları ----\n  function kayitEkle(sensor) {\n    const k = kayit.current, onceki = k.length ? k[k.length - 1].d : {};\n    k.push({ t: Date.now(), d: Object.assign({}, onceki, sensor) });\n    if (k.length > MAKS_KAYIT) k.shift();\n    setKayitSay(k.length);\n  }\n  function olayYaz(m) { setOlaylar(function (e) { return [new Date().toLocaleTimeString() + \"  \" + m].concat(e).slice(0, 6); }); }\n  function kurallariDene(sensor) {\n    kurRef.current.forEach(function (r) {\n      const x = sensor[r.k], lim = Number(r.v);\n      if (x === undefined || isNaN(lim)) return;\n      const kosul = r.op === \"<\" ? x < lim : x > lim;\n      const fark = Math.max(Math.abs(lim) * 0.02, 0.2);            // titreşmesin diye küçük pay\n      const bitti = r.op === \"<\" ? x > lim + fark : x < lim - fark;\n      const acik = !!kurDurum.current[r.id];\n      if (kosul && !acik) {\n        kurDurum.current[r.id] = true;\n        if (r.komut) gonder(r.komut);\n        olayYaz(\"⚡ \" + r.k + \" \" + r.op + \" \" + r.v + \" (şu an \" + x + \")\" + (r.komut ? \" → \" + r.komut : \"\"));\n        try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}\n      } else if (acik && bitti) {\n        kurDurum.current[r.id] = false;\n        if (r.geri) gonder(r.geri);\n        olayYaz(\"✔ \" + r.k + \" normale döndü (\" + x + \")\" + (r.geri ? \" → \" + r.geri : \"\"));\n      }\n    });\n  }\n  function kuralEkle() {\n    const k = yeniK.k.trim(), v = Number(String(yeniK.v).replace(\",\", \".\"));\n    if (!k) { setHata(\"Kural için sensör adını yaz (örn. sicaklik).\"); return; }\n    if (yeniK.v === \"\" || isNaN(v)) { setHata(\"Eşik değeri bir sayı olmalı.\"); return; }\n    if (!yeniK.komut.trim()) { setHata(\"Tetiklenince gönderilecek komutu yaz (örn. R1:1).\"); return; }\n    setHata(\"\");\n    const r = { id: Date.now() + \"_\" + Math.floor(Math.random() * 1000), k: k, op: yeniK.op, v: v, komut: yeniK.komut.trim(), geri: yeniK.geri.trim() };\n    setKurallar(function (e) { return e.concat([r]); });\n    setYeniK(function (e) { return Object.assign({}, e, { k: \"\", v: \"\" }); });\n  }\n  function kuralSil(id) { delete kurDurum.current[id]; setKurallar(function (e) { return e.filter(function (r) { return r.id !== id; }); }); }\n  function kayitTemizle() { kayit.current = []; setKayitSay(0); }\n  function csvIndir() {\n    const k = kayit.current;\n    if (!k.length) { setHata(\"Kaydedilmiş veri yok. Önce bağlan ya da Sanal veri'yi aç.\"); return; }\n    const an = [];\n    k.forEach(function (r) { Object.keys(r.d).forEach(function (a) { if (an.indexOf(a) < 0) an.push(a); }); });\n    const ay = csvTur === \"excel\" ? \";\" : \",\";\n    const sayi = function (x) { return x === undefined ? \"\" : (csvTur === \"excel\" ? String(x).replace(\".\", \",\") : String(x)); };\n    const satirlar = [\"zaman\" + ay + an.join(ay)];\n    k.forEach(function (r) { satirlar.push([new Date(r.t).toISOString()].concat(an.map(function (a) { return sayi(r.d[a]); })).join(ay)); });\n    const blob = new Blob([\"\\ufeff\" + satirlar.join(\"\\n\")], { type: \"text/csv;charset=utf-8\" });\n    const u = URL.createObjectURL(blob), a = document.createElement(\"a\");\n    a.href = u; a.download = \"sensor-\" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, \"-\") + \".csv\";\n    document.body.appendChild(a); a.click(); a.remove();\n    setTimeout(function () { URL.revokeObjectURL(u); }, 3000);\n  }\n\n  function satirGeldi(s) {\n    setHam(function (e) { return e.concat([s]).slice(-8); });\n    const v = satirCoz(s);\n    if (!v) return;\n    const sensor = {}, role = {};\n    Object.keys(v).forEach(function (k) { if (/^R\\d+$/i.test(k)) role[k.toUpperCase()] = v[k] ? 1 : 0; else sensor[k] = v[k]; });\n    if (Object.keys(role).length) setRoleler(function (e) { return Object.assign({}, e, role); });\n    if (Object.keys(sensor).length) {\n      kayitEkle(sensor); kurallariDene(sensor);\n      setDegerler(function (e) { return Object.assign({}, e, sensor); });\n      setGecmis(function (e) {\n        const y = Object.assign({}, e);\n        Object.keys(sensor).forEach(function (k) { y[k] = (y[k] || []).concat([sensor[k]]).slice(-MAKS_NOKTA); });\n        return y;\n      });\n      setSecili(function (e) { return e || Object.keys(sensor)[0]; });\n    }\n  }\n\n  async function baglan(tur) {\n    setHata(\"\");\n    await kes();\n    try {\n      let b;\n      if (tur === \"sanal\") b = await simBaglan(satirGeldi);\n      else if (tur === \"usb\") b = await usbBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bağlantı koptu.\"); });\n      else b = await bleBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bluetooth bağlantısı koptu.\"); });\n      bag.current = b;\n      setDurum(tur);\n    } catch (e) {\n      const m = String((e && e.message) || e);\n      if (e && e.name === \"NotFoundError\") setHata(\"Cihaz seçilmedi.\");\n      else if (e && e.name === \"SecurityError\") setHata(\"Bu önizlemede donanım izni verilmedi. Siteyi 'Yeni sekmede aç' ile ya da 'Web olarak yayınla' ile yayınlayıp orada dene. Şimdilik Sanal veri ile deneyebilirsin.\");\n      else setHata(m);\n    }\n  }\n  async function kes() {\n    const b = bag.current; bag.current = null;\n    if (b) { try { await b.kapat(); } catch (e) {} }\n    setDurum(\"kapali\");\n  }\n  React.useEffect(function () { return function () { if (bag.current) bag.current.kapat(); }; }, []);\n\n  async function gonder(metin) {\n    if (!bag.current) { setHata(\"Önce bağlan (ya da Sanal veri'yi aç).\"); return; }\n    try { await bag.current.gonder(metin); } catch (e) { setHata(\"Gönderilemedi: \" + ((e && e.message) || e)); }\n  }\n  function roleDegistir(n) {\n    const yeni = roleler[\"R\" + n] ? 0 : 1;\n    setRoleler(function (e) { const y = Object.assign({}, e); y[\"R\" + n] = yeni; return y; });\n    gonder(\"R\" + n + \":\" + yeni);\n  }\n\n  const anahtarlar = Object.keys(degerler);\n  const dizi = (gecmis[secili] || []);\n  const G = 300, Y = 120;\n  const enAz = dizi.length ? Math.min.apply(null, dizi) : 0;\n  const enCok = dizi.length ? Math.max.apply(null, dizi) : 1;\n  const aralik = (enCok - enAz) || 1;\n  const nokta = dizi.map(function (d, i) {\n    const x = dizi.length > 1 ? (i / (dizi.length - 1)) * G : G / 2;\n    const y = Y - ((d - enAz) / aralik) * (Y - 10) - 5;\n    return x.toFixed(1) + \",\" + y.toFixed(1);\n  }).join(\" \");\n  const esikSayi = esik === \"\" ? null : Number(esik);\n  const alarm = esikSayi !== null && !isNaN(esikSayi) && degerler[secili] > esikSayi;\n\n  function csvKopyala() {\n    const satirlar = [\"sira,\" + anahtarlar.join(\",\")];\n    const n = Math.max.apply(null, [0].concat(anahtarlar.map(function (k) { return (gecmis[k] || []).length; })));\n    for (let i = 0; i < n; i++) satirlar.push([i + 1].concat(anahtarlar.map(function (k) { const d = gecmis[k] || []; return d[i] === undefined ? \"\" : d[i]; })).join(\",\"));\n    try { navigator.clipboard.writeText(satirlar.join(\"\\n\")); setKopya(true); setTimeout(function () { setKopya(false); }, 1500); } catch (e) { setHata(\"Kopyalanamadı.\"); }\n  }\n\n  const rozet = { kapali: [\"Bağlı değil\", \"bg-slate-700 text-slate-300\"], usb: [\"USB bağlı\", \"bg-emerald-600 text-white\"], ble: [\"Bluetooth bağlı\", \"bg-emerald-600 text-white\"], sanal: [\"Sanal veri\", \"bg-amber-500 text-black\"] }[durum];\n\n  return (\n    <div className=\"min-h-screen bg-slate-950 text-slate-100 p-4 space-y-4 max-w-md mx-auto\">\n      <div className=\"flex items-center justify-between\">\n        <h1 className=\"text-lg font-bold\">Cihaz Paneli</h1>\n        <span className={\"text-xs px-2 py-1 rounded-full \" + rozet[1]}>{rozet[0]}</span>\n      </div>\n\n      <div className=\"flex flex-wrap gap-2\">\n        <button onClick={function () { baglan(BAGLANTI); }} className=\"flex-1 py-3 rounded-xl bg-sky-600 font-semibold\">{BAGLANTI === \"usb\" ? \"USB ile bağlan\" : \"Bluetooth ile bağlan\"}</button>\n        <button onClick={function () { baglan(\"sanal\"); }} className=\"px-4 py-3 rounded-xl bg-amber-600 font-semibold\">Sanal veri</button>\n        {durum !== \"kapali\" && <button onClick={kes} className=\"px-4 py-3 rounded-xl bg-slate-700\">Kes</button>}\n      </div>\n      {hata && <div className=\"text-sm bg-red-900/40 border border-red-500/40 text-red-200 rounded-lg p-3\">{hata}</div>}\n\n      <div className=\"grid grid-cols-2 gap-2\">\n        {anahtarlar.length === 0 && <div className=\"col-span-2 text-sm text-slate-400 bg-slate-900 rounded-xl p-4 text-center\">Henüz veri yok. Bağlan ya da Sanal veri'ye bas.</div>}\n        {anahtarlar.map(function (k) {\n          const acik = k === secili;\n          return (\n            <button key={k} onClick={function () { setSecili(k); }} className={\"text-left rounded-xl p-3 border \" + (acik ? \"bg-sky-900/40 border-sky-500\" : \"bg-slate-900 border-slate-800\")}>\n              <div className=\"text-xs text-slate-400\">{k}</div>\n              <div className=\"text-2xl font-bold\">{degerler[k]}</div>\n            </button>\n          );\n        })}\n      </div>\n\n      {dizi.length > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"flex items-center justify-between text-xs text-slate-400\">\n            <span>{secili} grafiği (son {dizi.length})</span>\n            <span>en az {enAz} · en çok {enCok}</span>\n          </div>\n          <svg viewBox={\"0 0 \" + G + \" \" + Y} className=\"w-full h-32\">\n            <polyline points={nokta} fill=\"none\" stroke={alarm ? \"#f87171\" : \"#38bdf8\"} strokeWidth=\"2\" />\n          </svg>\n          <div className=\"flex items-center gap-2 text-xs\">\n            <span className=\"text-slate-400\">Alarm eşiği:</span>\n            <input value={esik} onChange={function (e) { setEsik(e.target.value); }} inputMode=\"decimal\" placeholder=\"örn. 30\" className=\"w-24 bg-slate-800 rounded px-2 py-1\" />\n            {alarm && <span className=\"text-red-400 font-semibold\">⚠ Eşik aşıldı!</span>}\n            <button onClick={csvKopyala} className=\"ml-auto px-2 py-1 rounded bg-slate-700\">{kopya ? \"Kopyalandı ✓\" : \"CSV kopyala\"}</button>\n          </div>\n        </div>\n      )}\n\n      <div className=\"bg-slate-900 rounded-xl p-3 space-y-3\">\n        <div className=\"flex items-center justify-between text-xs text-slate-400\">\n          <span>Kayıt ve otomasyon</span>\n          <span>{kayitSay} ölçüm kayıtlı</span>\n        </div>\n        <div className=\"flex flex-wrap items-center gap-2 text-xs\">\n          <button onClick={csvIndir} className=\"px-3 py-2 rounded bg-sky-700 font-semibold\">CSV indir</button>\n          <select value={csvTur} onChange={function (e) { setCsvTur(e.target.value); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\"excel\">Excel (Türkçe)</option>\n            <option value=\"standart\">Standart (virgül)</option>\n          </select>\n          <button onClick={kayitTemizle} className=\"px-3 py-2 rounded bg-slate-700\">Kaydı sil</button>\n        </div>\n        <div className=\"text-xs text-slate-400\">Otomasyon: \"eğer sensör değeri eşiği geçerse karta komut gönder\"</div>\n        {kurallar.map(function (r) {\n          return (\n            <div key={r.id} className=\"flex items-center gap-2 text-xs bg-slate-800 rounded p-2\">\n              <span className=\"flex-1\">{\"Eğer \" + r.k + \" \" + r.op + \" \" + r.v + \" → \" + r.komut + (r.geri ? \" · normale dönünce \" + r.geri : \"\")}</span>\n              <button onClick={function () { kuralSil(r.id); }} className=\"px-2 py-1 rounded bg-slate-700\">Sil</button>\n            </div>\n          );\n        })}\n        <div className=\"grid grid-cols-6 gap-2 text-xs\">\n          <input list=\"sensorAdlari\" value={yeniK.k} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { k: v }); }); }} placeholder=\"sensör (sicaklik)\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <select value={yeniK.op} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { op: v }); }); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\">\">büyükse</option>\n            <option value=\"<\">küçükse</option>\n          </select>\n          <input value={yeniK.v} inputMode=\"decimal\" onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { v: v }); }); }} placeholder=\"eşik\" className=\"col-span-2 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.komut} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { komut: v }); }); }} placeholder=\"komut R1:1\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.geri} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { geri: v }); }); }} placeholder=\"normale dönünce R1:0\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n        </div>\n        <datalist id=\"sensorAdlari\">{anahtarlar.map(function (k) { return <option key={k} value={k} />; })}</datalist>\n        <button onClick={kuralEkle} className=\"w-full py-2 rounded bg-emerald-700 text-xs font-semibold\">+ Kural ekle</button>\n        {olaylar.length > 0 && <pre className=\"text-[11px] text-amber-300 whitespace-pre-wrap\">{olaylar.join(\"\\n\")}</pre>}\n      </div>\n\n      {ROLE_SAYISI > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"text-xs text-slate-400\">Kumanda (röle / LED)</div>\n          <div className=\"grid grid-cols-2 gap-2\">\n            {Array.from({ length: ROLE_SAYISI }, function (_, i) { return i + 1; }).map(function (n) {\n              const acik = !!roleler[\"R\" + n];\n              return (\n                <button key={n} onClick={function () { roleDegistir(n); }} className={\"py-4 rounded-xl font-semibold \" + (acik ? \"bg-emerald-600\" : \"bg-slate-800 text-slate-300\")}>\n                  {\"Röle \" + n + (acik ? \" · AÇIK\" : \" · kapalı\")}\n                </button>\n              );\n            })}\n          </div>\n        </div>\n      )}\n\n      <details className=\"bg-slate-900 rounded-xl p-3 text-xs\">\n        <summary className=\"cursor-pointer text-slate-400\">Ham veri ve komut (ileri düzey)</summary>\n        <pre className=\"mt-2 text-slate-300 whitespace-pre-wrap\">{ham.length ? ham.join(\"\\n\") : \"(veri yok)\"}</pre>\n        <div className=\"flex gap-2 mt-2\">\n          <input value={komut} onChange={function (e) { setKomut(e.target.value); }} placeholder=\"R1:1\" className=\"flex-1 bg-slate-800 rounded px-2 py-1.5\" />\n          <button onClick={function () { if (komut.trim()) { gonder(komut.trim()); setKomut(\"\"); } }} className=\"px-3 py-1.5 rounded bg-sky-600\">Gönder</button>\n        </div>\n      </details>\n    </div>\n  );\n}\n\nReactDOM.createRoot(document.getElementById(\"root\")).render(<App />);\n",
            ble: "// ============================================================\n//  BLUETOOTH (BLE) SENSÖR PANELİ  (ESP32)\n// ============================================================\n// Bu panel gerçek bir karttan (Arduino / ESP32) gelen sensör\n// değerlerini canlı gösterir ve karta komut (röle aç/kapa) yollar.\n// Kart yoksa \"Sanal veri\" düğmesiyle deneyebilirsin: aynı ekran,\n// sahte verilerle çalışır.\n//\n// KART TARAFI: projedeki arduino/ klasöründeki .ino dosyasını\n// Arduino IDE ile karta yükle. Kartın yolladığı satır biçimi:\n//     sicaklik:24.5,nem:51        (anahtar:değer, virgülle ayrılmış)\n// Karta gönderilen komut biçimi:\n//     R1:1   (röle 1 aç)     R1:0   (röle 1 kapat)\n//\n// KAYIT VE OTOMASYON: \"CSV indir\" tüm ölçümleri zaman damgasıyla dosyaya\n// kaydeder (Excel/Sheets'te açılır). \"Otomasyon\" kuralları da şunu yapar:\n// ör. sicaklik > 30 olursa karta R1:1 gönder, normale dönünce R1:0.\n// (Kurallar yalnız bu uygulama açıkken çalışır; kalıcı otomasyon için kartın kendi koduna yaz.)\n//\n// NEREDE ÇALIŞIR:\n//  - Web (Chrome, https): USB ve Bluetooth doğrudan tarayıcıdan. Önizlemede\n//    izin verilmeyebilir; \"Web olarak yayınla\" ile yayınlayıp aç.\n//  - Android APK: Bluetooth (BLE) ve USB (OTG kablo ile) için derleme\n//    sırasında gerekli eklentiler OTOMATİK eklenir (window.CS_NATIVE).\n//  - Masaüstü programı: USB (seri port).\n//  - iPhone/Safari: desteklemez.\n\n// ---------------- AYARLAR ----------------\nconst BAGLANTI = \"ble\";      // \"usb\" (kablo) ya da \"ble\" (Bluetooth)\nconst BAUD = 9600;           // USB hızı (Arduino'daki Serial.begin ile aynı olmalı)\nconst ROLE_SAYISI = 2;    // Ekranda kaç röle düğmesi olsun\nconst MAKS_NOKTA = 60;           // Grafikte tutulacak en fazla ölçüm\nconst MAKS_KAYIT = 5000;         // CSV için hafızada tutulacak en fazla ölçüm (grafikten bağımsız)\n\n// ---------------- SATIR AYRIŞTIRICI ----------------\n// \"sicaklik:24.5,nem:51\" -> { sicaklik: 24.5, nem: 51 }   |   \"23.4\" -> { deger: 23.4 }\nfunction satirCoz(s) {\n  s = String(s).trim();\n  if (!s) return null;\n  if (/^-?\\d+([.,]\\d+)?$/.test(s)) return { deger: Number(s.replace(\",\", \".\")) };\n  const out = {};\n  s.split(/[,;]\\s*/).forEach(function (p) {\n    const m = /^\\s*([^:=\\s]+)\\s*[:=]\\s*(-?\\d+(?:[.,]\\d+)?)\\s*$/.exec(p);\n    if (m) out[m[1]] = Number(m[2].replace(\",\", \".\"));\n  });\n  return Object.keys(out).length ? out : null;\n}\n\n// ---------------- BAĞLANTI KATMANLARI ----------------\n// Her biri { gonder(metin), kapat() } döndürür; gelen satırları onSatir'a verir.\n// Android APK'da derleme hattı CS_NATIVE'i (Capacitor eklentileri) hazırlar; yoksa tarayıcı API'leri kullanılır.\nfunction yerel() { return window.CS_NATIVE && window.CS_NATIVE.isNative ? window.CS_NATIVE : null; }\n\n// APK: USB (OTG) seri port - capacitor-plugin-usb-serial\nasync function yerelUsbBaglan(onSatir, onKapandi) {\n  const U = yerel().UsbSerial;\n  const liste = ((await U.connectedDevices()) || {}).devices || [];\n  if (!liste.length) {\n    throw new Error(\"Telefona bağlı USB cihaz bulunamadı. OTG kablosunu ve Arduino'yu kontrol et.\");\n  }\n  const d = liste[0];\n  const tutamaclar = [];\n  let acildi = false, dur = false, zaman = null;\n  const bekle = new Promise(function (coz, red) {\n    tutamaclar.push(U.addListener(\"connected\", function (v) { if (v && v.did !== undefined) { acildi = true; clearTimeout(zaman); coz(); } else if (acildi && !dur) { onKapandi(); } }));\n    tutamaclar.push(U.addListener(\"error\", function (v) { if (!acildi) { clearTimeout(zaman); red(new Error(\"USB hatası: \" + ((v && v.error) || \"bilinmiyor\"))); } }));\n    zaman = setTimeout(function () { red(new Error(\"USB izni verilmedi ya da cihaz açılamadı. Çıkan izin penceresinde 'Tamam' de ve tekrar dene.\")); }, 20000);\n  });\n  tutamaclar.push(U.addListener(\"data\", function (v) { onSatir(String((v && v.data) || \"\").replace(/[\\r\\n]+$/, \"\")); }));\n  tutamaclar.push(U.addListener(\"detached\", function () { if (!dur) onKapandi(); }));\n  async function temizle() { for (let i = 0; i < tutamaclar.length; i++) { try { (await tutamaclar[i]).remove(); } catch (e) {} } }\n  try {\n    await U.openSerial({ deviceId: d.device.deviceId, portNum: d.port || 0, baudRate: BAUD, dataBits: 8, stopBits: 1, parity: 0 });\n    await bekle;          // izin penceresi çıkarsa açılış olayını bekler\n  } catch (e) { dur = true; clearTimeout(zaman); try { await U.closeSerial(); } catch (x) {} await temizle(); throw e; }\n  return {\n    gonder: async function (t) { await U.writeSerial({ data: t }); },    // eklenti satır sonunu kendisi ekler\n    kapat: async function () { dur = true; try { await U.closeSerial(); } catch (e) {} await temizle(); }\n  };\n}\n\n// APK: Bluetooth LE - @capacitor-community/bluetooth-le\nasync function yerelBleBaglan(onSatir, onKapandi) {\n  const B = yerel().BleClient;\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\", NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\", NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\", HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  await B.initialize();                      // Android izin pencerelerini (Bluetooth / konum) burada ister\n  const aygit = await B.requestDevice({ optionalServices: [NUS, HM] });\n  let dur = false;\n  await B.connect(aygit.deviceId, function () { if (!dur) onKapandi(); });\n  const servisler = await B.getServices(aygit.deviceId);\n  const var_ = function (u) { return servisler.some(function (s) { return String(s.uuid).toLowerCase() === u; }); };\n  let svc, bildirim, yazma;\n  if (var_(NUS)) { svc = NUS; bildirim = NUS_TX; yazma = NUS_RX; }\n  else if (var_(HM)) { svc = HM; bildirim = HM_CH; yazma = HM_CH; }\n  else { dur = true; try { await B.disconnect(aygit.deviceId); } catch (e) {} throw new Error(\"Bu cihazda desteklenen UART servisi yok (ESP32 'UART' ya da HM-10 modülü gerekir).\"); }\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  await B.startNotifications(aygit.deviceId, svc, bildirim, function (v) {\n    tampon += cozucu.decode(v);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await B.write(aygit.deviceId, svc, yazma, new DataView(b.slice(i, i + 20).buffer));   // BLE paketi 20 bayt\n    },\n    kapat: async function () {\n      dur = true;\n      try { await B.stopNotifications(aygit.deviceId, svc, bildirim); } catch (e) {}\n      try { await B.disconnect(aygit.deviceId); } catch (e) {}\n    }\n  };\n}\n\nasync function usbBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelUsbBaglan(onSatir, onKapandi);\n  if (!(\"serial\" in navigator)) throw new Error(\"Bu tarayıcı USB seri bağlantıyı desteklemiyor. Chrome kullan.\");\n  const port = await navigator.serial.requestPort();\n  await port.open({ baudRate: BAUD });\n  const enc = new TextEncoderStream();\n  const yazKapandi = enc.readable.pipeTo(port.writable).catch(function () {});\n  const yazici = enc.writable.getWriter();\n  const dec = new TextDecoderStream();\n  const okuKapandi = port.readable.pipeTo(dec.writable).catch(function () {});\n  const okuyucu = dec.readable.getReader();\n  let tampon = \"\", dur = false;\n  (async function () {\n    try {\n      while (!dur) {\n        const r = await okuyucu.read();\n        if (r.done) break;\n        tampon += r.value;\n        let i;\n        while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n      }\n    } catch (e) {}\n    if (!dur) onKapandi();\n  })();\n  return {\n    gonder: async function (t) { await yazici.write(t + \"\\n\"); },\n    kapat: async function () {\n      dur = true;\n      try { await okuyucu.cancel(); } catch (e) {}\n      await okuKapandi;\n      try { await yazici.close(); } catch (e) {}\n      await yazKapandi;\n      try { await port.close(); } catch (e) {}\n    }\n  };\n}\n\nasync function bleBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelBleBaglan(onSatir, onKapandi);\n  if (!navigator.bluetooth) throw new Error(\"Bu tarayıcı Bluetooth'u desteklemiyor. Android ya da bilgisayarda Chrome kullan.\");\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\";      // ESP32 / nRF \"UART\" servisi\n  const NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\";   // telefon -> kart\n  const NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";   // kart -> telefon\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\";       // HM-10 modülü\n  const HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  const aygit = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [NUS, HM] });\n  let dur = false;\n  aygit.addEventListener(\"gattserverdisconnected\", function () { if (!dur) onKapandi(); });\n  const sunucu = await aygit.gatt.connect();\n  let bildirim, yazma;\n  try {\n    const s = await sunucu.getPrimaryService(NUS);\n    bildirim = await s.getCharacteristic(NUS_TX);\n    yazma = await s.getCharacteristic(NUS_RX);\n  } catch (e) {\n    const s = await sunucu.getPrimaryService(HM);\n    bildirim = await s.getCharacteristic(HM_CH);\n    yazma = bildirim;\n  }\n  await bildirim.startNotifications();\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  bildirim.addEventListener(\"characteristicvaluechanged\", function (e) {\n    tampon += cozucu.decode(e.target.value);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await yazma.writeValue(b.slice(i, i + 20));   // BLE paketi 20 bayt\n    },\n    kapat: async function () { dur = true; try { aygit.gatt.disconnect(); } catch (e) {} }\n  };\n}\n\n// Kart yokken: sahte sensör verisi üretir, röle komutlarına cevap verir\nasync function simBaglan(onSatir) {\n  let t = 24, n = 50, l = 300;\n  const id = setInterval(function () {\n    t += (Math.random() - 0.5) * 0.8; n += (Math.random() - 0.5) * 2; l += (Math.random() - 0.5) * 30;\n    onSatir(\"sicaklik:\" + t.toFixed(1) + \",nem:\" + Math.round(n) + \",isik:\" + Math.round(l));\n  }, 1000);\n  return {\n    gonder: async function (c) { const m = /^R(\\d):([01])$/.exec(c.trim()); if (m) onSatir(\"R\" + m[1] + \":\" + m[2]); },\n    kapat: async function () { clearInterval(id); }\n  };\n}\n\n// ---------------- UYGULAMA ----------------\nfunction App() {\n  const [durum, setDurum] = React.useState(\"kapali\");        // kapali | usb | ble | sanal\n  const [hata, setHata] = React.useState(\"\");\n  const [degerler, setDegerler] = React.useState({});        // son değerler\n  const [gecmis, setGecmis] = React.useState({});            // anahtar -> [sayılar]\n  const [secili, setSecili] = React.useState(\"\");\n  const [esik, setEsik] = React.useState(\"\");\n  const [roleler, setRoleler] = React.useState({});          // R1 -> 0/1\n  const [ham, setHam] = React.useState([]);\n  const [komut, setKomut] = React.useState(\"\");\n  const [kopya, setKopya] = React.useState(false);\n  const bag = React.useRef(null);\n  const kayit = React.useRef([]);                        // CSV için tam kayıt: { t, d }\n  const [kayitSay, setKayitSay] = React.useState(0);\n  const [csvTur, setCsvTur] = React.useState(\"excel\");        // excel (TR: ; ve virgül) | standart (, ve nokta)\n  const [kurallar, setKurallar] = React.useState(function () { try { const j = JSON.parse(localStorage.getItem(\"cs_kurallar\") || \"[]\"); return Array.isArray(j) ? j : []; } catch (e) { return []; } });\n  const kurRef = React.useRef(kurallar); kurRef.current = kurallar;\n  const kurDurum = React.useRef({});                      // kural id -> tetiklendi mi\n  const [olaylar, setOlaylar] = React.useState([]);\n  const [yeniK, setYeniK] = React.useState({ k: \"\", op: \">\", v: \"\", komut: \"R1:1\", geri: \"R1:0\" });\n  React.useEffect(function () { try { localStorage.setItem(\"cs_kurallar\", JSON.stringify(kurallar)); } catch (e) {} }, [kurallar]);\n\n  // ---- Kayıt (CSV) ve otomasyon kuralları ----\n  function kayitEkle(sensor) {\n    const k = kayit.current, onceki = k.length ? k[k.length - 1].d : {};\n    k.push({ t: Date.now(), d: Object.assign({}, onceki, sensor) });\n    if (k.length > MAKS_KAYIT) k.shift();\n    setKayitSay(k.length);\n  }\n  function olayYaz(m) { setOlaylar(function (e) { return [new Date().toLocaleTimeString() + \"  \" + m].concat(e).slice(0, 6); }); }\n  function kurallariDene(sensor) {\n    kurRef.current.forEach(function (r) {\n      const x = sensor[r.k], lim = Number(r.v);\n      if (x === undefined || isNaN(lim)) return;\n      const kosul = r.op === \"<\" ? x < lim : x > lim;\n      const fark = Math.max(Math.abs(lim) * 0.02, 0.2);            // titreşmesin diye küçük pay\n      const bitti = r.op === \"<\" ? x > lim + fark : x < lim - fark;\n      const acik = !!kurDurum.current[r.id];\n      if (kosul && !acik) {\n        kurDurum.current[r.id] = true;\n        if (r.komut) gonder(r.komut);\n        olayYaz(\"⚡ \" + r.k + \" \" + r.op + \" \" + r.v + \" (şu an \" + x + \")\" + (r.komut ? \" → \" + r.komut : \"\"));\n        try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}\n      } else if (acik && bitti) {\n        kurDurum.current[r.id] = false;\n        if (r.geri) gonder(r.geri);\n        olayYaz(\"✔ \" + r.k + \" normale döndü (\" + x + \")\" + (r.geri ? \" → \" + r.geri : \"\"));\n      }\n    });\n  }\n  function kuralEkle() {\n    const k = yeniK.k.trim(), v = Number(String(yeniK.v).replace(\",\", \".\"));\n    if (!k) { setHata(\"Kural için sensör adını yaz (örn. sicaklik).\"); return; }\n    if (yeniK.v === \"\" || isNaN(v)) { setHata(\"Eşik değeri bir sayı olmalı.\"); return; }\n    if (!yeniK.komut.trim()) { setHata(\"Tetiklenince gönderilecek komutu yaz (örn. R1:1).\"); return; }\n    setHata(\"\");\n    const r = { id: Date.now() + \"_\" + Math.floor(Math.random() * 1000), k: k, op: yeniK.op, v: v, komut: yeniK.komut.trim(), geri: yeniK.geri.trim() };\n    setKurallar(function (e) { return e.concat([r]); });\n    setYeniK(function (e) { return Object.assign({}, e, { k: \"\", v: \"\" }); });\n  }\n  function kuralSil(id) { delete kurDurum.current[id]; setKurallar(function (e) { return e.filter(function (r) { return r.id !== id; }); }); }\n  function kayitTemizle() { kayit.current = []; setKayitSay(0); }\n  function csvIndir() {\n    const k = kayit.current;\n    if (!k.length) { setHata(\"Kaydedilmiş veri yok. Önce bağlan ya da Sanal veri'yi aç.\"); return; }\n    const an = [];\n    k.forEach(function (r) { Object.keys(r.d).forEach(function (a) { if (an.indexOf(a) < 0) an.push(a); }); });\n    const ay = csvTur === \"excel\" ? \";\" : \",\";\n    const sayi = function (x) { return x === undefined ? \"\" : (csvTur === \"excel\" ? String(x).replace(\".\", \",\") : String(x)); };\n    const satirlar = [\"zaman\" + ay + an.join(ay)];\n    k.forEach(function (r) { satirlar.push([new Date(r.t).toISOString()].concat(an.map(function (a) { return sayi(r.d[a]); })).join(ay)); });\n    const blob = new Blob([\"\\ufeff\" + satirlar.join(\"\\n\")], { type: \"text/csv;charset=utf-8\" });\n    const u = URL.createObjectURL(blob), a = document.createElement(\"a\");\n    a.href = u; a.download = \"sensor-\" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, \"-\") + \".csv\";\n    document.body.appendChild(a); a.click(); a.remove();\n    setTimeout(function () { URL.revokeObjectURL(u); }, 3000);\n  }\n\n  function satirGeldi(s) {\n    setHam(function (e) { return e.concat([s]).slice(-8); });\n    const v = satirCoz(s);\n    if (!v) return;\n    const sensor = {}, role = {};\n    Object.keys(v).forEach(function (k) { if (/^R\\d+$/i.test(k)) role[k.toUpperCase()] = v[k] ? 1 : 0; else sensor[k] = v[k]; });\n    if (Object.keys(role).length) setRoleler(function (e) { return Object.assign({}, e, role); });\n    if (Object.keys(sensor).length) {\n      kayitEkle(sensor); kurallariDene(sensor);\n      setDegerler(function (e) { return Object.assign({}, e, sensor); });\n      setGecmis(function (e) {\n        const y = Object.assign({}, e);\n        Object.keys(sensor).forEach(function (k) { y[k] = (y[k] || []).concat([sensor[k]]).slice(-MAKS_NOKTA); });\n        return y;\n      });\n      setSecili(function (e) { return e || Object.keys(sensor)[0]; });\n    }\n  }\n\n  async function baglan(tur) {\n    setHata(\"\");\n    await kes();\n    try {\n      let b;\n      if (tur === \"sanal\") b = await simBaglan(satirGeldi);\n      else if (tur === \"usb\") b = await usbBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bağlantı koptu.\"); });\n      else b = await bleBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bluetooth bağlantısı koptu.\"); });\n      bag.current = b;\n      setDurum(tur);\n    } catch (e) {\n      const m = String((e && e.message) || e);\n      if (e && e.name === \"NotFoundError\") setHata(\"Cihaz seçilmedi.\");\n      else if (e && e.name === \"SecurityError\") setHata(\"Bu önizlemede donanım izni verilmedi. Siteyi 'Yeni sekmede aç' ile ya da 'Web olarak yayınla' ile yayınlayıp orada dene. Şimdilik Sanal veri ile deneyebilirsin.\");\n      else setHata(m);\n    }\n  }\n  async function kes() {\n    const b = bag.current; bag.current = null;\n    if (b) { try { await b.kapat(); } catch (e) {} }\n    setDurum(\"kapali\");\n  }\n  React.useEffect(function () { return function () { if (bag.current) bag.current.kapat(); }; }, []);\n\n  async function gonder(metin) {\n    if (!bag.current) { setHata(\"Önce bağlan (ya da Sanal veri'yi aç).\"); return; }\n    try { await bag.current.gonder(metin); } catch (e) { setHata(\"Gönderilemedi: \" + ((e && e.message) || e)); }\n  }\n  function roleDegistir(n) {\n    const yeni = roleler[\"R\" + n] ? 0 : 1;\n    setRoleler(function (e) { const y = Object.assign({}, e); y[\"R\" + n] = yeni; return y; });\n    gonder(\"R\" + n + \":\" + yeni);\n  }\n\n  const anahtarlar = Object.keys(degerler);\n  const dizi = (gecmis[secili] || []);\n  const G = 300, Y = 120;\n  const enAz = dizi.length ? Math.min.apply(null, dizi) : 0;\n  const enCok = dizi.length ? Math.max.apply(null, dizi) : 1;\n  const aralik = (enCok - enAz) || 1;\n  const nokta = dizi.map(function (d, i) {\n    const x = dizi.length > 1 ? (i / (dizi.length - 1)) * G : G / 2;\n    const y = Y - ((d - enAz) / aralik) * (Y - 10) - 5;\n    return x.toFixed(1) + \",\" + y.toFixed(1);\n  }).join(\" \");\n  const esikSayi = esik === \"\" ? null : Number(esik);\n  const alarm = esikSayi !== null && !isNaN(esikSayi) && degerler[secili] > esikSayi;\n\n  function csvKopyala() {\n    const satirlar = [\"sira,\" + anahtarlar.join(\",\")];\n    const n = Math.max.apply(null, [0].concat(anahtarlar.map(function (k) { return (gecmis[k] || []).length; })));\n    for (let i = 0; i < n; i++) satirlar.push([i + 1].concat(anahtarlar.map(function (k) { const d = gecmis[k] || []; return d[i] === undefined ? \"\" : d[i]; })).join(\",\"));\n    try { navigator.clipboard.writeText(satirlar.join(\"\\n\")); setKopya(true); setTimeout(function () { setKopya(false); }, 1500); } catch (e) { setHata(\"Kopyalanamadı.\"); }\n  }\n\n  const rozet = { kapali: [\"Bağlı değil\", \"bg-slate-700 text-slate-300\"], usb: [\"USB bağlı\", \"bg-emerald-600 text-white\"], ble: [\"Bluetooth bağlı\", \"bg-emerald-600 text-white\"], sanal: [\"Sanal veri\", \"bg-amber-500 text-black\"] }[durum];\n\n  return (\n    <div className=\"min-h-screen bg-slate-950 text-slate-100 p-4 space-y-4 max-w-md mx-auto\">\n      <div className=\"flex items-center justify-between\">\n        <h1 className=\"text-lg font-bold\">Cihaz Paneli</h1>\n        <span className={\"text-xs px-2 py-1 rounded-full \" + rozet[1]}>{rozet[0]}</span>\n      </div>\n\n      <div className=\"flex flex-wrap gap-2\">\n        <button onClick={function () { baglan(BAGLANTI); }} className=\"flex-1 py-3 rounded-xl bg-sky-600 font-semibold\">{BAGLANTI === \"usb\" ? \"USB ile bağlan\" : \"Bluetooth ile bağlan\"}</button>\n        <button onClick={function () { baglan(\"sanal\"); }} className=\"px-4 py-3 rounded-xl bg-amber-600 font-semibold\">Sanal veri</button>\n        {durum !== \"kapali\" && <button onClick={kes} className=\"px-4 py-3 rounded-xl bg-slate-700\">Kes</button>}\n      </div>\n      {hata && <div className=\"text-sm bg-red-900/40 border border-red-500/40 text-red-200 rounded-lg p-3\">{hata}</div>}\n\n      <div className=\"grid grid-cols-2 gap-2\">\n        {anahtarlar.length === 0 && <div className=\"col-span-2 text-sm text-slate-400 bg-slate-900 rounded-xl p-4 text-center\">Henüz veri yok. Bağlan ya da Sanal veri'ye bas.</div>}\n        {anahtarlar.map(function (k) {\n          const acik = k === secili;\n          return (\n            <button key={k} onClick={function () { setSecili(k); }} className={\"text-left rounded-xl p-3 border \" + (acik ? \"bg-sky-900/40 border-sky-500\" : \"bg-slate-900 border-slate-800\")}>\n              <div className=\"text-xs text-slate-400\">{k}</div>\n              <div className=\"text-2xl font-bold\">{degerler[k]}</div>\n            </button>\n          );\n        })}\n      </div>\n\n      {dizi.length > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"flex items-center justify-between text-xs text-slate-400\">\n            <span>{secili} grafiği (son {dizi.length})</span>\n            <span>en az {enAz} · en çok {enCok}</span>\n          </div>\n          <svg viewBox={\"0 0 \" + G + \" \" + Y} className=\"w-full h-32\">\n            <polyline points={nokta} fill=\"none\" stroke={alarm ? \"#f87171\" : \"#38bdf8\"} strokeWidth=\"2\" />\n          </svg>\n          <div className=\"flex items-center gap-2 text-xs\">\n            <span className=\"text-slate-400\">Alarm eşiği:</span>\n            <input value={esik} onChange={function (e) { setEsik(e.target.value); }} inputMode=\"decimal\" placeholder=\"örn. 30\" className=\"w-24 bg-slate-800 rounded px-2 py-1\" />\n            {alarm && <span className=\"text-red-400 font-semibold\">⚠ Eşik aşıldı!</span>}\n            <button onClick={csvKopyala} className=\"ml-auto px-2 py-1 rounded bg-slate-700\">{kopya ? \"Kopyalandı ✓\" : \"CSV kopyala\"}</button>\n          </div>\n        </div>\n      )}\n\n      <div className=\"bg-slate-900 rounded-xl p-3 space-y-3\">\n        <div className=\"flex items-center justify-between text-xs text-slate-400\">\n          <span>Kayıt ve otomasyon</span>\n          <span>{kayitSay} ölçüm kayıtlı</span>\n        </div>\n        <div className=\"flex flex-wrap items-center gap-2 text-xs\">\n          <button onClick={csvIndir} className=\"px-3 py-2 rounded bg-sky-700 font-semibold\">CSV indir</button>\n          <select value={csvTur} onChange={function (e) { setCsvTur(e.target.value); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\"excel\">Excel (Türkçe)</option>\n            <option value=\"standart\">Standart (virgül)</option>\n          </select>\n          <button onClick={kayitTemizle} className=\"px-3 py-2 rounded bg-slate-700\">Kaydı sil</button>\n        </div>\n        <div className=\"text-xs text-slate-400\">Otomasyon: \"eğer sensör değeri eşiği geçerse karta komut gönder\"</div>\n        {kurallar.map(function (r) {\n          return (\n            <div key={r.id} className=\"flex items-center gap-2 text-xs bg-slate-800 rounded p-2\">\n              <span className=\"flex-1\">{\"Eğer \" + r.k + \" \" + r.op + \" \" + r.v + \" → \" + r.komut + (r.geri ? \" · normale dönünce \" + r.geri : \"\")}</span>\n              <button onClick={function () { kuralSil(r.id); }} className=\"px-2 py-1 rounded bg-slate-700\">Sil</button>\n            </div>\n          );\n        })}\n        <div className=\"grid grid-cols-6 gap-2 text-xs\">\n          <input list=\"sensorAdlari\" value={yeniK.k} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { k: v }); }); }} placeholder=\"sensör (sicaklik)\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <select value={yeniK.op} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { op: v }); }); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\">\">büyükse</option>\n            <option value=\"<\">küçükse</option>\n          </select>\n          <input value={yeniK.v} inputMode=\"decimal\" onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { v: v }); }); }} placeholder=\"eşik\" className=\"col-span-2 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.komut} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { komut: v }); }); }} placeholder=\"komut R1:1\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.geri} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { geri: v }); }); }} placeholder=\"normale dönünce R1:0\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n        </div>\n        <datalist id=\"sensorAdlari\">{anahtarlar.map(function (k) { return <option key={k} value={k} />; })}</datalist>\n        <button onClick={kuralEkle} className=\"w-full py-2 rounded bg-emerald-700 text-xs font-semibold\">+ Kural ekle</button>\n        {olaylar.length > 0 && <pre className=\"text-[11px] text-amber-300 whitespace-pre-wrap\">{olaylar.join(\"\\n\")}</pre>}\n      </div>\n\n      {ROLE_SAYISI > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"text-xs text-slate-400\">Kumanda (röle / LED)</div>\n          <div className=\"grid grid-cols-2 gap-2\">\n            {Array.from({ length: ROLE_SAYISI }, function (_, i) { return i + 1; }).map(function (n) {\n              const acik = !!roleler[\"R\" + n];\n              return (\n                <button key={n} onClick={function () { roleDegistir(n); }} className={\"py-4 rounded-xl font-semibold \" + (acik ? \"bg-emerald-600\" : \"bg-slate-800 text-slate-300\")}>\n                  {\"Röle \" + n + (acik ? \" · AÇIK\" : \" · kapalı\")}\n                </button>\n              );\n            })}\n          </div>\n        </div>\n      )}\n\n      <details className=\"bg-slate-900 rounded-xl p-3 text-xs\">\n        <summary className=\"cursor-pointer text-slate-400\">Ham veri ve komut (ileri düzey)</summary>\n        <pre className=\"mt-2 text-slate-300 whitespace-pre-wrap\">{ham.length ? ham.join(\"\\n\") : \"(veri yok)\"}</pre>\n        <div className=\"flex gap-2 mt-2\">\n          <input value={komut} onChange={function (e) { setKomut(e.target.value); }} placeholder=\"R1:1\" className=\"flex-1 bg-slate-800 rounded px-2 py-1.5\" />\n          <button onClick={function () { if (komut.trim()) { gonder(komut.trim()); setKomut(\"\"); } }} className=\"px-3 py-1.5 rounded bg-sky-600\">Gönder</button>\n        </div>\n      </details>\n    </div>\n  );\n}\n\nReactDOM.createRoot(document.getElementById(\"root\")).render(<App />);\n",
            relay: "// ============================================================\n//  RÖLE KUMANDA PANELİ  (Arduino ile kablolu)\n// ============================================================\n// Bu panel gerçek bir karttan (Arduino / ESP32) gelen sensör\n// değerlerini canlı gösterir ve karta komut (röle aç/kapa) yollar.\n// Kart yoksa \"Sanal veri\" düğmesiyle deneyebilirsin: aynı ekran,\n// sahte verilerle çalışır.\n//\n// KART TARAFI: projedeki arduino/ klasöründeki .ino dosyasını\n// Arduino IDE ile karta yükle. Kartın yolladığı satır biçimi:\n//     sicaklik:24.5,nem:51        (anahtar:değer, virgülle ayrılmış)\n// Karta gönderilen komut biçimi:\n//     R1:1   (röle 1 aç)     R1:0   (röle 1 kapat)\n//\n// KAYIT VE OTOMASYON: \"CSV indir\" tüm ölçümleri zaman damgasıyla dosyaya\n// kaydeder (Excel/Sheets'te açılır). \"Otomasyon\" kuralları da şunu yapar:\n// ör. sicaklik > 30 olursa karta R1:1 gönder, normale dönünce R1:0.\n// (Kurallar yalnız bu uygulama açıkken çalışır; kalıcı otomasyon için kartın kendi koduna yaz.)\n//\n// NEREDE ÇALIŞIR:\n//  - Web (Chrome, https): USB ve Bluetooth doğrudan tarayıcıdan. Önizlemede\n//    izin verilmeyebilir; \"Web olarak yayınla\" ile yayınlayıp aç.\n//  - Android APK: Bluetooth (BLE) ve USB (OTG kablo ile) için derleme\n//    sırasında gerekli eklentiler OTOMATİK eklenir (window.CS_NATIVE).\n//  - Masaüstü programı: USB (seri port).\n//  - iPhone/Safari: desteklemez.\n\n// ---------------- AYARLAR ----------------\nconst BAGLANTI = \"usb\";      // \"usb\" (kablo) ya da \"ble\" (Bluetooth)\nconst BAUD = 9600;           // USB hızı (Arduino'daki Serial.begin ile aynı olmalı)\nconst ROLE_SAYISI = 4;    // Ekranda kaç röle düğmesi olsun\nconst MAKS_NOKTA = 60;           // Grafikte tutulacak en fazla ölçüm\nconst MAKS_KAYIT = 5000;         // CSV için hafızada tutulacak en fazla ölçüm (grafikten bağımsız)\n\n// ---------------- SATIR AYRIŞTIRICI ----------------\n// \"sicaklik:24.5,nem:51\" -> { sicaklik: 24.5, nem: 51 }   |   \"23.4\" -> { deger: 23.4 }\nfunction satirCoz(s) {\n  s = String(s).trim();\n  if (!s) return null;\n  if (/^-?\\d+([.,]\\d+)?$/.test(s)) return { deger: Number(s.replace(\",\", \".\")) };\n  const out = {};\n  s.split(/[,;]\\s*/).forEach(function (p) {\n    const m = /^\\s*([^:=\\s]+)\\s*[:=]\\s*(-?\\d+(?:[.,]\\d+)?)\\s*$/.exec(p);\n    if (m) out[m[1]] = Number(m[2].replace(\",\", \".\"));\n  });\n  return Object.keys(out).length ? out : null;\n}\n\n// ---------------- BAĞLANTI KATMANLARI ----------------\n// Her biri { gonder(metin), kapat() } döndürür; gelen satırları onSatir'a verir.\n// Android APK'da derleme hattı CS_NATIVE'i (Capacitor eklentileri) hazırlar; yoksa tarayıcı API'leri kullanılır.\nfunction yerel() { return window.CS_NATIVE && window.CS_NATIVE.isNative ? window.CS_NATIVE : null; }\n\n// APK: USB (OTG) seri port - capacitor-plugin-usb-serial\nasync function yerelUsbBaglan(onSatir, onKapandi) {\n  const U = yerel().UsbSerial;\n  const liste = ((await U.connectedDevices()) || {}).devices || [];\n  if (!liste.length) {\n    throw new Error(\"Telefona bağlı USB cihaz bulunamadı. OTG kablosunu ve Arduino'yu kontrol et.\");\n  }\n  const d = liste[0];\n  const tutamaclar = [];\n  let acildi = false, dur = false, zaman = null;\n  const bekle = new Promise(function (coz, red) {\n    tutamaclar.push(U.addListener(\"connected\", function (v) { if (v && v.did !== undefined) { acildi = true; clearTimeout(zaman); coz(); } else if (acildi && !dur) { onKapandi(); } }));\n    tutamaclar.push(U.addListener(\"error\", function (v) { if (!acildi) { clearTimeout(zaman); red(new Error(\"USB hatası: \" + ((v && v.error) || \"bilinmiyor\"))); } }));\n    zaman = setTimeout(function () { red(new Error(\"USB izni verilmedi ya da cihaz açılamadı. Çıkan izin penceresinde 'Tamam' de ve tekrar dene.\")); }, 20000);\n  });\n  tutamaclar.push(U.addListener(\"data\", function (v) { onSatir(String((v && v.data) || \"\").replace(/[\\r\\n]+$/, \"\")); }));\n  tutamaclar.push(U.addListener(\"detached\", function () { if (!dur) onKapandi(); }));\n  async function temizle() { for (let i = 0; i < tutamaclar.length; i++) { try { (await tutamaclar[i]).remove(); } catch (e) {} } }\n  try {\n    await U.openSerial({ deviceId: d.device.deviceId, portNum: d.port || 0, baudRate: BAUD, dataBits: 8, stopBits: 1, parity: 0 });\n    await bekle;          // izin penceresi çıkarsa açılış olayını bekler\n  } catch (e) { dur = true; clearTimeout(zaman); try { await U.closeSerial(); } catch (x) {} await temizle(); throw e; }\n  return {\n    gonder: async function (t) { await U.writeSerial({ data: t }); },    // eklenti satır sonunu kendisi ekler\n    kapat: async function () { dur = true; try { await U.closeSerial(); } catch (e) {} await temizle(); }\n  };\n}\n\n// APK: Bluetooth LE - @capacitor-community/bluetooth-le\nasync function yerelBleBaglan(onSatir, onKapandi) {\n  const B = yerel().BleClient;\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\", NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\", NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\", HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  await B.initialize();                      // Android izin pencerelerini (Bluetooth / konum) burada ister\n  const aygit = await B.requestDevice({ optionalServices: [NUS, HM] });\n  let dur = false;\n  await B.connect(aygit.deviceId, function () { if (!dur) onKapandi(); });\n  const servisler = await B.getServices(aygit.deviceId);\n  const var_ = function (u) { return servisler.some(function (s) { return String(s.uuid).toLowerCase() === u; }); };\n  let svc, bildirim, yazma;\n  if (var_(NUS)) { svc = NUS; bildirim = NUS_TX; yazma = NUS_RX; }\n  else if (var_(HM)) { svc = HM; bildirim = HM_CH; yazma = HM_CH; }\n  else { dur = true; try { await B.disconnect(aygit.deviceId); } catch (e) {} throw new Error(\"Bu cihazda desteklenen UART servisi yok (ESP32 'UART' ya da HM-10 modülü gerekir).\"); }\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  await B.startNotifications(aygit.deviceId, svc, bildirim, function (v) {\n    tampon += cozucu.decode(v);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await B.write(aygit.deviceId, svc, yazma, new DataView(b.slice(i, i + 20).buffer));   // BLE paketi 20 bayt\n    },\n    kapat: async function () {\n      dur = true;\n      try { await B.stopNotifications(aygit.deviceId, svc, bildirim); } catch (e) {}\n      try { await B.disconnect(aygit.deviceId); } catch (e) {}\n    }\n  };\n}\n\nasync function usbBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelUsbBaglan(onSatir, onKapandi);\n  if (!(\"serial\" in navigator)) throw new Error(\"Bu tarayıcı USB seri bağlantıyı desteklemiyor. Chrome kullan.\");\n  const port = await navigator.serial.requestPort();\n  await port.open({ baudRate: BAUD });\n  const enc = new TextEncoderStream();\n  const yazKapandi = enc.readable.pipeTo(port.writable).catch(function () {});\n  const yazici = enc.writable.getWriter();\n  const dec = new TextDecoderStream();\n  const okuKapandi = port.readable.pipeTo(dec.writable).catch(function () {});\n  const okuyucu = dec.readable.getReader();\n  let tampon = \"\", dur = false;\n  (async function () {\n    try {\n      while (!dur) {\n        const r = await okuyucu.read();\n        if (r.done) break;\n        tampon += r.value;\n        let i;\n        while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n      }\n    } catch (e) {}\n    if (!dur) onKapandi();\n  })();\n  return {\n    gonder: async function (t) { await yazici.write(t + \"\\n\"); },\n    kapat: async function () {\n      dur = true;\n      try { await okuyucu.cancel(); } catch (e) {}\n      await okuKapandi;\n      try { await yazici.close(); } catch (e) {}\n      await yazKapandi;\n      try { await port.close(); } catch (e) {}\n    }\n  };\n}\n\nasync function bleBaglan(onSatir, onKapandi) {\n  if (yerel()) return yerelBleBaglan(onSatir, onKapandi);\n  if (!navigator.bluetooth) throw new Error(\"Bu tarayıcı Bluetooth'u desteklemiyor. Android ya da bilgisayarda Chrome kullan.\");\n  const NUS = \"6e400001-b5a3-f393-e0a9-e50e24dcca9e\";      // ESP32 / nRF \"UART\" servisi\n  const NUS_RX = \"6e400002-b5a3-f393-e0a9-e50e24dcca9e\";   // telefon -> kart\n  const NUS_TX = \"6e400003-b5a3-f393-e0a9-e50e24dcca9e\";   // kart -> telefon\n  const HM = \"0000ffe0-0000-1000-8000-00805f9b34fb\";       // HM-10 modülü\n  const HM_CH = \"0000ffe1-0000-1000-8000-00805f9b34fb\";\n  const aygit = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [NUS, HM] });\n  let dur = false;\n  aygit.addEventListener(\"gattserverdisconnected\", function () { if (!dur) onKapandi(); });\n  const sunucu = await aygit.gatt.connect();\n  let bildirim, yazma;\n  try {\n    const s = await sunucu.getPrimaryService(NUS);\n    bildirim = await s.getCharacteristic(NUS_TX);\n    yazma = await s.getCharacteristic(NUS_RX);\n  } catch (e) {\n    const s = await sunucu.getPrimaryService(HM);\n    bildirim = await s.getCharacteristic(HM_CH);\n    yazma = bildirim;\n  }\n  await bildirim.startNotifications();\n  let tampon = \"\";\n  const cozucu = new TextDecoder();\n  bildirim.addEventListener(\"characteristicvaluechanged\", function (e) {\n    tampon += cozucu.decode(e.target.value);\n    let i;\n    while ((i = tampon.indexOf(\"\\n\")) >= 0) { onSatir(tampon.slice(0, i)); tampon = tampon.slice(i + 1); }\n  });\n  return {\n    gonder: async function (t) {\n      const b = new TextEncoder().encode(t + \"\\n\");\n      for (let i = 0; i < b.length; i += 20) await yazma.writeValue(b.slice(i, i + 20));   // BLE paketi 20 bayt\n    },\n    kapat: async function () { dur = true; try { aygit.gatt.disconnect(); } catch (e) {} }\n  };\n}\n\n// Kart yokken: sahte sensör verisi üretir, röle komutlarına cevap verir\nasync function simBaglan(onSatir) {\n  let t = 24, n = 50, l = 300;\n  const id = setInterval(function () {\n    t += (Math.random() - 0.5) * 0.8; n += (Math.random() - 0.5) * 2; l += (Math.random() - 0.5) * 30;\n    onSatir(\"sicaklik:\" + t.toFixed(1) + \",nem:\" + Math.round(n) + \",isik:\" + Math.round(l));\n  }, 1000);\n  return {\n    gonder: async function (c) { const m = /^R(\\d):([01])$/.exec(c.trim()); if (m) onSatir(\"R\" + m[1] + \":\" + m[2]); },\n    kapat: async function () { clearInterval(id); }\n  };\n}\n\n// ---------------- UYGULAMA ----------------\nfunction App() {\n  const [durum, setDurum] = React.useState(\"kapali\");        // kapali | usb | ble | sanal\n  const [hata, setHata] = React.useState(\"\");\n  const [degerler, setDegerler] = React.useState({});        // son değerler\n  const [gecmis, setGecmis] = React.useState({});            // anahtar -> [sayılar]\n  const [secili, setSecili] = React.useState(\"\");\n  const [esik, setEsik] = React.useState(\"\");\n  const [roleler, setRoleler] = React.useState({});          // R1 -> 0/1\n  const [ham, setHam] = React.useState([]);\n  const [komut, setKomut] = React.useState(\"\");\n  const [kopya, setKopya] = React.useState(false);\n  const bag = React.useRef(null);\n  const kayit = React.useRef([]);                        // CSV için tam kayıt: { t, d }\n  const [kayitSay, setKayitSay] = React.useState(0);\n  const [csvTur, setCsvTur] = React.useState(\"excel\");        // excel (TR: ; ve virgül) | standart (, ve nokta)\n  const [kurallar, setKurallar] = React.useState(function () { try { const j = JSON.parse(localStorage.getItem(\"cs_kurallar\") || \"[]\"); return Array.isArray(j) ? j : []; } catch (e) { return []; } });\n  const kurRef = React.useRef(kurallar); kurRef.current = kurallar;\n  const kurDurum = React.useRef({});                      // kural id -> tetiklendi mi\n  const [olaylar, setOlaylar] = React.useState([]);\n  const [yeniK, setYeniK] = React.useState({ k: \"\", op: \">\", v: \"\", komut: \"R1:1\", geri: \"R1:0\" });\n  React.useEffect(function () { try { localStorage.setItem(\"cs_kurallar\", JSON.stringify(kurallar)); } catch (e) {} }, [kurallar]);\n\n  // ---- Kayıt (CSV) ve otomasyon kuralları ----\n  function kayitEkle(sensor) {\n    const k = kayit.current, onceki = k.length ? k[k.length - 1].d : {};\n    k.push({ t: Date.now(), d: Object.assign({}, onceki, sensor) });\n    if (k.length > MAKS_KAYIT) k.shift();\n    setKayitSay(k.length);\n  }\n  function olayYaz(m) { setOlaylar(function (e) { return [new Date().toLocaleTimeString() + \"  \" + m].concat(e).slice(0, 6); }); }\n  function kurallariDene(sensor) {\n    kurRef.current.forEach(function (r) {\n      const x = sensor[r.k], lim = Number(r.v);\n      if (x === undefined || isNaN(lim)) return;\n      const kosul = r.op === \"<\" ? x < lim : x > lim;\n      const fark = Math.max(Math.abs(lim) * 0.02, 0.2);            // titreşmesin diye küçük pay\n      const bitti = r.op === \"<\" ? x > lim + fark : x < lim - fark;\n      const acik = !!kurDurum.current[r.id];\n      if (kosul && !acik) {\n        kurDurum.current[r.id] = true;\n        if (r.komut) gonder(r.komut);\n        olayYaz(\"⚡ \" + r.k + \" \" + r.op + \" \" + r.v + \" (şu an \" + x + \")\" + (r.komut ? \" → \" + r.komut : \"\"));\n        try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {}\n      } else if (acik && bitti) {\n        kurDurum.current[r.id] = false;\n        if (r.geri) gonder(r.geri);\n        olayYaz(\"✔ \" + r.k + \" normale döndü (\" + x + \")\" + (r.geri ? \" → \" + r.geri : \"\"));\n      }\n    });\n  }\n  function kuralEkle() {\n    const k = yeniK.k.trim(), v = Number(String(yeniK.v).replace(\",\", \".\"));\n    if (!k) { setHata(\"Kural için sensör adını yaz (örn. sicaklik).\"); return; }\n    if (yeniK.v === \"\" || isNaN(v)) { setHata(\"Eşik değeri bir sayı olmalı.\"); return; }\n    if (!yeniK.komut.trim()) { setHata(\"Tetiklenince gönderilecek komutu yaz (örn. R1:1).\"); return; }\n    setHata(\"\");\n    const r = { id: Date.now() + \"_\" + Math.floor(Math.random() * 1000), k: k, op: yeniK.op, v: v, komut: yeniK.komut.trim(), geri: yeniK.geri.trim() };\n    setKurallar(function (e) { return e.concat([r]); });\n    setYeniK(function (e) { return Object.assign({}, e, { k: \"\", v: \"\" }); });\n  }\n  function kuralSil(id) { delete kurDurum.current[id]; setKurallar(function (e) { return e.filter(function (r) { return r.id !== id; }); }); }\n  function kayitTemizle() { kayit.current = []; setKayitSay(0); }\n  function csvIndir() {\n    const k = kayit.current;\n    if (!k.length) { setHata(\"Kaydedilmiş veri yok. Önce bağlan ya da Sanal veri'yi aç.\"); return; }\n    const an = [];\n    k.forEach(function (r) { Object.keys(r.d).forEach(function (a) { if (an.indexOf(a) < 0) an.push(a); }); });\n    const ay = csvTur === \"excel\" ? \";\" : \",\";\n    const sayi = function (x) { return x === undefined ? \"\" : (csvTur === \"excel\" ? String(x).replace(\".\", \",\") : String(x)); };\n    const satirlar = [\"zaman\" + ay + an.join(ay)];\n    k.forEach(function (r) { satirlar.push([new Date(r.t).toISOString()].concat(an.map(function (a) { return sayi(r.d[a]); })).join(ay)); });\n    const blob = new Blob([\"\\ufeff\" + satirlar.join(\"\\n\")], { type: \"text/csv;charset=utf-8\" });\n    const u = URL.createObjectURL(blob), a = document.createElement(\"a\");\n    a.href = u; a.download = \"sensor-\" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, \"-\") + \".csv\";\n    document.body.appendChild(a); a.click(); a.remove();\n    setTimeout(function () { URL.revokeObjectURL(u); }, 3000);\n  }\n\n  function satirGeldi(s) {\n    setHam(function (e) { return e.concat([s]).slice(-8); });\n    const v = satirCoz(s);\n    if (!v) return;\n    const sensor = {}, role = {};\n    Object.keys(v).forEach(function (k) { if (/^R\\d+$/i.test(k)) role[k.toUpperCase()] = v[k] ? 1 : 0; else sensor[k] = v[k]; });\n    if (Object.keys(role).length) setRoleler(function (e) { return Object.assign({}, e, role); });\n    if (Object.keys(sensor).length) {\n      kayitEkle(sensor); kurallariDene(sensor);\n      setDegerler(function (e) { return Object.assign({}, e, sensor); });\n      setGecmis(function (e) {\n        const y = Object.assign({}, e);\n        Object.keys(sensor).forEach(function (k) { y[k] = (y[k] || []).concat([sensor[k]]).slice(-MAKS_NOKTA); });\n        return y;\n      });\n      setSecili(function (e) { return e || Object.keys(sensor)[0]; });\n    }\n  }\n\n  async function baglan(tur) {\n    setHata(\"\");\n    await kes();\n    try {\n      let b;\n      if (tur === \"sanal\") b = await simBaglan(satirGeldi);\n      else if (tur === \"usb\") b = await usbBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bağlantı koptu.\"); });\n      else b = await bleBaglan(satirGeldi, function () { setDurum(\"kapali\"); setHata(\"Bluetooth bağlantısı koptu.\"); });\n      bag.current = b;\n      setDurum(tur);\n    } catch (e) {\n      const m = String((e && e.message) || e);\n      if (e && e.name === \"NotFoundError\") setHata(\"Cihaz seçilmedi.\");\n      else if (e && e.name === \"SecurityError\") setHata(\"Bu önizlemede donanım izni verilmedi. Siteyi 'Yeni sekmede aç' ile ya da 'Web olarak yayınla' ile yayınlayıp orada dene. Şimdilik Sanal veri ile deneyebilirsin.\");\n      else setHata(m);\n    }\n  }\n  async function kes() {\n    const b = bag.current; bag.current = null;\n    if (b) { try { await b.kapat(); } catch (e) {} }\n    setDurum(\"kapali\");\n  }\n  React.useEffect(function () { return function () { if (bag.current) bag.current.kapat(); }; }, []);\n\n  async function gonder(metin) {\n    if (!bag.current) { setHata(\"Önce bağlan (ya da Sanal veri'yi aç).\"); return; }\n    try { await bag.current.gonder(metin); } catch (e) { setHata(\"Gönderilemedi: \" + ((e && e.message) || e)); }\n  }\n  function roleDegistir(n) {\n    const yeni = roleler[\"R\" + n] ? 0 : 1;\n    setRoleler(function (e) { const y = Object.assign({}, e); y[\"R\" + n] = yeni; return y; });\n    gonder(\"R\" + n + \":\" + yeni);\n  }\n\n  const anahtarlar = Object.keys(degerler);\n  const dizi = (gecmis[secili] || []);\n  const G = 300, Y = 120;\n  const enAz = dizi.length ? Math.min.apply(null, dizi) : 0;\n  const enCok = dizi.length ? Math.max.apply(null, dizi) : 1;\n  const aralik = (enCok - enAz) || 1;\n  const nokta = dizi.map(function (d, i) {\n    const x = dizi.length > 1 ? (i / (dizi.length - 1)) * G : G / 2;\n    const y = Y - ((d - enAz) / aralik) * (Y - 10) - 5;\n    return x.toFixed(1) + \",\" + y.toFixed(1);\n  }).join(\" \");\n  const esikSayi = esik === \"\" ? null : Number(esik);\n  const alarm = esikSayi !== null && !isNaN(esikSayi) && degerler[secili] > esikSayi;\n\n  function csvKopyala() {\n    const satirlar = [\"sira,\" + anahtarlar.join(\",\")];\n    const n = Math.max.apply(null, [0].concat(anahtarlar.map(function (k) { return (gecmis[k] || []).length; })));\n    for (let i = 0; i < n; i++) satirlar.push([i + 1].concat(anahtarlar.map(function (k) { const d = gecmis[k] || []; return d[i] === undefined ? \"\" : d[i]; })).join(\",\"));\n    try { navigator.clipboard.writeText(satirlar.join(\"\\n\")); setKopya(true); setTimeout(function () { setKopya(false); }, 1500); } catch (e) { setHata(\"Kopyalanamadı.\"); }\n  }\n\n  const rozet = { kapali: [\"Bağlı değil\", \"bg-slate-700 text-slate-300\"], usb: [\"USB bağlı\", \"bg-emerald-600 text-white\"], ble: [\"Bluetooth bağlı\", \"bg-emerald-600 text-white\"], sanal: [\"Sanal veri\", \"bg-amber-500 text-black\"] }[durum];\n\n  return (\n    <div className=\"min-h-screen bg-slate-950 text-slate-100 p-4 space-y-4 max-w-md mx-auto\">\n      <div className=\"flex items-center justify-between\">\n        <h1 className=\"text-lg font-bold\">Cihaz Paneli</h1>\n        <span className={\"text-xs px-2 py-1 rounded-full \" + rozet[1]}>{rozet[0]}</span>\n      </div>\n\n      <div className=\"flex flex-wrap gap-2\">\n        <button onClick={function () { baglan(BAGLANTI); }} className=\"flex-1 py-3 rounded-xl bg-sky-600 font-semibold\">{BAGLANTI === \"usb\" ? \"USB ile bağlan\" : \"Bluetooth ile bağlan\"}</button>\n        <button onClick={function () { baglan(\"sanal\"); }} className=\"px-4 py-3 rounded-xl bg-amber-600 font-semibold\">Sanal veri</button>\n        {durum !== \"kapali\" && <button onClick={kes} className=\"px-4 py-3 rounded-xl bg-slate-700\">Kes</button>}\n      </div>\n      {hata && <div className=\"text-sm bg-red-900/40 border border-red-500/40 text-red-200 rounded-lg p-3\">{hata}</div>}\n\n      <div className=\"grid grid-cols-2 gap-2\">\n        {anahtarlar.length === 0 && <div className=\"col-span-2 text-sm text-slate-400 bg-slate-900 rounded-xl p-4 text-center\">Henüz veri yok. Bağlan ya da Sanal veri'ye bas.</div>}\n        {anahtarlar.map(function (k) {\n          const acik = k === secili;\n          return (\n            <button key={k} onClick={function () { setSecili(k); }} className={\"text-left rounded-xl p-3 border \" + (acik ? \"bg-sky-900/40 border-sky-500\" : \"bg-slate-900 border-slate-800\")}>\n              <div className=\"text-xs text-slate-400\">{k}</div>\n              <div className=\"text-2xl font-bold\">{degerler[k]}</div>\n            </button>\n          );\n        })}\n      </div>\n\n      {dizi.length > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"flex items-center justify-between text-xs text-slate-400\">\n            <span>{secili} grafiği (son {dizi.length})</span>\n            <span>en az {enAz} · en çok {enCok}</span>\n          </div>\n          <svg viewBox={\"0 0 \" + G + \" \" + Y} className=\"w-full h-32\">\n            <polyline points={nokta} fill=\"none\" stroke={alarm ? \"#f87171\" : \"#38bdf8\"} strokeWidth=\"2\" />\n          </svg>\n          <div className=\"flex items-center gap-2 text-xs\">\n            <span className=\"text-slate-400\">Alarm eşiği:</span>\n            <input value={esik} onChange={function (e) { setEsik(e.target.value); }} inputMode=\"decimal\" placeholder=\"örn. 30\" className=\"w-24 bg-slate-800 rounded px-2 py-1\" />\n            {alarm && <span className=\"text-red-400 font-semibold\">⚠ Eşik aşıldı!</span>}\n            <button onClick={csvKopyala} className=\"ml-auto px-2 py-1 rounded bg-slate-700\">{kopya ? \"Kopyalandı ✓\" : \"CSV kopyala\"}</button>\n          </div>\n        </div>\n      )}\n\n      <div className=\"bg-slate-900 rounded-xl p-3 space-y-3\">\n        <div className=\"flex items-center justify-between text-xs text-slate-400\">\n          <span>Kayıt ve otomasyon</span>\n          <span>{kayitSay} ölçüm kayıtlı</span>\n        </div>\n        <div className=\"flex flex-wrap items-center gap-2 text-xs\">\n          <button onClick={csvIndir} className=\"px-3 py-2 rounded bg-sky-700 font-semibold\">CSV indir</button>\n          <select value={csvTur} onChange={function (e) { setCsvTur(e.target.value); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\"excel\">Excel (Türkçe)</option>\n            <option value=\"standart\">Standart (virgül)</option>\n          </select>\n          <button onClick={kayitTemizle} className=\"px-3 py-2 rounded bg-slate-700\">Kaydı sil</button>\n        </div>\n        <div className=\"text-xs text-slate-400\">Otomasyon: \"eğer sensör değeri eşiği geçerse karta komut gönder\"</div>\n        {kurallar.map(function (r) {\n          return (\n            <div key={r.id} className=\"flex items-center gap-2 text-xs bg-slate-800 rounded p-2\">\n              <span className=\"flex-1\">{\"Eğer \" + r.k + \" \" + r.op + \" \" + r.v + \" → \" + r.komut + (r.geri ? \" · normale dönünce \" + r.geri : \"\")}</span>\n              <button onClick={function () { kuralSil(r.id); }} className=\"px-2 py-1 rounded bg-slate-700\">Sil</button>\n            </div>\n          );\n        })}\n        <div className=\"grid grid-cols-6 gap-2 text-xs\">\n          <input list=\"sensorAdlari\" value={yeniK.k} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { k: v }); }); }} placeholder=\"sensör (sicaklik)\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <select value={yeniK.op} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { op: v }); }); }} className=\"bg-slate-800 rounded px-2 py-2\">\n            <option value=\">\">büyükse</option>\n            <option value=\"<\">küçükse</option>\n          </select>\n          <input value={yeniK.v} inputMode=\"decimal\" onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { v: v }); }); }} placeholder=\"eşik\" className=\"col-span-2 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.komut} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { komut: v }); }); }} placeholder=\"komut R1:1\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n          <input value={yeniK.geri} onChange={function (e) { const v = e.target.value; setYeniK(function (y) { return Object.assign({}, y, { geri: v }); }); }} placeholder=\"normale dönünce R1:0\" className=\"col-span-3 bg-slate-800 rounded px-2 py-2\" />\n        </div>\n        <datalist id=\"sensorAdlari\">{anahtarlar.map(function (k) { return <option key={k} value={k} />; })}</datalist>\n        <button onClick={kuralEkle} className=\"w-full py-2 rounded bg-emerald-700 text-xs font-semibold\">+ Kural ekle</button>\n        {olaylar.length > 0 && <pre className=\"text-[11px] text-amber-300 whitespace-pre-wrap\">{olaylar.join(\"\\n\")}</pre>}\n      </div>\n\n      {ROLE_SAYISI > 0 && (\n        <div className=\"bg-slate-900 rounded-xl p-3 space-y-2\">\n          <div className=\"text-xs text-slate-400\">Kumanda (röle / LED)</div>\n          <div className=\"grid grid-cols-2 gap-2\">\n            {Array.from({ length: ROLE_SAYISI }, function (_, i) { return i + 1; }).map(function (n) {\n              const acik = !!roleler[\"R\" + n];\n              return (\n                <button key={n} onClick={function () { roleDegistir(n); }} className={\"py-4 rounded-xl font-semibold \" + (acik ? \"bg-emerald-600\" : \"bg-slate-800 text-slate-300\")}>\n                  {\"Röle \" + n + (acik ? \" · AÇIK\" : \" · kapalı\")}\n                </button>\n              );\n            })}\n          </div>\n        </div>\n      )}\n\n      <details className=\"bg-slate-900 rounded-xl p-3 text-xs\">\n        <summary className=\"cursor-pointer text-slate-400\">Ham veri ve komut (ileri düzey)</summary>\n        <pre className=\"mt-2 text-slate-300 whitespace-pre-wrap\">{ham.length ? ham.join(\"\\n\") : \"(veri yok)\"}</pre>\n        <div className=\"flex gap-2 mt-2\">\n          <input value={komut} onChange={function (e) { setKomut(e.target.value); }} placeholder=\"R1:1\" className=\"flex-1 bg-slate-800 rounded px-2 py-1.5\" />\n          <button onClick={function () { if (komut.trim()) { gonder(komut.trim()); setKomut(\"\"); } }} className=\"px-3 py-1.5 rounded bg-sky-600\">Gönder</button>\n        </div>\n      </details>\n    </div>\n  );\n}\n\nReactDOM.createRoot(document.getElementById(\"root\")).render(<App />);\n",
            led: `// ============================================================
//  SANAL LED / RÖLE KONTROL PANELİ  (Arduino / ESP32 mantığı)
// ============================================================
// Bu uygulama bir "kumanda paneli"dir. Ekrandaki her anahtar,
// bir LED veya röleyi (dijital çıkış pini) temsil eder.
//   Anahtar AÇIK  = pin HIGH (1)   -> LED yanar / röle çeker
//   Anahtar KAPALI = pin LOW  (0)  -> LED söner / röle bırakır
// Kart olmadan SİMÜLASYON modunda çalışır; hiçbir şey kurmanız gerekmez.

// ---------------- AYARLAR (sadece buraları değiştirmeniz yeterli) ----------------

// Gerçek ESP32 / ESP8266 kartınızın IP adresi. Boş bırakırsanız simülasyon çalışır.
// Örnek: "192.168.1.50"  -> uygulama şu adresi çağırır: http://192.168.1.50/pin/2/1
const ESP_ADRESI = "";

// Kanal listesi: ad = ekranda görünen isim, pin = karttaki pin numarası
// renk: "yellow", "green", "red", "sky" seçeneklerinden biri
const KANALLAR = [
  { ad: "Salon Lambası", pin: 2, renk: "yellow" },
  { ad: "Fan Rölesi", pin: 4, renk: "sky" },
  { ad: "Pompa Rölesi", pin: 5, renk: "green" },
  { ad: "Alarm LED'i", pin: 18, renk: "red" }
];

// ---------------- RENK TABLOSU (Tailwind sınıfları tam yazılmalıdır) ----------------
const RENKLER = {
  yellow: { acik: "bg-yellow-400 shadow-yellow-400/60", yazi: "text-yellow-300" },
  sky:    { acik: "bg-sky-400 shadow-sky-400/60",       yazi: "text-sky-300" },
  green:  { acik: "bg-emerald-400 shadow-emerald-400/60", yazi: "text-emerald-300" },
  red:    { acik: "bg-red-500 shadow-red-500/60",       yazi: "text-red-300" }
};

function App() {
  // durum: her pinin AÇIK (true) / KAPALI (false) bilgisini tutar. Örn: { 2: true, 4: false }
  const [durum, setDurum] = React.useState({});
  // kayitlar: ekranın altındaki "seri monitör" satırları
  const [kayitlar, setKayitlar] = React.useState(["Panel hazır. " + (ESP_ADRESI ? "Kart: " + ESP_ADRESI : "Simülasyon modu")]);

  // Seri monitöre yeni satır ekler (en fazla 30 satır tutulur)
  const kayitEkle = (metin) => {
    const saat = new Date().toLocaleTimeString("tr-TR");
    setKayitlar((eski) => [saat + "  " + metin].concat(eski).slice(0, 30));
  };

  // Bir pini AÇAR veya KAPATIR (Arduino'daki digitalWrite(pin, deger) karşılığı)
  const pinYaz = (kanal, deger) => {
    setDurum((eski) => Object.assign({}, eski, { [kanal.pin]: deger }));
    kayitEkle("digitalWrite(" + kanal.pin + ", " + (deger ? "HIGH" : "LOW") + ")  // " + kanal.ad);
    if (ESP_ADRESI) {
      // Gerçek karta HTTP isteği gönderir
      fetch("http://" + ESP_ADRESI + "/pin/" + kanal.pin + "/" + (deger ? 1 : 0))
        .catch(() => kayitEkle("HATA: karta ulaşılamadı (" + ESP_ADRESI + ")"));
    }
  };

  // Bu buton anahtarı tersine çevirir (açıksa kapat, kapalıysa aç)
  const degistir = (kanal) => pinYaz(kanal, !durum[kanal.pin]);

  // Bu buton rölenin 1 saniyelik "darbe" vermesini sağlar (kapı zili, kilit açma gibi)
  const darbe = (kanal) => {
    pinYaz(kanal, true);
    setTimeout(() => pinYaz(kanal, false), 1000);
  };

  // Bu buton tüm kanalları tek seferde açar veya kapatır
  const hepsi = (deger) => KANALLAR.forEach((k) => pinYaz(k, deger));

  const acikSayisi = KANALLAR.filter((k) => durum[k.pin]).length;

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 font-sans">
      <header className="mb-4">
        <h1 className="text-xl font-bold">Kontrol Paneli</h1>
        <p className="text-xs text-slate-400">
          {ESP_ADRESI ? "Bağlı kart: " + ESP_ADRESI : "Simülasyon modu (kart bağlı değil)"} · {acikSayisi}/{KANALLAR.length} çıkış açık
        </p>
      </header>

      {/* Her kanal için bir kart çizilir */}
      <div className="grid grid-cols-1 gap-3">
        {KANALLAR.map((k) => {
          const acik = !!durum[k.pin];
          const r = RENKLER[k.renk] || RENKLER.sky;
          return (
            <div key={k.pin} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {/* LED ışığı: açıkken parlar */}
                <div className={"w-10 h-10 rounded-full transition " + (acik ? r.acik + " shadow-lg" : "bg-slate-700")}></div>
                <div>
                  <div className="font-semibold">{k.ad}</div>
                  <div className={"text-xs " + (acik ? r.yazi : "text-slate-500")}>GPIO {k.pin} · {acik ? "AÇIK (HIGH)" : "KAPALI (LOW)"}</div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {/* Bu buton 1 saniyelik darbe gönderir */}
                <button onClick={() => darbe(k)} className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-300 active:scale-95">Darbe</button>
                {/* Bu anahtar çıkışı açıp kapatır */}
                <button onClick={() => degistir(k)} aria-label={k.ad + " aç/kapat"}
                  className={"w-14 h-8 rounded-full p-1 transition " + (acik ? "bg-emerald-500" : "bg-slate-700")}>
                  <div className={"w-6 h-6 bg-white rounded-full transition-transform " + (acik ? "translate-x-6" : "")}></div>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <button onClick={() => hepsi(true)} className="py-3 rounded-xl bg-emerald-600 font-semibold active:scale-95">Hepsini Aç</button>
        <button onClick={() => hepsi(false)} className="py-3 rounded-xl bg-slate-700 font-semibold active:scale-95">Hepsini Kapat</button>
      </div>

      {/* Seri monitör: yapılan her işlem burada görünür */}
      <div className="mt-4 bg-black rounded-xl p-3 font-mono text-[11px] text-green-400 h-40 overflow-y-auto">
        {kayitlar.map((s, i) => <div key={i}>{s}</div>)}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);`,

            notes: `// ============================================================
//  BASİT FORM & NOT DEFTERİ
// ============================================================
// Bir form doldurarak not ekleyebilir, arayabilir ve silebilirsiniz.
// Notlar bu cihazda saklanır (tarayıcı hafızası). Hafıza kapalıysa
// notlar sadece uygulama açıkken durur.

// ---------------- AYARLAR ----------------
const KATEGORILER = ["Genel", "İş", "Alışveriş", "Fikir"];   // Seçim listesindeki kategoriler
const ANAHTAR = "notdefteri_v1";                              // Kayıt için kullanılan ad

// Hafızadan notları okur. Hata olursa boş liste döner.
function notlariOku() {
  try { return JSON.parse(localStorage.getItem(ANAHTAR) || "[]"); }
  catch (e) { return []; }
}

// Notları hafızaya yazar. Hata olursa sessizce geçer.
function notlariYaz(liste) {
  try { localStorage.setItem(ANAHTAR, JSON.stringify(liste)); }
  catch (e) { /* hafıza kapalı olabilir */ }
}

function App() {
  const [notlar, setNotlar] = React.useState(notlariOku);   // kayıtlı notlar
  const [baslik, setBaslik] = React.useState("");           // form: başlık
  const [kategori, setKategori] = React.useState(KATEGORILER[0]); // form: kategori
  const [metin, setMetin] = React.useState("");             // form: not metni
  const [ara, setAra] = React.useState("");                 // arama kutusu
  const [hata, setHata] = React.useState("");               // form hata mesajı

  // Notlar her değiştiğinde hafızaya kaydedilir
  React.useEffect(() => { notlariYaz(notlar); }, [notlar]);

  // Bu buton formu kontrol eder ve yeni notu listenin başına ekler
  const kaydet = () => {
    if (!baslik.trim()) { setHata("Lütfen bir başlık yazın."); return; }
    if (!metin.trim()) { setHata("Not metni boş olamaz."); return; }
    const yeni = { id: Date.now(), baslik: baslik.trim(), kategori: kategori, metin: metin.trim(), tarih: new Date().toLocaleDateString("tr-TR") };
    setNotlar([yeni].concat(notlar));
    setBaslik(""); setMetin(""); setHata("");
  };

  // Bu buton seçilen notu listeden siler
  const sil = (id) => setNotlar(notlar.filter((n) => n.id !== id));

  // Arama kutusuna yazılan kelimeyi başlıkta veya metinde arar
  const q = ara.trim().toLowerCase();
  const gorunen = notlar.filter((n) => !q || (n.baslik + " " + n.metin).toLowerCase().includes(q));

  const alan = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500";

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 font-sans">
      <h1 className="text-xl font-bold mb-4">Not Defterim</h1>

      {/* FORM: yeni not ekleme alanı */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
        <input className={alan} placeholder="Başlık" value={baslik} onChange={(e) => setBaslik(e.target.value)} />
        <select className={alan} value={kategori} onChange={(e) => setKategori(e.target.value)}>
          {KATEGORILER.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <textarea className={alan} rows="3" placeholder="Notunuzu yazın..." value={metin} onChange={(e) => setMetin(e.target.value)} />
        {hata && <div className="text-xs text-red-400">{hata}</div>}
        {/* Bu buton notu kaydeder */}
        <button onClick={kaydet} className="w-full py-3 rounded-xl bg-sky-600 font-semibold active:scale-95">Notu Kaydet</button>
      </div>

      {/* Arama kutusu */}
      <input className={alan + " mt-4"} placeholder="Notlarda ara..." value={ara} onChange={(e) => setAra(e.target.value)} />
      <div className="text-xs text-slate-500 mt-2">{gorunen.length} not gösteriliyor (toplam {notlar.length})</div>

      {/* Not listesi */}
      <div className="space-y-3 mt-3">
        {gorunen.length === 0 && <div className="text-center text-slate-500 text-sm py-6">Henüz not yok.</div>}
        {gorunen.map((n) => (
          <div key={n.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-semibold">{n.baslik}</div>
                <div className="text-[11px] text-sky-300">{n.kategori} · {n.tarih}</div>
              </div>
              {/* Bu buton notu siler */}
              <button onClick={() => sil(n.id)} className="text-xs text-red-400 px-2 py-1">Sil</button>
            </div>
            <p className="text-sm text-slate-300 mt-2 whitespace-pre-wrap">{n.metin}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);`,

            sensor: `// ============================================================
//  SENSÖR / VERİ GÖRSELLEŞTİRME EKRANI
// ============================================================
// Bir sensörden (ör. DHT22 sıcaklık, LM35, potansiyometre) gelen
// değerleri canlı çizgi grafiği olarak gösterir.
// Şimdilik değerler SAHTE (rastgele) üretilir. Gerçek sensörde
// "okuSensor" fonksiyonunun içini kendi veriniz ile değiştirin.

// ---------------- AYARLAR ----------------
const BIRIM = "°C";          // Ekranda görünen birim
const ESIK = 28;             // Bu değerin üstü ALARM sayılır
const ARALIK_MS = 1000;      // Kaç milisaniyede bir ölçüm alınacağı (1000 = 1 saniye)
const MAKS_NOKTA = 30;       // Grafikte tutulacak en fazla ölçüm sayısı

// Sensörden bir değer okur. GERÇEK SENSÖR için burayı değiştirin.
// (Örn: fetch("http://192.168.1.50/sicaklik") ile karttan okumak gibi)
let sonDeger = 24;
function okuSensor() {
  // Sahte sensör: önceki değere küçük bir rastgele değişim ekler
  sonDeger = sonDeger + (Math.random() - 0.5) * 1.6;
  if (sonDeger < 15) sonDeger = 15;
  if (sonDeger > 38) sonDeger = 38;
  return Math.round(sonDeger * 10) / 10;
}

function App() {
  const [veri, setVeri] = React.useState([]);          // ölçüm listesi
  const [calisiyor, setCalisiyor] = React.useState(true); // ölçüm açık mı?
  const [kopyalandi, setKopyalandi] = React.useState(false);

  // Ölçüm açıkken belirli aralıkla yeni değer okur ve listeye ekler
  React.useEffect(() => {
    if (!calisiyor) return;
    const sayac = setInterval(() => {
      setVeri((eski) => eski.concat([okuSensor()]).slice(-MAKS_NOKTA));
    }, ARALIK_MS);
    return () => clearInterval(sayac);   // ekran kapanınca sayacı durdur
  }, [calisiyor]);

  const son = veri.length ? veri[veri.length - 1] : null;
  const enAz = veri.length ? Math.min.apply(null, veri) : null;
  const enCok = veri.length ? Math.max.apply(null, veri) : null;
  const ort = veri.length ? Math.round((veri.reduce((a, b) => a + b, 0) / veri.length) * 10) / 10 : null;
  const alarm = son !== null && son > ESIK;

  // ---- Grafik çizimi (SVG): değerleri ekran koordinatlarına çevirir ----
  const G = 320, Y = 160;                                 // grafik genişliği ve yüksekliği
  const alt = 10, ust = 40;                               // değer ekseni alt ve üst sınırı
  const yHesapla = (d) => Y - ((d - alt) / (ust - alt)) * Y;
  const xHesapla = (i) => (veri.length < 2 ? 0 : (i / (MAKS_NOKTA - 1)) * G);
  const cizgi = veri.map((d, i) => xHesapla(i) + "," + yHesapla(d)).join(" ");

  // Bu buton ölçümleri panoya CSV olarak kopyalar (Excel'e yapıştırılabilir)
  const csvKopyala = () => {
    const csv = "sira,deger\\n" + veri.map((d, i) => (i + 1) + "," + d).join("\\n");
    try { navigator.clipboard.writeText(csv); setKopyalandi(true); setTimeout(() => setKopyalandi(false), 1500); } catch (e) {}
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 font-sans">
      <h1 className="text-xl font-bold">Sensör Panosu</h1>
      <p className="text-xs text-slate-400 mb-4">Her {ARALIK_MS / 1000} sn'de bir ölçüm · alarm eşiği {ESIK}{BIRIM}</p>

      {/* Büyük anlık değer kartı: eşik aşılırsa kırmızı olur */}
      <div className={"rounded-2xl p-5 text-center border " + (alarm ? "bg-red-950 border-red-500" : "bg-slate-900 border-slate-800")}>
        <div className="text-xs text-slate-400">Anlık değer</div>
        <div className={"text-5xl font-bold " + (alarm ? "text-red-400" : "text-sky-300")}>{son === null ? "--" : son}<span className="text-2xl">{BIRIM}</span></div>
        {alarm && <div className="text-sm text-red-300 mt-1 font-semibold">⚠ ALARM: eşik aşıldı!</div>}
      </div>

      {/* Min / Ortalama / Maks kartları */}
      <div className="grid grid-cols-3 gap-2 mt-3 text-center">
        {[["En düşük", enAz], ["Ortalama", ort], ["En yüksek", enCok]].map((x) => (
          <div key={x[0]} className="bg-slate-900 border border-slate-800 rounded-xl py-2">
            <div className="text-[11px] text-slate-400">{x[0]}</div>
            <div className="font-semibold">{x[1] === null ? "--" : x[1]}</div>
          </div>
        ))}
      </div>

      {/* Çizgi grafik */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mt-3">
        <svg viewBox={"0 0 " + G + " " + Y} className="w-full">
          {/* Alarm eşiği çizgisi (kesik kırmızı) */}
          <line x1="0" x2={G} y1={yHesapla(ESIK)} y2={yHesapla(ESIK)} stroke="#ef4444" strokeDasharray="4 4" strokeWidth="1" />
          {/* Ölçüm çizgisi */}
          <polyline points={cizgi} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-3">
        {/* Bu buton ölçümü durdurur / başlatır */}
        <button onClick={() => setCalisiyor(!calisiyor)} className={"py-3 rounded-xl font-semibold active:scale-95 " + (calisiyor ? "bg-amber-600" : "bg-emerald-600")}>
          {calisiyor ? "Durdur" : "Başlat"}
        </button>
        {/* Bu buton ölçüm listesini temizler */}
        <button onClick={() => setVeri([])} className="py-3 rounded-xl bg-slate-700 font-semibold active:scale-95">Temizle</button>
      </div>
      {/* Bu buton verileri CSV olarak kopyalar */}
      <button onClick={csvKopyala} className="w-full mt-3 py-3 rounded-xl bg-slate-800 text-sm active:scale-95">{kopyalandi ? "Kopyalandı ✓" : "Verileri CSV olarak kopyala"}</button>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);`,

            react: `// CodeStudio Mobil React Başlangıç Şablonu
function App() {
  const [count, setCount] = React.useState(0);
  const [todos, setTodos] = React.useState([
    { id: 1, text: 'Mobilde React uygulaması yaz', done: true },
    { id: 2, text: 'Capacitor ile dışa aktar', done: false }
  ]);
  const [input, setInput] = React.useState('');

  const addTodo = () => {
    if (!input.trim()) return;
    setTodos([...todos, { id: Date.now(), text: input.trim(), done: false }]);
    setInput('');
  };

  const toggleTodo = (id) => {
    setTodos(todos.map(t => t.id === id ? { ...t, done: !t.done } : t));
  };

  const removeTodo = (id) => setTodos(todos.filter(t => t.id !== id));

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 font-sans flex flex-col">
      <header className="flex items-center space-x-2 pb-3 mb-4 border-b border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center font-bold text-lg">⚛</div>
        <div>
          <h1 className="text-base font-bold text-sky-400">React Mobil IDE</h1>
          <p className="text-[11px] text-slate-400">JSX canlı derleyici aktif</p>
        </div>
      </header>

      {/* Sayaç */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl mb-4 text-center">
        <span className="text-xs text-slate-400 uppercase font-semibold">Sayaç</span>
        <div className="text-3xl font-extrabold text-sky-400 my-1" id="counter-value">{count}</div>
        <div className="flex justify-center space-x-2 mt-2">
          <button onClick={() => setCount(count - 1)} id="btn-decrement" className="bg-slate-800 hover:bg-slate-700 text-sky-400 px-3 py-1.5 rounded-lg text-sm font-bold border border-slate-700">-</button>
          <button onClick={() => setCount(0)} className="bg-slate-800 hover:bg-slate-700 text-slate-400 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-700">Sıfırla</button>
          <button onClick={() => setCount(count + 1)} id="btn-increment" className="bg-sky-500 hover:bg-sky-400 text-white px-3 py-1.5 rounded-lg text-sm font-bold shadow">+</button>
        </div>
      </div>

      {/* Yapılacaklar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl">
        <span className="text-xs text-slate-400 uppercase font-semibold">Yapılacaklar</span>
        <div className="flex space-x-2 mt-2">
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTodo()}
            placeholder="Yeni görev..." className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-sky-500" />
          <button onClick={addTodo} className="bg-sky-500 hover:bg-sky-400 px-3 rounded-lg text-sm font-bold">Ekle</button>
        </div>
        <ul className="mt-3 space-y-1.5">
          {todos.map(t => (
            <li key={t.id} className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm">
              <button onClick={() => toggleTodo(t.id)} className={'text-left flex-1 ' + (t.done ? 'line-through text-slate-500' : '')}>
                {t.done ? '✓ ' : '○ '}{t.text}
              </button>
              <button onClick={() => removeTodo(t.id)} className="text-red-400 text-xs ml-2">Sil</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);`,

            reactTest: `// React Bileşeni + Yerleşik Test Paketi
function Counter() {
  const [count, setCount] = React.useState(0);
  return (
    <div className="p-4 bg-slate-900 text-white rounded-xl border border-slate-800 text-center">
      <h2 className="text-sm font-semibold text-slate-400">Sayaç Bileşeni</h2>
      <div id="counter-value" className="text-4xl font-extrabold text-purple-400 my-3">{count}</div>
      <div className="flex justify-center space-x-2">
        <button id="btn-dec" onClick={() => setCount(count - 1)} className="bg-slate-800 px-3 py-1 rounded text-purple-300 border border-slate-700">-1</button>
        <button id="btn-inc" onClick={() => setCount(count + 1)} className="bg-purple-600 px-3 py-1 rounded text-white font-bold shadow">+1</button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Counter />);

// --- TEST PAKETİ ---
// Testler sırayla ve asenkron çalışır. click() tıklar ve React'in
// ekranı güncellemesini bekler; waitFor(koşul) koşul doğru olana dek bekler.
const val = () => document.getElementById("counter-value").textContent;

suite("Counter bileşeni", () => {
  test("başlangıç değeri 0 olmalı", () => {
    expect(val()).toBe("0");
  });

  test("+1 butonu sayacı 1 artırmalı", async () => {
    await click(document.getElementById("btn-inc"));
    expect(val()).toBe("1");
  });

  test("-1 butonu sayacı azaltmalı", async () => {
    await click(document.getElementById("btn-dec"));
    expect(val()).toBe("0");
  });

  test("sayaç negatif değere inebilmeli", async () => {
    await click(document.getElementById("btn-dec"));
    expect(val()).toBe("-1");
    expect(val()).not.toBe("0");
  });
});`,

            html: `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Mobil Uygulamam</title>
    <script src="https://cdn.tailwindcss.com"><\/script>
</head>
<body class="bg-slate-900 text-white flex flex-col items-center justify-center min-h-screen p-4">
    <div class="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-xl max-w-sm w-full text-center">
        <h1 class="text-2xl font-bold text-sky-400 mb-2">Merhaba Dünya!</h1>
        <p class="text-slate-400 text-sm mb-4">CodeStudio Mobile IDE'ye hoş geldin.</p>
        <button onclick="handleClick()" class="w-full bg-sky-500 hover:bg-sky-600 text-white font-semibold py-2.5 px-4 rounded-xl shadow transition">
            Bana Dokun!
        </button>
        <div id="output" class="mt-4 text-emerald-400 font-mono text-sm"></div>
    </div>

    <script>
        function handleClick() {
            document.getElementById('output').innerText = "Dokunuldu: " + new Date().toLocaleTimeString();
            console.log("Buton tetiklendi!");
        }
    <\/script>
</body>
</html>`,

            capacitor: `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Capacitor Uygulaması</title>
    <script src="https://cdn.tailwindcss.com"><\/script>
</head>
<body class="bg-gray-950 text-white min-h-screen p-4 flex flex-col">
    <header class="py-3 border-b border-gray-800 flex justify-between items-center">
        <h1 class="font-bold text-lg text-emerald-400">Capacitor Web Native</h1>
        <span class="text-xs bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded">Native Hazır</span>
    </header>

    <main class="flex-1 py-6 space-y-4">
        <div class="bg-gray-900 border border-gray-800 p-4 rounded-xl">
            <h2 class="font-semibold text-sm mb-2 text-gray-200">Cihaz Donanım Entegrasyonları</h2>
            <div class="grid grid-cols-2 gap-2">
                <button onclick="triggerVibration()" class="bg-purple-600/30 border border-purple-500/40 text-purple-300 p-3 rounded-lg text-xs font-semibold">
                    <span class="mb-1 block text-base">📳</span> Titreşim
                </button>
                <button onclick="getLocation()" class="bg-sky-600/30 border border-sky-500/40 text-sky-300 p-3 rounded-lg text-xs font-semibold">
                    <span class="mb-1 block text-base">📍</span> GPS
                </button>
            </div>
        </div>

        <div id="statusLog" class="bg-black p-3 rounded-lg font-mono text-xs text-gray-400 h-32 overflow-y-auto border border-gray-800">
            <div>[Sistem günlüğü başlatıldı]</div>
        </div>
    </main>

    <script>
        function log(msg) {
            const box = document.getElementById('statusLog');
            const line = document.createElement('div');
            line.textContent = '> ' + msg;   // innerHTML yerine textContent (XSS güvenli)
            box.appendChild(line);
            box.scrollTop = box.scrollHeight;
            console.log(msg);
        }

        function triggerVibration() {
            if ("vibrate" in navigator) {
                navigator.vibrate([100, 50, 100]);
                log("Titreşim tetiklendi!");
            } else {
                log("Bu cihaz titreşimi desteklemiyor.");
            }
        }

        function getLocation() {
            log("GPS konumu alınıyor...");
            if (!navigator.geolocation) return log("Konum servisi desteklenmiyor.");
            navigator.geolocation.getCurrentPosition(
                (pos) => log("Enlem: " + pos.coords.latitude.toFixed(4) + ", Boylam: " + pos.coords.longitude.toFixed(4)),
                (err) => log("Hata: " + err.message)
            );
        }
    <\/script>
</body>
</html>`,

            python: `# CodeStudio Mobil Python Çalıştırıcı (Pyodide)
def calculate_stats(numbers):
    total = sum(numbers)
    count = len(numbers)
    return {"count": count, "sum": total, "mean": total / count}

data = [12, 45, 67, 89, 23, 56, 90]
results = calculate_stats(data)

print("--- Python Çalıştırma Sonucu ---")
print(f"Veri Seti: {data}")
print(f"Ortalama: {results['mean']:.2f}")
`
        };
