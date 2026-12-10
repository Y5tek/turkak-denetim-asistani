# TÜRKAK Denetim Asistanı

TÜRKAK denetçisi ve teknik uzmanı için kişisel saha uygulaması (ISO/IEC 17025 ve 17020).
Analiz dokümanı: https://claude.ai/artifact/FkfpxRYEe9edG1T2H4mGme

## Faz 1 özellikleri
- Denetim dosyası (tür, rol, tarihler, kapsam)
- Not: yazı, bas-konuş ses (Chrome konuşma tanıma, tr-TR), fotoğraf
- Anahtar kelimeyle madde önerisi, denetçi onayı
- Kontrol listesi: F701-020 / F701-024 maddeleri, eksik madde, UD
- F701-037 / F701-056: orijinal TÜRKAK şablonları doldurularak Word çıktısı
- Bulgular: uygunsuzluk / gözlem, sınıf sorusu, T701-13 uyarıları, F701-018 metni, kapanış özeti
- Rapor: F701-020 / F701-024 madde madde kopyalanabilir metin
- Süreler: T701-13'e göre tarihler ve .ics takvim dosyası
- Şifreli (AES-GCM) yedek al / geri yükle
- İnternetsiz çalışma (PWA)

## Faz 2-4 özellikleri (Claude API)
- Ayarlar: Anthropic API anahtarı (yalnızca cihazda), model seçimi, not maskeleme, kullanım tahmini
- Fotoğraf okuma: kalibrasyon etiketi / sertifika / el yazısı; süresi geçmiş kalibrasyon ve R10-12 uyarısı
- Uygunsuzluk yazım asistanı (F701-018 dili, sınıf önerisi ve gerekçesi)
- Rapor dili: madde notlarını F701-020/024 değerlendirme metnine çevirme
- Dokümanlar: kuruluş dokümanları, mevzuat, önceki raporlar (PDF, Word, fotoğraf); genel kütüphane
- Ön inceleme: madde bazlı soru listesi, önceki rapor uyarıları, F701-034 taslağı
- Asistan: dokümanlar ve notlar üzerinden yazılı/sesli soru-cevap
- Ekip lideri: F701-019 taslağı
- Yedeği Android paylaşım menüsüyle Google Drive'a kaydetme; TÜRKAK doküman sicili; Claude in Chrome için Asist aktarım paketi

Veriler yalnızca cihazdaki tarayıcıda (IndexedDB) tutulur.

## Geliştirme
```
npm install
npm run dev
```
`main` dalına gönderilen her değişiklik GitHub Actions ile GitHub Pages'e yayınlanır.

Şablonlar `public/templates/` altında; orijinal TÜRKAK formlarından `scripts/prep_templates.py` ile üretildi.
