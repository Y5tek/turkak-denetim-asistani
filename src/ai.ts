// Claude API istemcisi. Anahtar yalnızca bu cihazda (localStorage) durur.
import type { Audit } from './db'

export const MODELS = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (önerilen: hızlı ve güçlü)', inp: 2, out: 10, cache: 0.05 },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (en kapsamlı, daha yavaş)', inp: 4, out: 20, cache: 0.05 },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (en hızlı, en ucuz)', inp: 0.1, out: 0.5, cache: 0.1 },
]
const API = 'https://api.anthropic.com/v1/messages'
const VERSION = '2026-10-21'

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* yok */ } },
}
export const getKey = () => ls.get('ai.key')
export const cleanKey = (k: string) => k.replace(/\s+/g, '').replace(/[^\x21-\x7e]/g, '')
export const keyLooksValid = (k: string) => /^sk-ant-[\x21-\x7e]{20,}$/.test(k)
export const setKey = (k: string) => ls.set('ai.key', cleanKey(k))
export const getModel = () => ls.get('ai.model') || MODELS[0].id
export const setModel = (m: string) => ls.set('ai.model', m)
export const getMask = () => ls.get('ai.mask') !== '0'
export const setMask = (on: boolean) => ls.set('ai.mask', on ? '1' : '0')
export const aiReady = () => !!getKey()

export function getUsage() {
  try { return JSON.parse(ls.get('ai.usage') || '{"usd":0,"calls":0}') as { usd: number; calls: number } } catch { return { usd: 0, calls: 0 } }
}
function addUsage(model: string, u: any) {
  const m = MODELS.find(x => x.id === model) ?? MODELS[0]
  const inTok = (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) * 1.25
  const cacheTok = u?.cache_read_input_tokens ?? 0
  const usd = (inTok * m.inp + cacheTok * m.inp * m.cache + (u?.output_tokens ?? 0) * m.out) / 1e6
  const cur = getUsage()
  ls.set('ai.usage', JSON.stringify({ usd: cur.usd + usd, calls: cur.calls + 1 }))
  return usd
}

export type Block = Record<string, unknown>

export class AiError extends Error {}

function headers() {
  const key = getKey()
  if (!key) throw new AiError('Yapay zekâ için önce Ayarlar\'dan Anthropic API anahtarını gir.')
  if (!keyLooksValid(key)) throw new AiError('Ayarlar\'daki API anahtarı geçerli görünmüyor ("sk-ant-" ile başlamalı). Anahtarı yeniden yapıştır.')
  return {
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': VERSION,
    'anthropic-dangerous-direct-browser-access': 'true',
  }
}

async function errorText(res: Response) {
  let msg = `${res.status}`
  try { const j = await res.json(); msg = j?.error?.message ?? msg } catch { /* yok */ }
  if (res.status === 401) return 'API anahtarı geçersiz.'
  if (res.status === 429) return 'Çok sık istek veya kota sınırı: biraz bekleyip tekrar dene.'
  if (res.status === 529 || res.status >= 500) return 'Claude şu an yoğun; biraz sonra tekrar dene.'
  return 'Yapay zekâ hatası: ' + msg
}

export interface AskOpts { system: string; blocks: Block[]; maxTokens?: number; model?: string; history?: { role: 'user' | 'assistant'; text: string }[] }

function body(o: AskOpts, stream = false) {
  const msgs: unknown[] = (o.history ?? []).map(h => ({ role: h.role, content: h.text }))
  // Dokümanlar ilk kullanıcı mesajında; sohbet geçmişi varsa en başa koyulur ki önbellek tutsun
  if (msgs.length) {
    const first = msgs[0] as { role: string; content: unknown }
    msgs[0] = { role: first.role, content: [...o.blocks.slice(0, -1), { type: 'text', text: String(first.content) }] }
    msgs.push({ role: 'user', content: [o.blocks[o.blocks.length - 1]] })
  } else msgs.push({ role: 'user', content: o.blocks })
  return JSON.stringify({ model: o.model ?? getModel(), max_tokens: o.maxTokens ?? 4096, system: o.system, messages: msgs, ...(stream ? { stream: true } : {}) })
}

