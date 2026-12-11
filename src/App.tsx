import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteAudit, type Audit, type Method, type Note, type Finding, type Durum } from './db'
import { AUDIT_TYPES, ROLES, clausesFor, suggestClause, type Std } from './data'
import { createRecognizer, speechSupported, speak, parseIntent, stopSpeaking } from './speech'
import {
  buildRows, exportForm, reportTexts, closingSummary, findingText, deadlines, exportIcs,
  exportBackup, importBackup, shareBackup, canShareFiles, fmtDate, todayIso, type RowView,
} from './outputs'
import { copy, confirmBox, errMsg } from './ui'
import { aiReady } from './ai'
import { draftFinding, polishClause, draftResultReport, setReport } from './features'
import { DocsTab, QuestionsTab, AssistantTab, ClauseQuestions, WarningsBanner, PhotoRead, AiSettings, Registry, NeedKey } from './AiViews'

type View = { name: 'list' } | { name: 'new' } | { name: 'settings' } | { name: 'audit'; id: number }
type Tab = 'notlar' | 'kontrol' | 'formlar' | 'bulgular' | 'rapor' | 'dokumanlar' | 'sorular' | 'asistan' | 'sureler'

function useToast() {
  const [msg, setMsg] = useState('')
  const t = useRef<number>(0)
  const show = (m: string) => { setMsg(m); clearTimeout(t.current); t.current = window.setTimeout(() => setMsg(''), 3500) }
  return { msg, show }
}

export default function App() {
  const [view, setView] = useState<View>(() => {
    try { const v = JSON.parse(localStorage.getItem('view') || ''); if (v?.name) return v } catch { /* yok */ }
    return { name: 'list' }
  })
  useEffect(() => { try { localStorage.setItem('view', JSON.stringify(view)) } catch { /* yok */ } }, [view])
  const toast = useToast()
  const [talking, setTalking] = useState(false)
  useEffect(() => {
    const h = (e: Event) => setTalking(!!(e as CustomEvent).detail)
    window.addEventListener('tts', h)
    return () => window.removeEventListener('tts', h)
  }, [])
  return (
    <div className="app">
      {talking && <button className="stoptts" onClick={stopSpeaking}>■ Sesi durdur</button>}
      {view.name === 'list' && <AuditList go={setView} />}
      {view.name === 'new' && <AuditForm go={setView} />}
      {view.name === 'settings' && <Settings go={setView} toast={toast.show} />}
      {view.name === 'audit' && <AuditView id={view.id} go={setView} toast={toast.show} />}
      {toast.msg && <div className="toast" role="status">{toast.msg}</div>}
    </div>
  )
}

function AuditList({ go }: { go: (v: View) => void }) {
  const audits = useLiveQuery(() => db.audits.orderBy('createdAt').reverse().toArray(), [])
  return (
    <>
      <header className="top">
        <h1>Denetimlerim</h1>
        <button className="ghost" onClick={() => go({ name: 'settings' })}>Ayarlar</button>
      </header>
      <main className="pad">
        <button className="primary wide" onClick={() => go({ name: 'new' })}>+ Yeni denetim</button>
        {audits && audits.length === 0 && <p className="empty">Henüz denetim yok. Yeni bir denetim başlatarak not almaya başlayabilirsin.</p>}
        <ul className="cards">
          {audits?.map(a => (
            <li key={a.id}><button className="card" onClick={() => go({ name: 'audit', id: a.id! })}>
              <strong>{a.udk || 'Adsız kuruluş'}</strong>
              <span>{a.tur} · ISO/IEC {a.std} · {a.rol}</span>
              <span className="muted">{fmtDate(a.baslangic)}{a.denetimNo ? ` · Denetim no ${a.denetimNo}` : ''}</span>
            </button></li>
          ))}
        </ul>
      </main>
    </>
  )
}

function AuditForm({ go, audit }: { go: (v: View) => void; audit?: Audit }) {
  const [f, setF] = useState<Audit>(audit ?? {
    udk: '', dosyaNo: '', denetimNo: '', tur: AUDIT_TYPES[1], std: '17025', rol: ROLES[2], baslangic: todayIso(), bitis: todayIso(),
    lokasyon: '', kapsam: '', denetci: localStorage.getItem('denetci') ?? '', createdAt: Date.now(),
  })
  const set = (k: keyof Audit) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try { localStorage.setItem('denetci', f.denetci) } catch { /* yok */ }
    if (audit?.id) { await db.audits.put(f); go({ name: 'audit', id: audit.id }) }
    else { const id = await db.audits.add(f); go({ name: 'audit', id }) }
  }
  return (
    <>
      <header className="top"><button className="ghost" onClick={() => go(audit?.id ? { name: 'audit', id: audit.id } : { name: 'list' })}>‹ Geri</button><h1>{audit ? 'Denetim bilgileri' : 'Yeni denetim'}</h1></header>
      <form className="pad form" onSubmit={save}>
        <label>Kuruluş (UDK) adı<input value={f.udk} onChange={set('udk')} required /></label>
        <div className="two">
          <label>Standart<select value={f.std} onChange={set('std')} disabled={!!audit}><option value="17025">ISO/IEC 17025 (laboratuvar)</option><option value="17020">ISO/IEC 17020 (muayene)</option></select></label>
          <label>Rolüm<select value={f.rol} onChange={set('rol')}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></label>
        </div>
        <label>Denetim türü<select value={f.tur} onChange={set('tur')}>{AUDIT_TYPES.map(r => <option key={r}>{r}</option>)}</select></label>
        <div className="two">
          <label>Dosya no<input value={f.dosyaNo} onChange={set('dosyaNo')} inputMode="numeric" /></label>
          <label>Denetim no<input value={f.denetimNo} onChange={set('denetimNo')} inputMode="numeric" /></label>
        </div>
        <div className="two">
          <label>Başlangıç<input type="date" value={f.baslangic} onChange={set('baslangic')} /></label>
          <label>Bitiş<input type="date" value={f.bitis} onChange={set('bitis')} /></label>
        </div>
        <label>Denetlenen lokasyon<input value={f.lokasyon} onChange={set('lokasyon')} /></label>
        <label>Bana atanan kapsam<textarea value={f.kapsam} onChange={set('kapsam')} rows={2} /></label>
        <label>Adım soyadım (formlara yazılır)<input value={f.denetci} onChange={set('denetci')} /></label>
        <button className="primary wide" type="submit">Kaydet</button>
      </form>
    </>
  )
}

