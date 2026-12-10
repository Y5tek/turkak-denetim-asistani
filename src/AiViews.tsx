import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Audit, type DocKind, type Note, type LibDoc } from './db'
import { aiReady, getKey, setKey, getModel, setModel, getMask, setMask, getUsage, MODELS, cleanKey, keyLooksValid } from './ai'
import { addDoc, approxTokens, KIND_LABEL } from './library'
import { docsFor } from './library'
import { generatePrep, savePrep, chatAnswer, readPhotos, readingToText, type PrepOpts } from './features'
import { setJob, useJob } from './jobs'
import { REGISTRY, REGISTRY_CHECKED, clausesFor } from './data'
import { speak, stopSpeaking } from './speech'
import { fmtDate } from './outputs'
import { copy, confirmBox, errMsg } from './ui'

function useBusy() {
  const [busy, setBusy] = useState(false)
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    if (!busy) return
    setSecs(0)
    const t = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [busy])
  return { busy, secs, setBusy }
}

export function NeedKey() {
  return <p className="warn">Yapay zekâ özellikleri için ana ekrandaki <strong>Ayarlar</strong>'dan Anthropic API anahtarını gir.</p>
}

// ---------------- Dokümanlar sekmesi ----------------
export function DocsTab({ audit, toast, goQuestions }: { audit: Audit; toast: (m: string) => void; goQuestions: () => void }) {
  const docs = useLiveQuery(() => docsFor(audit.id!), [audit.id])
  const qCount = useLiveQuery(() => db.questions.where({ auditId: audit.id! }).count(), [audit.id])
  const job = useJob(audit.id!)
  const [kind, setKind] = useState<DocKind>('udk')
  const [global, setGlobal] = useState(false)
  const [loading, setLoading] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const tokens = (docs ?? []).reduce((s, d) => s + approxTokens(d), 0)

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    for (const f of files) {
      setLoading(`${f.name} okunuyor…`)
      try { await addDoc(f, global ? 0 : audit.id!, kind) } catch (err) { toast(`${f.name}: ${errMsg(err)}`) }
    }
    setLoading('')
    if (files.length) toast(`${files.length} dosya eklendi`)
  }

  return (
    <>
      <p className="hint">Kuruluşun TÜRKAK Asist'e yüklediği prosedür, talimat ve formları; kapsamının mevzuatını ve önceki denetim raporlarını buraya ekle. Dosyalar bu cihazda saklanır; yapay zekâ işlemlerinde olduğu gibi gönderilir.</p>
      <div className="docgrid">
        <div className="composer form docup">
          <label>Doküman türü<select value={kind} onChange={e => setKind(e.target.value as DocKind)}>
            {(Object.keys(KIND_LABEL) as DocKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select></label>
          <label className="check"><input type="checkbox" checked={global} onChange={e => setGlobal(e.target.checked)} /> Tüm denetimlerimde kullan (genel kütüphane; mevzuat için uygun)</label>
          <button className="primary" disabled={!!loading} onClick={() => input.current?.click()}>{loading || 'Dosya seç (PDF, Word, fotoğraf)'}</button>
          <input ref={input} type="file" multiple hidden accept=".pdf,.docx,.txt,.md,image/*,application/pdf" onChange={onFiles} />
        </div>
        <section className="box prepbox">
          <h3>Denetim soruları</h3>
          <p className="hint">Yüklediğin dokümanlardan madde madde denetim soruları, önceki raporlardan uyarılar ve F701-034 taslağı Sorular sekmesinde üretilir.</p>
          <p className="hint">{job?.running ? `Sorular üretiliyor: ${job.sorular} soru hazır.` : qCount ? `${qCount} soru ve uyarı var.` : 'Henüz soru üretilmedi.'}</p>
          <button className="primary wide" onClick={goQuestions}>Sorular sekmesine git →</button>
        </section>
      </div>
      <h3 className="sub">Yüklenen dokümanlar</h3>
      {!docs?.length && <p className="muted">Henüz doküman yok.</p>}
      {(Object.keys(KIND_LABEL) as DocKind[]).map(k => {
        const list = (docs ?? []).filter(d => d.kind === k)
        if (!list.length) return null
        return (
          <section key={k}>
            <h3 className="sub">{KIND_LABEL[k]}</h3>
            <ul className="docs">
              {list.map(d => (
                <li key={d.id}>
                  <div><strong>{d.name}</strong><small>{docInfo(d)}</small></div>
                  <button className="link danger" onClick={async () => { if (await confirmBox(`${d.name} kütüphaneden silinsin mi?`)) await db.docs.delete(d.id!) }}>Sil</button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {!!docs?.length && <p className="hint">Toplam yaklaşık {Math.round(tokens / 1000)} bin token. {tokens > 800000 ? 'Bu, yapay zekânın tek seferde okuyabileceği sınıra yakın; gereksiz dokümanları çıkar.' : ''}</p>}
    </>
  )
}

const docInfo = (d: LibDoc) => `${d.pages ? `${d.pages} sayfa · ` : ''}${d.text ? `${Math.round(d.text.length / 1000)} bin karakter` : d.mime === 'application/pdf' ? 'taranmış PDF, görsel olarak okunacak' : 'görsel'}${d.auditId === 0 ? ' · genel kütüphane' : ''}`

// Soru üretimi: sekmeden bağımsız sürer, durumu jobs deposunda tutulur
async function runQuestionJob(audit: Audit, docs: LibDoc[], opts: PrepOpts, toast: (m: string) => void) {
  const id = audit.id!
  setJob(id, { running: true, startedAt: Date.now(), sorular: 0, uyarilar: 0, f034: false, items: [], error: undefined, done: undefined })
  try {
    const r = await generatePrep(audit, docs, opts, pr => setJob(id, pr))
    await savePrep(audit, r, opts)
    let msg = `${r.sorular.length} soru, ${r.uyarilar.length} uyarı kaydedildi.`
    if (opts.with034 && !r.f701_034 && !r.partial) msg += ' F701-034 taslağı gelmedi; yalnızca onu istersen soru sayısını düşürüp tekrar dene.'
    setJob(id, { running: false, items: [], done: r.partial ? `${msg} Bağlantı yarıda kesildi (${r.partial}); gelenler kaydedildi, eksik maddeler için tekrar üretebilirsin.` : msg })
    toast(`${r.sorular.length} soru kaydedildi`)
  } catch (e) {
    setJob(id, { running: false, items: [], error: errMsg(e) })
  }
}

const wideScreen = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches

export function QuestionsTab({ audit, toast, goDocs }: { audit: Audit; toast: (m: string) => void; goDocs: () => void }) {
  const docs = useLiveQuery(() => docsFor(audit.id!), [audit.id])
  const qs = useLiveQuery(() => db.questions.where({ auditId: audit.id! }).toArray(), [audit.id])
  const prepText = useLiveQuery(() => db.reports.where({ auditId: audit.id!, key: 'f701-034' }).first(), [audit.id])
  const job = useJob(audit.id!)
  const [, tick] = useState(0)
  useEffect(() => { if (!job?.running) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t) }, [job?.running])
  const allClauses = clausesFor(audit.std)
  const pk = `prep.${audit.id}`
  const saved = (() => { try { return JSON.parse(localStorage.getItem(pk) || '{}') } catch { return {} } })()
  const [sel, setSel] = useState<string[]>(() => saved.sel ?? allClauses.filter(c => audit.rol !== 'Teknik uzman' || /^[67]\./.test(c.no)).map(c => c.no))
  const [perClause, setPerClause] = useState<number>(saved.perClause ?? 3)
  const [topics, setTopics] = useState<string>(saved.topics ?? '')
  const [with034, setWith034] = useState<boolean>(saved.with034 ?? true)
  const [listOpen, setListOpen] = useState(wideScreen)
  useEffect(() => { try { localStorage.setItem(pk, JSON.stringify({ sel, perClause, topics, with034 })) } catch { /* yok */ } }, [pk, sel, perClause, topics, with034])
  const useDocs = docs ?? []
  const toggle = (no: string) => setSel(s => s.includes(no) ? s.filter(x => x !== no) : [...s, no])
  const preset = (re: RegExp | null) => setSel(re ? allClauses.filter(c => re.test(c.no)).map(c => c.no) : [])
  const qCount = qs?.length ?? 0
  const countFor = (no: string) => (qs ?? []).filter(q => q.clause === no && q.kind === 'soru').length
  const run = async () => {
    if (!sel.length) { toast('En az bir madde seç'); return }
    const existing = (qs ?? []).filter(q => sel.includes(q.clause)).length
    if (existing && !(await confirmBox(`Seçilen maddelerdeki ${existing} mevcut soru ve uyarı yenileriyle değiştirilecek; diğer maddelerinkiler korunur. Devam edilsin mi?`))) return
    runQuestionJob(audit, useDocs, { clauses: sel, perClause, topics, with034 }, toast)
  }
  const secs = job?.running ? Math.round((Date.now() - job.startedAt) / 1000) : 0
  const grouped = allClauses.map(c => ({ c, items: (qs ?? []).filter(q => q.clause === c.no) })).filter(g => g.items.length)
  const live = job?.running ? (job.items ?? []) : []
  const selTitle = sel.length === allClauses.length ? 'tüm maddeler' : sel.length ? `${sel.length} madde seçili` : 'madde seçilmedi'

  return (
    <>
      {!aiReady() && <NeedKey />}
      <div className="qlayout">
        <section className="box clauselist">
          <button className="row-between listhead" onClick={() => setListOpen(o => !o)} aria-expanded={listOpen}>
            <h3>Maddeler <span className="muted">({selTitle})</span></h3><span className="muted">{listOpen ? '▲' : '▼'}</span>
          </button>
          {listOpen && <>
            <div className="row presets">
              <button className="link" onClick={() => preset(/./)}>Tümü</button>
              <button className="link" onClick={() => preset(/^[67]\./)}>Teknik (6-7)</button>
              <button className="link" onClick={() => preset(/^(4|5|8)/)}>Yönetim (4, 5, 8)</button>
              <button className="link" onClick={() => preset(null)}>Hiçbiri</button>
            </div>
            <ul className="cl">
              {allClauses.map(c => { const n = countFor(c.no); return (
                <li key={c.no} className={sel.includes(c.no) ? 'on' : ''}>
                  <label><input type="checkbox" checked={sel.includes(c.no)} onChange={() => toggle(c.no)} />
                    <span className="no">{c.no}</span><span className="ti">{c.title}</span>{n > 0 && <span className="cnt" title="Kayıtlı soru">{n}</span>}</label>
                </li>) })}
            </ul>
          </>}
        </section>

        <div className="qmain">
          <section className="box prepopts">
            <p className="src">{docs === undefined ? <>Dokümanlar okunuyor…</> : useDocs.length
              ? <>Sorular yüklenen <strong>{useDocs.length} dokümandan</strong> üretilir.</>
              : <>Doküman yüklenmedi; sorular standarda göre genel olur.</>}
              {' '}<button className="link" onClick={goDocs}>Dokümanları yönet</button></p>
            <label>Madde başına soru sayısı: <strong>{perClause}</strong><input type="range" min={1} max={10} value={perClause} onChange={e => setPerClause(Number(e.target.value))} /></label>
            <label>Odaklanılacak konular (isteğe bağlı)<input value={topics} onChange={e => setTopics(e.target.value)} placeholder="Örn: ölçüm belirsizliği, numune alma, TMM kalite planı" /></label>
            <label className="check"><input type="checkbox" checked={with034} onChange={e => setWith034(e.target.checked)} /> F701-034 taslağını da yaz</label>
            <div className="genrow">
              <span><strong>{sel.length}</strong> madde × <strong>{perClause}</strong> = yaklaşık <strong>{sel.length * perClause}</strong> soru</span>
              {aiReady() && <button className="primary" disabled={!!job?.running || !sel.length} onClick={run}>{job?.running ? `Üretiliyor… ${job.sorular} soru · ${secs} sn` : 'Soruları oluştur'}</button>}
            </div>
            {job?.running && <p className="hint">{job.sorular || job.uyarilar ? 'Sorular geldikçe aşağıda görünüyor.' : 'Dokümanlar okunuyor; ilk sorular genellikle 20-60 saniyede gelir.'} Başka sekmeye geçebilirsin; bu sayfayı kapatma veya yenileme.</p>}
            {job?.error && <p className="warn">Soru üretilemedi: {job.error}</p>}
            {job?.done && !job.running && <p className="okmsg">{job.done}</p>}
          </section>

          {!!live.length && <section className="box">
            <h3>Gelen sorular <span className="muted">({live.filter(i => i.kind === 'soru').length} soru, {live.filter(i => i.kind === 'uyarı').length} uyarı)</span></h3>
            <ul className="qs">{live.map((i, k) => (
              <li key={k} className={i.kind === 'uyarı' ? 'warnq' : ''}><div className="qtext"><span><strong>{i.madde}</strong> · {i.kind === 'uyarı' ? '⚠ ' : ''}{i.text}</span>{i.beklenen && <p className="exp"><b>Beklenen:</b> {i.beklenen}</p>}{i.dayanak && <small>{i.dayanak}</small>}</div></li>
            ))}</ul>
          </section>}

          {prepText?.text && <section className="box">
            <div className="rowhead row-between"><h3>F701-034 Doküman ve Kayıt Gözden Geçirme taslağı</h3><button className="secondary" onClick={async () => { await copy(prepText.text); toast('F701-034 taslağı kopyalandı') }}>Kopyala</button></div>
            <textarea rows={10} defaultValue={prepText.text} key={String(prepText.id) + prepText.text.length} onBlur={e => db.reports.update(prepText.id!, { text: e.target.value })} />
            <p className="hint">T701-13: bulgular en geç 1 ay içinde portal üzerinden doldurulur.</p>
          </section>}

          <div className="row-between"><h3 className="sub">Kayıtlı sorular ({(qs ?? []).filter(q => q.kind === 'soru').length} soru{(qs ?? []).some(q => q.kind === 'uyarı') ? `, ${(qs ?? []).filter(q => q.kind === 'uyarı').length} uyarı` : ''})</h3>
            {!!qCount && <span className="row">
              <button className="link" onClick={async () => { await copy(grouped.map(g => `${g.c.no} ${g.c.title}\n` + g.items.map(q => `${q.kind === 'uyarı' ? '⚠ ' : '- '}${q.text}${q.dayanak ? ` [${q.dayanak}]` : ''}${q.beklenen ? `\n  Beklenen: ${q.beklenen}` : ''}`).join('\n')).join('\n\n')); toast('Soru listesi kopyalandı') }}>Tümünü kopyala</button>
              <button className="link danger" onClick={async () => { if (await confirmBox('Bu denetimin tüm soru ve uyarıları silinsin mi?')) await db.questions.where({ auditId: audit.id! }).delete() }}>Tümünü sil</button>
            </span>}
          </div>
          {!qCount && <p className="muted">Henüz soru yok. Soldan maddeleri seç ve "Soruları oluştur"a bas.</p>}
          {grouped.map(g => (
            <section key={g.c.no} className="qgroup">
              <h4>{g.c.no} {g.c.title} <span className="muted">({g.items.filter(q => q.kind === 'soru').length} soru{g.items.some(q => q.kind === 'uyarı') ? `, ${g.items.filter(q => q.kind === 'uyarı').length} uyarı` : ''})</span></h4>
              <ClauseQuestions audit={audit} clause={g.c.no} />
            </section>
          ))}
        </div>
      </div>
    </>
  )
}
export function ClauseQuestions({ audit, clause }: { audit: Audit; clause: string }) {
  const qs = useLiveQuery(() => db.questions.where({ auditId: audit.id!, clause }).sortBy('createdAt'), [audit.id, clause])
  const [open, setOpen] = useState<number | null>(null)
  const [ans, setAns] = useState('')
  if (!qs?.length) return null
  return (
    <ul className="qs">
      {qs.map(q => (
        <li key={q.id} className={q.kind === 'uyarı' ? 'warnq' : q.asked ? 'asked' : ''}>
          <div className="qtext">
            <span>{q.kind === 'uyarı' ? '⚠ ' : ''}{q.text}</span>
            {q.beklenen && <p className="exp"><b>Beklenen:</b> {q.beklenen}</p>}
            {q.dayanak && <small>{q.dayanak}</small>}
          </div>
          {q.kind === 'soru' && <div className="row">
            <button className="link" onClick={() => db.questions.update(q.id!, { asked: !q.asked })}>{q.asked ? 'Soruldu ✓' : 'Soruldu'}</button>
            <button className="link" onClick={() => { setOpen(open === q.id ? null : q.id!); setAns('') }}>Cevabı not al</button>
          </div>}
          {open === q.id && <div className="composer">
            <textarea rows={3} value={ans} onChange={e => setAns(e.target.value)} placeholder="Görülen kayıt, cevap, tespit" autoFocus />
            <div className="row"><button className="primary" disabled={!ans.trim()} onClick={async () => {
              await db.notes.add({ auditId: audit.id!, text: `${q.text} → ${ans.trim()}`, source: 'yazı', clause, suggested: clause, confirmed: true, photoIds: [], createdAt: Date.now() })
              await db.questions.update(q.id!, { asked: true }); setOpen(null)
            }}>Not olarak kaydet</button></div>
          </div>}
        </li>
      ))}
    </ul>
  )
}

export function WarningsBanner({ audit }: { audit: Audit }) {
  const ws = useLiveQuery(() => db.questions.where({ auditId: audit.id! }).filter(q => q.kind === 'uyarı').toArray(), [audit.id])
  if (!ws?.length) return null
  return <p className="warn">Önceki raporlardan ve doküman incelemesinden {ws.length} uyarı var; ilgili maddelerin altında ⚠ ile gösteriliyor.</p>
}

// ---------------- Fotoğraf okuma ----------------
export function PhotoRead({ n, audit, toast }: { n: Note; audit: Audit; toast: (m: string) => void }) {
  const { busy, setBusy } = useBusy()
  if (!n.photoIds.length) return null
  if (n.reading) return (
    <div className="reading">
      <small className="muted">Okunan: {n.reading.tur}</small>
      {n.reading.uyarilar.map((u, i) => <p key={i} className="warn">{u}</p>)}
    </div>
  )
  return (
    <button className="secondary small-btn" disabled={busy} onClick={async () => {
      if (!aiReady()) { toast('Önce Ayarlar\'dan API anahtarını gir'); return }
      setBusy(true)
      try {
        const r = await readPhotos(n, audit)
        const add = readingToText(r)
        await db.notes.update(n.id!, { reading: r, text: n.text ? n.text + '\n' + add : add })
        if (r.uyarilar.length) speak(r.uyarilar[0])
      } catch (e) { toast(errMsg(e)) }
      setBusy(false)
    }}>{busy ? 'Okunuyor…' : 'Fotoğrafı oku'}</button>
  )
}

// Basit markdown: kalın, italik, başlık, madde ve numaralı listeler (HTML kaçışlı)
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>')
function mdToHtml(src: string) {
  const out: string[] = []
  let list: 'ul' | 'ol' | null = null
  const close = () => { if (list) { out.push(`</${list}>`); list = null } }
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd()
    let m
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul' } out.push(`<li>${inline(m[1])}</li>`) }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol' } out.push(`<li>${inline(m[1])}</li>`) }
    else if ((m = line.match(/^#{1,6}\s+(.*)$/))) { close(); out.push(`<h4>${inline(m[1])}</h4>`) }
    else if (!line.trim()) { close() }
    else { close(); out.push(`<p>${inline(line)}</p>`) }
  }
  close()
  return out.join('')
}
function Md({ text }: { text: string }) {
  return <div className="md" dangerouslySetInnerHTML={{ __html: mdToHtml(text) }} />
}

// ---------------- Asistan (soru-cevap) ----------------
export function AssistantTab({ audit, toast, pending, clearPending }: { audit: Audit; toast: (m: string) => void; pending?: string; clearPending: () => void }) {
  const msgs = useLiveQuery(() => db.chat.where({ auditId: audit.id! }).sortBy('createdAt'), [audit.id])
  const docs = useLiveQuery(() => docsFor(audit.id!), [audit.id])
  const [q, setQ] = useState('')
  const [live, setLive] = useState('')
  const [busy, setBusy] = useState(false)
  const [readAloud, setReadAloudState] = useState(() => { try { return localStorage.getItem('ai.readAloud') === '1' } catch { return false } })
  const setReadAloud = (on: boolean) => { setReadAloudState(on); try { localStorage.setItem('ai.readAloud', on ? '1' : '0') } catch { /* yok */ } if (!on) stopSpeaking() }
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs?.length, live])

  const send = async (text: string) => {
    if (!text.trim() || busy) return
    if (!aiReady()) { toast('Önce Ayarlar\'dan API anahtarını gir'); return }
    setBusy(true); setQ(''); setLive('…')
    const uid = await db.chat.add({ auditId: audit.id!, role: 'user', text: text.trim(), createdAt: Date.now() })
    try {
      const ans = await chatAnswer(audit, text.trim(), t => setLive(t))
      await db.chat.add({ auditId: audit.id!, role: 'assistant', text: ans, createdAt: Date.now() })
      if (readAloud) speak(ans.replace(/[*#_`]/g, '').slice(0, 1200))
    } catch (e) { await db.chat.delete(uid); toast(errMsg(e)) }
    setLive(''); setBusy(false)
  }
  useEffect(() => { if (pending) { clearPending(); send(pending) } }, [pending]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <p className="hint">Yüklenen {docs?.length ?? 0} doküman ve saha notların üzerinden soru sor. Mikrofon düğmesiyle sesli de sorabilirsin; bu sekmedeyken söylediğin her şey soru olarak gider.</p>
      {!aiReady() && <NeedKey />}
      <ul className="chat">
        {msgs?.map(m => <li key={m.id} className={m.role}>{m.role === 'assistant' ? <Md text={m.text} /> : <pre>{m.text}</pre>}{m.role === 'assistant' && <button className="link" onClick={async () => { await copy(m.text); toast('Kopyalandı') }}>Kopyala</button>}</li>)}
        {live && <li className="assistant"><Md text={live} /></li>}
      </ul>
      <div ref={end} />
      <div className="composer">
        <textarea rows={2} value={q} onChange={e => setQ(e.target.value)} placeholder="Örn: Bu yönetmeliğe göre numune sayısı nasıl belirleniyor?"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(q) } }} />
        <div className="row">
          <label className="check"><input type="checkbox" checked={readAloud} onChange={e => setReadAloud(e.target.checked)} /> Cevabı sesli oku</label>
          {!!msgs?.length && <button className="link danger" onClick={async () => { if (await confirmBox('Sohbet geçmişi silinsin mi?')) await db.chat.where({ auditId: audit.id! }).delete() }}>Temizle</button>}
          <button className="primary" disabled={busy || !q.trim()} onClick={() => send(q)}>{busy ? 'Yanıtlanıyor…' : 'Sor'}</button>
        </div>
      </div>
    </>
  )
}

// ---------------- Ayarlar: yapay zekâ ve doküman sicili ----------------
export function AiSettings({ toast }: { toast: (m: string) => void }) {
  const [key, setK] = useState(getKey())
  const [model, setM] = useState(getModel())
  const [masked, setMasked] = useState(getMask())
  const usage = getUsage()
  return (
    <section className="form">
      <h2>Yapay zekâ</h2>
      <p className="hint">Claude API anahtarını console.anthropic.com adresinden alırsın. Anahtar yalnızca bu cihazda saklanır; her cihaza ayrıca girilir. Kullanım ücreti Anthropic hesabına yazılır.</p>
      <label>Anthropic API anahtarı<input type="password" value={key} onChange={e => setK(e.target.value)} placeholder="sk-ant-…" autoComplete="off" /></label>
      <label>Model<select value={model} onChange={e => setM(e.target.value)}>{MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={masked} onChange={e => setMasked(e.target.checked)} /> Notlarda kuruluş adını ve denetim numaralarını göndermeden önce maskele</label>
      <p className="hint">Maskeleme yalnızca yazdığın notlara uygulanır; yüklenen PDF ve Word dosyaları olduğu gibi gönderilir.</p>
      <button className="primary wide" onClick={() => {
        const k = cleanKey(key)
        if (k && !keyLooksValid(k)) { toast('Yapıştırılan metin bir API anahtarı değil. Anahtar "sk-ant-" ile başlar ve 100 karakterden uzundur.'); return }
        setKey(k); setK(k); setModel(model); setMask(masked); toast(k ? 'Yapay zekâ ayarları kaydedildi' : 'Anahtar silindi')
      }}>Kaydet</button>
      {key && !keyLooksValid(cleanKey(key)) && <p className="warn">Bu bir API anahtarına benzemiyor: "sk-ant-" ile başlamalı.</p>}
      <p className="hint">Bu cihazda şimdiye kadar {usage.calls} istek, tahmini {usage.usd.toFixed(2)} ABD doları.</p>
    </section>
  )
}

export function Registry() {
  return (
    <section>
      <h2>TÜRKAK doküman sicili</h2>
      <p className="hint">Uygulamanın kuralları bu revizyonlara göre yazıldı (son kontrol {fmtDate(REGISTRY_CHECKED)}). TÜRKAK Asist'te revizyon değişirse kuralların güncellenmesi gerekir.</p>
      <ul className="docs">
        {REGISTRY.map(d => <li key={d.code}><div><strong>{d.code} · rev. {d.rev}</strong><small>{d.name}{d.date ? ` · ${fmtDate(d.date)}` : ''}</small></div></li>)}
      </ul>
      <a className="link" href="https://asist.turkak.org.tr/tr/QMS/QMSDocumentsList" target="_blank" rel="noreferrer">TÜRKAK Asist doküman listesini aç</a>
    </section>
  )
}
