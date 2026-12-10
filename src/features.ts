// Faz 2-3 yapay zekâ özellikleri
import { db, type Audit, type Note, type PhotoReading, type Finding, type LibDoc } from './db'
import { ask, askStream, parseJson, mask, imageBlock, SYSTEM_BASE, type Block } from './ai'
import { clausesFor, type Std } from './data'
import { docBlocks, docsFor } from './library'
import { fmtDate } from './outputs'

const stdName = (s: Std) => (s === '17025' ? 'TS EN ISO/IEC 17025:2017' : 'TS EN ISO/IEC 17020:2012')
const clauseList = (s: Std) => clausesFor(s).map(c => `${c.no} ${c.title}`).join('; ')
const techOnly = (a: Audit) => a.rol === 'Teknik uzman'

function auditContext(a: Audit) {
  return `Denetim: ${a.tur}; standart ${stdName(a.std)}; rolüm: ${a.rol}; denetim tarihi ${fmtDate(a.baslangic)}${a.bitis && a.bitis !== a.baslangic ? ' - ' + fmtDate(a.bitis) : ''}; bana atanan kapsam: ${a.kapsam || 'belirtilmedi'}.`
}

// --- Faz 2: fotoğraf okuma ---------------------------------------------------
export async function readPhotos(note: Note, audit: Audit): Promise<PhotoReading> {
  const photos = await db.photos.where('id').anyOf(note.photoIds).toArray()
  if (!photos.length) throw new Error('Notta fotoğraf yok.')
  const blocks: Block[] = []
  for (const p of photos) blocks.push(await imageBlock(p.blob))
  blocks.push({ type: 'text', text: `Bu fotoğraf(lar) bir TÜRKAK denetiminde delil olarak çekildi. Denetim tarihi: ${audit.bitis || audit.baslangic}.
Fotoğrafın ne olduğunu belirle ve okunabilen her şeyi çıkar. Yalnızca şu JSON'u döndür:
{"tur":"kalibrasyon etiketi|kalibrasyon sertifikası|cihaz etiketi|el yazısı not|kayıt/form|diğer",
 "metin":"fotoğraftaki metnin tamamı; el yazısı notsa notun düzgün Türkçe metni",
 "cihaz":"cihaz adı/marka/model veya boş","seriNo":"seri no veya boş",
 "kalibrasyonTarihi":"YYYY-MM-DD veya boş","gecerlilikTarihi":"YYYY-MM-DD (bir sonraki kalibrasyon / son geçerlilik) veya boş",
 "laboratuvar":"kalibrasyonu yapan kuruluş veya boş",
 "akreditasyonMarkasi": true/false/null (sertifikada TÜRKAK veya ILAC MRA akreditasyon markası ya da akreditasyon atfı var mı; görülemiyorsa null)}
Okuyamadığın alanı boş bırak; tahmin etme.` })
  const r = parseJson<Omit<PhotoReading, 'uyarilar'>>(await ask({ system: SYSTEM_BASE, blocks, maxTokens: 3000 }))
  const uyarilar: string[] = []
  const ref = audit.bitis || audit.baslangic
  if (r.gecerlilikTarihi && ref && r.gecerlilikTarihi < ref) uyarilar.push(`Kalibrasyon geçerliliği ${fmtDate(r.gecerlilikTarihi)} tarihinde dolmuş; denetim tarihinde geçersiz (17025 6.4 / 6.5).`)
  if (/kalibrasyon sertifikası/i.test(r.tur) && r.akreditasyonMarkasi === false) uyarilar.push('Sertifikada akreditasyon markası veya atfı görünmüyor. R10-12: izlenebilirlik öncelikle CIPM MRA kapsamındaki UME veya ILAC MRA kapsamında akredite laboratuvardan sağlanmalı; 3a/3b yolunda gerekçe ve sağlayıcı değerlendirme kayıtlarını iste.')
  if (/kalibrasyon/i.test(r.tur) && !r.gecerlilikTarihi && !r.kalibrasyonTarihi) uyarilar.push('Kalibrasyon tarihi okunamadı; kalibrasyon programı ve sıklığını kayıttan kontrol et.')
  return { ...r, uyarilar }
}

