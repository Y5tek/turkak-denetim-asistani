// TÜRKAK dokümanlarından çıkarılan sabit veriler.
// Kaynaklar: F701-020 rev.10, F701-024 rev.09, F701-037 rev.03, F701-056 rev.03, T701-13 rev.11

export type Std = '17025' | '17020'

export interface Clause { no: string; title: string; hint?: string }

// F701-020 Bölüm 3.A (TS EN ISO/IEC 17025:2017)
export const CLAUSES_17025: Clause[] = [
  { no: '4.1', title: 'Tarafsızlık' },
  { no: '4.2', title: 'Gizlilik' },
  { no: '5', title: 'Yapısal gereklilikler' },
  { no: '6.2', title: 'Personel', hint: 'Personelin yetkilendirilmesi ve atanması; yetkinliği' },
  { no: '6.3', title: 'Tesisler ve çevresel koşullar', hint: 'Kontrollü giriş-çıkış; alanlara erişim izni; temiz ve düzenli yerleşim' },
  { no: '6.4', title: 'Donanım', hint: 'Cihaz adı, üretici, model, seri no; ara kontroller; bakım kayıtları' },
  { no: '6.5', title: 'Metrolojik izlenebilirlik', hint: 'Kesintisiz zincir; kalibrasyon sıklığı; sertifika uygunluğu (R10-12); referans malzeme' },
  { no: '6.6', title: 'Dışarıdan tedarik edilen ürün ve hizmetler' },
  { no: '7.1', title: 'Taleplerin, tekliflerin ve sözleşmelerin gözden geçirilmesi' },
  { no: '7.2', title: 'Yöntemlerin seçilmesi, doğrulanması ve geçerli kılınması', hint: 'Standart metotta doğrulama, standart olmayanda geçerli kılma raporu; uygun matriks' },
  { no: '7.3', title: 'Numune alma', hint: 'Metot gereği numune alma; metoda uygun numune alımı' },
  { no: '7.4', title: 'Deney veya kalibrasyon ögelerinin elleçlenmesi' },
  { no: '7.5', title: 'Teknik kayıtlar' },
  { no: '7.6', title: 'Ölçüm belirsizliğinin değerlendirilmesi', hint: 'Hesaplama tekniği; raporlanması (R20-02)' },
  { no: '7.7', title: 'Sonuçların geçerliliğinin güvence altına alınması', hint: 'YT/LAK planı; başarısız sonuçlar için DÖF; kontrol kartları' },
  { no: '7.8', title: 'Sonuçların raporlanması', hint: 'Standardın istediği bilgiler raporda; R20-03, R20-18, R20-21' },
  { no: '7.9', title: 'Şikâyetler' },
  { no: '7.10', title: 'Uygun olmayan iş' },
  { no: '7.11', title: 'Verilerin kontrolü ve bilgi yönetimi' },
  { no: '8.1', title: 'Seçenekler' },
  { no: '8.2', title: 'Yönetim sistemi dokümantasyonu' },
  { no: '8.3', title: 'Yönetim sistemi dokümanlarının kontrolü' },
  { no: '8.4', title: 'Kayıtların kontrolü' },
  { no: '8.5', title: 'Risk ve fırsatlar' },
  { no: '8.6', title: 'İyileştirme' },
  { no: '8.7', title: 'Düzeltici faaliyetler' },
  { no: '8.8', title: 'İç tetkik' },
  { no: '8.9', title: 'Yönetimin gözden geçirmesi' },
]

// F701-024 Bölüm 3 (TS EN ISO/IEC 17020:2012)
export const CLAUSES_17020: Clause[] = [
  { no: '4.1', title: 'Tarafsızlık ve bağımsızlık' },
  { no: '4.2', title: 'Gizlilik' },
  { no: '5.1', title: 'İdari şartlar', hint: 'Tüzel kişilik; sorumluluk sigortası' },
  { no: '5.2', title: 'Organizasyon ve yönetim' },
  { no: '6.1', title: 'Personel', hint: 'Yetkinlik, eğitim, yetkilendirme, izleme; tarafsızlık' },
  { no: '6.2', title: 'Tesisler ve donanım', hint: 'Cihaz kodu; muayene öncesi kontrol; kalibrasyon programı' },
  { no: '6.3', title: 'Taşerona verme' },
  { no: '7.1', title: 'Muayene yöntemleri ve prosedürler', hint: 'Sözleşme ve iş emri; dokümana erişim; güvenlik; üçüncü taraf bilgisi' },
  { no: '7.2', title: 'Muayene ögeleri ve numunelerinin yönetimi' },
  { no: '7.3', title: 'Muayene kayıtları', hint: 'Zamanında kayıt; ham veri, görsel belge (R50-01 6.5.16)' },
  { no: '7.4', title: 'Muayene raporları ve sertifikaları' },
  { no: '7.5', title: 'Şikâyetler ve itirazlar' },
  { no: '7.6', title: 'Şikâyetler ve itirazlar prosesi' },
  { no: '8.1', title: 'Seçenekler' },
  { no: '8.2', title: 'Yönetim sistemi dokümantasyonu' },
  { no: '8.3', title: 'Dokümanların kontrolü' },
  { no: '8.4', title: 'Kayıtların kontrolü' },
  { no: '8.5', title: 'Yönetimin gözden geçirmesi' },
  { no: '8.6', title: 'İç tetkikler' },
  { no: '8.7', title: 'Düzeltici faaliyetler' },
  { no: '8.8', title: 'Önleyici faaliyetler' },
]

