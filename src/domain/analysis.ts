import type { Finding, Item, Parameters, Result, Tone } from '../core/types'

type Panel = { id: string; name: string; x: number; y: number; width: number; height: number; before: string }
type OrderGraph = Map<string, Set<string>>

function readPanel(item: Item): Panel {
  return {
    id: item.id,
    name: item.name,
    x: Number(item.values.x),
    y: Number(item.values.y),
    width: Number(item.values.width),
    height: Number(item.values.height),
    before: String(item.values.before),
  }
}

function sortPanels(panels: Panel[], graph: OrderGraph, rightFirst: boolean): Panel[] {
  const byId = new Map(panels.map(panel => [panel.id, panel]))
  const indegrees = new Map(panels.map(panel => [panel.id, 0]))
  for (const targets of graph.values()) {
    for (const target of targets) indegrees.set(target, (indegrees.get(target) ?? 0) + 1)
  }

  const compare = (a: Panel, b: Panel) => a.y - b.y
    || (rightFirst ? b.x - a.x : a.x - b.x)
    || a.id.localeCompare(b.id)
  const next = panels.filter(panel => indegrees.get(panel.id) === 0).sort(compare)
  const ordered: Panel[] = []
  while (next.length) {
    const panel = next.shift()
    if (!panel) break
    ordered.push(panel)
    for (const target of graph.get(panel.id) ?? []) {
      const remaining = (indegrees.get(target) ?? 1) - 1
      indegrees.set(target, remaining)
      const unlocked = byId.get(target)
      if (remaining === 0 && unlocked) next.push(unlocked)
    }
    next.sort(compare)
  }
  return ordered
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const width = Math.max(1, Number(parameters.width) || 1)
  const height = Math.max(1, Number(parameters.height) || 1)
  const gutter = Math.max(0, Number(parameters.gutter) || 0)
  const rightFirst = parameters.direction === '逐行从右读'
  const panels = items.map(readPanel)
  const outOfBounds = panels.filter(panel => !(panel.x >= 0 && panel.y >= 0
    && panel.width > 0 && panel.height > 0
    && panel.x + panel.width <= width && panel.y + panel.height <= height))
  const invalidIds = new Set(outOfBounds.map(panel => panel.id))
  const usable = panels.filter(panel => !invalidIds.has(panel.id))
  const graph: OrderGraph = new Map(usable.map(panel => [panel.id, new Set()]))
  const flagged = new Set(invalidIds)
  const issues: Finding[] = outOfBounds.map(panel => ({
    id: 'bounds-' + panel.id, title: panel.name, value: '超出画幅',
    detail: `右下边界为 ${panel.x + panel.width} × ${panel.y + panel.height} px，画幅为 ${width} × ${height} px。`,
    tone: 'warn',
  }))
  let overlapCount = 0
  let gutterCount = 0
  for (const [leftIndex, a] of usable.entries()) {
    for (const b of usable.slice(leftIndex + 1)) {
      const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      if (xOverlap > 0 && yOverlap > 0) {
        overlapCount++
        flagged.add(a.id)
        flagged.add(b.id)
        issues.push({
          id: `overlap-${a.id}-${b.id}`, title: `${a.name} × ${b.name}`, value: '分格重叠',
          detail: `两格可见区域交叠 ${xOverlap} × ${yOverlap} px。先回改分格边界。`, tone: 'warn',
        })
        continue
      }
      const stacked = yOverlap <= 0
      const aFirst = stacked ? a.y < b.y : rightFirst ? a.x > b.x : a.x < b.x
      const [first, second] = aFirst ? [a, b] : [b, a]
      graph.get(first.id)?.add(second.id)
      if (xOverlap <= 0 && yOverlap <= 0) continue
      const separation = -(stacked ? yOverlap : xOverlap)
      if (separation >= gutter) continue
      flagged.add(a.id)
      flagged.add(b.id)
      gutterCount++
      issues.push({
        id: `gutter-${a.id}-${b.id}`, title: `${first.name} → ${second.name}`, value: `${separation} px`,
        detail: `${stacked ? '纵向' : '横向'}间距小于 ${gutter} px。`, tone: 'warn',
      })
    }
  }

  for (const panel of usable) {
    for (const target of new Set(panel.before.split(/[、，,；;\s]+/u).filter(value => value && value !== '无'))) {
      if (graph.has(target)) graph.get(panel.id)?.add(target)
      else {
        flagged.add(panel.id)
        issues.push({
          id: `missing-${panel.id}-${target}`, title: panel.name, value: '约束目标缺失',
          detail: `手动先读要求引用了无法参与排序的分格 ${target}。`, tone: 'warn',
        })
      }
    }
  }

  const ordered = sortPanels(usable, graph, rightFirst)
  const rank = new Map(ordered.map((panel, index) => [panel.id, index + 1]))
  const blocked = usable.filter(panel => !rank.has(panel.id))
  for (const panel of blocked) {
    flagged.add(panel.id)
    issues.push({
      id: 'blocked-' + panel.id, title: panel.name, value: '读序阻塞',
      detail: '优先要求成环，循环本身及其后续分格无法完整排序。', tone: 'warn',
    })
  }
  const orderFindings: Finding[] = ordered.map((panel, index) => ({
    id: panel.id, title: panel.name, value: `第 ${index + 1} 格`,
    detail: `左上角 (${panel.x}, ${panel.y})，分格 ${panel.id}。`,
    tone: flagged.has(panel.id) ? 'neutral' : 'good',
  }))
  const plot = {
    title: '分格页及拟订读序', unit: '格', variant: 'matrix' as const,
    marks: ordered.map((panel, index) => ({ label: panel.name, value: index + 1, group: panel.id })),
    layout: {
      width, height,
      blocks: panels.filter(panel => Number.isFinite(panel.x + panel.y + panel.width + panel.height)
        && panel.width > 0 && panel.height > 0)
        .map(panel => ({
          x: panel.x, y: panel.y, width: panel.width, height: panel.height,
          label: rank.has(panel.id) ? `${rank.get(panel.id)} · ${panel.name}` : panel.name,
          tone: (flagged.has(panel.id) ? 'warn' : 'good') as Tone,
        })),
    },
  }

  return {
    headline: blocked.length ? `${blocked.length} 格读序受循环阻塞`
      : ordered.length ? `${ordered[0]?.name}起读 · ${ordered.length} 格` : '等待画幅内的分格',
    summary: `${rightFirst ? '右起' : '左起'}版采用自上而下的行序。边界、重叠、间距和手动约束冲突记录在下方。`,
    metrics: [
      { label: '已排读序', value: String(ordered.length), detail: `页内共 ${usable.length} 格` },
      { label: '位置冲突', value: String(overlapCount + outOfBounds.length), detail: `${overlapCount} 处重叠，${outOfBounds.length} 格越界` },
      { label: '过窄间距', value: String(gutterCount), detail: `上下或同行相邻投影，阈值 ${gutter} px` },
    ],
    findings: [...issues, ...orderFindings],
    plot,
  }
}