export function readingToText(r: PhotoReading) {
  if (/el yazısı/i.test(r.tur)) return r.metin
  const parts = [
    r.cihaz && `Cihaz: ${r.cihaz}`, r.seriNo && `Seri no: ${r.seriNo}`,
    r.kalibrasyonTarihi && `Kalibrasyon: ${fmtDate(r.kalibrasyonTarihi)}`, r.gecerlilikTarihi && `Geçerlilik: ${fmtDate(r.gecerlilikTarihi)}`,
    r.laboratuvar && `Kalibrasyonu yapan: ${r.laboratuvar}`,
    r.akreditasyonMarkasi === true ? 'Akreditasyon markası var' : r.akreditasyonMarkasi === false ? 'Akreditasyon markası yok' : '',
  ].filter(Boolean)
  return parts.length ? `${r.tur}: ${parts.join('; ')}` : r.metin
}

// --- Faz 2: uygunsuzluk yazım asistanı ----------------------------------------
export interface FindingDraft { tip: 'Uygunsuzluk' | 'Gözlem'; clause: string; sart: string; ifade: string; delil: string; sinif: 'Önemli' | 'Küçük' | null; takip: boolean; gerekce: string }
export async function draftFinding(f: Finding, audit: Audit): Promise<FindingDraft> {
  const notes = (await db.notes.where({ auditId: audit.id! }).toArray()).filter(n => n.confirmed && (!f.clause || n.clause === f.clause)).slice(-15)
  const ctx = notes.map(n => '- ' + mask(n.text, audit)).join('\n')
  const text = await ask({
    system: SYSTEM_BASE, maxTokens: 3000,
    blocks: [{ type: 'text', text: `${auditContext(audit)}
Madde listesi: ${clauseList(audit.std)}
Denetçinin ham bulgusu (sesle söylenmiş olabilir): """${mask(f.ifade, audit)}"""
${f.delil ? 'Delil notu: ' + mask(f.delil, audit) : ''}
${f.clause ? 'Denetçinin seçtiği madde: ' + f.clause : ''}
İlgili saha notları:
${ctx || '(yok)'}

Bunu F701-018 Uygunsuzluk ve Düzeltici Faaliyet Bildirim Formu'na yazılacak biçimde düzenle. İfade: neyin, hangi şarta göre karşılanmadığını açık, tarafsız ve kanıta dayalı yaz; kuruluşa çözüm önerme. Şart standart dışı bir iyileştirme fırsatıysa tip "Gözlem" olsun. Yalnızca şu JSON:
{"tip":"Uygunsuzluk|Gözlem","clause":"madde no","sart":"${stdName(audit.std)} madde x.y.z (ve varsa kuruluş dokümanı/TÜRKAK dokümanı)","ifade":"...","delil":"incelenen kayıt/doküman/gözlem","sinif":"Önemli|Küçük|null","takip":true/false,"gerekce":"sınıf için tek cümle gerekçe"}` }],
  })
  return parseJson<FindingDraft>(text)
}

// --- Faz 2: madde metnini rapor diline çevirme --------------------------------
export async function polishClause(audit: Audit, clauseNo: string, raw: string) {
  const c = clausesFor(audit.std).find(x => x.no === clauseNo)
  return (await ask({
    system: SYSTEM_BASE, maxTokens: 2000,
    blocks: [{ type: 'text', text: `${auditContext(audit)}
${audit.std === '17025' ? 'F701-020' : 'F701-024'} Öz Değerlendirme ve Denetim Raporu'nda, madde ${clauseNo} ${c?.title ?? ''} için denetim ekibinin değerlendirme alanına yazılacak metni hazırla.
Saha notlarım:
${mask(raw, audit)}

Kurallar: Yalnızca notlardaki bilgiyi kullan, ekleme yapma. İncelenen doküman ve kayıtları (numara, revizyon) belirt. Denetlenen personel ve metotları yaz. Resmî, kısa, geçmiş zaman, üçüncü şahıs (…incelenmiştir, …görülmüştür). Uygunsuzluk varsa "…uygunsuzluk olarak kaydedilmiştir" de. Yalnızca metni döndür.` }],
  })).trim()
}