function AuditView({ id, go, toast }: { id: number; go: (v: View) => void; toast: (m: string) => void }) {
  const audit = useLiveQuery(() => db.audits.get(id), [id])
  const [tab, setTab] = useState<Tab>('notlar')
  const [editing, setEditing] = useState(false)
  const [methodId, setMethodId] = useState<number | undefined>()
  const [live, setLive] = useState('')
  const [pendingQ, setPendingQ] = useState<string | undefined>()
  const [listening, setListening] = useState(false)
  const recRef = useRef<ReturnType<typeof createRecognizer> | null>(null)
  const textRef = useRef('')
  const photoInput = useRef<HTMLInputElement>(null)

  if (audit === undefined) return null
  if (!audit) return <main className="pad"><p>Denetim bulunamadı.</p><button onClick={() => go({ name: 'list' })}>Listeye dön</button></main>
  if (editing) return <AuditForm audit={audit} go={() => setEditing(false)} />

  const addNote = async (text: string, source: Note['source'], photoIds: number[] = []) => {
    const suggested = text ? suggestClause(audit.std, text) : undefined
    const nid = await db.notes.add({ auditId: id, methodId, text, source, suggested, clause: undefined, confirmed: false, photoIds, createdAt: Date.now() })
    return { nid, suggested }
  }

  const handleVoice = async (raw: string) => {
    if (!raw.trim()) return
    if (tab === 'asistan') { setPendingQ(raw.trim()); return }
    const it = parseIntent(raw)
    const lastNote = async () => (await db.notes.where({ auditId: id }).sortBy('createdAt')).pop()
    switch (it.kind) {
      case 'missing': {
        const miss = await missingClauses(audit)
        speak(miss.length ? `Not alınmamış ${miss.length} madde var: ${miss.slice(0, 8).map(c => c.no).join(', ')}` : 'Tüm maddelerde not var.')
        setTab('kontrol'); break
      }
      case 'closing': setTab('bulgular'); speak('Kapanış özeti bulgular sekmesinde.'); break
      case 'ask': setTab('asistan'); setPendingQ(it.text); break
      case 'photo': photoInput.current?.click(); break
      case 'clause': {
        const n = await lastNote()
        if (n) { await db.notes.update(n.id!, { clause: it.no, confirmed: true }); speak(`Son not ${it.no} maddesine bağlandı.`); toast(`Son not → madde ${it.no}`) }
        break
      }
      case 'status': {
        const n = await lastNote()
        if (!n?.methodId || !n.clause) { speak('Önce bir metot seçip maddesi onaylanmış bir not alın.'); break }
        const views = await buildRows(audit, (await db.methods.get(n.methodId))!)
        const v = views.find(v => v.row.clause === n.clause)
        if (!v) { speak('Bu madde formda yok.'); break }
        if (it.durum === 'YD' && !it.reason && !v.text) { speak('Yeterli değil için gerekçe söyleyin.'); break }
        await setRow(n.methodId, v.row.key, { durum: it.durum, ...(it.reason ? { text: (v.text ? v.text + '\n' : '') + 'Gerekçe: ' + it.reason } : {}) })
        speak(`${v.row.label.split('(')[0]} ${it.durum === 'Y' ? 'yeterli' : it.durum === 'YD' ? 'yeterli değil' : 'uygulanabilir değil'} olarak işaretlendi.`)
        break
      }
      case 'finding': {
        const clause = suggestClause(audit.std, it.text) ?? ''
        await db.findings.add({ auditId: id, tip: it.tip, clause, sart: clause ? stdName(audit.std) + ' madde ' + clause : '', ifade: it.text, delil: '', createdAt: Date.now() })
        speak(`${it.tip} taslağı eklendi${clause ? ', önerilen madde ' + clause : ''}. Sınıfını bulgular sekmesinde seçin.`)
        setTab('bulgular'); break
      }
      case 'note': {
        const { suggested } = await addNote(it.text, 'ses')
        toast(suggested ? `Not eklendi · öneri: madde ${suggested}` : 'Not eklendi')
        setTab('notlar')
      }
    }
  }

  const startRec = () => {
    if (!speechSupported()) { toast('Bu tarayıcı ses tanımayı desteklemiyor; klavyenin mikrofonunu kullanabilirsin.'); return }
    if (recRef.current) return
    textRef.current = ''
    const r = createRecognizer((fin, interim) => { textRef.current = fin; setLive((fin + ' ' + interim).trim()) }, async err => {
      recRef.current = null; setListening(false)
      const t = textRef.current; setLive('')
      if (err && err !== 'no-speech' && err !== 'aborted') toast('Ses tanıma hatası: ' + err)
      await handleVoice(t)
    })
    recRef.current = r; setListening(true)
    try { r.start() } catch { recRef.current = null; setListening(false) }
  }
  const stopRec = () => { recRef.current?.stop() }

  const onPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    const ids: number[] = []
    for (const file of files) ids.push(await db.photos.add({ auditId: id, blob: file, createdAt: Date.now() }))
    await addNote('', 'foto', ids)
    e.target.value = ''
    toast(`${ids.length} fotoğraf eklendi; nota açıklama yazabilirsin`)
    setTab('notlar')
  }

  return (
    <>
      <div className="sticky">
      <header className="top">
        <button className="ghost" onClick={() => go({ name: 'list' })} aria-label="Denetimlere dön">‹</button>
        <div className="title"><h1>{audit.udk || 'Adsız kuruluş'}</h1><span className="muted">ISO/IEC {audit.std} · {audit.tur}</span></div>
        <button className="ghost" onClick={() => setEditing(true)}>Bilgiler</button>
      </header>
      <nav className="tabs">
        {([['notlar', 'Notlar'], ['kontrol', 'Kontrol'], ['formlar', 'Formlar'], ['bulgular', 'Bulgular'], ['rapor', 'Rapor'], ['dokumanlar', 'Dokümanlar'], ['sorular', 'Sorular'], ['asistan', 'Asistan'], ['sureler', 'Süreler']] as [Tab, string][]).map(([k, l]) =>
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </nav>
      </div>
      <main className="pad withmic">
        {tab === 'notlar' && <NotesTab audit={audit} methodId={methodId} setMethodId={setMethodId} addNote={addNote} onPhotoClick={() => photoInput.current?.click()} toast={toast} />}
        {tab === 'kontrol' && <ChecklistTab audit={audit} />}
        {tab === 'formlar' && <FormsTab audit={audit} toast={toast} />}
        {tab === 'bulgular' && <FindingsTab audit={audit} toast={toast} />}
        {tab === 'rapor' && <ReportTab audit={audit} toast={toast} />}
        {tab === 'dokumanlar' && <DocsTab audit={audit} toast={toast} goQuestions={() => setTab('sorular')} />}
        {tab === 'sorular' && <QuestionsTab audit={audit} toast={toast} goDocs={() => setTab('dokumanlar')} />}
        {tab === 'asistan' && <AssistantTab audit={audit} toast={toast} pending={pendingQ} clearPending={() => setPendingQ(undefined)} />}
        {tab === 'sureler' && <DeadlinesTab audit={audit} />}
        <div className="danger-zone">
          <button className="link danger" onClick={async () => { if (await confirmBox('Bu denetim ve tüm notları kalıcı olarak silinsin mi?')) { await deleteAudit(id); go({ name: 'list' }) } }}>Denetimi sil</button>
        </div>
      </main>
      <input ref={photoInput} type="file" accept="image/*" capture="environment" multiple hidden onChange={onPhotos} />
      {live && <div className="live">{live}</div>}
      <button className={'mic' + (listening ? ' on' : '')} aria-label="Basılı tut ve konuş"
        onPointerDown={e => { e.preventDefault(); startRec() }} onPointerUp={stopRec} onPointerLeave={() => listening && stopRec()} onContextMenu={e => e.preventDefault()}>
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2Z" /></svg>
        <span>{listening ? 'Dinliyorum' : 'Bas, konuş'}</span>
      </button>
    </>
  )
}

const stdName = (s: Std) => (s === '17025' ? 'TS EN ISO/IEC 17025:2017' : 'TS EN ISO/IEC 17020:2012')


async function setRow(methodId: number, rowKey: number, patch: { durum?: Durum; text?: string }) {
  const ex = await db.rows.where({ methodId, rowKey }).first()
  if (ex) await db.rows.update(ex.id!, patch)
  else await db.rows.add({ methodId, rowKey, durum: patch.durum ?? '', text: patch.text })
}

async function missingClauses(audit: Audit) {
  const notes = await db.notes.where({ auditId: audit.id! }).toArray()
  const marks = await db.marks.where({ auditId: audit.id! }).toArray()
  const tech = audit.rol === 'Teknik uzman'
  return clausesFor(audit.std).filter(c =>
    (!tech || /^[67]\./.test(c.no)) && !marks.find(m => m.clause === c.no && m.ud) && !notes.some(n => n.confirmed && n.clause === c.no))
}

function MethodPicker({ audit, value, onChange }: { audit: Audit; value?: number; onChange: (v?: number) => void }) {
  const methods = useLiveQuery(() => db.methods.where({ auditId: audit.id! }).toArray(), [audit.id])
  return (
    <label className="inline">{audit.std === '17025' ? 'Metot' : 'Tanık faaliyet'}
      <select value={value ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">Genel (metottan bağımsız)</option>
        {methods?.map(m => <option key={m.id} value={m.id}>{m.no ? m.no + ' – ' : ''}{m.ad}</option>)}
      </select>
    </label>
  )
}

function NotesTab({ audit, methodId, setMethodId, addNote, onPhotoClick, toast }: {
  audit: Audit; methodId?: number; setMethodId: (v?: number) => void
  addNote: (t: string, s: Note['source'], p?: number[]) => Promise<unknown>; onPhotoClick: () => void; toast: (m: string) => void
}) {
  const [text, setText] = useState('')
  const notes = useLiveQuery(() => db.notes.where({ auditId: audit.id! }).reverse().sortBy('createdAt'), [audit.id])
  const methods = useLiveQuery(() => db.methods.where({ auditId: audit.id! }).toArray(), [audit.id])
  const pending = notes?.filter(n => !n.confirmed && n.text).length ?? 0
  return (
    <>
      <MethodPicker audit={audit} value={methodId} onChange={setMethodId} />
      <div className="composer">
        <textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Notunu yaz ya da aşağıdaki düğmeye basılı tutup konuş" />
        <div className="row">
          <button className="secondary" onClick={onPhotoClick}>Fotoğraf</button>
          <button className="primary" disabled={!text.trim()} onClick={async () => { await addNote(text.trim(), 'yazı'); setText('') }}>Not ekle</button>
        </div>
      </div>
      {pending > 0 && <p className="hint">{pending} notun maddesi onay bekliyor. Önerilen maddeyi onayla ya da değiştir.</p>}
      <ul className="notes">
        {notes?.map(n => <NoteItem key={n.id} n={n} audit={audit} methods={methods ?? []} toast={toast} />)}
      </ul>
      {notes?.length === 0 && <p className="empty">Henüz not yok.</p>}
    </>
  )
}

function NoteItem({ n, audit, methods, toast }: { n: Note; audit: Audit; methods: Method[]; toast: (m: string) => void }) {
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState(n.text)
  const photos = useLiveQuery(() => db.photos.where('id').anyOf(n.photoIds).toArray(), [n.photoIds.join(',')])
  const urls = useMemo(() => photos?.map(p => URL.createObjectURL(p.blob)) ?? [], [photos])
  useEffect(() => () => urls.forEach(u => URL.revokeObjectURL(u)), [urls])
  const clauses = clausesFor(audit.std)
  const m = methods.find(x => x.id === n.methodId)
  const cl = clauses.find(c => c.no === (n.clause ?? n.suggested))
  return (
    <li className={'note' + (n.confirmed ? '' : ' unconfirmed')}>
      <div className="meta">
        <span>{new Date(n.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} · {n.source}</span>
        {m && <span className="chip">{m.no || m.ad}</span>}
      </div>
      {edit ? (
        <div className="composer">
          <textarea value={text} onChange={e => setText(e.target.value)} rows={3} />
          <div className="row">
            <button className="secondary" onClick={() => { setText(n.text); setEdit(false) }}>Vazgeç</button>
            <button className="primary" onClick={async () => {
              const suggested = n.confirmed ? n.suggested : suggestClause(audit.std, text)
              await db.notes.update(n.id!, { text, suggested }); setEdit(false)
            }}>Kaydet</button>
          </div>
        </div>
      ) : <p className="text" onClick={() => setEdit(true)}>{n.text || <em className="muted">Açıklama eklemek için dokun</em>}</p>}
      {urls.length > 0 && <div className="thumbs">{urls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Fotoğraf delili" /></a>)}</div>}
      <PhotoRead n={n} audit={audit} toast={toast} />
      <div className="clause">
        <select value={n.clause ?? n.suggested ?? ''} onChange={e => db.notes.update(n.id!, { clause: e.target.value || undefined, confirmed: !!e.target.value })}>
          <option value="">Madde seç</option>
          {clauses.map(c => <option key={c.no} value={c.no}>{c.no} {c.title}</option>)}
        </select>
        {!n.confirmed && n.suggested && <button className="ok" onClick={() => db.notes.update(n.id!, { clause: n.suggested, confirmed: true })}>Öneriyi onayla</button>}
        {n.confirmed && <span className="ok-mark" title={cl?.title}>✓ Onaylı</span>}
        <select className="small" value={n.methodId ?? ''} onChange={e => db.notes.update(n.id!, { methodId: e.target.value ? Number(e.target.value) : undefined })} aria-label="Metot">
          <option value="">Genel</option>
          {methods.map(x => <option key={x.id} value={x.id}>{x.no || x.ad}</option>)}
        </select>
        <button className="link danger" onClick={async () => { if (await confirmBox('Not silinsin mi?')) { await db.photos.bulkDelete(n.photoIds); await db.notes.delete(n.id!) } }}>Sil</button>
      </div>
    </li>
  )
}

function ChecklistTab({ audit }: { audit: Audit }) {
  const notes = useLiveQuery(() => db.notes.where({ auditId: audit.id! }).toArray(), [audit.id])
  const marks = useLiveQuery(() => db.marks.where({ auditId: audit.id! }).toArray(), [audit.id])
  const [onlyTech, setOnlyTech] = useState(audit.rol === 'Teknik uzman')
  const [open, setOpen] = useState<string[]>([])
  const flip = (no: string) => setOpen(o => o.includes(no) ? o.filter(x => x !== no) : [...o, no])
  const list = clausesFor(audit.std).filter(c => !onlyTech || /^[67]\./.test(c.no))
  const count = (no: string) => notes?.filter(n => n.confirmed && n.clause === no).length ?? 0
  const isUd = (no: string) => !!marks?.find(m => m.clause === no && m.ud)
  const missing = list.filter(c => !count(c.no) && !isUd(c.no))
  const toggleUd = async (no: string) => {
    const ex = await db.marks.where({ auditId: audit.id!, clause: no }).first()
    if (ex) await db.marks.update(ex.id!, { ud: !ex.ud }); else await db.marks.add({ auditId: audit.id!, clause: no, ud: true })
  }
  return (
    <>
      <div className="summary">
        <strong>{missing.length}</strong> maddede henüz onaylanmış not yok
        <button className="secondary" onClick={() => speak(missing.length ? `Eksik maddeler: ${missing.map(c => c.no + ' ' + c.title).join('. ')}` : 'Eksik madde yok.')}>Sesli oku</button>
      </div>
      <WarningsBanner audit={audit} />
      <label className="check"><input type="checkbox" checked={onlyTech} onChange={e => setOnlyTech(e.target.checked)} /> Yalnızca teknik maddeler (6 ve 7)</label>
      <ul className="clauses">
        {list.map(c => {
          const n = count(c.no), ud = isUd(c.no)
          return (
            <li key={c.no} className={n ? 'done' : ud ? 'ud' : 'todo'}>
              <div className="crow">
                <span className="no">{c.no}</span>
                <div><strong>{c.title}</strong>{c.hint && <small>{c.hint}</small>}</div>
                {n ? <button className="cnt notesbtn" aria-expanded={open.includes(c.no)} onClick={() => flip(c.no)}>{n} not {open.includes(c.no) ? '▲' : '▼'}</button>
                  : <span className="cnt">{ud ? 'UD' : 'Eksik'}</span>}
                <button className="link" onClick={() => toggleUd(c.no)}>{ud ? 'Geri al' : 'UD'}</button>
              </div>
              {open.includes(c.no) && <ul className="cnotes">
                {notes?.filter(x => x.confirmed && x.clause === c.no).sort((x, y) => x.createdAt - y.createdAt).map(x => (
                  <li key={x.id}>
                    <p>{x.text}</p>
                    <small>{new Date(x.createdAt).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {x.source}{x.photoIds?.length ? ` · ${x.photoIds.length} fotoğraf` : ''}</small>
                  </li>
                ))}
                <li className="cnclose"><button className="link" onClick={() => flip(c.no)}>Kapat ▲</button></li>
              </ul>}
              <ClauseQuestions audit={audit} clause={c.no} />
            </li>
          )
        })}
      </ul>
    </>
  )
}

function FormsTab({ audit, toast }: { audit: Audit; toast: (m: string) => void }) {
  const methods = useLiveQuery(() => db.methods.where({ auditId: audit.id! }).toArray(), [audit.id])
  const [sel, setSel] = useState<number | undefined>()
  const [adding, setAdding] = useState(false)
  const m = methods?.find(x => x.id === sel)
  const is25 = audit.std === '17025'
  if (adding) return <MethodForm audit={audit} done={id => { setAdding(false); if (id) setSel(id) }} />
  if (m) return <FormEditor audit={audit} method={m} back={() => setSel(undefined)} toast={toast} />
  return (
    <>
      <p className="hint">{is25 ? 'Her denetlenen metot için bir F701-037 Saha Denetiminde Objektif Delil Kayıt Formu.' : 'Her tanık olunan muayene için bir F701-056 Tanık Denetim Objektif Delil Kayıt Formu.'}</p>
      <button className="primary wide" onClick={() => setAdding(true)}>+ {is25 ? 'Metot ekle' : 'Tanık faaliyet ekle'}</button>
      <ul className="cards">
        {methods?.map(x => <li key={x.id}><button className="card" onClick={() => setSel(x.id)}><strong>{x.no || x.ad}</strong><span>{x.ad}</span>{x.enspektor && <span className="muted">Enspektör: {x.enspektor}</span>}</button></li>)}
      </ul>
    </>
  )
}

function MethodForm({ audit, done }: { audit: Audit; done: (id?: number) => void }) {
  const is25 = audit.std === '17025'
  const [f, setF] = useState<Method>({ auditId: audit.id!, ad: '', no: '', rev: '', tip: 'Standart', lab: '', muayeneYeri: '', enspektor: '', ekipLideri: '', kapsamGenisletme: false, createdAt: Date.now() })
  const set = (k: keyof Method) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <form className="form" onSubmit={async e => { e.preventDefault(); done(await db.methods.add(f)) }}>
      {is25 ? <>
        <label>Laboratuvar / bölüm<input value={f.lab} onChange={set('lab')} /></label>
        <label>Metot adı<input value={f.ad} onChange={set('ad')} required /></label>
        <div className="two">
          <label>Standart no / SOP no<input value={f.no} onChange={set('no')} /></label>
          <label>Standart yılı / SOP rev.<input value={f.rev} onChange={set('rev')} /></label>
        </div>
        <label>Metot türü<select value={f.tip} onChange={set('tip')}><option>Standart</option><option>İşletme içi</option></select></label>
        {!f.rev && <p className="warn">Metodun güncelliği kontrol edilip versiyonu ve yılıyla yazılmalı (T701-13 4.4.5).</p>}
      </> : <>
        <label>Muayene alanı ve türü<input value={f.ad} onChange={set('ad')} required /></label>
        <label>Muayenenin yapıldığı kuruluş ve adres<input value={f.muayeneYeri} onChange={set('muayeneYeri')} /></label>
        <label>Tanık olunan enspektör<input value={f.enspektor} onChange={set('enspektor')} /></label>
        <div className="two">
          <label>Standart / iç doküman<input value={f.no} onChange={set('no')} /></label>
          <label>Yılı / revizyon<input value={f.rev} onChange={set('rev')} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={!!f.kapsamGenisletme} onChange={e => setF({ ...f, kapsamGenisletme: e.target.checked })} /> Kapsam genişletme</label>
        {audit.rol === 'Teknik uzman' && <label>Ekip lideri / denetçi adı<input value={f.ekipLideri} onChange={set('ekipLideri')} /></label>}
        <p className="hint">Tanık olunan muayene gerçek bir müşteride yapılmalı; aynı müşteride tekrar tanık denetimden kaçınılır (R50-01 6.5).</p>
      </>}
      <div className="row"><button type="button" className="secondary" onClick={() => done()}>Vazgeç</button><button className="primary" type="submit">Kaydet</button></div>
    </form>
  )
}

function FormEditor({ audit, method, back, toast }: { audit: Audit; method: Method; back: () => void; toast: (m: string) => void }) {
  const tick = useLiveQuery(async () => (await db.notes.where({ methodId: method.id! }).count()) + '-' + (await db.rows.where({ methodId: method.id! }).toArray()).map(r => r.durum + (r.text ?? '')).join('|'), [method.id])
  const [views, setViews] = useState<RowView[]>([])
  const genel = useLiveQuery(() => db.rows.where({ methodId: method.id!, rowKey: 99 }).first(), [method.id])
  useEffect(() => { buildRows(audit, method).then(setViews) }, [tick, audit, method])
  const ydMissing = views.filter(v => v.durum === 'YD' && !v.text.trim())
  return (
    <>
      <button className="link" onClick={back}>‹ Tüm {audit.std === '17025' ? 'metotlar' : 'tanık faaliyetler'}</button>
      <h2>{audit.std === '17025' ? 'F701-037' : 'F701-056'} · {method.no || method.ad}</h2>
      <p className="hint">Metinler, bu metoda bağlı ve maddesi onaylanmış notlardan gelir. Düzenlediğin metin korunur.</p>
      <ol className="rows">
        {views.map(v => (
          <li key={v.row.key}>
            <div className="rowhead"><strong>{v.row.label}</strong><span className="muted">Madde {v.row.clause}{v.row.tech ? ` · Teknik: ${v.row.tech}` : ''}</span></div>
            <textarea rows={Math.max(2, Math.min(6, v.text.split('\n').length + 1))} value={v.text} placeholder={v.noteCount ? '' : 'Bu satır için not yok'}
              onChange={e => { const t = e.target.value; setViews(vs => vs.map(x => x.row.key === v.row.key ? { ...x, text: t } : x)) }}
              onBlur={e => setRow(method.id!, v.row.key, { text: e.target.value })} />
            <div className="seg" role="group" aria-label="Durum">
              {(['Y', 'YD', 'UD'] as Durum[]).map(d => <button key={d} className={v.durum === d ? 'on ' + d : ''} onClick={() => setRow(method.id!, v.row.key, { durum: v.durum === d ? '' : d })}>{d}</button>)}
              {v.text !== v.auto && v.auto && <button className="link" onClick={() => setRow(method.id!, v.row.key, { text: v.auto })}>Notlardan yeniden doldur</button>}
            </div>
            {v.durum === 'YD' && !v.text.trim() && <p className="warn">YD için gerekçe zorunlu.</p>}
          </li>
        ))}
      </ol>
      {audit.std === '17020' && <label className="form">Genel değerlendirme<textarea rows={3} defaultValue={genel?.text ?? ''} key={genel?.id ?? 'g'} onBlur={e => setRow(method.id!, 99, { text: e.target.value })} /></label>}
      <button className="primary wide" disabled={ydMissing.length > 0} onClick={async () => {
        try { await exportForm(audit, method); toast('Word dosyası indirildi') } catch (e) { toast('Form üretilemedi: ' + (e as Error).message) }
      }}>Word olarak indir</button>
      {ydMissing.length > 0 && <p className="warn">Gerekçesiz YD satırı var; önce gerekçeyi yaz.</p>}
      <button className="link danger" onClick={async () => { if (await confirmBox('Metot ve form verisi silinsin mi? Notlar kalır.')) { await db.rows.where({ methodId: method.id! }).delete(); await db.notes.where({ methodId: method.id! }).modify({ methodId: undefined }); await db.methods.delete(method.id!); back() } }}>Metodu sil</button>
    </>
  )
}

function FindingsTab({ audit, toast }: { audit: Audit; toast: (m: string) => void }) {
  const findings = useLiveQuery(() => db.findings.where({ auditId: audit.id! }).sortBy('createdAt'), [audit.id])
  const [edit, setEdit] = useState<Finding | null>(null)
  const blank = (): Finding => ({ auditId: audit.id!, tip: 'Uygunsuzluk', clause: '', sart: '', ifade: '', delil: '', createdAt: Date.now() })
  if (edit) return <FindingForm audit={audit} f={edit} all={findings ?? []} done={() => setEdit(null)} toast={toast} />
  const summary = findings ? closingSummary(audit, findings) : ''
  return (
    <>
      <button className="primary wide" onClick={() => setEdit(blank())}>+ Uygunsuzluk veya gözlem</button>
      <ul className="cards">
        {findings?.map((f, i) => (
          <li key={f.id} className="finding">
            <div className="meta"><span className={'chip ' + (f.tip === 'Gözlem' ? 'obs' : f.sinif === 'Önemli' ? 'major' : 'minor')}>{f.tip === 'Gözlem' ? 'Gözlem' : f.sinif ?? 'Sınıf yok'}</span><span>#{i + 1} · Madde {f.clause || '?'}</span></div>
            <p>{f.ifade}</p>
            <div className="row"><button className="secondary" onClick={() => setEdit(f)}>Düzenle</button><button className="secondary" onClick={async () => { await copy(findingText(f)); toast('F701-018 metni kopyalandı') }}>Kopyala</button></div>
          </li>
        ))}
      </ul>
      {!!findings?.length && <section className="box">
        <h3>Kapanış özeti</h3>
        <pre>{summary}</pre>
        <div className="row"><button className="secondary" onClick={() => speak(summary)}>Sesli oku</button><button className="primary" onClick={async () => { await copy(summary); toast('Kapanış özeti kopyalandı') }}>Kopyala</button></div>
      </section>}
    </>
  )
}

function FindingForm({ audit, f: init, all, done, toast }: { audit: Audit; f: Finding; all: Finding[]; done: () => void; toast: (m: string) => void }) {
  const [f, setF] = useState<Finding>(init)
  const [aiBusy, setAiBusy] = useState(false)
  const [why, setWhy] = useState('')
  const improve = async () => {
    if (!f.ifade.trim()) { toast('Önce bulguyu kısaca yaz veya söyle'); return }
    setAiBusy(true)
    try {
      const d = await draftFinding(f, audit)
      setF({ ...f, tip: d.tip === 'Gözlem' ? 'Gözlem' : 'Uygunsuzluk', clause: d.clause || f.clause, sart: d.sart || f.sart, ifade: d.ifade || f.ifade, delil: d.delil || f.delil, sinif: d.sinif ?? f.sinif, takip: d.takip ?? f.takip })
      setWhy(d.gerekce ?? '')
    } catch (e) { toast(errMsg(e)) }
    setAiBusy(false)
  }
  const set = (k: keyof Finding) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const sameClauseMinor = all.filter(x => x.id !== f.id && x.tip === 'Uygunsuzluk' && x.sinif === 'Küçük' && x.clause && x.clause === f.clause).length
  const advice = /(yapılmalı|yapmalı|önerilir|tavsiye|sağlanmalı|oluşturulmalı|güncellenmeli)/i.test(f.ifade)
  return (
    <form className="form" onSubmit={async e => { e.preventDefault(); if (f.id) await db.findings.put(f); else await db.findings.add(f); done() }}>
      <div className="two">
        <label>Tür<select value={f.tip} onChange={set('tip')}><option>Uygunsuzluk</option><option>Gözlem</option></select></label>
        <label>Madde<select value={f.clause} onChange={e => setF({ ...f, clause: e.target.value, sart: f.sart || (e.target.value ? stdName(audit.std) + ' madde ' + e.target.value : '') })}>
          <option value="">Seç</option>{clausesFor(audit.std).map(c => <option key={c.no} value={c.no}>{c.no} {c.title}</option>)}</select></label>
      </div>
      <label>Esas alınan şart (standart, TÜRKAK dokümanı veya UDK dokümanı ve maddesi)<input value={f.sart} onChange={set('sart')} /></label>
      <label>Bulgu ifadesi<textarea rows={4} value={f.ifade} onChange={set('ifade')} required /></label>
      {aiReady() && <button type="button" className="secondary" disabled={aiBusy} onClick={improve}>{aiBusy ? 'Düzenleniyor…' : 'Yapay zekâ ile F701-018 diline çevir'}</button>}
      {why && <p className="hint">Sınıf önerisinin gerekçesi: {why} Son karar senin; kontrol edip kaydet.</p>}
      {advice && <p className="warn">İfade çözüm önerisi içeriyor gibi. Denetçi uygunsuzluğun çözümüne yönelik telkinde bulunamaz (T701-13 4.2.e); yalnızca neyin karşılanmadığını yaz.</p>}
      <label>Objektif delil (kayıt, doküman no, gözlem)<textarea rows={2} value={f.delil} onChange={set('delil')} /></label>
      {f.tip === 'Uygunsuzluk' ? <>
        <fieldset className="q"><legend>Bu bulgu ölçüm, deney veya muayene sonucunu doğrudan etkiliyor mu?</legend>
          <div className="seg"><button type="button" className={f.sinif === 'Önemli' ? 'on YD' : ''} onClick={() => setF({ ...f, sinif: 'Önemli' })}>Evet → Önemli</button><button type="button" className={f.sinif === 'Küçük' ? 'on Y' : ''} onClick={() => setF({ ...f, sinif: 'Küçük' })}>Hayır → Küçük</button></div>
        </fieldset>
        {f.sinif === 'Küçük' && sameClauseMinor > 0 && <p className="warn">Bu maddede {sameClauseMinor} küçük uygunsuzluk daha var. Birlikte maddenin uygulanmasına risk oluşturuyorsa ekip lideri önemli olarak değerlendirir (T701-13 4.4.5).</p>}
        <label className="check"><input type="checkbox" checked={!!f.takip} onChange={e => setF({ ...f, takip: e.target.checked })} /> Takip denetimi gerekli</label>
        <p className="hint">Uygunsuzluk tespit edildiğinde ilgili konuda örneklemeyi artır.</p>
      </> : <p className="hint">Gözlem, standardın şartları dışında iyileştirmeye yönelik bulgudur (P701). Şart karşılanmıyorsa uygunsuzluk olarak yaz.</p>}
      <div className="row">
        {f.id && <button type="button" className="link danger" onClick={async () => { await db.findings.delete(f.id!); done() }}>Sil</button>}
        <button type="button" className="secondary" onClick={done}>Vazgeç</button>
        <button className="primary" type="submit">Kaydet</button>
      </div>
    </form>
  )
}

function ReportTab({ audit, toast }: { audit: Audit; toast: (m: string) => void }) {
  const tick = useLiveQuery(async () => (await db.notes.where({ auditId: audit.id! }).count()) + ':' + (await db.reports.where({ auditId: audit.id! }).toArray()).map(r => r.text.length).join(','), [audit.id])
  const f019 = useLiveQuery(() => db.reports.where({ auditId: audit.id!, key: 'f701-019' }).first(), [audit.id])
  const [items, setItems] = useState<Awaited<ReturnType<typeof reportTexts>>>([])
  const [busy, setBusy] = useState('')
  useEffect(() => { reportTexts(audit).then(setItems) }, [tick, audit])
  const tech = audit.rol === 'Teknik uzman'
  const lead = audit.rol.startsWith('Ekip lideri')
  const shown = items.filter(i => !tech || /^[67]\./.test(i.clause.no) || i.text)
  const polish = async (no: string, raw: string) => {
    setBusy(no)
    try { await setReport(audit.id!, 'c-' + no, await polishClause(audit, no, raw)); toast(`${no} rapor diline çevrildi`) } catch (e) { toast(errMsg(e)) }
    setBusy('')
  }
  const exportPack = async () => {
    const lines = shown.filter(i => i.text).map(i => `### ${i.clause.no} ${i.clause.title}\n${i.text}`)
    const pack = `TÜRKAK Asist'te açık olan "${audit.std === '17025' ? 'Öz Değerlendirme ve Denetim Raporu (F701-020)' : 'Öz Değerlendirme ve Denetim Raporu (F701-024)'}" online formunda, Bölüm 3'teki her maddenin denetim ekibi değerlendirme alanına aşağıdaki metni yaz. Kuruluşun doldurduğu alanlara dokunma, U/G kutularını işaretleme, kaydetme veya gönderme düğmesine basma; doldurduktan sonra bana göster.\n\n${lines.join('\n\n')}`
    await copy(pack); toast('Aktarım paketi kopyalandı; Chrome\'da Claude paneline yapıştır')
  }
  return (
    <>
      <p className="hint">{audit.std === '17025' ? 'F701-020' : 'F701-024'} Bölüm 3, madde madde. Her metni TÜRKAK Asist'teki ilgili alana yapıştır.{tech ? ' Teknik uzman rolünde yalnızca kendi kapsamının maddelerini doldur; Bölüm 2 ve 4 genellikle ekip liderindedir.' : ''}</p>
      {!aiReady() && <NeedKey />}
      <button className="secondary wide" onClick={exportPack}>TÜRKAK Asist aktarım paketi (Claude in Chrome için)</button>
      <ul className="report">
        {shown.map(i => (
          <li key={i.clause.no}>
            <div className="rowhead row-between"><strong>{i.clause.no} {i.clause.title}</strong>
              <button className="secondary" disabled={!i.text} onClick={async () => { await copy(i.text); toast(`${i.clause.no} metni kopyalandı`) }}>Kopyala</button></div>
            {i.text ? (i.edited
              ? <textarea rows={Math.min(10, i.text.split('\n').length + 2)} defaultValue={i.text} key={i.text.length} onBlur={e => setReport(audit.id!, 'c-' + i.clause.no, e.target.value)} />
              : <pre>{i.text}</pre>) : <p className="muted">Not yok</p>}
            {i.raw && <div className="row">
              {i.edited && <button className="link" onClick={async () => { await db.reports.where({ auditId: audit.id!, key: 'c-' + i.clause.no }).delete() }}>Ham notlara dön</button>}
              {aiReady() && <button className="link" disabled={!!busy} onClick={() => polish(i.clause.no, i.raw)}>{busy === i.clause.no ? 'Yazılıyor…' : i.edited ? 'Yeniden yaz' : 'Rapor diline çevir'}</button>}
            </div>}
          </li>
        ))}
      </ul>
      {lead && <section className="box">
        <div className="rowhead row-between"><h3>F701-019 Denetim Sonuç Raporu</h3>{f019?.text && <button className="secondary" onClick={async () => { await copy(f019.text); toast('F701-019 metni kopyalandı') }}>Kopyala</button>}</div>
        <p className="hint">Ekip lideri doldurur. Değerlendirme ve akreditasyon önerisi ile sonraki denetimde üzerinde durulacak konular.</p>
        {f019?.text && <textarea rows={10} defaultValue={f019.text} key={f019.text.length} onBlur={e => setReport(audit.id!, 'f701-019', e.target.value)} />}
        {aiReady() && <button className="primary wide" disabled={busy === '019'} onClick={async () => {
          setBusy('019'); try { await setReport(audit.id!, 'f701-019', await draftResultReport(audit)) } catch (e) { toast(errMsg(e)) } setBusy('')
        }}>{busy === '019' ? 'Hazırlanıyor…' : f019?.text ? 'Taslağı yeniden oluştur' : 'Taslak oluştur'}</button>}
      </section>}
    </>
  )
}

function DeadlinesTab({ audit }: { audit: Audit }) {
  const list = deadlines(audit)
  const today = todayIso()
  const days = (d: string) => Math.round((Date.parse(d) - Date.parse(today)) / 864e5)
  return (
    <>
      <p className="hint">Denetimin son günü ({fmtDate(audit.bitis || audit.baslangic)}) esas alınarak T701-13'e göre hesaplandı.</p>
      <ul className="deadlines">
        {list.map(d => {
          const n = days(d.date)
          return (
            <li key={d.key} className={n < 0 ? 'past' : n <= 7 ? 'soon' : ''}>
              <span className="date">{fmtDate(d.date)}</span>
              <div><strong>{d.title}</strong><small>{d.source}{d.note ? ' · ' + d.note : ''}</small></div>
              <span className="left">{n < 0 ? `${-n} gün geçti` : n === 0 ? 'Bugün' : `${n} gün`}</span>
            </li>
          )
        })}
      </ul>
      <button className="primary wide" onClick={() => exportIcs(audit)}>Takvime ekle (.ics)</button>
      <p className="hint">İndirilen dosyayı açınca süreler telefonunun takvimine, 2 gün önceden hatırlatmalı olarak eklenir.</p>
    </>
  )
}

function Settings({ go, toast }: { go: (v: View) => void; toast: (m: string) => void }) {
  const [pass, setPass] = useState('')
  const [file, setFile] = useState<File | null>(null)
  return (
    <>
      <header className="top"><button className="ghost" onClick={() => go({ name: 'list' })}>‹ Geri</button><h1>Ayarlar</h1></header>
      <main className="pad form">
        <AiSettings toast={toast} />
        <hr />
        <h2>Yedek ve cihazlar arası aktarım</h2>
        <p className="hint">Veriler yalnızca bu cihazdaki tarayıcıda tutulur. Başka cihaza geçmek için şifreli yedek al; telefonda "Drive'a paylaş" ile Google Drive'a kaydet, diğer cihazda Drive'dan indirip geri yükle.</p>
        <label>Yedek parolası<input type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete="new-password" /></label>
        {!pass && <p className="warn">Parolasız yedek şifrelenmez.</p>}
        {canShareFiles() && <button className="primary wide" onClick={async () => { try { await shareBackup(pass) } catch (e) { if ((e as Error).name !== 'AbortError') toast(errMsg(e)) } }}>Drive'a paylaş (yedek)</button>}
        <button className={canShareFiles() ? 'secondary wide' : 'primary wide'} onClick={async () => { await exportBackup(pass); toast('Yedek dosyası indirildi') }}>Yedeği indir</button>
        <hr />
        <label>Yedek dosyası<input type="file" accept="application/json,.json" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>
        <button className="secondary wide" disabled={!file} onClick={async () => {
          if (!file || !(await confirmBox('Bu cihazdaki tüm veriler yedektekiyle değiştirilecek. Devam edilsin mi?'))) return
          try { await importBackup(file, pass); toast('Yedek geri yüklendi'); go({ name: 'list' }) } catch { toast('Yedek açılamadı; parolayı kontrol et') }
        }}>Geri yükle</button>
        <hr />
        <Registry />
      </main>
    </>
  )
}
