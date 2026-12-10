import Dexie, { type Table } from 'dexie'
import type { Std } from './data'

export interface Audit {
  id?: number
  udk: string
  dosyaNo: string
  denetimNo: string
  tur: string
  std: Std
  rol: string
  baslangic: string // YYYY-MM-DD
  bitis: string
  lokasyon: string
  kapsam: string
  denetci: string
  createdAt: number
}

export interface Method {
  id?: number
  auditId: number
  // 17025
  lab?: string
  ad: string
  no: string
  rev: string
  tip?: 'Standart' | 'İşletme içi'
  // 17020 tanık denetim
  muayeneYeri?: string
  alan?: string
  enspektor?: string
  kapsamGenisletme?: boolean
  ekipLideri?: string
  createdAt: number
}

export type NoteSource = 'yazı' | 'ses' | 'foto'
export interface Note {
  id?: number
  auditId: number
  methodId?: number
  text: string
  source: NoteSource
  clause?: string // onaylanan madde
  suggested?: string // önerilen madde
  confirmed: boolean
  photoIds: number[]
  createdAt: number
}

export interface Photo { id?: number; auditId: number; blob: Blob; createdAt: number }

export type Durum = 'Y' | 'YD' | 'UD' | ''
export interface RowState { id?: number; methodId: number; rowKey: number; durum: Durum; text?: string }

export interface Finding {
  id?: number
  auditId: number
  tip: 'Uygunsuzluk' | 'Gözlem'
  clause: string
  sart: string
  ifade: string
  delil: string
  sinif?: 'Önemli' | 'Küçük'
  takip?: boolean
  createdAt: number
}

export interface ClauseMark { id?: number; auditId: number; clause: string; ud: boolean }

class AppDB extends Dexie {
  audits!: Table<Audit, number>
  methods!: Table<Method, number>
  notes!: Table<Note, number>
  photos!: Table<Photo, number>
  rows!: Table<RowState, number>
  findings!: Table<Finding, number>
  marks!: Table<ClauseMark, number>
  constructor() {
    super('turkak-denetim-asistani')
    this.version(1).stores({
      audits: '++id, udk, createdAt',
      methods: '++id, auditId',
      notes: '++id, auditId, methodId, clause, createdAt',
      photos: '++id, auditId',
      rows: '++id, methodId, [methodId+rowKey]',
      findings: '++id, auditId, clause',
      marks: '++id, auditId, [auditId+clause]',
    })
  }
}

export const db = new AppDB()

export async function deleteAudit(id: number) {
  await db.transaction('rw', [db.audits, db.methods, db.notes, db.photos, db.rows, db.findings, db.marks], async () => {
    const ms = await db.methods.where({ auditId: id }).primaryKeys()
    await db.rows.where('methodId').anyOf(ms).delete()
    await db.methods.where({ auditId: id }).delete()
    await db.notes.where({ auditId: id }).delete()
    await db.photos.where({ auditId: id }).delete()
    await db.findings.where({ auditId: id }).delete()
    await db.marks.where({ auditId: id }).delete()
    await db.audits.delete(id)
  })
}