export const clausesFor = (s: Std) => (s === '17025' ? CLAUSES_17025 : CLAUSES_17020)

export interface FormRow { key: number; label: string; clause: string; tech?: string }

// F701-037 satırları (formdaki 2005 madde no → uygulamadaki 2017 madde no)
export const ROWS_037: FormRow[] = [
  { key: 1, label: 'Deney/kalibrasyonu yapan personel ve görevi (5.2)', clause: '6.2' },
  { key: 2, label: 'Yerleşim ve çevre şartları (5.3)', clause: '6.3' },
  { key: 3, label: 'Geçerli kılma / doğrulama (5.4)', clause: '7.2' },
  { key: 4, label: 'Ölçüm belirsizliğinin hesaplanması (5.4.6)', clause: '7.6' },
  { key: 5, label: 'Cihaz / referans standart / malzeme (5.5)', clause: '6.4' },
  { key: 6, label: 'Cihaz bakım / muhafaza kayıtları (5.5)', clause: '6.4' },
  { key: 7, label: 'İzlenebilirlik: kalibrasyon, referans malzeme (5.6)', clause: '6.5' },
  { key: 8, label: 'Numune alma (5.7)', clause: '7.3' },
  { key: 9, label: 'Deney/kalibrasyon numunesi (5.8)', clause: '7.4' },
  { key: 10, label: 'Numuneye uygulanan işlemler (5.8)', clause: '7.4' },
  { key: 11, label: 'İç kalite kontrol, YT / LAK (5.9)', clause: '7.7' },
  { key: 12, label: 'Sonuçların raporlanması ve arşivleme (5.10)', clause: '7.8' },
]

// F701-056 satırları (17020 madde no ve asgari denetim tekniği)
export const ROWS_056: FormRow[] = [
  { key: 1, label: 'Müşteriyle sözleşme ve tanımlanan şartlar', clause: '7.1', tech: 'M, K' },
  { key: 2, label: 'İş emri sistemi (personel görevlendirme)', clause: '7.1', tech: 'M, K' },
  { key: 3, label: 'Personelin standart ve dokümanlara erişimi', clause: '7.1', tech: 'M, T' },
  { key: 4, label: 'Gerekli güvenlik / emniyet tedbirleri', clause: '7.1', tech: 'M, T' },
  { key: 5, label: 'Numune alma metodu', clause: '7.1', tech: 'M, T, K' },
  { key: 6, label: 'Üçüncü taraf bilgilerinin tamlığının doğrulanması', clause: '7.1', tech: 'M, T, K' },
  { key: 7, label: 'Ögenin muayeneye uygunluğu', clause: '7.2', tech: 'M, T' },
  { key: 8, label: 'Bozulma / hasara karşı önlemler', clause: '7.2', tech: 'M, T' },
  { key: 9, label: 'Kullanılan cihaz / ekipman ve kodu', clause: '6.2', tech: 'K' },
  { key: 10, label: 'Cihazın muayene öncesi kontrolü', clause: '6.2', tech: 'M, T, K' },
  { key: 11, label: 'Muayene personelinin tarafsızlığı', clause: '6.1', tech: 'T' },
  { key: 12, label: 'Muayene personelinin yetkinliği', clause: '6.1', tech: 'M, T' },
  { key: 13, label: 'Bilgi ve gözlemlerin zamanında kaydı', clause: '7.3', tech: 'T' },
  { key: 14, label: 'Muayene kayıtlarının yeterli içeriği', clause: '7.3', tech: 'T, K' },
  { key: 15, label: 'Sonuçların kaydı ve raporlanması / uygunluk ifadesi', clause: '7.4', tech: 'M, K' },
]

export const rowsFor = (s: Std) => (s === '17025' ? ROWS_037 : ROWS_056)

