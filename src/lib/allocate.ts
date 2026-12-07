/** 一份金額：歸到哪個分類、多少錢 */
export interface Part {
  categoryId: string | null
  amount: number
}

const cents = (n: number) => Math.round(n * 100) / 100

/**
 * 把總額拆成幾份：parts 是使用者另外指定的分類和金額，剩下的歸到 restCategory。
 * 回傳每一份（金額都大於 0、加總等於 total；剩餘是第一份），或錯誤訊息。
 * - keepRest：剩餘一定要大於 0（拆既有紀錄時，原本那筆不能變成 0）
 */
export function allocate(
  total: number,
  parts: { categoryId: string | null; amount: number | null }[],
  restCategory: string | null,
  { keepRest = false }: { keepRest?: boolean } = {},
): Part[] | string {
  if (!(total > 0)) return '總額要大於 0'
  const filled = parts.filter((p) => p.amount != null || p.categoryId != null)
  for (const p of filled) {
    if (p.amount == null || !(p.amount > 0)) return '每一份都要填大於 0 的金額'
    if (p.categoryId == null) return '每一份都要選分類'
  }
  const used = cents(filled.reduce((s, p) => s + (p.amount ?? 0), 0))
  const rest = cents(total - used)
  if (rest < 0) return '拆出去的金額加總超過總額了'
  if (keepRest && rest === 0) return '拆出去的金額要小於原本的金額（原本那筆至少要留一點）'
  const out: Part[] = rest > 0 ? [{ categoryId: restCategory, amount: rest }] : []
  return [...out, ...filled.map((p) => ({ categoryId: p.categoryId, amount: cents(p.amount!) }))]
}
