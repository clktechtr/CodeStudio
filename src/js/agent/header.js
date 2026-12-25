        /* ================= AJAN v3: Modüler ReAct + Çoklu Araç + Plan Takibi + Diff + Doğrulama + Öz-Onarım ================= */
        // Modüller (src/js/agent/ altında ayrı dosyalar; uygulamayla yalnız köprü fonksiyonlarıyla konuşur):
        //   diff.js       – CSDiff        (satır farkı özeti ve kısa unified diff)
        //   checkpoint.js – CSCheckpoint  (anlık yedek, diff özeti ve geri alma)
        //   parser.js     – CSParse       (güçlendirilmiş JSON/ReAct ayrıştırıcı, thinking temizleme, çoklu eylem)
        //   libguard.js   – CSLibGuard    (eksik #include tamamlama)
        //   planner.js    – CSPlanner     (yapılandırılmış plan üretimi ve adım takibi)
        //   verifier.js   – CSVerifier    (bağımsız doğrulama kapısı: önizleme, sözdizimi, Arduino, pin, testler)
        //   tools.js      – CSTools       (28 araç: batchRead, readOutline, findReferences, runChecks, showDiff, updatePlan dahil)
        //   workspace.js  – CSWorkspace   (canlı düşünce, plan ve metrik paneli)
        //   memory.js     – CSMemory      (ders defteri, başarı oranı, model yönlendirme)
        //   engine.js     – CSAgent       (ReAct v3 döngüsü, token sıkıştırma, döngü/salınım kırıcı)
        //   selfheal.js   – CSSelfHeal & CSCircuitSync
        //   ui.js         – CSA örneği ve arayüz köprüleri