// Madde önerisi için anahtar kelimeler (küçük harf, Türkçe kökler)
export const KEYWORDS: Record<Std, Record<string, string[]>> = {
  '17025': {
    '4.1': ['tarafsız', 'çıkar çatışma', 'baskı'],
    '4.2': ['gizlili', 'gizli'],
    '5': ['tüzel', 'organizasyon şema', 'yasal sorumlu', 'kapsam tanım'],
    '6.2': ['personel', 'yetkilendir', 'yetkin', 'eğitim', 'görev tanım', 'atama', 'kalifik'],
    '6.3': ['ortam', 'sıcaklık', 'nem', 'çevre koşul', 'çevre şart', 'erişim', 'giriş çıkış', 'temizlik', 'yerleşim', 'laboratuvar alan'],
    '6.4': ['cihaz', 'ekipman', 'donanım', 'bakım', 'ara kontrol', 'seri no', 'etiket', 'arıza', 'referans standart'],
    '6.5': ['kalibrasyon', 'izlenebilir', 'sertifika', 'referans malzeme', 'ilac', 'kalibre'],
    '6.6': ['tedari', 'tedarikçi', 'dış hizmet', 'satın alma', 'taşeron'],
    '7.1': ['teklif', 'sözleşme', 'talep', 'müşteri isteği'],
    '7.2': ['validasyon', 'geçerli kıl', 'doğrulama', 'verifikasyon', 'metot seçim', 'işletme içi metot', 'matriks'],
    '7.3': ['numune alma', 'örnekleme planı', 'numune al'],
    '7.4': ['numune kabul', 'numune kod', 'elleç', 'saklama koşul', 'numune muhafaza', 'şahit numune'],
    '7.5': ['ham veri', 'teknik kayıt', 'teknik kayd', 'çalışma föyü', 'föy'],
    '7.6': ['belirsizli'],
    '7.7': ['yeterlili', 'lak', 'laboratuvarlar arası', 'kontrol kart', 'iç kalite kontrol', 'yt '],
    '7.8': ['rapor', 'sertifika format', 'uygunluk beyan', 'karar kural', 'türkak marka'],
    '7.9': ['şikayet', 'şikâyet'],
    '7.10': ['uygun olmayan iş'],
    '7.11': ['lims', 'yazılım', 'veri bütünlüğ', 'bilgi yönetim', 'yedekleme'],
    '8.3': ['doküman kontrol', 'revizyon', 'güncel olmayan doküman'],
    '8.4': ['kayıt kontrol', 'kayıtların kontrol', 'arşiv', 'saklama süre'],
    '8.5': ['risk', 'fırsat', 'fırsatl'],
    '8.7': ['düzeltici faaliyet', 'dof', 'döf', 'kök nede', 'kök sebe'],
    '8.8': ['iç tetkik'],
    '8.9': ['yönetimin gözden', 'ygg'],
  },
  '17020': {
    '4.1': ['tarafsız', 'bağımsız', 'çıkar çatışma', 'baskı'],
    '4.2': ['gizlili', 'gizli'],
    '5.1': ['tüzel', 'sigorta', 'ticaret sicil'],
    '5.2': ['organizasyon', 'teknik yönetici', 'vekalet', 'yönetim temsilci'],
    '6.1': ['personel', 'enspektör', 'yetkilendir', 'yetkin', 'eğitim', 'izleme', 'gözetim'],
    '6.2': ['cihaz', 'ekipman', 'kalibrasyon', 'ölçüm aleti', 'kod', 'ara kontrol', 'bakım', 'tesis'],
    '6.3': ['taşeron', 'dış kaynak'],
    '7.1': ['muayene metod', 'muayene yöntem', 'prosedür', 'sözleşme', 'iş emri', 'görevlendir', 'güvenlik', 'emniyet', 'talimat', 'kontrol listesi'],
    '7.2': ['muayene ögesi', 'numune', 'hasar', 'tanımlama'],
    '7.3': ['kayıt', 'kayd', 'ham veri', 'fotoğraf', 'zamanında'],
    '7.4': ['rapor', 'sertifika', 'uygunluk ifadesi', 'muayene raporu'],
    '7.5': ['şikayet', 'şikâyet', 'itiraz'],
    '7.6': ['itiraz süreci', 'şikayet süreci'],
    '8.3': ['doküman kontrol', 'revizyon'],
    '8.4': ['kayıt kontrol', 'kayıtların kontrol', 'arşiv'],
    '8.5': ['yönetimin gözden'],
    '8.6': ['iç tetkik'],
    '8.7': ['düzeltici faaliyet', 'döf', 'kök nede'],
    '8.8': ['önleyic'],
  },
}

export const suggestClause = (std: Std, text: string): string | undefined => {
  const t = ' ' + text.toLocaleLowerCase('tr-TR') + ' '
  let best: string | undefined
  let bestScore = 0
  for (const [no, kws] of Object.entries(KEYWORDS[std])) {
    let score = 0
    for (const k of kws) if (t.includes(k)) score += k.length
    if (score > bestScore) { bestScore = score; best = no }
  }
  return best
}

