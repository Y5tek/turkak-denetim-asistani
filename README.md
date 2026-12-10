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

Veriler yalnızca cihazdaki tarayıcıda (IndexedDB) tutulur.

## Geliştirme
```
npm install
npm run dev
```
`main` dalına gönderilen her değişiklik GitHub Actions ile GitHub Pages'e yayınlanır.

Şablonlar `public/templates/` altında; orijinal TÜRKAK formlarından `scripts/prep_templates.py` ile üretildi.
