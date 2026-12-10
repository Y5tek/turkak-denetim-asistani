// Doküman kütüphanesi: metin çıkarma ve yapay zekâ için içerik blokları
import { db, type LibDoc, type DocKind } from './db'
import { fileToB64, imageBlock, type Block } from './ai'

export const KIND_LABEL: Record<DocKind, string> = {
  udk: 'Kuruluş dokümanı (prosedür, talimat, form)',
  mevzuat: 'Mevzuat / regülasyon / standart',
  onceki: 'Önceki denetim raporu',
}

async function pdfText(blob: Blob): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise
  const out: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const tc = await page.getTextContent()
    let line = '', lastY: number | null = null
    const lines: string[] = []
    for (const it of tc.items as any[]) {
      const y = it.transform?.[5]
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) { lines.push(line); line = '' }
      line += it.str + (it.hasEOL ? '\n' : '')
      lastY = y ?? lastY
    }
    lines.push(line)
    out.push(`[Sayfa ${i}]\n` + lines.join('\n').replace(/\n{3,}/g, '\n\n'))
  }
  return { text: out.join('\n\n'), pages: pdf.numPages }
}

async function docxText(blob: Blob): Promise<string> {
  // @ts-expect-error tarayıcı sürümünün tip tanımı yok
  const mammoth = (await import('mammoth/mammoth.browser.min.js')).default ?? (window as any).mammoth
  const r = await mammoth.extractRawText({ arrayBuffer: await blob.arrayBuffer() })
  return r.value as string
}

export async function addDoc(file: File, auditId: number, kind: DocKind) {
  const name = file.name
  const mime = file.type || (name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '')
  let text = '', pages: number | undefined
  const lower = name.toLowerCase()
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
    const r = await pdfText(file); pages = r.pages
    // Sayfa başına çok az metin varsa taranmış PDF'tir: dosyanın kendisi gönderilir
    const chars = r.text.replace(/\[Sayfa \d+\]|\s/g, '').length
    text = chars / Math.max(1, r.pages) < 80 ? '' : r.text
  } else if (lower.endsWith('.docx')) {
    text = await docxText(file)
  } else if (lower.endsWith('.doc')) {
    throw new Error('Eski .doc biçimi okunamıyor; dosyayı Word\'de .docx veya PDF olarak kaydedip yükle.')
  } else if (mime.startsWith('text/') || /\.(txt|md|csv)$/.test(lower)) {
    text = await file.text()
  } else if (!mime.startsWith('image/')) {
    throw new Error('Desteklenen biçimler: PDF, Word (.docx), metin ve fotoğraf.')
  }
  return db.docs.add({ auditId, kind, name, mime: mime || 'application/octet-stream', blob: file, text, pages, createdAt: Date.now() })
}

export const docsFor = async (auditId: number) => {
  const own = await db.docs.where({ auditId }).toArray()
  const global = await db.docs.where({ auditId: 0 }).toArray()
  return [...own, ...global]
}

export const approxTokens = (d: LibDoc) => d.text ? Math.round(d.text.length / 2.5) : (d.pages ?? 1) * 1800

// Dokümanları yapay zekâ için blok listesine çevirir; son dokümana önbellek işareti konur
export async function docBlocks(docs: LibDoc[], kinds?: DocKind[]): Promise<Block[]> {
  const sel = docs.filter(d => !kinds || kinds.includes(d.kind))
  const blocks: Block[] = []
  for (const d of sel) {
    const title = `${KIND_LABEL[d.kind]}: ${d.name}`
    if (d.text) blocks.push({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: d.text }, title })
    else if (d.mime === 'application/pdf') blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await fileToB64(d.blob) }, title })
    else if (d.mime.startsWith('image/')) { blocks.push({ type: 'text', text: title }); blocks.push(await imageBlock(d.blob)) }
  }
  if (blocks.length) blocks[blocks.length - 1] = { ...blocks[blocks.length - 1], cache_control: { type: 'ephemeral' } }
  return blocks
}
