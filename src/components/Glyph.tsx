import type { ReactNode } from 'react'

// 線條圖示（跟股票 Dashboard 同一套）。資料庫裡分類圖示仍然存表情符號，
// 這裡把認得的表情符號換成線條圖示；認不得的照原樣顯示表情符號。
const I: Record<string, ReactNode> = {
  food: (
    <>
      <path d="M6 3v6a3 3 0 0 0 6 0V3M9 3v18" />
      <path d="M18 21V3c-2 1.5-3 4-3 7.5V13h3" />
    </>
  ),
  drink: (
    <>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z" />
      <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c-.6.9.6 1.6 0 2.5M12 3.5c-.6.9.6 1.6 0 2.5" />
    </>
  ),
  grocery: (
    <>
      <path d="M3 4h2.5l2 11h10l2-8H6.3" />
      <circle cx="9" cy="19" r="1.3" />
      <circle cx="16.5" cy="19" r="1.3" />
    </>
  ),
  transit: (
    <>
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 10.5h14M8.5 21l1.5-4M15.5 21 14 17M8.5 13.8h.01M15.5 13.8h.01" />
    </>
  ),
  fuel: (
    <>
      <path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3.5 21h13M7.5 7h5v4h-5Z" />
      <path d="M15 9h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8L19 5.5" />
    </>
  ),
  car: (
    <>
      <path d="M4 16v-3.5L6 7.5A2 2 0 0 1 7.9 6h8.2a2 2 0 0 1 1.9 1.5l2 5V16Z" />
      <path d="M5.5 16v2.5h2.5V16M16 16v2.5h2.5V16M4.5 12.5h15M7.5 14.3h.01M16.5 14.3h.01" />
    </>
  ),
  shopping: (
    <>
      <path d="M5 8h14l-1 12.5H6Z" />
      <path d="M9 10V7a3 3 0 0 1 6 0v3" />
    </>
  ),
  clothes: <path d="M8.5 4 4 6.5 5.5 11l2.5-1V20h8V10l2.5 1L20 6.5 15.5 4a3.5 3.5 0 0 1-7 0Z" />,
  fun: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M10 9.5v5l4.5-2.5Z" />
    </>
  ),
  game: (
    <>
      <path d="M7 8h10a4 4 0 0 1 4 4.5l-.5 3a2.5 2.5 0 0 1-4.4 1.2L14.5 15h-5l-1.6 1.7a2.5 2.5 0 0 1-4.4-1.2l-.5-3A4 4 0 0 1 7 8Z" />
      <path d="M8 10.5v3M6.5 12h3M15.5 11.3h.01M17.5 12.8h.01" />
    </>
  ),
  subscription: <path d="M4 12v-2a3 3 0 0 1 3-3h12M16 4l3 3-3 3M20 12v2a3 3 0 0 1-3 3H5M8 20l-3-3 3-3" />,
  bills: (
    <>
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
      <path d="M9.5 18.5h5M10.5 21h3" />
    </>
  ),
  home: <path d="M3.5 10.5 12 4l8.5 6.5M5.5 9v10.5h13V9M10 19.5v-5h4v5" />,
  medical: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </>
  ),
  study: <path d="M3.5 5.5c3-1 5.8-.6 8.5 1.2 2.7-1.8 5.5-2.2 8.5-1.2V19c-3-1-5.8-.6-8.5 1.2C9.3 18.4 6.5 18 3.5 19ZM12 6.7v13.5" />,
  travel: (
    <>
      <rect x="4" y="7.5" width="16" height="12" rx="2.5" />
      <path d="M9 7.5v-2A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2M9 11v5M15 11v5" />
    </>
  ),
  flight: (
    <path
      transform="rotate(45 12 12)"
      d="M12 2.5c-1 0-1.7 1.1-1.7 2.4v4.6L3 14.2v2.1l7.3-2.1v4L8 19.9v1.6l4-1.1 4 1.1v-1.6l-2.3-1.7v-4l7.3 2.1v-2.1l-7.3-4.7V4.9c0-1.3-.7-2.4-1.7-2.4Z"
    />
  ),
  gift: (
    <>
      <rect x="4" y="8" width="16" height="4" rx="1" />
      <path d="M5.5 12v8h13v-8M12 8v12M12 8C10.5 4.5 6.5 4.5 6.5 6.8 6.5 8 9 8 12 8Zm0 0c1.5-3.5 5.5-3.5 5.5-1.2C17.5 8 15 8 12 8Z" />
    </>
  ),
  family: <path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  pet: (
    <>
      <circle cx="6.8" cy="10.5" r="1.6" />
      <circle cx="9.8" cy="6.6" r="1.6" />
      <circle cx="14.2" cy="6.6" r="1.6" />
      <circle cx="17.2" cy="10.5" r="1.6" />
      <path d="M12 12c-2.5 0-5 3.5-5 5.5 0 1.6 1.4 2.3 2.8 1.8l1.2-.4a3 3 0 0 1 2 0l1.2.4c1.4.5 2.8-.2 2.8-1.8 0-2-2.5-5.5-5-5.5Z" />
    </>
  ),
  beauty: (
    <>
      <circle cx="6" cy="6.5" r="2.5" />
      <circle cx="6" cy="17.5" r="2.5" />
      <path d="M8.2 7.7 20 17M8.2 16.3 20 7" />
    </>
  ),
  sport: <path d="M6.5 7.5v9M3.5 10v4M17.5 7.5v9M20.5 10v4M6.5 12h11" />,
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  insurance: <path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6ZM9 12l2 2 4-4" />,
  tax: (
    <>
      <path d="M5.5 3.5h13v17l-2.2-1.4-2.1 1.4-2.2-1.4-2.2 1.4-2.1-1.4-2.2 1.4Z" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M3 10h18M7 14.5h3" />
    </>
  ),
  other: <path d="M12 3.5 20 7.5v9L12 20.5 4 16.5v-9ZM4 7.5l8 4 8-4M12 11.5v9" />,
  // 下面幾個不給選，只用在收入、轉帳、未分類、帳戶、分頁
  income: <path d="M12 19V5M7 10l5-5 5 5M5 21h14" />,
  transfer: <path d="M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5" />,
  none: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2-2.4 3.6M12 16.8h.01" />
    </>
  ),
  out: <path d="M7 17 17 7M9 7h8v8" />,
  in: <path d="M17 7 7 17M15 17H7V9" />,
  bank: <path d="M3.5 9.5 12 4l8.5 5.5M5 20h14M6.5 10.5v7M10 10.5v7M14 10.5v7M17.5 10.5v7" />,
  cash: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5h.01M17.5 14.5h.01" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a1 1 0 0 1 1 1v2" />
      <rect x="4" y="7.5" width="16" height="12" rx="2.5" />
      <path d="M15.5 13.5h1.5" />
    </>
  ),
  folder: <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />,
  warn: <path d="M12 4 21 19.5H3ZM12 10v4.5M12 17.2h.01" />,
  split: (
    <>
      <circle cx="8.5" cy="8.5" r="3" />
      <circle cx="16.5" cy="9.5" r="2.5" />
      <path d="M3 19c.5-3 2.7-5 5.5-5s5 2 5.5 5M14.5 14.3c2.6-.4 5.2 1.3 6 4.7" />
    </>
  ),
  money: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v10M14.5 9.3c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.8 0 2.6 5 1.3 5 3.9 0 1.1-1.1 1.8-2.5 1.8-1.2 0-2.1-.5-2.6-1.3" />
    </>
  ),
  archive: (
    <>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1" />
      <path d="M5 9v10h14V9M10 12.5h4" />
    </>
  ),
  chart: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
      <circle cx="12" cy="12" r="6.2" />
    </>
  ),
}

