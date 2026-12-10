import PizZip from 'pizzip'
import Docxtemplater from 'docxtemplater'
import { db, ALL_TABLES, type Audit, type Method, type Note, type RowState, type Finding } from './db'
import { rowsFor, clausesFor, DEADLINES, type FormRow } from './data'

export const fmtDate = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '')
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  const tr: Record<string, string> = { ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U' }
  a.download = name.replace(/[çÇğĞıİöÖşŞüÜ]/g, c => tr[c]).replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim()
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000)
}

// Aynı maddeye düşen iki satırı (6.4 cihaz / bakım, 7.4 numune / işlemler) notun içeriğine göre ayırır
function rowForNote(rows: FormRow[], n: Note): number | undefined {
  const cands = rows.filter(r => r.clause === n.clause)
  if (!cands.length) return undefined
  if (cands.length === 1) return cands[0].key
  const t = n.text.toLocaleLowerCase('tr-TR')
  if (n.clause === '6.4' && /bakım|muhafaza|arıza|onarım/.test(t)) return cands[1].key
  if (n.clause === '7.4' && /işlem|elleç|hazırla|muhafaza|sakla|imha/.test(t)) return cands[1].key
  if (n.clause === '7.1' && cands.length > 1) {
    const order: [RegExp, number][] = [[/iş emri|görevlendir/, 2], [/erişim|doküman|standart/, 3], [/güvenlik|emniyet|kkd|baret/, 4], [/numune/, 5], [/üçüncü|3\. taraf|dış bilgi/, 6], [/sözleşme|teklif|şart/, 1]]
    for (const [re, k] of order) if (re.test(t)) return k
  }
  if (n.clause === '7.2' && cands.length > 1 && /hasar|bozul|koru/.test(t)) return cands[1].key
  if (n.clause === '6.2' && cands.length > 1 && /kontrol|öncesi|doğrula/.test(t)) return cands[1].key
  if (n.clause === '6.1' && cands.length > 1) return /tarafs|bağıms|çıkar|baskı/.test(t) ? cands[0].key : cands[1].key
  if (n.clause === '7.3' && cands.length > 1 && /içerik|yeterli|ham veri|fotoğraf/.test(t)) return cands[1].key
  return cands[0].key
}

export interface RowView { row: FormRow; auto: string; text: string; durum: RowState['durum']; noteCount: number }

export async function buildRows(audit: Audit, method: Method): Promise<RowView[]> {
  const rows = rowsFor(audit.std)
  const notes = await db.notes.where({ methodId: method.id! }).sortBy('createdAt')
  const states = await db.rows.where({ methodId: method.id! }).toArray()
  return rows.map(row => {
    const mine = notes.filter(n => n.confirmed && rowForNote(rows, n) === row.key)
    const auto = mine.map(n => n.text.trim()).filter(Boolean).join('\n')
    const st = states.find(s => s.rowKey === row.key)
    return { row, auto, text: st?.text ?? auto, durum: st?.durum ?? '', noteCount: mine.length }
  })
}

async function fetchTemplate(name: string) {
  const res = await fetch(`${import.meta.env.BASE_URL}templates/${name}`)
  return res.arrayBuffer()
}

