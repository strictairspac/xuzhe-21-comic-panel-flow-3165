import { meta } from './workspace'
import type { SplitOp, State } from './types'

const base = meta.slug + ':workspace:v1'
const slots = [base + ':a', base + ':b']
const pointerKey = base + ':ptr'

function parseState(raw: string | null): State | undefined {
  try {
    const data = JSON.parse(raw ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    const splits = Array.isArray(data.splits)
      ? data.splits.filter((op: SplitOp) => op && typeof op.id === 'string' && op.original && op.upper && op.lower)
      : []
    return { ...data, splits }
  } catch {
    return undefined
  }
}

// 双槽落稿：先写完整副本再切换指针。保存中断时指针仍指向最近确认的底稿，
// 下次打开从指针槽恢复；指针槽损坏则退回另一槽，再不行退回旧版单键。
export function readState(): State | undefined {
  try {
    const pointer = localStorage.getItem(pointerKey)
    const order = pointer === slots[1] ? [slots[1], slots[0]] : [slots[0], slots[1]]
    for (const key of order) {
      const state = parseState(localStorage.getItem(key))
      if (state) return state
    }
    return parseState(localStorage.getItem(base))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    const active = localStorage.getItem(pointerKey)
    const next = active === slots[0] ? slots[1] : slots[0]
    localStorage.setItem(next, JSON.stringify(state))
    localStorage.setItem(pointerKey, next)
    localStorage.removeItem(base)
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