export const CAT_ICONS: [string, string, string, string, string][] = [
  ['food', '🍱', '餐飲', '#f0a24a', '🍽️🍜🍔🍚🍝🍕🥗'],
  ['drink', '☕', '飲料咖啡', '#c99b6d', '🧋🥤🍵🍺'],
  ['grocery', '🛒', '超市日用', '#7cc58f', '🧻🧴'],
  ['transit', '🚇', '交通', '#6fa8e6', '🚌🚆🚕🚃🚄🚲🛵'],
  ['fuel', '⛽', '加油', '#e07a6a', ''],
  ['car', '🚗', '汽機車', '#8fa3c0', '🚙🏍️'],
  ['shopping', '🛍️', '購物', '#d987b8', '🛍'],
  ['clothes', '👕', '服飾', '#a08cf0', '👗👟'],
  ['fun', '🎬', '娛樂', '#b28cf0', '🎉🎤🎵'],
  ['game', '🎮', '遊戲', '#8c9cf0', '🕹️'],
  ['subscription', '🔁', '訂閱服務', '#4fc9c0', '🔄'],
  ['bills', '💡', '生活帳單', '#ecc46f', '🔌💧'],
  ['home', '🏠', '居住', '#9fb6d6', '🏡'],
  ['medical', '🏥', '醫療', '#e87f8f', '💊🩺'],
  ['study', '📚', '學習', '#6fc3e6', '📖✏️'],
  ['travel', '🧳', '旅遊', '#5fb7a8', '🏖️'],
  ['flight', '✈️', '機票', '#7fb4ea', '🛫🛬'],
  ['gift', '🎁', '禮物', '#e6828f', ''],
  ['family', '❤️', '家人孝親', '#f08a8a', '👪👨‍👩‍👧💕'],
  ['pet', '🐾', '寵物', '#d6a66f', '🐶🐱'],
  ['beauty', '✂️', '美容', '#e4a0c8', '💇💄'],
  ['sport', '🏋️', '運動', '#7fd18a', '⚽🏃'],
  ['phone', '📱', '電信網路', '#7fa6dc', '📶'],
  ['insurance', '🛡️', '保險', '#93b2d9', ''],
  ['tax', '🧾', '稅費', '#b4bcc8', ''],
  ['card', '💳', '卡費手續費', '#a3aec0', ''],
  ['other', '📦', '其他', '#8b95a5', ''],
];
const SPECIAL: Record<string, string> = {
  '💰': 'income', '↔': 'transfer', '❔': 'none', '🏷️': 'none', '↗️': 'out', '↙️': 'in',
  '🏦': 'bank', '💳': 'card', '📱': 'phone', '💵': 'cash', '🗂️': 'folder',
  '⚠️': 'warn', '🤝': 'split', '💸': 'money', '🗄️': 'archive',
  '📊': 'chart', '⚙️': 'gear', '👛': 'wallet',
}