// --- Faz 3: ön inceleme, soru listesi, uyarılar, F701-034 -----------------------
export interface Prep {
  sorular: { madde: string; soru: string; dayanak?: string; beklenen?: string }[]
  uyarilar: { madde: string; metin: string; kaynak?: string }[]
  f701_034: Record<'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'sonuc', string>
}
export interface PrepOpts { clauses: string[]; perClause: number; topics: string; with034: boolean }
export interface PrepItem { kind: 'soru' | 'uyarı'; madde: string; text: string; dayanak?: string; beklenen?: string }
export interface PrepProgress { sorular: number; uyarilar: number; f034: boolean; items: PrepItem[] }
// Akış (stream) ile JSON satırları: her satır tek bir soru, uyarı veya F701-034 kaydı.
// Bağlantı yarıda kesilse bile tamamlanan satırlar korunur.
export async function generatePrep(audit: Audit, docs: LibDoc[], opts: PrepOpts, onProgress?: (p: PrepProgress) => void): Promise<Prep & { partial?: string }> {
  const blocks = await docBlocks(docs)
  const noDocs = !docs.length
  const allowed = opts.clauses.length ? opts.clauses : clausesFor(audit.std).map(c => c.no)
  const n = Math.max(1, Math.min(10, Math.round(opts.perClause) || 3))
  const titles = clausesFor(audit.std).filter(c => allowed.includes(c.no)).map(c => `${c.no} ${c.title}`).join('; ')
  blocks.push({ type: 'text', text: `${auditContext(audit)}
${noDocs ? 'Bu denetim için doküman yüklenmedi. Soruları standardın şartlarına, TÜRKAK rehberlerine (R20-43, R50-01, R10-12, R20-02) ve bana atanan kapsama göre genel olarak üret; dayanak olarak standart maddesini veya TÜRKAK dokümanını ver. Uyarı üretme. F701-034 satırında alanlara "Kuruluş dokümanları uygulamaya yüklenmediği için değerlendirilmedi." yaz.' : "Ekteki dokümanlar: kuruluşun TÜRKAK Asist'e yüklediği prosedür/talimat/formlar, ilgili mevzuat ve varsa önceki denetim raporları. Soruları BU DOKÜMANLARIN İÇERİĞİNDEN üret: her soru belirli bir dokümana ve onun maddesine/sayfasına dayansın."}
Görev: Bu denetime hazırlık yap.
1) Sorular: Şu maddeler için: ${titles}. HER madde için tam ${n} soru üret, ne eksik ne fazla; listede olmayan madde için soru üretme.${opts.topics.trim() ? ' Soruları özellikle şu konulara odakla: ' + opts.topics.trim() + '.' : ''} Her soru sahada sorulacak, doğrulanabilir bir kayıt veya uygulama istesin ("…kaydını gösterin", "…nasıl yapılıyor, gösterin"). Dokümanlar arasındaki çelişkileri, standarda/mevzuata göre eksik görünen yerleri ve kapsamdaki metotları hedefle. ${techOnly(audit) ? 'Rolüm teknik uzman: bana atanan kapsama odaklan.' : ''}
2) Uyarılar: ${noDocs ? 'Üretme.' : 'Her madde için EN FAZLA 2 kısa uyarı (en fazla 2 cümle): önceki denetim raporlarındaki uygunsuzluk/gözlem ve "sonraki denetimde üzerinde durulacak konular" ile dokümanlar arasındaki çelişki veya standarda göre kritik eksikler; yalnızca yukarıdaki maddeler için. Yüklenmemiş/eksik doküman hakkında uyarı yazma. Asıl iş sorulardır; uyarıları soruların yerine koyma.'}
3) ${opts.with034 ? 'F701-034 Doküman ve Kayıt Gözden Geçirme Formu taslağı: A akreditasyon standardı ile ilgili bulgular, B TÜRKAK/EA/ILAC/IAF dokümanları ile ilgili bulgular, C talep edilen kapsam ve kayıtları, D onaylanma amaçlı akreditasyon, E dahili kalibrasyon, F belgelendirme programı (ilgisizse "Uygulanabilir değil"); sonuc: "Denetime gitmeye engel bir durum tespit edilmemiştir." veya "Dokümantasyon önemli uygunsuzluklar içermektedir; giderildikten sonra denetime gidilebilir."' : 'F701-034 yazma.'}

ÇIKTI BİÇİMİ (zorunlu): Başka hiçbir metin yazma. Her satıra tek bir JSON nesnesi yaz (JSON Lines), satırları virgülle veya köşeli parantezle birleştirme:
{"t":"soru","madde":"x.y","soru":"...","beklenen":"...","dayanak":"doküman adı, madde/sayfa"}
"beklenen": denetçinin sahada görmeyi beklediği uygun cevap ve kanıt; 1-3 kısa cümle. Hangi kayıt/form/doküman görülmeli, içinde ne bulunmalı (ör. tarih, imza, onay, kalibrasyon sertifikası no, kabul kriteri, sonuç), standardın veya kuruluş dokümanının hangi şartı bunu istiyor. Kuruluşun kendi dokümanında belirli bir değer, periyot, sorumlu veya form numarası varsa onu yaz. Kuruluşa çözüm önerisi değil, denetçi için karşılaştırma ölçütüdür.
{"t":"uyari","madde":"x.y","metin":"...","kaynak":"..."}
${opts.with034 ? '{"t":"f034","A":"...","B":"...","C":"...","D":"...","E":"...","F":"...","sonuc":"..."}' : ''}
Önce bütün soruları madde sırasıyla, sonra uyarıları${opts.with034 ? ', en son F701-034 satırını' : ''} yaz.` })

  const valid = new Set(clausesFor(audit.std).map(c => c.no))
  const keep = new Set(allowed)
  const fix = (m: unknown) => { const s = String(m ?? '').trim(); if (valid.has(s)) return s; const p = s.split('.').slice(0, 2).join('.'); return valid.has(p) ? p : s }
  const out: Prep = { sorular: [], uyarilar: [], f701_034: undefined as unknown as Prep['f701_034'] }
  let consumed = 0
  const take = (text: string, final: boolean) => {
    const lines = text.slice(consumed).split('\n')
    const ready = final ? lines : lines.slice(0, -1)
    for (const line of ready) {
      consumed += line.length + 1
      const l = line.trim().replace(/^[,[\]]+|[,\]]+$/g, '').replace(/^```(json)?|```$/g, '').trim()
      if (!l.startsWith('{')) continue
      try {
        const o = JSON.parse(l)
        if (o.t === 'soru' && o.soru) { const m = fix(o.madde); if (keep.has(m)) out.sorular.push({ madde: m, soru: o.soru, dayanak: o.dayanak, beklenen: o.beklenen }) }
        else if (o.t === 'uyari' && o.metin) { const m = fix(o.madde); if (keep.has(m)) out.uyarilar.push({ madde: m, metin: o.metin, kaynak: o.kaynak }) }
        else if (o.t === 'f034') out.f701_034 = o
      } catch { /* yarım satır */ }
    }
    onProgress?.({ sorular: out.sorular.length, uyarilar: out.uyarilar.length, f034: !!out.f701_034, items: [
      ...out.sorular.map(q => ({ kind: 'soru' as const, madde: q.madde, text: q.soru, dayanak: q.dayanak, beklenen: q.beklenen })),
      ...out.uyarilar.map(u => ({ kind: 'uyarı' as const, madde: u.madde, text: u.metin, dayanak: u.kaynak })),
    ] })
  }
  try {
    const full = await askStream({ system: SYSTEM_BASE, blocks, maxTokens: Math.min(64000, 4000 + allowed.length * (n * 600 + 700) + (opts.with034 ? 3000 : 0)) }, t => take(t, false))
    take(full, true)
  } catch (e) {
    if (out.sorular.length || out.uyarilar.length) return { ...out, partial: e instanceof Error ? e.message : String(e) }
    throw e
  }
  if (!out.sorular.length && !out.uyarilar.length) throw new Error('Yapay zekâ soru döndürmedi; tekrar dene.')
  return out
}

