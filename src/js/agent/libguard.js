        class CSLibGuard {
            static RULES() {
                return [
                    { re: /\bDHT\s*\(|\bDHT\s+\w+\s*\(/, inc: '#include <DHT.h>', lib: 'DHT sensor library (Adafruit)' },
                    { re: /\bOneWire\s+\w+\s*\(/, inc: '#include <OneWire.h>', lib: 'OneWire' },
                    { re: /\bDallasTemperature\s+\w+\s*\(/, inc: '#include <DallasTemperature.h>', lib: 'DallasTemperature' },
                    { re: /\bAdafruit_BMP280\b/, inc: '#include <Adafruit_BMP280.h>', lib: 'Adafruit BMP280 Library' },
                    { re: /\bAdafruit_SSD1306\b/, inc: '#include <Adafruit_SSD1306.h>', lib: 'Adafruit SSD1306' },
                    { re: /\bAdafruit_SSD1306\b|\bAdafruit_GFX\b/, inc: '#include <Adafruit_GFX.h>', lib: 'Adafruit GFX Library' },
                    { re: /\bAdafruit_NeoPixel\b/, inc: '#include <Adafruit_NeoPixel.h>', lib: 'Adafruit NeoPixel' },
                    { re: /\bLiquidCrystal_I2C\b/, inc: '#include <LiquidCrystal_I2C.h>', lib: 'LiquidCrystal I2C' },
                    { re: /\bServo\s+\w+\s*[;,]/, inc: '#include <Servo.h>', lib: 'Servo (hazır)', esp32: '#include <ESP32Servo.h>', libEsp: 'ESP32Servo' },
                    { re: /\bWire\s*\.\s*\w+\s*\(|\bAdafruit_BMP280\b|\bLiquidCrystal_I2C\b|\bAdafruit_SSD1306\b/, inc: '#include <Wire.h>', lib: 'Wire (hazır)' },
                    { re: /\bSPI\s*\.\s*\w+\s*\(/, inc: '#include <SPI.h>', lib: 'SPI (hazır)' },
                    { re: /\bEEPROM\s*\.\s*\w+\s*\(/, inc: '#include <EEPROM.h>', lib: 'EEPROM (hazır)' },
                    { re: /\bIRrecv\b|\bIRsend\b/, inc: '#include <IRremote.h>', lib: 'IRremote' },
                    { re: /\bWiFi\s*\.\s*\w+\s*\(/, inc: '#include <WiFi.h>', lib: 'WiFi (ESP32 hazır)', esp8266: '#include <ESP8266WiFi.h>' },
                    { re: /\bPubSubClient\b/, inc: '#include <PubSubClient.h>', lib: 'PubSubClient' },
                    { re: /\bStaticJsonDocument\b|\bDynamicJsonDocument\b|\bJsonDocument\b/, inc: '#include <ArduinoJson.h>', lib: 'ArduinoJson' }
                ];
            }
            static fam() { try { const k = document.getElementById('cbBoard'); return k && CB_BOARDS[k.value] ? CB_BOARDS[k.value].fam : ''; } catch (e) { return ''; } }
            // Eksik #include satırlarını ekler. {code, added[], libs[]}
            static complete(code) {
                const body = arduinoStrip(code).s, have = new Set(); const fam = CSLibGuard.fam();
                code.split('\n').forEach(l => { const m = /^\s*#\s*include\s*[<"]([^>"]+)[>"]/.exec(l); if (m) have.add(m[1]); });
                const hasInc = h => have.has(h.replace(/#include\s*[<"]|[>"]/g, ''));
                const add = [], libs = [];
                CSLibGuard.RULES().forEach(r => {
                    if (!r.re.test(body)) return;
                    let inc = r.inc, lib = r.lib;
                    if (r.esp32 && fam === 'esp32') { inc = r.esp32; lib = r.libEsp; }
                    if (r.esp8266 && fam === 'esp8266') inc = r.esp8266;
                    if (hasInc(inc) || (inc === '#include <Servo.h>' && hasInc('#include <ESP32Servo.h>'))) return;
                    if (inc === '#include <WiFi.h>' && (hasInc('#include <ESP8266WiFi.h>') || hasInc('#include <WiFiNINA.h>'))) return;
                    if (!add.includes(inc)) { add.push(inc); libs.push(lib); }
                });
                if (!add.length) return { code, added: [], libs: [] };
                const lines = code.split('\n'); let at = 0, inBlock = false;
                for (; at < lines.length; at++) { const t = lines[at].trim(); if (inBlock) { if (t.includes('*/')) inBlock = false; continue; } if (t.startsWith('/*')) { if (!t.includes('*/')) inBlock = true; continue; } if (t === '' || t.startsWith('//')) continue; break; }
                const firstInc = lines.findIndex((l, i) => i >= at && /^\s*#\s*include/.test(l)); if (firstInc >= 0) at = firstInc;
                lines.splice(at, 0, ...add, ...(firstInc >= 0 ? [] : ['']));
                return { code: lines.join('\n'), added: add, libs };
            }
        }