// 比對時忽略變體選擇字元
const strip = (s: string | null | undefined) => String(s ?? '').replace(/\uFE0F/g, '').trim()
const BY_EMOJI = new Map<string, string>()
for (const [key, emoji, , , more] of CAT_ICONS) {
  for (const e of [emoji, ...Array.from(new Intl.Segmenter().segment(more), (x) => x.segment)]) BY_EMOJI.set(strip(e), key)
}
for (const [e, key] of Object.entries(SPECIAL)) BY_EMOJI.set(strip(e), key)

export const glyphKey = (emoji: string | null | undefined) => BY_EMOJI.get(strip(emoji)) ?? null

/** 認得的表情符號畫成線條圖示，認不得就顯示原本的表情符號 */
export function Glyph({ icon, size = 22 }: { icon: string | null | undefined; size?: number }) {
  const key = glyphKey(icon)
  if (!key) return <>{icon || '❔'}</>
  return (
    <svg className={`glyph g-${key}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {I[key]}
    </svg>
  )
}

/** 新增、編輯分類時挑圖示：存進資料庫的仍是表情符號 */
export function GlyphPicker({ value, onChange }: { value: string; onChange: (emoji: string) => void }) {
  const cur = glyphKey(value)
  return (
    <div className="glyph-pick" role="radiogroup" aria-label="分類圖示">
      {CAT_ICONS.map(([key, emoji, label]) => (
        <button key={key} type="button" role="radio" aria-checked={cur === key}
          className={`chip cat-tile${cur === key ? ' selected' : ''}`} onClick={() => onChange(emoji)} title={label}>
          <span className="cat-icon"><Glyph icon={emoji} /></span>
          <span className="cat-name">{label}</span>
        </button>
      ))}
    </div>
  )
}