export async function savePrep(audit: Audit, p: Prep, opts: PrepOpts) {
  await db.transaction('rw', [db.questions, db.reports], async () => {
    // Yalnızca seçilen maddelerin soru ve uyarıları yenilenir; diğerleri korunur
    const sel = new Set(opts.clauses)
    await db.questions.where({ auditId: audit.id! }).filter(q => !sel.size || sel.has(q.clause)).delete()
    const now = Date.now()
    await db.questions.bulkAdd([
      ...p.uyarilar.map((u, i) => ({ auditId: audit.id!, kind: 'uyarı' as const, clause: u.madde, text: u.metin, dayanak: u.kaynak, asked: false, createdAt: now + i })),
      ...p.sorular.map((s, i) => ({ auditId: audit.id!, kind: 'soru' as const, clause: s.madde, text: s.soru, dayanak: s.dayanak, beklenen: s.beklenen, asked: false, createdAt: now + 1000 + i })),
    ])
    if (!p.f701_034) return
    const f = p.f701_034
    const txt = `A. Akreditasyon standardı ile ilişkili bulgular:\n${f.A ?? ''}\n\nB. TÜRKAK, EA, ILAC, IAF dokümanları ile ilişkili bulgular:\n${f.B ?? ''}\n\nC. Talep edilen akreditasyon kapsamı ve kayıtlar:\n${f.C ?? ''}\n\nD. Onaylanma amaçlı akreditasyon:\n${f.D ?? ''}\n\nE. Dahili kalibrasyon:\n${f.E ?? ''}\n\nF. Belgelendirme programı:\n${f.F ?? ''}\n\nDeğerlendirme: ${f.sonuc ?? ''}`
    if (opts.with034) await setReport(audit.id!, 'f701-034', txt)
  })
}

