import { useEffect, useState } from 'preact/hooks'
import type { Ctx } from './common.tsx'

/** The mirror (and the 3D it needs) is its own chunk: it is fetched only when somebody opens it. */
export function LazyMirror(props: { ctx: Ctx; onClose: () => void }) {
  const [C, setC] = useState<null | ((p: { ctx: Ctx; onClose: () => void }) => preact.JSX.Element)>(null)
  useEffect(() => {
    let live = true
    void import('./Mirror.tsx').then((m) => live && setC(() => m.Mirror))
    return () => { live = false }
  }, [])
  return C ? <C {...props} /> : null
}
