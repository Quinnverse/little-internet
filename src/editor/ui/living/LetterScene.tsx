import { useMemo, useState } from 'preact/hooks'

const ROWS = ['ABCDEFGH', 'IJKLMNOPQ', 'RSTUVWXYZ']
const COLORS = ['#ff6b6b', '#ffd166', '#8bd49c', '#7fc8ff', '#d7a7ff']

/** Handwritten letters with a warm string of bulbs — the wall that says something without a screen. */
export function LetterScene() {
  const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')
  const [phrase, setPhrase] = useState(zh ? '晚安' : 'GOOD NIGHT')
  const [lit, setLit] = useState<Record<string, number>>({})

  const highlighted = useMemo(() => {
    const letters = phrase.toUpperCase().replace(/[^A-Z]/g, '').split('')
    const out = new Set<string>()
    letters.forEach((c, i) => {
      if (i < 26) out.add(c)
    })
    return out
  }, [phrase])

  const colorFor = (c: string, index: number) => {
    const manual = lit[c]
    if (manual !== undefined) return COLORS[manual % COLORS.length]!
    if (highlighted.has(c)) return COLORS[index % COLORS.length]!
    return 'rgba(255,240,205,.28)'
  }

  return (
    <div class="letter-scene">
      <div class="letter-wall" aria-hidden="true" />
      <div class="letter-frame">
        <div class="letter-string" aria-hidden="true">
          <svg viewBox="0 0 860 240" preserveAspectRatio="none">
            <path d="M10 42 C160 92 300 18 430 62 C560 106 700 34 850 70" fill="none" stroke="#4a3a2c" stroke-width="2" opacity=".75" />
            <path d="M10 132 C160 182 300 108 430 152 C560 196 700 124 850 160" fill="none" stroke="#4a3a2c" stroke-width="2" opacity=".75" />
          </svg>
          {Array.from({ length: 22 }, (_, i) => (
            <span key={i} class={`letter-bulb b${i}`} style={{ background: COLORS[i % COLORS.length] }} />
          ))}
        </div>

        <div class="letter-rows">
          {ROWS.map((row, r) => (
            <div class="letter-row" key={row}>
              {row.split('').map((c, i) => (
                <button
                  type="button"
                  key={c}
                  class={`letter-char${highlighted.has(c) ? ' is-said' : ''}`}
                  style={{ '--bulb': colorFor(c, i + r * 8), '--rot': `${((i * 7 + r * 11) % 9) - 4}deg` } as Record<string, string>}
                  onClick={() => setLit((cur) => ({ ...cur, [c]: (cur[c] ?? -1) + 1 }))}
                  aria-label={`${c} ${zh ? '灯' : 'light'}`}
                >
                  <i />
                  {c}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div class="letter-console">
        <label>
          <span>{zh ? '想让它说什么' : 'What should it say'}</span>
          <input
            value={phrase}
            maxLength={26}
            onChange={(e) => setPhrase(e.currentTarget.value)}
            placeholder={zh ? '输入几个字母或一句晚安' : 'a few letters, or good night'}
          />
        </label>
        <button type="button" onClick={() => setLit({})}>{zh ? '全部熄灭' : 'Reset lights'}</button>
      </div>
    </div>
  )
}
