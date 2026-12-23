import { useEffect, useState } from 'preact/hooks'

/** Copies text. Browsers can refuse, so the text also stands in a field that can be selected. */
export function useCopy(): [state: 'no' | 'yes' | 'failed', copy: (text: string) => void] {
  const [state, set] = useState<'no' | 'yes' | 'failed'>('no')
  useEffect(() => { if (state !== 'yes') return; const t = setTimeout(() => set('no'), 4000); return () => clearTimeout(t) }, [state])
  return [state, text => { navigator.clipboard ? navigator.clipboard.writeText(text).then(() => set('yes'), () => set('failed')) : set('failed') }]
}
