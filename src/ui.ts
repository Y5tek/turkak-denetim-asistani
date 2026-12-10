export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy'); ta.remove(); return ok
  }
}

export function confirmBox(msg: string): Promise<boolean> {
  return Promise.resolve(window.confirm(msg))
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))
