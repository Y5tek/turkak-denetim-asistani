// Sekme değişse de süren yapay zekâ işlerinin durumu (denetim başına bir soru üretimi)
import { useSyncExternalStore } from 'react'

export interface Job { running: boolean; startedAt: number; sorular: number; uyarilar: number; f034: boolean; error?: string; done?: string }
const jobs = new Map<number, Job>()
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

export function setJob(auditId: number, patch: Partial<Job>) {
  const cur = jobs.get(auditId) ?? { running: false, startedAt: 0, sorular: 0, uyarilar: 0, f034: false }
  jobs.set(auditId, { ...cur, ...patch })
  emit()
}
export function useJob(auditId: number): Job | undefined {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => jobs.get(auditId))
}
