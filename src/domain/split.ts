import { evaluate } from './analysis'
import type { Item, Parameters, Result, SplitOp } from '../core/types'

export type SplitPlan = { op: SplitOp; items: Item[] }

const separator = /[、，,；;\s]+/u

export function parseBefore(raw: string): string[] {
  return raw.split(separator).filter(token => token && token !== '无')
}

function formatBefore(tokens: string[]): string {
  return tokens.length ? [...new Set(tokens)].join('、') : '无'
}

export function splitOpId(panelId: string, splitY: number) {
  return `split:${panelId}@${splitY}`
}

function number(item: Item, key: string) {
  return Number(item.values[key])
}

function sameItem(a: Item, b: Item) {
  if (a.id !== b.id || a.name !== b.name || a.group !== b.group || a.note !== b.note) return false
  const keys = new Set([...Object.keys(a.values), ...Object.keys(b.values)])
  for (const key of keys) if (a.values[key] !== b.values[key]) return false
  return true
}

// 试拆：在 splitY 处划横线，把长格拆成上下两格。两格无缝拼合正好是原格；
// 上半紧接着先读，原格前后的先读要求对两半都算数。
export function planSplit(items: Item[], panelId: string, rawY: number): SplitPlan | string {
  const panel = items.find(item => item.id === panelId)
  if (!panel) return '原格已不在底稿中，请刷新后重试。'
  const x = number(panel, 'x')
  const y = number(panel, 'y')
  const width = number(panel, 'width')
  const height = number(panel, 'height')
  const splitY = Math.round(rawY)
  if (!Number.isFinite(splitY) || splitY <= y || splitY >= y + height) {
    return `拆线需落在原格内部（${y + 1} ~ ${y + height - 1} px）。`
  }
  const upperId = `${panelId}-u${splitY}`
  const lowerId = `${panelId}-l${splitY}`
  if (items.some(item => item.id === upperId || item.id === lowerId)) return '这条拆线已经落稿，无需重复拆分。'
  const outgoing = parseBefore(String(panel.values.before ?? ''))
  const upper: Item = {
    id: upperId, name: panel.name + '·上', group: panel.group, note: panel.note,
    values: { x, y, width, height: splitY - y, before: formatBefore([lowerId, ...outgoing]) },
  }
  const lower: Item = {
    id: lowerId, name: panel.name + '·下', group: panel.group, note: panel.note,
    values: { x, y: splitY, width, height: y + height - splitY, before: formatBefore(outgoing) },
  }
  const incoming: string[] = []
  const next: Item[] = []
  for (const item of items) {
    if (item.id === panelId) {
      next.push(upper, lower)
      continue
    }
    const tokens = parseBefore(String(item.values.before ?? ''))
    if (!tokens.includes(panelId)) {
      next.push(item)
      continue
    }
    incoming.push(item.id)
    const rewired = tokens.flatMap(token => (token === panelId ? [upperId, lowerId] : [token]))
    next.push({ ...item, values: { ...item.values, before: formatBefore(rewired) } })
  }
  const op: SplitOp = {
    id: splitOpId(panelId, splitY), at: new Date().toISOString(), panelId, splitY,
    original: structuredClone(panel), upper, lower, incoming,
  }
  return { op, items: next }
}

// 撤销拆分：只动这次拆分改过的内容，其余分格后来做的修改原样保留。
// 拆出的格被改过、被删掉，或有别的格新添了指向它们的先读要求时，提示冲突并保留现稿。
export function revertSplit(items: Item[], op: SplitOp): Item[] | string {
  const upper = items.find(item => item.id === op.upper.id)
  const lower = items.find(item => item.id === op.lower.id)
  if (!upper || !lower) return '拆出的分格已被删除，撤销会留下缺口，已保留现稿。'
  if (!sameItem(upper, op.upper) || !sameItem(lower, op.lower)) {
    return '拆出的分格在拆分后被改过，撤销会覆盖这些修改，已保留现稿。'
  }
  if (items.some(item => item.id === op.original.id)) return '原格编号已被其他分格占用，已保留现稿。'
  const halfIds = new Set([op.upper.id, op.lower.id])
  const incoming = new Set(op.incoming)
  for (const item of items) {
    if (halfIds.has(item.id)) continue
    const refers = parseBefore(String(item.values.before ?? '')).some(token => halfIds.has(token))
    if (refers && !incoming.has(item.id)) {
      return `分格「${item.name}」在拆分后新添了指向拆出格的先读要求，撤销会留下悬空引用，已保留现稿。`
    }
  }
  const next: Item[] = []
  for (const item of items) {
    if (item.id === op.upper.id) {
      next.push(structuredClone(op.original))
      continue
    }
    if (item.id === op.lower.id) continue
    if (incoming.has(item.id)) {
      const tokens = parseBefore(String(item.values.before ?? ''))
      const rewired = tokens.map(token => (halfIds.has(token) ? op.original.id : token))
      next.push({ ...item, values: { ...item.values, before: formatBefore(rewired) } })
      continue
    }
    next.push(item)
  }
  return next
}

function blocked(result: Result) {
  return new Map(result.findings.filter(finding => finding.id.startsWith('blocked-')).map(finding => [finding.id, finding.title]))
}

// 对比拆分前后的读序阻塞，试拆添了循环阻塞就报告冲突（调用方保留原稿）。
export function introducedConflict(before: Item[], after: Item[], checks: Parameters[]): string {
  for (const parameters of checks) {
    const prior = blocked(evaluate(before, parameters))
    const gained = [...blocked(evaluate(after, parameters))].filter(([id]) => !prior.has(id))
    if (gained.length) {
      const names = gained.map(([, title]) => title).join('、')
      return `试拆添了读序冲突（${parameters.direction}）：${names} 卷入循环阻塞。已保留原稿。`
    }
  }
  return ''
}
