        /* ---------------- DEVRE SİHİRBAZI (parça + pin -> Arduino/ESP32 kodu + panel) ---------------- */
        // p: pin rolleri (analog | din | dout | pwm); i2c: sabit I2C hattı (pin sorulmaz); lib: Arduino IDE'de kurulacak kütüphane
        const CB_GROUPS = [['Sensörler: analog (okunur)', ['ldr', 'pot', 'lm35', 'soil', 'mq', 'rain', 'sound', 'flame']],
            ['Sensörler: dijital (okunur)', ['button', 'pir', 'reed', 'tilt', 'touch', 'irobs', 'vibration', 'hcsr04', 'joystick']],
            ['Sıcaklık / ortam (kütüphane gerekir)', ['dht11', 'dht22', 'ds18b20', 'bmp280']],
            ['I2C sensörler (SDA/SCL sabit)', ['mpu6050', 'bh1750']],
            ['Çıkışlar: aç / kapa', ['relay', 'led', 'buzzer', 'fan', 'pump', 'motor']],
            ['Çıkışlar: kaydırıcı / renk / yazı', ['dimmer', 'motorspeed', 'servo', 'neopixel', 'lcd', 'oled']]];
        const CB_PARTS = {
            ldr: { n: 'Işık sensörü (LDR)', k: 'analog', key: 'isik', p: ['analog'], hint: 'LDR bir ucu 5V (ESP32: 3V3), diğer ucu hem pine hem 10 kΩ dirençle GND\'ye.' },
            pot: { n: 'Potansiyometre', k: 'analog', key: 'pot', p: ['analog'], hint: 'Yan bacaklar 5V (ESP32: 3V3) ve GND, orta bacak pine.' },
            lm35: { n: 'Sıcaklık sensörü (LM35)', k: 'lm35', key: 'sicaklik', p: ['analog'], hint: 'Sol bacak 5V (ESP32: 3V3), orta bacak pine, sağ bacak GND.' },
            soil: { n: 'Toprak nem sensörü', k: 'analog', key: 'toprak', p: ['analog'], hint: 'VCC, GND ve analog çıkış (AO) pine. Değer 0-100 arası ham ölçümdür.' },
            mq: { n: 'Gaz sensörü (MQ serisi)', k: 'analog', key: 'gaz', p: ['analog'], hint: 'VCC, GND ve analog çıkış (AO) pine. Isınması 1-2 dk sürer.' },
            rain: { n: 'Yağmur sensörü', k: 'analog', key: 'yagmur', p: ['analog'], hint: 'VCC, GND ve analog çıkış (AO) pine.' },
            sound: { n: 'Ses sensörü (mikrofon modülü)', k: 'analog', key: 'ses', p: ['analog'], hint: 'VCC, GND ve analog çıkış (AO) pine.' },
            flame: { n: 'Alev sensörü', k: 'analog', key: 'alev', p: ['analog'], hint: 'VCC, GND ve analog çıkış (AO) pine.' },
            button: { n: 'Buton', k: 'din', key: 'buton', p: ['din'], pull: true, act: 'low', hint: 'Bir bacak pine, diğeri GND\'ye (dahili direnç açılır). Basılınca 1 olur.' },
            pir: { n: 'Hareket sensörü (PIR)', k: 'din', key: 'hareket', p: ['din'], act: 'high', hint: 'VCC, GND ve OUT pine. Hareket varken 1 olur.' },
            reed: { n: 'Kapı / manyetik sensör (reed)', k: 'din', key: 'kapi', p: ['din'], pull: true, act: 'low', hint: 'Bir bacak pine, diğeri GND\'ye. Mıknatıs yaklaşınca 1 olur.' },
            tilt: { n: 'Eğim sensörü', k: 'din', key: 'egim', p: ['din'], pull: true, act: 'low', hint: 'Bir bacak pine, diğeri GND\'ye. Eğilince değer değişir.' },
            touch: { n: 'Dokunmatik sensör (TTP223)', k: 'din', key: 'dokunma', p: ['din'], act: 'high', hint: 'VCC, GND ve OUT pine. Dokununca 1 olur.' },
            irobs: { n: 'Engel sensörü (kızılötesi)', k: 'din', key: 'engel', p: ['din'], act: 'low', hint: 'VCC, GND ve OUT pine. Engel varken 1 olur.' },
            vibration: { n: 'Titreşim sensörü', k: 'din', key: 'titresim', p: ['din'], act: 'high', hint: 'VCC, GND ve DO pine.' },
            hcsr04: { n: 'Mesafe sensörü (HC-SR04)', k: 'sonar', key: 'mesafe_cm', p: ['dout', 'din'], hint: 'İki pin yaz: "trig,echo" (örn. 9,10). VCC 5V, GND.' },
            joystick: { n: 'Joystick', k: 'joy', key: 'joy', p: ['analog', 'analog', 'din'], hint: 'Üç pin yaz: "x,y,buton" (örn. A0,A1,2). VCC, GND.' },
            dht11: { n: 'Sıcaklık + nem (DHT11)', k: 'dht', key: 'sicaklik', type: 'DHT11', p: ['din'], lib: 'DHT sensor library (Adafruit) + Adafruit Unified Sensor', hint: 'VCC, GND ve DATA pine (DATA ile VCC arası 10 kΩ direnç önerilir).' },
            dht22: { n: 'Sıcaklık + nem (DHT22)', k: 'dht', key: 'sicaklik', type: 'DHT22', p: ['din'], lib: 'DHT sensor library (Adafruit) + Adafruit Unified Sensor', hint: 'VCC, GND ve DATA pine (DATA ile VCC arası 10 kΩ direnç önerilir).' },
            ds18b20: { n: 'Sıcaklık (DS18B20 sızdırmaz prob)', k: 'ds', key: 'sicaklik', p: ['din'], lib: 'OneWire + DallasTemperature', hint: 'Kırmızı VCC, siyah GND, sarı DATA pine; DATA ile VCC arasına 4,7 kΩ direnç.' },
            bmp280: { n: 'Basınç + sıcaklık (BMP280, I2C)', k: 'bmp', key: 'basinc', p: [], i2c: true, lib: 'Adafruit BMP280 Library', hint: 'VCC, GND, SDA, SCL (I2C adres 0x76).' },
            mpu6050: { n: 'İvme / hareket (MPU6050, I2C)', k: 'mpu', key: 'ax', p: [], i2c: true, hint: 'VCC, GND, SDA, SCL (adres 0x68). Kütüphane gerekmez.' },
            bh1750: { n: 'Işık şiddeti, lux (BH1750, I2C)', k: 'bh', key: 'lux', p: [], i2c: true, hint: 'VCC, GND, SDA, SCL (adres 0x23). Kütüphane gerekmez.' },
            relay: { n: 'Röle', k: 'out', p: ['dout'], low: true, hint: 'IN pine, VCC ve GND. Çoğu röle modülü LOW ile çeker (kod buna göre yazılır).' },
            led: { n: 'LED', k: 'out', p: ['dout'], hint: 'Pin → 220 Ω direnç → LED uzun bacak, kısa bacak GND.' },
            buzzer: { n: 'Buzzer (aktif)', k: 'out', p: ['dout'], hint: '+ bacak pine, - bacak GND.' },
            fan: { n: 'Fan (transistör / röle ile)', k: 'out', p: ['dout'], hint: 'Fanı doğrudan pine bağlama; transistör ya da röle modülü kullan.' },
            pump: { n: 'Su pompası (transistör / röle ile)', k: 'out', p: ['dout'], hint: 'Pompayı doğrudan pine bağlama; transistör ya da röle modülü kullan.' },
            motor: { n: 'Motor aç/kapa (sürücü ile)', k: 'out', p: ['dout'], hint: 'Motoru doğrudan pine bağlama; transistör ya da motor sürücü kullan.' },
            dimmer: { n: 'LED parlaklık ayarı (PWM)', k: 'pwm', p: ['pwm'], ad: 'Parlaklık', hint: 'Pin → 220 Ω direnç → LED → GND. Kaydırıcıyla 0-255 parlaklık.' },
            motorspeed: { n: 'Motor hızı (PWM, sürücü ile)', k: 'pwm', p: ['pwm'], ad: 'Motor hızı', hint: 'Pin → motor sürücünün PWM/ENA girişi. Kaydırıcıyla 0-255 hız.' },
            servo: { n: 'Servo motor', k: 'servo', p: ['dout'], ad: 'Servo açısı', lib: 'Servo (hazır gelir; ESP32 için ESP32Servo)', hint: 'Turuncu sinyal pine, kırmızı 5V, kahverengi GND. Kaydırıcıyla 0-180°.' },
            neopixel: { n: 'NeoPixel / WS2812 şerit (8 LED)', k: 'neo', p: ['dout'], ad: 'Şerit rengi', lib: 'Adafruit NeoPixel', hint: 'DIN pine, 5V ve GND. Kodda LED sayısı 8; farklıysa NEO_SAYISI\'nı değiştir.' },
            lcd: { n: 'LCD 16x2 ekran (I2C)', k: 'lcd', p: [], i2c: true, ad: 'LCD yazısı', lib: 'LiquidCrystal I2C', hint: 'VCC, GND, SDA, SCL (adres 0x27; çalışmazsa 0x3F dene).' },
            oled: { n: 'OLED ekran 128x64 (I2C)', k: 'oled', p: [], i2c: true, ad: 'OLED yazısı', lib: 'Adafruit SSD1306 + Adafruit GFX', hint: 'VCC, GND, SDA, SCL (adres 0x3C).' }
        };
        let cbParts = [];
        const CBR = (a, b, pre) => { const o = []; for (let i = a; i <= b; i++) o.push((pre || '') + i); return o; };
        const CB_URL = { esp32: 'https://espressif.github.io/arduino-esp32/package_esp32_index.json', esp8266: 'http://arduino.esp8266.com/stable/package_esp8266com_index.json',
            rp2040: 'https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json', stm32: 'https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json', teensy: 'https://www.pjrc.com/teensy/package_teensy_index.json' };
        const CB_ESP32_ALL = ['0', '1', '2', '3', '4', '5', '12', '13', '14', '15', '16', '17', '18', '19', '21', '22', '23', '25', '26', '27', '32', '33', '34', '35', '36', '39'];
        const CB_STM_AN = ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PB0', 'PB1'];
        const CB_BOARDS = {
            uno: { n: 'Arduino UNO / Nano / Pro Mini (ATmega328P)', g: 'Arduino (AVR, 5V)', short: 'Arduino UNO', fam: 'avr', bits: 10, v: 5, v5: true, all: [...CBR(0, 13), ...CBR(0, 5, 'A')], an: CBR(0, 5, 'A'), pwm: ['3', '5', '6', '9', '10', '11'], reserved: ['0', '1'], i2c: ['A4', 'A5'], alias: t => /^1[4-9]$/.test(t) ? 'A' + (t - 14) : t, ide: 'Araçlar → Kart → Arduino AVR Boards → Arduino Uno (Nano için "Arduino Nano")', sugD: ['2', '4', '7', '8', '12', '13'] },
            mega: { n: 'Arduino Mega 2560', g: 'Arduino (AVR, 5V)', short: 'Arduino Mega', fam: 'avr', bits: 10, v: 5, v5: true, all: [...CBR(0, 53), ...CBR(0, 15, 'A')], an: CBR(0, 15, 'A'), pwm: [...CBR(2, 13), '44', '45', '46'], reserved: ['0', '1'], i2c: ['20', '21'], alias: t => /^(5[4-9]|6[0-9])$/.test(t) ? 'A' + (t - 54) : t, ide: 'Araçlar → Kart → Arduino AVR Boards → Arduino Mega or Mega 2560', sugD: ['22', '23', '24', '25', '26', '27'] },
            leonardo: { n: 'Arduino Leonardo / Micro / Pro Micro (ATmega32U4)', g: 'Arduino (AVR, 5V)', short: 'Arduino Leonardo', fam: 'avr', bits: 10, v: 5, v5: true, all: [...CBR(2, 13), ...CBR(0, 5, 'A')], an: CBR(0, 5, 'A'), pwm: ['3', '5', '6', '9', '10', '11', '13'], reserved: [], i2c: ['2', '3'], ide: 'Araçlar → Kart → Arduino AVR Boards → Arduino Leonardo (ya da Micro / SparkFun Pro Micro)', note: 'Pin yerleşimi kart etiketine göre değişir; kartın üstündeki yazıya bak. Seri port USB üzerindendir.', sugD: ['4', '7', '8', '12'] },
            unor4: { n: 'Arduino UNO R4 Minima / WiFi', g: 'Arduino (ARM / diğer)', short: 'Arduino UNO R4', fam: 'ra', bits: 10, v: 5, v5: true, all: [...CBR(0, 13), ...CBR(0, 5, 'A')], an: CBR(0, 5, 'A'), pwm: ['3', '5', '6', '9', '10', '11'], reserved: ['0', '1'], i2c: ['A4', 'A5'], alias: t => /^1[4-9]$/.test(t) ? 'A' + (t - 14) : t, ide: 'Araçlar → Kart → Arduino UNO R4 Boards → Arduino UNO R4 Minima (ya da WiFi); paketi Kart Yöneticisi\'nden kur', sugD: ['2', '4', '7', '8', '12', '13'] },
            due: { n: 'Arduino Due (SAM3X8E, 3.3V)', g: 'Arduino (ARM / diğer)', short: 'Arduino Due', fam: 'sam', bits: 12, v: 3.3, v5: false, setRes: true, all: [...CBR(0, 53), ...CBR(0, 11, 'A')], an: CBR(0, 11, 'A'), pwm: CBR(2, 13), reserved: ['0', '1'], i2c: ['20', '21'], alias: t => /^(5[4-9]|6[0-5])$/.test(t) ? 'A' + (t - 54) : t, ide: 'Araçlar → Kart → Arduino SAM Boards → Arduino Due (Programming Port)', note: 'Due 3,3V\'tur; 5V sinyali pinlere verme.', sugD: ['22', '23', '24', '25', '26', '27'] },
            esp32: { n: 'ESP32 (DevKit / WROOM / klasik)', g: 'ESP32 / ESP8266', short: 'ESP32', fam: 'esp32', bits: 12, v: 3.3, v5: false, ble: true, all: CB_ESP32_ALL, an: ['32', '33', '34', '35', '36', '39'], inOnly: ['34', '35', '36', '39'], reserved: ['1', '3'], strap: ['0', '2', '5', '12', '15'], pwm: CB_ESP32_ALL.filter(x => !['34', '35', '36', '39'].includes(x)), i2c: ['21', '22'], alias: t => t.replace(/^GPIO|^GP/, ''), ide: 'Araçlar → Kart → esp32 → ESP32 Dev Module', core: CB_URL.esp32, sugD: ['13', '14', '16', '17', '18', '19', '23', '25', '26', '27'] },
            esp32s3: { n: 'ESP32-S3 (DevKitC / Zero)', g: 'ESP32 / ESP8266', short: 'ESP32-S3', fam: 'esp32', bits: 12, v: 3.3, v5: false, ble: true, all: [...CBR(0, 18), '21'], an: CBR(1, 10), strap: ['0', '3'], pwm: [...CBR(0, 18), '21'], i2c: ['8', '9'], alias: t => t.replace(/^GPIO|^GP/, ''), ide: 'Araçlar → Kart → esp32 → ESP32S3 Dev Module', core: CB_URL.esp32, note: 'USB kablodan seri veri için Araçlar → "USB CDC On Boot: Enabled" seç.', sugD: ['11', '12', '13', '14', '15', '16', '17', '18'] },
            esp32c3: { n: 'ESP32-C3 (DevKitM / SuperMini)', g: 'ESP32 / ESP8266', short: 'ESP32-C3', fam: 'esp32', bits: 12, v: 3.3, v5: false, ble: true, all: CBR(0, 10), an: CBR(0, 4), strap: ['2', '8', '9'], pwm: CBR(0, 10), i2c: ['8', '9'], alias: t => t.replace(/^GPIO|^GP/, ''), ide: 'Araçlar → Kart → esp32 → ESP32C3 Dev Module', core: CB_URL.esp32, note: 'USB kablodan seri veri için Araçlar → "USB CDC On Boot: Enabled" seç.', sugD: ['5', '6', '7', '10'] },
            esp8266: { n: 'ESP8266 (NodeMCU / Wemos D1 mini)', g: 'ESP32 / ESP8266', short: 'ESP8266', fam: 'esp8266', bits: 10, v: 3.3, v5: false, all: ['0', '2', '4', '5', '12', '13', '14', '15', '16', 'A0'], an: ['A0'], anOnly: ['A0'], strap: ['0', '2', '15'], pwm: ['0', '2', '4', '5', '12', '13', '14', '15'], i2c: ['4', '5'], alias: t => ({ D0: '16', D1: '5', D2: '4', D3: '0', D4: '2', D5: '14', D6: '12', D7: '13', D8: '15' }[t] || t.replace(/^GPIO|^GP/, '')), ide: 'Araçlar → Kart → esp8266 → NodeMCU 1.0 (ya da LOLIN(WEMOS) D1 mini)', core: CB_URL.esp8266, note: 'Tek analog pini A0\'dır ve en çok 1V (kartlardaki bölücüyle 3,3V) ölçer. Pin adları D1, D2… yazılabilir.', sugD: ['5', '4', '14', '12', '13'] },
            pico: { n: 'Raspberry Pi Pico / Pico W (RP2040)', g: 'Raspberry Pi Pico', short: 'Raspberry Pi Pico', fam: 'rp2040', bits: 12, v: 3.3, v5: false, setRes: true, all: [...CBR(0, 22), '26', '27', '28'], an: ['26', '27', '28'], pwm: [...CBR(0, 22), '26', '27', '28'], i2c: ['4', '5'], alias: t => ({ A0: '26', A1: '27', A2: '28' }[t] || t.replace(/^GPIO|^GP/, '')), ide: 'Araçlar → Kart → Raspberry Pi Pico/RP2040 → Raspberry Pi Pico (W için "Pico W")', core: CB_URL.rp2040, note: 'Pin numaraları GP (GPIO) numarasıdır, kart üzerindeki fiziksel numara değil.', sugD: ['2', '3', '6', '7', '8', '9', '10', '11'] },
            pico2: { n: 'Raspberry Pi Pico 2 / Pico 2 W (RP2350)', g: 'Raspberry Pi Pico', short: 'Raspberry Pi Pico 2', fam: 'rp2040', bits: 12, v: 3.3, v5: false, setRes: true, all: [...CBR(0, 22), '26', '27', '28'], an: ['26', '27', '28'], pwm: [...CBR(0, 22), '26', '27', '28'], i2c: ['4', '5'], alias: t => ({ A0: '26', A1: '27', A2: '28' }[t] || t.replace(/^GPIO|^GP/, '')), ide: 'Araçlar → Kart → Raspberry Pi Pico/RP2040/RP2350 → Raspberry Pi Pico 2', core: CB_URL.rp2040, note: 'Pin numaraları GP (GPIO) numarasıdır.', sugD: ['2', '3', '6', '7', '8', '9', '10', '11'] },
            bluepill: { n: 'STM32 Blue Pill (STM32F103C8)', g: 'STM32', short: 'STM32 Blue Pill', fam: 'stm32', bits: 12, v: 3.3, v5: false, setRes: true, all: ['PA0', 'PA1', 'PA2', 'PA3', 'PA4', 'PA5', 'PA6', 'PA7', 'PA8', 'PA9', 'PA10', 'PA11', 'PA12', 'PA13', 'PA14', 'PA15', 'PB0', 'PB1', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9', 'PB10', 'PB11', 'PB12', 'PB13', 'PB14', 'PB15', 'PC13', 'PC14', 'PC15'], an: CB_STM_AN, reserved: ['PA9', 'PA10', 'PA11', 'PA12', 'PA13', 'PA14', 'PC14', 'PC15'], strap: ['PC13', 'PB3', 'PB4', 'PA15'], pwm: ['PA0', 'PA1', 'PA2', 'PA3', 'PA6', 'PA7', 'PA8', 'PB0', 'PB1', 'PB6', 'PB7', 'PB8', 'PB9'], i2c: ['PB7', 'PB6'], ide: 'Araçlar → Kart → STM32 MCU based boards → Generic STM32F1 series → Generic STM32F103C (Blue Pill)', core: CB_URL.stm32, note: 'Yükleme için ST-Link ya da seri (USART) yükleyici seç. PA9/PA10 seri hattı, PA11/PA12 USB, PA13/PA14 SWD için ayrılmıştır.', sugD: ['PB12', 'PB13', 'PB14', 'PB15', 'PA8', 'PB5'] },
            blackpill: { n: 'STM32 Black Pill (STM32F411CE)', g: 'STM32', short: 'STM32 Black Pill', fam: 'stm32', bits: 12, v: 3.3, v5: false, setRes: true, all: [...CBR(0, 15, 'PA'), ...CBR(0, 10, 'PB'), 'PB12', 'PB13', 'PB14', 'PB15', 'PC13', 'PC14', 'PC15'], an: CB_STM_AN, reserved: ['PA11', 'PA12', 'PA13', 'PA14', 'PC14', 'PC15'], strap: ['PC13', 'PB2', 'PB3', 'PB4', 'PA15'], pwm: ['PA0', 'PA1', 'PA2', 'PA3', 'PA6', 'PA7', 'PA8', 'PA9', 'PA10', 'PB0', 'PB1', 'PB6', 'PB7', 'PB8', 'PB9', 'PB10'], i2c: ['PB7', 'PB6'], ide: 'Araçlar → Kart → STM32 MCU based boards → Generic STM32F4 series → BlackPill F411CE', core: CB_URL.stm32, note: 'Yükleme için "Upload method" olarak DFU ya da ST-Link seç. USB seri için "USB support: CDC (generic Serial)" seç.', sugD: ['PB12', 'PB13', 'PB14', 'PB15', 'PA8', 'PB5'] },
            teensy40: { n: 'Teensy 4.0', g: 'Teensy', short: 'Teensy 4.0', fam: 'teensy', bits: 12, v: 3.3, v5: false, setRes: true, all: CBR(0, 23), an: CBR(14, 23), pwm: [...CBR(0, 15), '18', '19', '22', '23'], i2c: ['18', '19'], alias: t => /^A\d{1,2}$/.test(t) ? String(14 + parseInt(t.slice(1), 10)) : t, ide: 'Araçlar → Kart → Teensyduino → Teensy 4.0', core: CB_URL.teensy, note: 'Teensyduino kurulumu gerekir (pjrc.com/teensy/td_download.html). 3,3V; pinler 5V\'a dayanmaz. Analog pinler 14-23 (A0-A9).', sugD: ['2', '3', '4', '5', '6', '7', '8', '9'] },
            teensy41: { n: 'Teensy 4.1', g: 'Teensy', short: 'Teensy 4.1', fam: 'teensy', bits: 12, v: 3.3, v5: false, setRes: true, all: CBR(0, 41), an: CBR(14, 27), pwm: [...CBR(0, 15), '18', '19', '22', '23', '24', '25', '28', '29', '33', '36', '37'], i2c: ['18', '19'], alias: t => /^A\d{1,2}$/.test(t) ? String(14 + parseInt(t.slice(1), 10)) : t, ide: 'Araçlar → Kart → Teensyduino → Teensy 4.1', core: CB_URL.teensy, note: 'Teensyduino kurulumu gerekir. 3,3V; pinler 5V\'a dayanmaz. Analog pinler 14-27 (A0-A13).', sugD: ['2', '3', '4', '5', '6', '7', '8', '9'] },
            generic: { n: 'Diğer / kendi kartım (Arduino IDE ile yüklenen herhangi bir kart)', g: 'Diğer', short: 'Arduino uyumlu kart', fam: 'generic', generic: true, bits: 10, v: 5, v5: false, all: null, an: [], pwm: [], reserved: [], i2c: [], ide: 'Araçlar → Kart → kartının paketi (Kart Yöneticisi\'nden kur)', note: 'Pin doğrulaması yapılmaz; pin adlarını (örn. 5, A0, PA3) kartının belgesine göre yaz. Aşağıdan ADC çözünürlüğünü ve gerilimi seç.', sugD: ['2', '3', '4', '5'] }
        };
        function cbBoard() { const e = document.getElementById('cbBoard'); return (e && CB_BOARDS[e.value]) ? e.value : 'uno'; }
        function cbB() { return CB_BOARDS[cbBoard()]; }
        function cbLink() { const B = cbB(), e = document.getElementById('cbLink'); return B.ble && e && e.value === 'ble' ? 'ble' : 'usb'; }
        function cbI2cTok() { return cbB().i2c || []; }
        function cbPinInfo(board, raw) {
            const B = CB_BOARDS[board]; let tok = String(raw).trim().toUpperCase();
            if (B.generic) return /^([A-Z]{1,4})?\d{1,3}$/.test(tok) ? { tok, analog: true, pwm: true } : null;
            if (B.alias) tok = B.alias(tok);
            if (!B.all.includes(tok)) return null;
            const has = k => (B[k] || []).includes(tok);
            return { tok, analog: has('an'), anOnly: has('anOnly'), inOnly: has('inOnly'), pwm: has('pwm'), reserved: has('reserved'), strap: has('strap') };
        }
        function cbCheck() {
            const board = cbBoard(), B = cbB(), err = [], warn = [], used = {}, i2c = cbI2cTok(), hasI2c = cbParts.some(p => CB_PARTS[p.type].i2c), libs = new Set();
            const anEx = B.generic ? 'A0, A1…' : (B.an.slice(0, 6).join(', ') + (B.an.length > 6 ? '…' : ''));
            cbParts.forEach((p, idx) => {
                const d = CB_PARTS[p.type];
                if (d.lib) libs.add(d.lib);
                if (d.i2c) return;
                if (p.pins.length !== d.p.length) { err.push(d.n + ': ' + d.p.length + ' pin gerekli' + (d.p.length > 1 ? ' (virgülle ayır)' : '')); return; }
                p.pins.forEach((raw, i) => {
                    const pi = cbPinInfo(board, raw), role = d.p[i];
                    if (!pi) { err.push(d.n + ': "' + raw + '" bu kartta geçerli bir pin değil'); return; }
                    if (pi.reserved) { if (['avr', 'ra', 'sam'].includes(B.fam)) warn.push(d.n + ': ' + raw + ' pini USB seri hattıdır (D0/D1); kod yüklerken ve veri gönderirken sorun çıkarır, başka pin seç.'); else err.push(d.n + ': ' + raw + ' pini kart tarafından ayrılmış (USB/seri/SWD); başka pin seç'); }
                    if (role === 'analog' && !pi.analog) err.push(d.n + ': analog pin gerekir (' + anEx + ')');
                    if (role === 'pwm' && !pi.pwm && !B.generic) err.push(d.n + ': PWM pini gerekir (' + B.pwm.slice(0, 8).join(', ') + (B.pwm.length > 8 ? '…' : '') + ')');
                    if ((role === 'dout' || role === 'pwm') && (pi.inOnly || pi.anOnly)) err.push(d.n + ': ' + raw + ' yalnız giriş pinidir; çıkış için başka pin seç');
                    if (role === 'din' && pi.anOnly) err.push(d.n + ': ' + raw + ' yalnız analog giriştir; dijital sensör için başka pin seç');
                    if (d.k === 'sonar' && i === 1 && !B.v5 && !B.generic) warn.push('HC-SR04 echo çıkışı 5V verir; ' + B.short + ' 3,3V\'tur: gerilim bölücü (1k+2k direnç) kullan.');
                    if (pi.strap && d.k !== 'din') warn.push(d.n + ': ' + raw + ' açılışta özel işlev görür; kart yüklenmezse başka pin dene.');
                    if (hasI2c && i2c.includes(pi.tok)) err.push(d.n + ': ' + raw + ' pini I2C hattında (SDA/SCL) kullanılıyor');
                    if (used[pi.tok] !== undefined) err.push(d.n + ' ve ' + CB_PARTS[cbParts[used[pi.tok]].type].n + ' aynı pini (' + raw + ') kullanıyor');
                    else used[pi.tok] = idx;
                });
            });
            if (hasI2c) warn.push(B.i2c.length ? 'I2C parçaları ' + B.i2c[0] + ' (SDA) ve ' + B.i2c[1] + ' (SCL) pinlerine bağlanır; o pinleri başka parçaya verme.' : 'I2C parçalarını kartının SDA/SCL pinlerine bağla.');
            if (cbParts.some(p => CB_PARTS[p.type].k === 'pwm') && B.fam === 'esp32') warn.push('ESP32\'de PWM (analogWrite) için kart paketi (ESP32 core) 3.x sürümü gerekir.');
            if (cbParts.some(p => CB_PARTS[p.type].p.includes('analog')) && B.fam === 'esp8266') warn.push('ESP8266 A0 girişi en çok 1V ölçer (NodeMCU/Wemos kartlarında bölücüyle 3,3V); sensör çıkışı bunu aşmamalı.');
            if (cbParts.some(p => p.type === 'lm35') && B.v < 4) warn.push('LM35 en iyi 4V ve üstünde çalışır; 3,3V\'ta düşük sıcaklıklar hatalı okunabilir (TMP36 / DS18B20 daha uygun).');
            if (B.generic) warn.push('Genel kart: pin doğrulaması yapılmaz; pin adlarını kartının belgesinden kontrol et.');
            if (!cbParts.length) err.push('En az bir parça ekle');
            return { err, warn: Array.from(new Set(warn)), libs: Array.from(libs) };
        }
        function cbSlug(t) {
            const m = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
            const x = String(t).toLowerCase().replace(/[çğıöşüâîû]/g, c => m[c]).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
            if (!x) return '';
            return /^[a-z]/.test(x) ? x.slice(0, 20) : ('s_' + x).slice(0, 20);
        }
        function cbBuild() {
            const board = cbBoard(), B = cbB(), esp = B.fam === 'esp32', ble = !!B.ble && cbLink() === 'ble';
            const bits = B.generic ? (+(document.getElementById('cbBits') || {}).value || 10) : B.bits, vv = B.generic ? (+(document.getElementById('cbVolt') || {}).value || 5) : B.v;
            const maxAdc = Math.pow(2, bits) - 1, vref = vv.toFixed(1);
            const keyUse = {}, idUse = {}, uniqKey = k => { keyUse[k] = (keyUse[k] || 0) + 1; return keyUse[k] > 1 ? k + keyUse[k] : k; };
            const uniqId = b => { idUse[b] = (idUse[b] || 0) + 1; return idUse[b] > 1 ? b + idUse[b] : b; };
            const inc = [], libs = [], defs = [], setup = [], loop = [], cmds = [], wire = [], outs = [], outNames = [], kayar = [], pwms = [];
            const cnt = { S: 0, T: 0, C: 0, P: 0 };
            const addInc = h => { if (!inc.includes(h)) inc.push(h); };
            const pad = (arr, n) => arr.map(x => ' '.repeat(n) + x);
            cbParts.forEach(p => {
                const d = CB_PARTS[p.type], pin = d.i2c ? [] : p.pins.map(x => cbPinInfo(board, x).tok), nm = (p.name || '').trim();
                const base = cbSlug(nm), up = uniqId((base || p.type).toUpperCase());
                if (d.lib && !libs.includes(d.lib)) libs.push(d.lib);
                const label = nm || d.n, pinTxt = d.i2c ? (B.i2c.length ? 'SDA = ' + B.i2c[0] + ', SCL = ' + B.i2c[1] : 'kartının SDA ve SCL pinleri') : pin.join(' ve ');
                const K = def => uniqKey(base ? (def === d.key ? base : base + '_' + def) : def);
                if (d.k === 'out') {
                    let o = nm || d.n; if (outNames.includes(o)) o += ' ' + (outNames.filter(x => x === o || x.startsWith(o + ' ')).length + 1);
                    outNames.push(o); outs.push({ pin: pin[0], low: !!d.low }); wire.push([o + ' (R' + outs.length + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'analog') { const k = K(d.key); defs.push('const int PIN_' + up + ' = ' + pin[0] + ';'); loop.push('deger("' + k + '", map(analogRead(PIN_' + up + '), 0, ' + maxAdc + ', 0, 100), 0);   // 0-100 arası'); wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return; }
                if (d.k === 'lm35') { const k = K(d.key); defs.push('const int PIN_' + up + ' = ' + pin[0] + ';'); loop.push('deger("' + k + '", analogRead(PIN_' + up + ') * (' + vref + ' / ' + maxAdc + '.0) * 100.0, 1);   // LM35: 10 mV = 1 °C'); wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return; }
                if (d.k === 'din') {
                    const k = K(d.key); defs.push('const int PIN_' + up + ' = ' + pin[0] + ';'); setup.push('pinMode(PIN_' + up + ', ' + (d.pull ? 'INPUT_PULLUP' : 'INPUT') + ');');
                    loop.push('deger("' + k + '", digitalRead(PIN_' + up + ') == ' + (d.act === 'low' ? 'LOW' : 'HIGH') + ' ? 1 : 0, 0);'); wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'sonar') {
                    const k = K(d.key); defs.push('const int PIN_' + up + '_TRIG = ' + pin[0] + ';', 'const int PIN_' + up + '_ECHO = ' + pin[1] + ';');
                    setup.push('pinMode(PIN_' + up + '_TRIG, OUTPUT);', 'pinMode(PIN_' + up + '_ECHO, INPUT);');
                    loop.push('{', '  digitalWrite(PIN_' + up + '_TRIG, LOW); delayMicroseconds(2);', '  digitalWrite(PIN_' + up + '_TRIG, HIGH); delayMicroseconds(10);', '  digitalWrite(PIN_' + up + '_TRIG, LOW);',
                        '  long sure = pulseIn(PIN_' + up + '_ECHO, HIGH, 30000);', '  deger("' + k + '", sure * 0.0343 / 2, 1);   // santimetre', '}');
                    wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'joy') {
                    const kx = K('joy_x'), ky = K('joy_y'), ks = K('joy_buton');
                    defs.push('const int PIN_' + up + '_X = ' + pin[0] + ';', 'const int PIN_' + up + '_Y = ' + pin[1] + ';', 'const int PIN_' + up + '_SW = ' + pin[2] + ';');
                    setup.push('pinMode(PIN_' + up + '_SW, INPUT_PULLUP);');
                    loop.push('deger("' + kx + '", map(analogRead(PIN_' + up + '_X), 0, ' + maxAdc + ', 0, 100), 0);', 'deger("' + ky + '", map(analogRead(PIN_' + up + '_Y), 0, ' + maxAdc + ', 0, 100), 0);', 'deger("' + ks + '", digitalRead(PIN_' + up + '_SW) == LOW ? 1 : 0, 0);');
                    wire.push([label + ' (' + kx + ', ' + ky + ', ' + ks + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'dht') {
                    const kt = K('sicaklik'), kn = K('nem'); addInc('#include <DHT.h>');
                    defs.push('const int PIN_' + up + ' = ' + pin[0] + ';', 'DHT dht_' + up + '(PIN_' + up + ', ' + d.type + ');'); setup.push('dht_' + up + '.begin();');
                    loop.push('{', '  float t = dht_' + up + '.readTemperature();', '  float h = dht_' + up + '.readHumidity();', '  if (!isnan(t)) deger("' + kt + '", t, 1);', '  if (!isnan(h)) deger("' + kn + '", h, 0);', '}');
                    wire.push([label + ' (' + kt + ', ' + kn + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'ds') {
                    const k = K('sicaklik'); addInc('#include <OneWire.h>'); addInc('#include <DallasTemperature.h>');
                    defs.push('const int PIN_' + up + ' = ' + pin[0] + ';', 'OneWire ow_' + up + '(PIN_' + up + ');', 'DallasTemperature ds_' + up + '(&ow_' + up + ');'); setup.push('ds_' + up + '.begin();');
                    loop.push('{', '  ds_' + up + '.requestTemperatures();', '  float t = ds_' + up + '.getTempCByIndex(0);', '  if (t > -100) deger("' + k + '", t, 1);', '}');
                    wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'bmp') {
                    const kb = K('basinc'), kt = K('sicaklik_bmp'); addInc('#include <Wire.h>'); addInc('#include <Adafruit_BMP280.h>');
                    defs.push('Adafruit_BMP280 bmp_' + up + ';', 'bool bmpTamam_' + up + ' = false;'); setup.push('Wire.begin();', 'bmpTamam_' + up + ' = bmp_' + up + '.begin(0x76);');
                    loop.push('if (bmpTamam_' + up + ') {', '  deger("' + kb + '", bmp_' + up + '.readPressure() / 100.0, 1);   // hPa', '  deger("' + kt + '", bmp_' + up + '.readTemperature(), 1);', '}');
                    wire.push([label + ' (' + kb + ', ' + kt + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'mpu') {
                    const kx = K('ax'), ky = K('ay'), kz = K('az'); addInc('#include <Wire.h>');
                    setup.push('Wire.begin();', 'Wire.beginTransmission(0x68); Wire.write(0x6B); Wire.write(0); Wire.endTransmission(true);   // MPU6050\'yi uyandır');
                    loop.push('{', '  Wire.beginTransmission(0x68); Wire.write(0x3B); Wire.endTransmission(false);', '  Wire.requestFrom(0x68, 6, true);', '  int16_t ax = Wire.read() << 8 | Wire.read();', '  int16_t ay = Wire.read() << 8 | Wire.read();', '  int16_t az = Wire.read() << 8 | Wire.read();',
                        '  deger("' + kx + '", ax / 16384.0, 2);   // g cinsinden ivme', '  deger("' + ky + '", ay / 16384.0, 2);', '  deger("' + kz + '", az / 16384.0, 2);', '}');
                    wire.push([label + ' (' + kx + ', ' + ky + ', ' + kz + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'bh') {
                    const k = K('lux'); addInc('#include <Wire.h>');
                    setup.push('Wire.begin();', 'Wire.beginTransmission(0x23); Wire.write(0x10); Wire.endTransmission();   // BH1750 sürekli ölçüm');
                    loop.push('{', '  Wire.requestFrom(0x23, 2);', '  if (Wire.available() >= 2) {', '    unsigned int ham = Wire.read() << 8 | Wire.read();', '    deger("' + k + '", ham / 1.2, 0);   // lux', '  }', '}');
                    wire.push([label + ' (' + k + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'pwm') {
                    cnt.P++; const n = cnt.P; pwms.push({ pin: pin[0] });
                    kayar.push({ kod: 'P' + n, ad: nm || d.ad, tur: 'kaydirici', min: 0, max: 255, bas: 0 });
                    wire.push([(nm || d.n) + ' (P' + n + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'servo') {
                    cnt.S++; const n = cnt.S; addInc(esp ? '#include <ESP32Servo.h>' : '#include <Servo.h>');
                    defs.push('const int PIN_' + up + ' = ' + pin[0] + ';', 'Servo servo_' + up + ';'); setup.push('servo_' + up + '.attach(PIN_' + up + ');', 'servo_' + up + '.write(90);');
                    cmds.push('if (tur == \'S\' && n == ' + n + ') servo_' + up + '.write(constrain(deg.toInt(), 0, 180));');
                    kayar.push({ kod: 'S' + n, ad: nm || d.ad, tur: 'servo', min: 0, max: 180, bas: 90 }); wire.push([(nm || d.n) + ' (S' + n + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'neo') {
                    cnt.C++; const n = cnt.C; addInc('#include <Adafruit_NeoPixel.h>');
                    defs.push('const int PIN_' + up + ' = ' + pin[0] + ';', 'const int NEO_SAYISI_' + up + ' = 8;   // Şeritteki LED sayısı', 'Adafruit_NeoPixel serit_' + up + '(NEO_SAYISI_' + up + ', PIN_' + up + ', NEO_GRB + NEO_KHZ800);');
                    setup.push('serit_' + up + '.begin();', 'serit_' + up + '.show();');
                    cmds.push('if (tur == \'C\' && n == ' + n + ') {', '  long rgb = strtol(deg.c_str(), NULL, 16);', '  serit_' + up + '.fill(serit_' + up + '.Color((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255));', '  serit_' + up + '.show();', '}');
                    kayar.push({ kod: 'C' + n, ad: nm || d.ad, tur: 'renk', bas: 'ff0000' }); wire.push([(nm || d.n) + ' (C' + n + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'lcd') {
                    cnt.T++; const n = cnt.T; addInc('#include <Wire.h>'); addInc('#include <LiquidCrystal_I2C.h>');
                    defs.push('LiquidCrystal_I2C lcd_' + up + '(0x27, 16, 2);   // Çalışmazsa 0x3F dene'); setup.push('lcd_' + up + '.init();', 'lcd_' + up + '.backlight();', 'lcd_' + up + '.print("Hazir");');
                    cmds.push('if (tur == \'T\' && n == ' + n + ') {', '  lcd_' + up + '.clear();', '  lcd_' + up + '.setCursor(0, 0);', '  lcd_' + up + '.print(deg.substring(0, 16));', '}');
                    kayar.push({ kod: 'T' + n, ad: nm || d.ad, tur: 'yazi', bas: '' }); wire.push([(nm || d.n) + ' (T' + n + ')', pinTxt, d.hint]); return;
                }
                if (d.k === 'oled') {
                    cnt.T++; const n = cnt.T; addInc('#include <Wire.h>'); addInc('#include <Adafruit_GFX.h>'); addInc('#include <Adafruit_SSD1306.h>');
                    defs.push('Adafruit_SSD1306 oled_' + up + '(128, 64, &Wire, -1);'); setup.push('oled_' + up + '.begin(SSD1306_SWITCHCAPVCC, 0x3C);', 'oled_' + up + '.clearDisplay();', 'oled_' + up + '.setTextSize(2);', 'oled_' + up + '.setTextColor(SSD1306_WHITE);', 'oled_' + up + '.display();');
                    cmds.push('if (tur == \'T\' && n == ' + n + ') {', '  oled_' + up + '.clearDisplay();', '  oled_' + up + '.setCursor(0, 0);', '  oled_' + up + '.println(deg);', '  oled_' + up + '.display();', '}');
                    kayar.push({ kod: 'T' + n, ad: nm || d.ad, tur: 'yazi', bas: '' }); wire.push([(nm || d.n) + ' (T' + n + ')', pinTxt, d.hint]); return;
                }
            });
            const L = [];
            L.push('// ============================================================', '//  DEVRE SİHİRBAZI  -  ' + B.n + (ble ? '  (Bluetooth BLE)' : '  (USB kablo)'), '// ============================================================',
                '// Kullanım: Arduino IDE\'de yeni taslak aç, bu kodu yapıştır, kartı seç, "Yükle"ye bas.', ble ? '// Sonra uygulamada "Bluetooth ile bağlan" de ve "CodeStudio-ESP32" cihazını seç.' : '// Sonra uygulamadaki "USB ile bağlan" düğmesine bas.');
            L.push('//', '// KART AYARI (Arduino IDE): ' + B.ide);
            if (B.core) L.push('//   Kart paketi adresi (Ayarlar -> Ek Kart Yöneticisi URL\'leri): ' + B.core);
            if (B.note) L.push('//   NOT: ' + B.note);
            if (libs.length) L.push('//', '// GEREKEN KÜTÜPHANELER (Arduino IDE -> Araçlar -> Kütüphaneleri Yönet\'te aratıp yükle):', ...libs.map(x => '//   - ' + x));
            L.push('//', '// BAĞLANTILAR:', ...wire.map(w => '//   ' + w[0] + ' -> ' + w[1]));
            if (ble) L.push('', '#include <BLEDevice.h>', '#include <BLEServer.h>', '#include <BLEUtils.h>', '#include <BLE2902.h>');
            inc.forEach(h => L.push(h));
            if (ble) L.push('', '#define SERVICE_UUID "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"', '#define RX_UUID      "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"   // telefon -> kart (komut)', '#define TX_UUID      "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"   // kart -> telefon (veri)');
            else L.push('', 'const long BAUD_HIZI = 9600;   // Uygulamadaki BAUD ile aynı olmalı');
            defs.forEach(x => L.push(x));
            if (outs.length) L.push('const int CIKIS_SAYISI = ' + outs.length + ';', 'const int CIKIS_PIN[] = {' + outs.map(o => o.pin).join(', ') + '};', 'const bool CIKIS_AKTIF_LOW[] = {' + outs.map(o => o.low ? 'true' : 'false').join(', ') + '};   // Röle modülü LOW ile çekiyorsa true');
            if (pwms.length) L.push('const int PWM_SAYISI = ' + pwms.length + ';', 'const int PWM_PIN[] = {' + pwms.map(o => o.pin).join(', ') + '};');
            L.push('String satir = "";', 'String tampon = "";');
            if (ble) L.push('BLECharacteristic *txKarakter;', '', 'void gonder(String metin) {       // BLE paketleri 20 bayt: parçalayarak yolla', '  metin += "\\n";', '  for (unsigned int i = 0; i < metin.length(); i += 20) {', '    String parca = metin.substring(i, i + 20);',
                '    txKarakter->setValue((uint8_t *)parca.c_str(), parca.length());', '    txKarakter->notify();', '    delay(10);', '  }', '}');
            else L.push('', 'void gonder(String metin) {', '  Serial.println(metin);', '}');
            L.push('', 'void deger(const char* ad, float v, int ondalik) {   // "ad:deger" biçiminde, virgülle ayrılmış toplar', '  if (tampon.length()) tampon += ",";', '  tampon += String(ad) + ":" + String(v, ondalik);', '}');
            if (outs.length) L.push('', 'void cikisYaz(int n, bool acik) {', '  bool seviye = CIKIS_AKTIF_LOW[n - 1] ? !acik : acik;', '  digitalWrite(CIKIS_PIN[n - 1], seviye ? HIGH : LOW);', '}');
            const hasCmd = outs.length || pwms.length || cmds.length;
            if (hasCmd) {
                L.push('', 'void komutIsle(String k) {      // "R1:1" aç, "R1:0" kapat, "P1:128" kaydırıcı, "S1:90" servo, "T1:yazı", "C1:ff0000" renk', '  k.trim();', '  if (k.length() < 4 || k[2] != \':\') return;', '  char tur = k[0];', '  int n = k[1] - \'0\';', '  String deg = k.substring(3);');
                if (outs.length) L.push('  if (tur == \'R\' && n >= 1 && n <= CIKIS_SAYISI) {', '    bool acik = (deg.toInt() == 1);', '    cikisYaz(n, acik);', '    gonder("R" + String(n) + ":" + String(acik ? 1 : 0));', '  }');
                if (pwms.length) L.push('  if (tur == \'P\' && n >= 1 && n <= PWM_SAYISI) analogWrite(PWM_PIN[n - 1], constrain(deg.toInt(), 0, 255));');
                cmds.forEach(c => L.push('  ' + c));
                L.push('}');
            }
            if (ble) L.push('', 'class SunucuOlaylari : public BLEServerCallbacks {', '  void onConnect(BLEServer *s) {}', '  void onDisconnect(BLEServer *s) { BLEDevice::startAdvertising(); }   // kopunca tekrar görünür ol', '};', '',
                'class KomutOlaylari : public BLECharacteristicCallbacks {', '  void onWrite(BLECharacteristic *k) {', '    String v = k->getValue().c_str();', '    for (unsigned int i = 0; i < v.length(); i++) {', '      char c = v[i];',
                hasCmd ? '      if (c == \'\\n\') { komutIsle(satir); satir = ""; }' : '      if (c == \'\\n\') { satir = ""; }', '      else if (c != \'\\r\') satir += c;', '    }', '  }', '};');
            L.push('', 'void setup() {');
            if (!ble) L.push('  Serial.begin(BAUD_HIZI);');
            if (B.setRes || (B.generic && bits === 12)) L.push('  analogReadResolution(' + bits + ');   // ADC ' + bits + ' bit okusun');
            pad(setup, 2).forEach(x => L.push(x));
            if (outs.length) L.push('  for (int i = 1; i <= CIKIS_SAYISI; i++) {', '    pinMode(CIKIS_PIN[i - 1], OUTPUT);', '    cikisYaz(i, false);', '  }');
            if (pwms.length && B.fam === 'esp8266') L.push('  analogWriteRange(255);   // ESP8266: PWM 0-255 olsun');
            if (pwms.length) L.push('  for (int i = 0; i < PWM_SAYISI; i++) {', '    pinMode(PWM_PIN[i], OUTPUT);', '    analogWrite(PWM_PIN[i], 0);', '  }');
            if (ble) L.push('  BLEDevice::init("CodeStudio-ESP32");', '  BLEServer *sunucu = BLEDevice::createServer();', '  sunucu->setCallbacks(new SunucuOlaylari());', '  BLEService *servis = sunucu->createService(SERVICE_UUID);',
                '  txKarakter = servis->createCharacteristic(TX_UUID, BLECharacteristic::PROPERTY_NOTIFY);', '  txKarakter->addDescriptor(new BLE2902());', '  BLECharacteristic *rx = servis->createCharacteristic(RX_UUID, BLECharacteristic::PROPERTY_WRITE);',
                '  rx->setCallbacks(new KomutOlaylari());', '  servis->start();', '  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);', '  BLEDevice::startAdvertising();');
            L.push('}', '', 'void loop() {');
            if (!ble && hasCmd) L.push('  // Uygulamadan gelen komutları oku', '  while (Serial.available()) {', '    char c = Serial.read();', '    if (c == \'\\n\') { komutIsle(satir); satir = ""; }', '    else if (c != \'\\r\') satir += c;', '  }');
            L.push('  // Saniyede bir ölçüm gönder', '  static unsigned long son = 0;', '  if (millis() - son >= 1000) {', '    son = millis();', '    tampon = "";');
            pad(loop, 4).forEach(x => L.push(x));
            if (!loop.length) L.push('    deger("canli", 1, 0);');
            L.push('    if (tampon.length()) gonder(tampon);', '  }', '}', '');
            return { code: L.join('\n'), wire, outs: outs.length, outNames, kayar, libs, ble };
        }
        function openCircuit() {
            const sb = document.getElementById('sidebar'); if (sb) sb.classList.remove('sidebar-open');
            const p = document.getElementById('circPanel'); p.classList.remove('hidden'); p.classList.add('flex');
            cbFillBoards(); cbFillTypes(); cbBoardChanged();
        }
        function closeCircuit() { const p = document.getElementById('circPanel'); p.classList.add('hidden'); p.classList.remove('flex'); }
        function cbFillBoards() {
            const sel = document.getElementById('cbBoard'); if (sel.options.length) return;
            const groups = {};
            Object.keys(CB_BOARDS).forEach(k => {
                const B = CB_BOARDS[k]; let og = groups[B.g];
                if (!og) { og = groups[B.g] = document.createElement('optgroup'); og.label = B.g; sel.appendChild(og); }
                const o = document.createElement('option'); o.value = k; o.textContent = B.n; og.appendChild(o);
            });
            sel.value = 'uno';
        }
        function cbFillTypes() {
            const sel = document.getElementById('cbType'); if (sel.options.length) return;
            CB_GROUPS.forEach(g => {
                const og = document.createElement('optgroup'); og.label = g[0];
                g[1].forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = CB_PARTS[k].n; og.appendChild(o); });
                sel.appendChild(og);
            });
        }
        function cbBoardChanged() {
            const B = cbB(), lw = document.getElementById('cbLinkWrap'), gw = document.getElementById('cbGenWrap'), nt = document.getElementById('cbBoardNote');
            if (lw) lw.classList.toggle('hidden', !B.ble);
            if (gw) gw.classList.toggle('hidden', !B.generic);
            if (nt) nt.textContent = '🔧 Arduino IDE: ' + B.ide + (B.core ? '\nKart paketi adresi: ' + B.core : '') + (B.note ? '\n⚠ ' + B.note : '') + '\nPin tablolarını kartının belgesiyle bir kez karşılaştır.';
            cbSuggestPin(); cbRender();
        }
        function cbSuggestPin() {
            const t = document.getElementById('cbType').value, d = CB_PARTS[t], board = cbBoard(), pin = document.getElementById('cbPin');
            document.getElementById('cbHint').textContent = d.hint + (d.lib ? '  📚 Kütüphane: ' + d.lib : '');
            if (!d.p.length) { pin.value = ''; pin.disabled = true; pin.placeholder = 'gerekmez'; return; }
            pin.disabled = false; pin.placeholder = d.p.length > 1 ? 'x,y' : 'A0';
            const usedTok = new Set(); cbParts.forEach(p => p.pins.forEach(x => { const i = cbPinInfo(board, x); if (i) usedTok.add(i.tok); }));
            const B = cbB(), hasI2c = cbParts.some(p => CB_PARTS[p.type].i2c);
            const ok = (x, out) => { const i = cbPinInfo(board, x); return i && !usedTok.has(i.tok) && !i.reserved && !i.strap && !(B.i2c || []).includes(i.tok) && !(out && (i.inOnly || i.anOnly)); };
            const pool = role => {
                if (B.generic) return role === 'analog' ? ['A0', 'A1', 'A2', 'A3'] : B.sugD;
                if (role === 'analog') return [...B.an].sort((x, y) => (B.inOnly || []).includes(y) - (B.inOnly || []).includes(x)).filter(x => ok(x, false));
                const dig = (B.all || []).filter(x => !B.an.includes(x) || B.fam === 'avr' || B.fam === 'ra' || B.fam === 'sam');
                if (role === 'pwm') return [...B.sugD.filter(x => B.pwm.includes(x)), ...B.pwm].filter(x => ok(x, true));
                return [...B.sugD, ...B.pwm, ...dig].filter(x => ok(x, true));
            };
            const pick = [];
            d.p.forEach(role => { const f = pool(role).find(x => !usedTok.has(x) && !pick.includes(x)); pick.push(f || ''); });
            pin.value = pick.join(',');
        }
        function cbAddPart() {
            const type = document.getElementById('cbType').value, d = CB_PARTS[type], raw = document.getElementById('cbPin').value.trim();
            const pins = d.p.length ? raw.split(/[\s,;]+/).filter(Boolean) : [];
            if (d.p.length && !pins.length) return toast('Pin yaz (örn. ' + (cbB().generic ? 'A0 ya da 5' : (cbB().an[0] + ' ya da ' + cbB().sugD[0])) + ')');
            if (d.i2c && cbParts.some(p => p.type === type)) return toast('Bu I2C parçası zaten ekli');
            cbParts.push({ type, pins, name: document.getElementById('cbName').value.trim().slice(0, 24) });
            document.getElementById('cbName').value = '';
            cbSuggestPin(); cbRender();
        }
        function cbRemove(i) { cbParts.splice(i, 1); cbSuggestPin(); cbRender(); }
        function cbRender() {
            const box = document.getElementById('cbParts'); box.textContent = '';
            cbParts.forEach((p, i) => {
                const row = document.createElement('div'); row.className = 'flex items-center gap-2 bg-vscode-bg border border-vscode-border rounded px-2 py-1.5';
                const t = document.createElement('span'); t.className = 'flex-1 min-w-0 truncate text-gray-200'; t.textContent = CB_PARTS[p.type].n + (p.name ? ' · ' + p.name : '');
                const pn = document.createElement('span'); pn.className = 'font-mono text-sky-300'; pn.textContent = p.pins.length ? 'pin ' + p.pins.join(', ') : 'I2C';
                const x = document.createElement('button'); x.className = 'text-gray-400 hover:text-red-400 px-1'; x.textContent = '✕'; x.setAttribute('aria-label', 'Parçayı çıkar'); x.onclick = () => cbRemove(i);
                row.appendChild(t); row.appendChild(pn);
                if (p.pins.length) { const ed = document.createElement('button'); ed.className = 'text-gray-400 hover:text-sky-300 px-1'; ed.textContent = '✎'; ed.setAttribute('aria-label', 'Pini değiştir'); ed.onclick = async () => { const v = await askText('Pini değiştir', p.pins.join(','), 'Yeni pin yaz' + (p.pins.length > 1 ? ' (virgülle ayır)' : '') + '. Koddaki pin satırı da otomatik güncellenir.'); if (v !== null) CSA.circuit.pinChanged(i, v); }; row.appendChild(ed); }
                row.appendChild(x); box.appendChild(row);
            });
            const r = cbCheck(), w = document.getElementById('cbWarn'); w.textContent = '';
            r.err.forEach(e => { if (!cbParts.length) return; const d = document.createElement('div'); d.className = 'text-red-300'; d.textContent = '✗ ' + e; w.appendChild(d); });
            r.warn.forEach(e => { const d = document.createElement('div'); d.className = 'text-amber-300'; d.textContent = '⚠ ' + e; w.appendChild(d); });
            if (r.libs.length) { const d = document.createElement('div'); d.className = 'text-sky-300'; d.id = 'cbLibs'; d.textContent = '📚 Arduino IDE\'de kurulacak kütüphaneler: ' + r.libs.join(' · '); w.appendChild(d); }
            const wire = document.getElementById('cbWire'), code = document.getElementById('cbCode'); wire.textContent = ''; code.textContent = '';
            if (!r.err.length) {
                const b = cbBuild(); code.textContent = b.code;
                b.wire.forEach(x => { const d = document.createElement('div'); d.textContent = '• ' + x[0] + ' → ' + (/^(A?\d|GPIO|A4)/.test(x[1]) && !/^pin/.test(x[1]) ? 'pin ' : '') + x[1] + ' — ' + x[2]; wire.appendChild(d); });
            }
            document.getElementById('cbGen').disabled = r.err.length > 0;
            document.getElementById('cbGen').style.opacity = r.err.length ? '0.5' : '1';
        }
        const CB_KAYAR_JSX = [
            '      {KAYAR.length > 0 && (',
            '        <div className="bg-slate-900 rounded-xl p-3 space-y-3">',
            '          <div className="text-xs text-slate-400">Ayarlar (kaydırıcı · renk · yazı)</div>',
            '          {KAYAR.map(function (a) {',
            '            const v = kay[a.kod] !== undefined ? kay[a.kod] : a.bas;',
            '            function sakla(x) { setKay(function (e) { const y = Object.assign({}, e); y[a.kod] = x; return y; }); }',
            '            function yolla(x) { sakla(x); gonder(a.kod + ":" + x); }',
            '            return (',
            '              <div key={a.kod} className="space-y-1">',
            '                <div className="flex justify-between text-sm"><span>{a.ad}</span><span className="text-slate-400">{a.tur === "kaydirici" || a.tur === "servo" ? v : ""}</span></div>',
            '                {(a.tur === "kaydirici" || a.tur === "servo") && <input type="range" min={a.min} max={a.max} value={v} onChange={function (e) { sakla(Number(e.target.value)); }} onPointerUp={function () { gonder(a.kod + ":" + v); }} onKeyUp={function () { gonder(a.kod + ":" + v); }} className="w-full" />}',
            '                {a.tur === "renk" && <input type="color" value={"#" + v} onChange={function (e) { yolla(e.target.value.slice(1)); }} className="w-full h-10 bg-transparent" />}',
            '                {a.tur === "yazi" && <div className="flex gap-2"><input value={v} onChange={function (e) { sakla(e.target.value); }} placeholder="Ekrana yazılacak" className="flex-1 bg-slate-800 rounded px-2 py-1.5" /><button onClick={function () { gonder(a.kod + ":" + v); }} className="px-3 py-1.5 rounded bg-sky-600">Yaz</button></div>}',
            '              </div>',
            '            );',
            '          })}',
            '        </div>',
            '      )}',
            ''].join('\n');
        async function cbCreate() {
            const r = cbCheck();
            if (r.err.length) return toast(r.err[0]);
            if (Object.keys(project.files).length > 1) {
                if (!(await askConfirm('Devre projesi oluştur', 'Mevcut proje (' + Object.keys(project.files).length + ' dosya) silinip yerine devre paneli konacak. Önceki hâli 📜 Sürümler\'de saklanır.', 'Oluştur'))) return;
            }
            const b = cbBuild();
            snapshotVersion('Devre sihirbazından önce');
            const p = templateProject('serial');
            p.name = 'devre-paneli';
            Object.keys(p.files).forEach(n => { if (/\.ino$/.test(n)) delete p.files[n]; });
            p.files['arduino/devre.ino'] = b.code;
            const consts = 'const ROLE_SAYISI = ' + b.outs + ';\nconst ROLE_ADLARI = ' + JSON.stringify(b.outNames) + ';   // Düğme adları\nconst KAYAR = ' + JSON.stringify(b.kayar) + ';   // Kaydırıcı / renk / yazı kontrolleri';
            let app = p.files['App.jsx'];
            app = app.replace(/const ROLE_SAYISI = \d+;/, () => consts)
                .replace('"Röle " + n + (acik', () => '(ROLE_ADLARI[n - 1] || "Röle " + n) + (acik')
                .replace('const bag = React.useRef(null);', () => 'const bag = React.useRef(null);\n  const [kay, setKay] = React.useState({});')
                .replace('      <details className="bg-slate-900 rounded-xl p-3 text-xs">', () => CB_KAYAR_JSX + '      <details className="bg-slate-900 rounded-xl p-3 text-xs">')
                .replace(/const BAGLANTI = "\w+";/, () => 'const BAGLANTI = "' + (b.ble ? 'ble' : 'usb') + '";')
                .replace(/USB SENSÖR PANELİ  \(Arduino ile kablolu\)/, () => 'DEVRE PANELİ  (' + (cbBoard() === 'uno' ? 'Arduino' : cbB().short) + (b.ble ? ' ile Bluetooth' : ' ile kablolu') + ')');
            p.files['App.jsx'] = app;
            p.active = 'App.jsx';
            setProject(p);
            cbLastBuilt = true;
            closeCircuit(); switchTab('preview');
            toast('Hazır: arduino/devre.ino kodunu Arduino IDE ile karta yükle, sonra panelde "' + (b.ble ? 'Bluetooth' : 'USB') + ' ile bağlan"');
        }
        let cbLastBuilt = false;
        function cbAsk(kind) {
            if (!aiHasKeyNow()) return toast('AI için önce ücretsiz anahtarı bağla (AI Asistan paneli)');
            const board = cbB().n;
            let prompt;
            if (kind === 'review') {
                if (!has(project.files, 'arduino/devre.ino')) return toast('Önce "Kodu ve paneli oluştur"a bas');
                prompt = 'Devre sihirbazıyla oluşturulan arduino/devre.ino kodunu ve bağlantıları kontrol et (kart: ' + board + '). Yanlış ya da riskli bir bağlantı (gerilim, direnç, pin seçimi, kütüphane) var mı? Kodlama bilmeyen birine bağlantıyı adım adım, basit Türkçeyle anlat. Kod değiştirme, sadece anlat.';
            } else {
                const t = document.getElementById('cbFree').value.trim();
                if (!t) return toast('Parçalarını yaz');
                prompt = 'Kart: ' + board + '. Elimdeki parçalar ve pinler: ' + t + '\nBu parçalar için arduino/devre.ino dosyasını TAM içerikle yaz (```cpp file:arduino/devre.ino). Seri protokol: her saniye "anahtar:değer,anahtar2:değer" satırı gönder (Serial.begin(9600)); karttan gelen "R1:1" / "R1:0" komutlarıyla çıkışları aç/kapat. Mevcut panel (App.jsx) bu biçimi okur; kablo bağlantısını ve kurulacak kütüphaneleri de kısaca anlat.';
            }
            closeCircuit(); openAiDock(); aiSend(prompt);
        }

        /* ---------------- FOTOĞRAFTAN DEVRE (görsel okuyan AI -> Devre Sihirbazı) ---------------- */
        let cbPhoto = null, cbPhotoData = null;
        function cbPhotoClear() { cbPhotoData = null; const r = document.getElementById('cbPhotoRes'); if (r) r.textContent = ''; const s = document.getElementById('cbPhotoSt'); if (s) s.textContent = ''; }
        function cbPhotoPick(ev) {
            const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
            if (!f) return;
            if (!/^image\//.test(f.type)) return toast('Bir fotoğraf seç (jpg / png)');
            const url = URL.createObjectURL(f), im = new Image();
            im.onload = () => {
                const M = 1280, k = Math.min(1, M / Math.max(im.width, im.height)), c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                const d = c.toDataURL('image/jpeg', 0.82);
                cbPhoto = { mime: 'image/jpeg', b64: d.split(',')[1] };
                const pv = document.getElementById('cbPhotoPrev'); pv.src = d; pv.classList.remove('hidden');
                document.getElementById('cbPhotoBtn').disabled = false; cbPhotoClear();
            };
            im.onerror = () => { URL.revokeObjectURL(url); toast('Fotoğraf açılamadı'); };
            im.src = url;
        }
        function cbPhotoPrompt() {
            const boards = Object.keys(CB_BOARDS).map(k => k + ' = ' + CB_BOARDS[k].n).join('; ');
            const parts = Object.keys(CB_PARTS).map(k => k + ' = ' + CB_PARTS[k].n).join('; ');
            const system = 'Sen bir elektronik devre tanıma uzmanısın. Fotoğraftaki geliştirme kartını ve ona bağlı parçaları belirlersin. YALNIZCA tek bir JSON nesnesi döndür, başka hiçbir şey yazma. Uydurma yapma: göremediğin ya da emin olmadığın şeyi "confidence":"dusuk" işaretle, pin bilmiyorsan "pins":[] bırak.';
            const text = 'Fotoğraftaki devreyi çöz.\nKART seçenekleri (anahtar = ad): ' + boards + '\nPARÇA seçenekleri (anahtar = ad): ' + parts +
                '\nKurallar:\n- "board" için yukarıdaki anahtarlardan birini yaz; hiçbiri uymuyorsa "" yaz.\n- Her parça için "type" yalnızca yukarıdaki PARÇA anahtarlarından biri olsun. Listede olmayan parçaları "listede_olmayan" dizisine kısa adıyla yaz.\n- "pins": parçanın bağlı olduğu kart pinleri, kart üzerinde yazdığı şekilde (A0, D5, 13, GPIO4 gibi), parçanın pin sırasıyla (örn. HC-SR04 için ["trig","echo"]). I2C parçalarında pins boş olsun.\n- "confidence": "yuksek" ya da "dusuk".\n- "note": varsa tek kısa cümle (örn. direnç eksik görünüyor).\n- "uyarilar": gördüğün olası bağlantı hataları (kısa cümleler).\nÇıktı biçimi: {"board":"uno","parts":[{"type":"ldr","pins":["A0"],"name":"","confidence":"yuksek","note":""}],"listede_olmayan":[],"uyarilar":[]}';
            return { system, text };
        }
        function cbPhotoParse(text) {
            let j = null; const m = String(text).match(/\{[\s\S]*\}/);
            if (m) { try { j = JSON.parse(m[0]); } catch (e) {} }
            if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('AI cevabı okunamadı. Daha yakın ve net bir fotoğrafla tekrar dene.');
            const res = { board: CB_BOARDS[String(j.board || '').trim()] ? String(j.board).trim() : '', parts: [], skipped: [], notes: [] };
            (Array.isArray(j.parts) ? j.parts : []).slice(0, 20).forEach(p => {
                const type = String(p && p.type || '').trim();
                if (!CB_PARTS[type]) { res.skipped.push(String(p && (p.type || p.name) || '?').slice(0, 40)); return; }
                const pins = Array.isArray(p.pins) ? p.pins.map(x => String(x).trim()).filter(Boolean) : (p.pin ? [String(p.pin).trim()] : []);
                res.parts.push({ type, pins, name: String(p.name || '').slice(0, 24), low: /d[uü][sş]|low/i.test(String(p.confidence || '')), note: String(p.note || '').slice(0, 120) });
            });
            (Array.isArray(j.listede_olmayan) ? j.listede_olmayan : []).slice(0, 10).forEach(x => res.skipped.push(String(x).slice(0, 40)));
            (Array.isArray(j.uyarilar) ? j.uyarilar : []).slice(0, 6).forEach(x => res.notes.push(String(x).slice(0, 160)));
            return res;
        }
        // Fotoğraftan gelen pinler seçilen kartta geçerli ve boş mu?
        function cbPhotoPinsOk(board, p, usedTok) {
            const d = CB_PARTS[p.type];
            if (!d.p.length) return { ok: true, pins: [] };
            if (p.pins.length !== d.p.length) return { ok: false };
            const toks = [];
            for (const x of p.pins) { const i = cbPinInfo(board, x); if (!i || i.reserved || usedTok.has(i.tok) || toks.includes(i.tok)) return { ok: false }; toks.push(i.tok); }
            return { ok: true, pins: p.pins.map(x => x.toUpperCase()) };
        }
        function cbPhotoShow(model) {
            const res = cbPhotoData, box = document.getElementById('cbPhotoRes'), st = document.getElementById('cbPhotoSt'); box.textContent = '';
            const board = res.board || cbBoard();
            st.textContent = res.parts.length ? '✓ ' + res.parts.length + ' parça tanındı (' + model + '). Kontrol et, yanlışları işaretten çıkar:' : 'Fotoğrafta listedeki parçalardan tanıyabildiğim olmadı. Daha yakın / aydınlık çekmeyi dene.';
            const add = (cls, t) => { const d = document.createElement('div'); d.className = cls; d.textContent = t; box.appendChild(d); return d; };
            if (res.board) {
                const l = document.createElement('label'); l.className = 'flex items-center gap-2 text-gray-200';
                const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'cbPhotoBoard'; c.checked = res.board !== cbBoard();
                l.appendChild(c); l.appendChild(document.createTextNode('Kart: ' + CB_BOARDS[res.board].n + (res.board === cbBoard() ? ' (zaten seçili)' : ' → kartı bu yap')));
                box.appendChild(l);
            } else if (res.parts.length) add('text-amber-300', 'Kartı tanıyamadım; seçili kart (' + CB_BOARDS[cbBoard()].n + ') kullanılacak.');
            const list = document.createElement('div'); list.id = 'cbPhotoList'; list.className = 'space-y-1'; box.appendChild(list);
            const used = new Set(); cbParts.forEach(p => p.pins.forEach(x => { const i = cbPinInfo(board, x); if (i) used.add(i.tok); }));
            res.parts.forEach((p, i) => {
                const d = CB_PARTS[p.type], chk = cbPhotoPinsOk(board, p, used);
                const l = document.createElement('label'); l.className = 'flex items-start gap-2 bg-vscode-bg border border-vscode-border rounded px-2 py-1.5';
                const c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; c.dataset.i = i; c.className = 'mt-0.5';
                const t = document.createElement('span'); t.className = 'flex-1 min-w-0 text-gray-200';
                t.textContent = d.n + (d.p.length ? ' · pin ' + (chk.ok ? chk.pins.join(',') : (p.pins.length ? p.pins.join(',') + ' geçersiz/dolu → otomatik seçilecek' : 'okunamadı → otomatik seçilecek')) : ' · I2C') + (p.low ? '  ⚠ emin değilim' : '') + (p.note ? '\n' + p.note : '');
                t.style.whiteSpace = 'pre-wrap';
                l.appendChild(c); l.appendChild(t); list.appendChild(l);
                if (chk.ok) chk.pins.forEach(x => { const q = cbPinInfo(board, x); if (q) used.add(q.tok); });
            });
            if (res.skipped.length) add('text-gray-400', 'Listede olmayan (elle eklenecek ya da "AI\'a kodu yazdır"): ' + res.skipped.join(', '));
            res.notes.forEach(n => add('text-amber-300', '⚠ ' + n));
            if (res.parts.length) { const b = document.createElement('button'); b.id = 'cbPhotoApply'; b.className = 'w-full py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold'; b.textContent = 'Seçilenleri devreye ekle'; b.onclick = cbPhotoApply; box.appendChild(b); }
        }
        async function cbPhotoRun() {
            if (!cbPhoto) return toast('Önce bir fotoğraf seç');
            if (!aiHasKeyNow()) return toast('AI için önce ücretsiz anahtarı bağla (AI Asistan paneli)');
            const btn = document.getElementById('cbPhotoBtn'), st = document.getElementById('cbPhotoSt'); btn.disabled = true; document.getElementById('cbPhotoRes').textContent = ''; st.textContent = '🔍 Fotoğraf inceleniyor…';
            try {
                const q = cbPhotoPrompt();
                const r = await aiComplete({ purpose: 'foto', system: q.system, turns: [{ role: 'user', text: q.text, img: cbPhoto }], temperature: 0.1, vision: true });
                cbPhotoData = cbPhotoParse(r.text); cbPhotoShow(r.model);
            } catch (e) { cbPhotoData = null; st.textContent = '✗ ' + ((e && e.message) || e); }
            finally { btn.disabled = false; }
        }
        function cbPhotoApply() {
            const res = cbPhotoData; if (!res) return;
            const bc = document.getElementById('cbPhotoBoard');
            if (res.board && bc && bc.checked) { document.getElementById('cbBoard').value = res.board; cbBoardChanged(); }
            const board = cbBoard(); let added = 0, auto = 0, skip = 0;
            const used = () => { const s = new Set(); cbParts.forEach(p => p.pins.forEach(x => { const i = cbPinInfo(board, x); if (i) s.add(i.tok); })); return s; };
            document.querySelectorAll('#cbPhotoList input[type=checkbox]').forEach(cb => {
                const p = res.parts[+cb.dataset.i]; if (!cb.checked || !p) return;
                const d = CB_PARTS[p.type];
                if (d.i2c && cbParts.some(x => x.type === p.type)) { skip++; return; }
                let pins = [];
                if (d.p.length) {
                    const chk = cbPhotoPinsOk(board, p, used());
                    if (chk.ok) pins = chk.pins;
                    else {
                        document.getElementById('cbType').value = p.type; cbSuggestPin();
                        pins = document.getElementById('cbPin').value.split(',').map(x => x.trim()).filter(Boolean);
                        if (pins.length !== d.p.length) { skip++; return; }
                        auto++;
                    }
                }
                cbParts.push({ type: p.type, pins, name: p.name }); added++;
            });
            cbSuggestPin(); cbRender();
            toast(added + ' parça eklendi' + (auto ? ' (' + auto + ' tanesinin pini otomatik seçildi)' : '') + (skip ? ', ' + skip + ' tanesi eklenemedi' : '') + '. Pinleri gerçek bağlantıyla karşılaştır.');
        }
