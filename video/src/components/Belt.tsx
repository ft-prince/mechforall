// The site's conveyor belt: a mint band of Bagel text that only moves when keys/clicks happen.
import { C, F } from '../lib/theme'

const ITEMS = ['mech for all', '<any> keyboard', '<any> mouse', '16 + 4 voices', 'wheel ticks', 'tricks', 'meme deck', '0 samples', 'made at ftprince.in']

interface BeltProps {
  offset: number // px, grows with input
  height?: number
  fontSize?: number
  top?: number
  rotate?: number
}

function Item({ text, fontSize }: { text: string; fontSize: number }) {
  const parts = text.split(/(<[^>]+>)/).filter(Boolean)
  return (
    <span style={{ padding: `0 ${fontSize * 0.9}px`, display: 'inline-flex', alignItems: 'center', gap: fontSize * 0.3 }}>
      ✦
      {parts.map((p, i) =>
        p.startsWith('<') ? (
          <b key={i} style={{ padding: '0 6px', borderRadius: 6, background: C.ink, color: C.cream, fontWeight: 400 }}>{p.slice(1, -1)}</b>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </span>
  )
}

export function Belt({ offset, height = 46, fontSize = 21, top = 0, rotate = 0 }: BeltProps) {
  const loop = [...ITEMS, ...ITEMS, ...ITEMS, ...ITEMS]
  return (
    <div
      style={{
        position: 'absolute', left: -40, right: -40, top, height, overflow: 'hidden', background: C.mint,
        borderBlock: `3px solid ${C.ink}`, rotate: `${rotate}deg`,
      }}
    >
      <div
        style={{
          display: 'flex', width: 'max-content', whiteSpace: 'nowrap', fontFamily: F.display, fontSize, color: C.ink,
          lineHeight: `${height - 6}px`, letterSpacing: '0.03em', transform: `translateX(${-(offset % 1400)}px)`,
        }}
      >
        {loop.map((t, i) => <Item key={i} text={t} fontSize={fontSize} />)}
      </div>
    </div>
  )
}