export const AUDIT_TYPES = [
  'İlk denetim', 'Gözetim denetimi', 'Takip denetimi', 'Kapsam genişletme', 'Akreditasyon yenileme',
  'Ön denetim', 'Tanık denetim', 'Uzaktan denetim', 'Plan dışı denetim', 'Diğer',
]
export const ROLES = ['Ekip lideri (baş denetçi)', 'Denetçi', 'Teknik uzman']

// T701-13 süreleri: denetimin son gününden itibaren
export interface Deadline { key: string; title: string; source: string; days?: number; months?: number; years?: number; onlyIf?: (type: string) => boolean; note?: string }
export const DEADLINES: Deadline[] = [
  { key: 'onrapor', title: 'Ön denetim raporunu portala yükle', source: 'T701-13 4.2.f', days: 15, onlyIf: t => t === 'Ön denetim' },
  { key: 'dofplan', title: 'UDK düzeltici faaliyet planını doldurur', source: 'T701-13 4.4.3', days: 14 },
  { key: 'masraf', title: 'Masraf bildirimini yap', source: 'T701-13 4.9', days: 15 },
  { key: 'dofinceleme', title: 'Düzeltici faaliyet planlarını incele', source: 'T701-13 4.4.5', days: 29, note: 'UDK planı yükledikten sonra 15 gün; tarih tahminidir' },
  { key: 'rapor', title: 'Öz değerlendirme ve denetim raporunu doldur', source: 'T701-13 4.5.1', months: 1 },
  { key: 'dofkayit', title: 'UDK düzeltici faaliyet kayıtlarını sunar', source: 'T701-13 4.5.2', months: 3 },
  { key: 'sonuc', title: 'Denetim sonuç raporunu hazırla', source: 'T701-13 4.5.2', months: 4, note: 'DÖF kayıtları yüklendikten sonra 1 ay; en geç tarih' },
  { key: 'imha', title: 'Islak imzalı kayıtların saklama süresi doluyor', source: 'T701-13 4.4.1', years: 5 },
]

// TÜRKAK doküman sicili (TÜRKAK Asist'ten 10.12.2026'da alınan revizyonlar)
export interface RegDoc { code: string; name: string; rev: string; date?: string }
export const REGISTRY_CHECKED = '2026-12-10'
export const REGISTRY: RegDoc[] = [
  { code: 'F701-018', name: 'Uygunsuzluk ve Düzeltici Faaliyet Bildirim Formu', rev: '06' },
  { code: 'F701-019', name: 'Denetim Sonuç Raporu', rev: '05' },
  { code: 'F701-020', name: 'Laboratuvar Akreditasyonu İçin Öz Değerlendirme ve Denetim Raporu', rev: '10' },
  { code: 'F701-024', name: 'TS EN ISO/IEC 17020 Öz Değerlendirme ve Denetim Raporu', rev: '09' },
  { code: 'F701-026', name: 'Deney ve Kalibrasyon Laboratuvarı Kontrol Formu', rev: '04' },
  { code: 'F701-032', name: 'Muayene Kuruluşları İçin Kontrol Formu', rev: '03' },
  { code: 'F701-034', name: 'Doküman ve Kayıt Gözden Geçirme Formu', rev: '08' },
  { code: 'F701-037', name: 'Saha Denetiminde Objektif Delil Kayıt Formu', rev: '03' },
  { code: 'F701-056', name: 'Muayene Kuruluşları İçin Tanık Denetim Objektif Delil Kayıt Formu', rev: '03' },
  { code: 'P503', name: 'Uygunsuzlukların Kontrolü ve DÖF Prosedürü', rev: '06', date: '2023-11-29' },
  { code: 'P701', name: 'Uygunluk Değerlendirme Kuruluşlarının Akreditasyonu Prosedürü', rev: '20', date: '2024-06-11' },
  { code: 'T502-02', name: 'Bilgilerin Gizliliği ve Güvenliği Talimatı', rev: '04', date: '2019-04-29' },
  { code: 'T701-13', name: 'Denetim Ekibi Çalışma Talimatı', rev: '11', date: '2023-11-30' },
  { code: 'R10-12', name: 'Metrolojik İzlenebilirlik Rehberi', rev: '05', date: '2021-04-28' },
  { code: 'R20-02', name: 'Deney/Analiz Sonuçlarında Ölçüm Belirsizliği Tahmini İçin TÜRKAK Prensipleri', rev: '02', date: '2025-10-02' },
  { code: 'R20-43', name: 'Laboratuvarların Akreditasyonuna Dair Rehber', rev: '02', date: '2023-11-24' },
  { code: 'R50-01', name: 'Muayene Kuruluşlarının Akreditasyonuna Dair Rehber', rev: '06', date: '2023-11-29' },
]