export async function ask(o: AskOpts): Promise<string> {
  if (!navigator.onLine) throw new AiError('İnternet yok. Yapay zekâ özellikleri bağlantı gelince çalışır.')
  const res = await fetch(API, { method: 'POST', headers: headers(), body: body(o) })
  if (!res.ok) throw new AiError(await errorText(res))
  const j = await res.json()
  addUsage(j.model ?? getModel(), j.usage)
  const text = (j.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
  if (j.stop_reason === 'max_tokens') return text + '\n[Yanıt uzunluk sınırında kesildi]'
  return text
}

export async function askStream(o: AskOpts, onDelta: (full: string) => void): Promise<string> {
  if (!navigator.onLine) throw new AiError('İnternet yok. Yapay zekâ özellikleri bağlantı gelince çalışır.')
  const res = await fetch(API, { method: 'POST', headers: headers(), body: body(o, true) })
  if (!res.ok || !res.body) throw new AiError(await errorText(res))
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = '', full = '', usage: any = {}, model = o.model ?? getModel()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2)
      const line = chunk.split('\n').find(l => l.startsWith('data:'))
      if (!line) continue
      try {
        const ev = JSON.parse(line.slice(5))
        if (ev.type === 'message_start') { usage = { ...ev.message?.usage }; model = ev.message?.model ?? model }
        if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { full += ev.delta.text; onDelta(full) }
        if (ev.type === 'message_delta' && ev.usage) usage = { ...usage, ...ev.usage }
        if (ev.type === 'error') throw new AiError('Yapay zekâ hatası: ' + (ev.error?.message ?? ''))
      } catch (e) { if (e instanceof AiError) throw e }
    }
  }
  addUsage(model, usage)
  return full
}

// Yanıttaki ilk JSON nesnesini çıkarır
export function parseJson<T>(text: string): T {
  const s = text.replace(/```(?:json)?/g, '')
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a < 0 || b < a) throw new AiError('Yapay zekâ beklenen biçimde cevap vermedi; tekrar dene.')
  return JSON.parse(s.slice(a, b + 1)) as T
}

// Not metinlerinde kuruluşu tanıtan bilgileri maskeler
export function mask(text: string, audit: Audit) {
  if (!getMask()) return text
  let t = text
  const reps: [string, string][] = [[audit.udk, '[KURULUŞ]'], [audit.denetimNo, '[DENETİM NO]'], [audit.dosyaNo, '[DOSYA NO]'], [audit.lokasyon, '[LOKASYON]']]
  for (const [a, b] of reps) if (a && a.trim().length > 2) t = t.split(a.trim()).join(b)
  const firstWord = audit.udk?.trim().split(/\s+/)[0]
  if (firstWord && firstWord.length > 3) t = t.replace(new RegExp(firstWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[KURULUŞ]')
  return t
}

export const fileToB64 = (blob: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1] ?? '')
  r.onerror = () => no(r.error)
  r.readAsDataURL(blob)
})

// Fotoğrafı yapay zekâya göndermeden önce küçültür (uzun kenar 1600 px)
export async function imageBlock(blob: Blob): Promise<Block> {
  try {
    const bmp = await createImageBitmap(blob)
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const data = c.toDataURL('image/jpeg', 0.85).split(',')[1]
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }
  } catch {
    return { type: 'image', source: { type: 'base64', media_type: blob.type || 'image/jpeg', data: await fileToB64(blob) } }
  }
}

export const SYSTEM_BASE = `Sen TÜRKAK (Türk Akreditasyon Kurumu) akreditasyon denetimlerinde çalışan deneyimli bir baş denetçi ve teknik uzmansın. TS EN ISO/IEC 17025:2017 ve TS EN ISO/IEC 17020:2012 standartlarını, TÜRKAK dokümanlarını (P701, T701-13, R20-43, R50-01, R10-12 vb.) ve ILAC/EA rehberlerini iyi bilirsin. Kullanıcı, sahada denetim yapan bir TÜRKAK denetçisi veya teknik uzmanıdır.
Kurallar:
- Türkçe, kısa ve net yaz.
- Sana verilen dokümanlara dayan; atıf yaparken doküman adını ve madde/bölüm numarasını ver. Dokümanlarda olmayan bir şeyi uydurma; yoksa "verilen dokümanlarda bulunmuyor" de ve genel bilgini ayrıca belirt.
- Denetçi, denetlenen kuruluşa uygunsuzluğun çözümüne yönelik telkin veya danışmanlık yapamaz (T701-13). Bu yüzden kuruluşa yönelik çözüm önerisi yazma; denetçiye neyin sorgulanacağını ve hangi şartın karşılanmadığını söyle.
- Uygunsuzluk sınıfı: ölçüm/deney/muayene sonucunu doğrudan etkiliyorsa önemli, etkilemiyorsa küçük. Gözlem, standart şartları dışında iyileştirme fırsatıdır.`
