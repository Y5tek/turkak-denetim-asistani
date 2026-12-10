// Bas-konuş ses tanıma (Web Speech API) ve sesli okuma.
// Not: Chrome'un konuşma tanıması sesi genellikle Google sunucularında işler.

type Rec = {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void; abort(): void
  onresult: ((e: any) => void) | null
  onerror: ((e: any) => void) | null
  onend: (() => void) | null
}

export const speechSupported = () =>
  typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)

export function createRecognizer(onText: (finalText: string, interim: string) => void, onEnd: (err?: string) => void) {
  const C = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const r: Rec = new C()
  r.lang = 'tr-TR'
  r.continuous = true
  r.interimResults = true
  let finalText = ''
  let error: string | undefined
  r.onresult = (e: any) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) finalText += (finalText ? ' ' : '') + res[0].transcript.trim()
      else interim += res[0].transcript
    }
    onText(finalText, interim)
  }
  r.onerror = (e: any) => { error = e.error }
  r.onend = () => onEnd(error)
  return r
}

const ttsEvent = (on: boolean) => window.dispatchEvent(new CustomEvent('tts', { detail: on }))
export function speak(text: string) {
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'tr-TR'
    u.onend = () => ttsEvent(false)
    u.onerror = () => ttsEvent(false)
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
    ttsEvent(true)
  } catch { /* sesli okuma yoksa sessiz geç */ }
}
export function stopSpeaking() {
  try { speechSynthesis.cancel() } catch { /* yok */ }
  ttsEvent(false)
}

export type Intent =
  | { kind: 'missing' }
  | { kind: 'closing' }
  | { kind: 'clause'; no: string }
  | { kind: 'status'; durum: 'Y' | 'YD' | 'UD'; reason?: string }
  | { kind: 'finding'; tip: 'Uygunsuzluk' | 'Gözlem'; text: string }
  | { kind: 'photo' }
  | { kind: 'ask'; text: string }
  | { kind: 'note'; text: string }

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim()

// Sayıları konuşma biçiminden madde numarasına çevirir: "yedi nokta iki" -> 7.2
const NUM: Record<string, string> = { sıfır: '0', bir: '1', iki: '2', üç: '3', dört: '4', beş: '5', altı: '6', yedi: '7', sekiz: '8', dokuz: '9', on: '10', onbir: '11', 'on bir': '11' }
export function spokenClause(s: string): string | undefined {
  const t = norm(s).replace(/on bir/g, 'onbir')
  const m = t.match(/(\d+)\s*(?:\.|nokta|,)?\s*(\d+)?/)
  if (m) return m[2] ? `${m[1]}.${m[2]}` : m[1]
  const words = t.split(' ').map(w => NUM[w] ?? (w === 'nokta' ? '.' : '')).join('')
  const w = words.replace(/\.+/g, '.').replace(/^\.|\.$/g, '')
  return /^\d+(\.\d+)?$/.test(w) ? w : undefined
}

export function parseIntent(raw: string): Intent {
  const t = norm(raw)
  if (/eksik madde/.test(t)) return { kind: 'missing' }
  if (/kapanış özet/.test(t)) return { kind: 'closing' }
  if (/^(fotoğraf|foto) (çek|ekle)/.test(t)) return { kind: 'photo' }
  const q = raw.match(/^\s*(?:soru|asistana sor|sor)[:,]?\s+(.+)$/i)
  if (q) return { kind: 'ask', text: q[1] }
  let m = t.match(/^(?:bu not|madde|bu)\s+(.+?)\s*(?:için|maddesi|maddesine)?$/)
  if (m && /^(bu not|madde)/.test(t)) { const no = spokenClause(m[1]); if (no) return { kind: 'clause', no } }
  m = t.match(/^hayır\s+(.+)$/)
  if (m) { const no = spokenClause(m[1]); if (no) return { kind: 'clause', no } }
  if (/^(bunu )?yeterli değil/.test(t)) return { kind: 'status', durum: 'YD', reason: raw.replace(/^.*?yeterli değil[,:]?\s*(çünkü)?\s*/i, '') }
  if (/^(bunu )?yeterli( say)?$/.test(t)) return { kind: 'status', durum: 'Y' }
  if (/^uygulanabilir değil$/.test(t)) return { kind: 'status', durum: 'UD' }
  m = raw.match(/^\s*uygunsuzluk(?:\s+yaz)?[:,]?\s*(.+)$/i)
  if (m) return { kind: 'finding', tip: 'Uygunsuzluk', text: m[1] }
  m = raw.match(/^\s*gözlem(?:\s+ekle)?[:,]?\s*(.+)$/i)
  if (m) return { kind: 'finding', tip: 'Gözlem', text: m[1] }
  m = raw.match(/^\s*not al[:,]?\s*(.+)$/i)
  return { kind: 'note', text: m ? m[1] : raw.trim() }
}