export async function setReport(auditId: number, key: string, text: string) {
  const ex = await db.reports.where({ auditId, key }).first()
  if (ex) await db.reports.update(ex.id!, { text }); else await db.reports.add({ auditId, key, text })
}

// --- Faz 3: F701-019 denetim sonuç raporu metni (ekip lideri) -------------------
export async function draftResultReport(audit: Audit) {
  const findings = await db.findings.where({ auditId: audit.id! }).toArray()
  const notes = (await db.notes.where({ auditId: audit.id! }).toArray()).filter(n => n.confirmed)
  const nc = findings.filter(f => f.tip === 'Uygunsuzluk')
  const list = findings.map((f, i) => `${i + 1}. [${f.tip}${f.sinif ? ', ' + f.sinif : ''}${f.takip ? ', takip' : ''}] madde ${f.clause}: ${mask(f.ifade, audit)}`).join('\n')
  return (await ask({
    system: SYSTEM_BASE, maxTokens: 3000,
    blocks: [{ type: 'text', text: `${auditContext(audit)}
F701-019 Denetim Sonuç Raporu için "Denetim ekibinin değerlendirme sonucu ve akreditasyon önerisi" ile "Sonraki denetimde üzerinde durulacak konular" metinlerini hazırla.
Toplam uygunsuzluk ${nc.length} (önemli ${nc.filter(f => f.sinif === 'Önemli').length}, küçük ${nc.filter(f => f.sinif !== 'Önemli').length}).
Bulgular:
${list || '(yok)'}
Notların kapsadığı maddeler: ${[...new Set(notes.map(n => n.clause))].join(', ')}
Not: Düzeltici faaliyetlerin değerlendirmesi henüz yapılmadıysa öneriyi "düzeltici faaliyetlerin başarıyla tamamlanması koşuluyla" diye kur. Akreditasyon kararı hakkında taahhüt verme.
Biçim:
DEĞERLENDİRME SONUCU VE AKREDİTASYON ÖNERİSİ:
...
SONRAKİ DENETİMDE ÜZERİNDE DURULACAK KONULAR:
...` }],
  })).trim()
}

// --- Faz 3: soru-cevap asistanı ---------------------------------------------------
export async function chatAnswer(audit: Audit, question: string, onDelta: (t: string) => void) {
  const docs = await docsFor(audit.id!)
  const history = (await db.chat.where({ auditId: audit.id! }).sortBy('createdAt')).slice(-12).map(m => ({ role: m.role, text: m.text }))
  const notes = (await db.notes.where({ auditId: audit.id! }).toArray()).filter(n => n.confirmed).slice(-40)
  const blocks = await docBlocks(docs)
  const noteCtx = notes.length ? `\nSaha notlarım (özet):\n${notes.map(n => `- [${n.clause}] ${mask(n.text, audit)}`).join('\n')}` : ''
  blocks.push({ type: 'text', text: `${auditContext(audit)}${noteCtx}\n\nSoru: ${question}\n\nKısa cevap ver; dayanağı (doküman adı, madde/sayfa) belirt. Sesli okunabilecek sade cümleler kur.` })
  return askStream({ system: SYSTEM_BASE + (docs.length ? '' : '\nBu denetim için yüklenmiş doküman yok; genel bilgine dayandığını belirt.'), blocks, history, maxTokens: 4000 }, onDelta)
}