export async function exportForm(audit: Audit, method: Method) {
  const views = await buildRows(audit, method)
  const data: Record<string, string> = {}
  views.forEach(v => { data[`y${v.row.key}`] = v.text; data[`d${v.row.key}`] = v.durum })
  let name: string
  let tpl: ArrayBuffer
  if (audit.std === '17025') {
    tpl = await fetchTemplate('F701-037.docx')
    Object.assign(data, {
      lab: method.lab ?? '', metotAdi: method.ad, metotTip: method.tip ?? '', metotNo: method.no, metotRev: method.rev,
      notlar: '', denetci: audit.denetci, tarih: fmtDate(audit.bitis || audit.baslangic),
    })
    name = `F701-037 ${method.no || method.ad}.docx`
  } else {
    tpl = await fetchTemplate('F701-056.docx')
    const st = await db.rows.where({ methodId: method.id! }).toArray()
    const genel = st.find(s => s.rowKey === 99)?.text ?? ''
    Object.assign(data, {
      kurulus: audit.udk, tarih: fmtDate(audit.baslangic) + (audit.bitis && audit.bitis !== audit.baslangic ? ' - ' + fmtDate(audit.bitis) : ''),
      denetimNo: audit.denetimNo, muayeneYeri: method.muayeneYeri ?? '', alan: method.ad, kg: method.kapsamGenisletme ? '☒' : '☐',
      enspektor: method.enspektor ?? '', standartlar: [method.no, method.rev].filter(Boolean).join(' / '), genel,
      tu: audit.rol === 'Teknik uzman' ? audit.denetci : '', el: audit.rol === 'Teknik uzman' ? (method.ekipLideri ?? '') : audit.denetci,
      tarihImza: fmtDate(audit.bitis || audit.baslangic),
    })
    name = `F701-056 ${method.ad || 'tanik'}.docx`
  }
  const doc = new Docxtemplater(new PizZip(tpl), { paragraphLoop: true, linebreaks: true, nullGetter: () => '' })
  doc.render(data)
  const blob = doc.getZip().generate({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
  download(blob, name.replace(/[^\p{L}\p{N} ._-]/gu, ''))
}

// F701-020 / F701-024 için madde madde rapor metni
export async function reportTexts(audit: Audit) {
  const notes = await db.notes.where({ auditId: audit.id! }).sortBy('createdAt')
  const methods = await db.methods.where({ auditId: audit.id! }).toArray()
  const overrides = await db.reports.where({ auditId: audit.id! }).toArray()
  const mName = (id?: number) => { const m = methods.find(x => x.id === id); return m ? (m.no || m.ad) : '' }
  return clausesFor(audit.std).map(c => {
    const mine = notes.filter(n => n.confirmed && n.clause === c.no)
    const lines = mine.map(n => (n.methodId ? `${mName(n.methodId)}: ` : '') + n.text.trim())
    const ov = overrides.find(o => o.key === 'c-' + c.no)
    return { clause: c, raw: lines.join('\n'), text: ov?.text ?? lines.join('\n'), edited: !!ov }
  })
}

export function closingSummary(audit: Audit, findings: Finding[]) {
  const nc = findings.filter(f => f.tip === 'Uygunsuzluk')
  const big = nc.filter(f => f.sinif === 'Önemli')
  const small = nc.filter(f => f.sinif !== 'Önemli')
  const follow = nc.filter(f => f.takip)
  const obs = findings.filter(f => f.tip === 'Gözlem')
  const L: string[] = []
  L.push(`${audit.udk} – ${audit.tur} (${fmtDate(audit.baslangic)})`)
  L.push(`Toplam uygunsuzluk: ${nc.length} (önemli ${big.length}, küçük ${small.length}); takip denetimi gerektiren: ${follow.length}; gözlem: ${obs.length}.`)
  nc.forEach((f, i) => L.push(`${i + 1}. [${f.sinif ?? 'Sınıf seçilmedi'}${f.takip ? ', takip denetimi' : ''}] Madde ${f.clause}: ${f.ifade}`))
  if (obs.length) { L.push('Gözlemler:'); obs.forEach((f, i) => L.push(`G${i + 1}. Madde ${f.clause}: ${f.ifade}`)) }
  L.push('UDK, düzeltici faaliyet planını ve terminlerini denetimden sonra en geç 2 hafta içinde portal üzerinden doldurmalıdır; düzeltici faaliyet kayıtları en geç 3 ay içinde sunulmalıdır (T701-13).')
  L.push('Denetim ekibi akreditasyon kararına ilişkin taahhütte bulunamaz; öneri düzeltici faaliyetler sonuçlandıktan sonra belirginleşir.')
  return L.join('\n')
}

export function findingText(f: Finding) {
  return [
    `Esas alınan şart: ${f.sart || 'Madde ' + f.clause}`,
    `Bulgu: ${f.ifade}`,
    f.delil ? `Objektif delil: ${f.delil}` : '',
    f.tip === 'Uygunsuzluk' ? `Sınıf: ${f.sinif ?? '-'} · Takip denetimi: ${f.takip ? 'Evet' : 'Hayır'}` : 'Tür: Gözlem',
  ].filter(Boolean).join('\n')
}

// Süreler
const addDate = (iso: string, d: { days?: number; months?: number; years?: number }) => {
  const [y, m, day] = iso.split('-').map(Number)
  const dt = new Date(y + (d.years ?? 0), m - 1 + (d.months ?? 0), day + (d.days ?? 0))
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}
export function deadlines(audit: Audit) {
  const base = audit.bitis || audit.baslangic
  if (!base) return []
  return DEADLINES.filter(d => !d.onlyIf || d.onlyIf(audit.tur)).map(d => ({ ...d, date: addDate(base, d) }))
}
export function exportIcs(audit: Audit) {
  const esc = (s: string) => s.replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const ev = deadlines(audit).filter(d => d.key !== 'imha').map((d, i) => [
    'BEGIN:VEVENT', `UID:${audit.id}-${d.key}-${i}@turkak-asistan`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${d.date.replace(/-/g, '')}`, `SUMMARY:${esc(d.title + ' – ' + audit.udk)}`,
    `DESCRIPTION:${esc(d.source + (d.note ? ' – ' + d.note : ''))}`,
    'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', `DESCRIPTION:${esc(d.title)}`, 'END:VALARM', 'END:VEVENT',
  ].join('\r\n'))
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TURKAK Denetim Asistani//TR', ...ev, 'END:VCALENDAR'].join('\r\n')
  download(new Blob([ics], { type: 'text/calendar' }), `Sureler ${audit.denetimNo || audit.udk}.ics`.replace(/[^\p{L}\p{N} ._-]/gu, ''))
}

// Yedek: tüm veri, isteğe bağlı parola ile AES-GCM şifreli
const b64 = (buf: ArrayBuffer) => { let s = ''; new Uint8Array(buf).forEach(b => (s += String.fromCharCode(b))); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
async function keyFrom(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
async function backupBlob(pass: string) {
  const enc = async (rows: { blob: Blob }[]) => Promise.all(rows.map(async r => ({ ...r, blob: b64(await r.blob.arrayBuffer()), type: r.blob.type })))
  const payload = JSON.stringify({
    v: 2, audits: await db.audits.toArray(), methods: await db.methods.toArray(), notes: await db.notes.toArray(),
    rows: await db.rows.toArray(), findings: await db.findings.toArray(), marks: await db.marks.toArray(),
    photos: await enc(await db.photos.toArray()), docs: await enc(await db.docs.toArray()),
    questions: await db.questions.toArray(), chat: await db.chat.toArray(), reports: await db.reports.toArray(),
  })
  let out: string
  if (pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), new TextEncoder().encode(payload))
    out = JSON.stringify({ enc: 1, salt: b64(salt.buffer), iv: b64(iv.buffer), data: b64(ct) })
  } else out = payload
  return new Blob([out], { type: 'application/json' })
}
const backupName = () => `turkak-yedek-${todayIso()}.json`
export async function exportBackup(pass: string) { download(await backupBlob(pass), backupName()) }
export const canShareFiles = () => {
  try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.json', { type: 'application/json' })] }) } catch { return false }
}
// Android paylaşım menüsü: "Drive'a kaydet" seçilerek yedek doğrudan Google Drive'a gider
export async function shareBackup(pass: string) {
  const file = new File([await backupBlob(pass)], backupName(), { type: 'application/json' })
  await navigator.share({ files: [file], title: 'TÜRKAK Denetim Asistanı yedeği' })
}
export async function importBackup(file: File, pass: string) {
  let obj = JSON.parse(await file.text())
  if (obj.enc) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(obj.iv) }, await keyFrom(pass, unb64(obj.salt)), unb64(obj.data))
    obj = JSON.parse(new TextDecoder().decode(pt))
  }
  const dec = (rows: any[] = []) => rows.map(r => ({ ...r, blob: new Blob([unb64(r.blob)], { type: r.type }), type: undefined }))
  await db.transaction('rw', ALL_TABLES(), async () => {
    for (const t of ALL_TABLES()) await t.clear()
    await db.audits.bulkAdd(obj.audits); await db.methods.bulkAdd(obj.methods); await db.notes.bulkAdd(obj.notes)
    await db.rows.bulkAdd(obj.rows); await db.findings.bulkAdd(obj.findings); await db.marks.bulkAdd(obj.marks)
    await db.photos.bulkAdd(dec(obj.photos)); await db.docs.bulkAdd(dec(obj.docs))
    await db.questions.bulkAdd(obj.questions ?? []); await db.chat.bulkAdd(obj.chat ?? []); await db.reports.bulkAdd(obj.reports ?? [])
  })
}
