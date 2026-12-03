<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { scenarios } from '../domain/controls'
import { introducedConflict, parseBefore, planSplit } from '../domain/split'
import { useWorkspace, workspace } from '../store'
import type { Item } from '../core/types'

const props = defineProps<{ panelId: string }>()
const emit = defineEmits<{ close: [] }>()

const app = useWorkspace()
const page = { width: Number(scenarios[0].values.width), height: Number(scenarios[0].values.height) }
const checks = [scenarios[0].values, scenarios[1].values]

const root = ref<HTMLElement>()
const canvas = ref<SVGSVGElement>()
const armedId = ref('')
const splitY = ref(0)
const error = ref('')
const notice = ref('')

const armed = computed(() => app.state.items.find(item => item.id === armedId.value))
const trial = computed(() => (armedId.value ? planSplit(app.state.items, armedId.value, splitY.value) : ''))
const plan = computed(() => (typeof trial.value === 'object' ? trial.value : undefined))
const planError = computed(() => (armedId.value && typeof trial.value === 'string' ? trial.value : ''))
const conflict = computed(() => (plan.value ? introducedConflict(app.state.items, plan.value.items, checks) : ''))
const outgoing = computed(() => (plan.value ? parseBefore(String(plan.value.op.original.values.before ?? '')) : []))

watch(() => props.panelId, id => { if (id) arm(id) }, { immediate: true })

function arm(id: string) {
  const panel = app.state.items.find(item => item.id === id)
  if (!panel) return
  armedId.value = id
  splitY.value = Math.round(Number(panel.values.y) + Number(panel.values.height) / 2)
  error.value = ''
  notice.value = ''
  root.value?.scrollIntoView({ block: 'nearest' })
}

function locate(event: PointerEvent) {
  const ctm = canvas.value?.getScreenCTM()
  if (!ctm) return
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse())
}

function within(item: Item, point: DOMPoint) {
  const x = Number(item.values.x)
  const y = Number(item.values.y)
  return point.x >= x && point.x <= x + Number(item.values.width) && point.y >= y && point.y <= y + Number(item.values.height)
}

function press(event: PointerEvent) {
  const point = locate(event)
  if (!point) return
  const hit = [...app.state.items].reverse().find(item => within(item, point))
  if (!hit) return
  arm(hit.id)
  moveLine(point.y)
}

function drag(event: PointerEvent) {
  if (event.buttons !== 1 || !armed.value) return
  const point = locate(event)
  if (point) moveLine(point.y)
}

function moveLine(rawY: number) {
  const panel = armed.value
  if (!panel) return
  const y = Number(panel.values.y)
  const bottom = y + Number(panel.values.height)
  splitY.value = Math.min(bottom - 1, Math.max(y + 1, Math.round(rawY)))
}

function confirm() {
  if (!plan.value || conflict.value) return
  const message = workspace.confirmSplit(armedId.value, splitY.value)
  error.value = message
  if (message) return
  notice.value = '已落稿：原格拆为上下两格，先读要求已同步改指两半。'
  armedId.value = ''
  emit('close')
}

function cancel() {
  armedId.value = ''
  error.value = ''
  emit('close')
}

function undo(opId: string) {
  const message = workspace.undoSplit(opId)
  error.value = message
  notice.value = message ? '' : '已撤销拆分，原格恢复，其余分格后来的修改保持不变。'
}
</script>

<template>
  <section ref="root" class="panel split-panel">
    <div class="actions"><h2>长格试拆</h2><StatusPill :tone="armed ? 'warn' : 'neutral'">{{ armed ? '试拆中 · 未落稿' : '原稿' }}</StatusPill></div>
    <p>窄版放不下长格时，在底稿上点选该格并划一条横线试拆：上下两格拼起来正好是原格，上半紧接着先读，原格前后的先读要求对两半都算数。确认读序无碍后再落稿。</p>
    <div class="split-grid">
      <svg ref="canvas" class="split-canvas" :viewBox="`0 0 ${page.width} ${page.height}`" role="img" aria-label="分格底稿试拆画布"
        @pointerdown="press" @pointermove="drag">
        <g v-for="item in app.state.items" :key="item.id" :data-armed="item.id === armedId">
          <title>{{ item.name }} · {{ item.id }}</title>
          <rect :x="item.values.x" :y="item.values.y" :width="item.values.width" :height="item.values.height" />
          <text v-if="Number(item.values.width) >= 60" :x="Number(item.values.x) + 8" :y="Number(item.values.y) + 21" font-size="15">{{ item.name }}</text>
        </g>
        <template v-if="armed">
          <line class="split-line" :x1="armed.values.x" :x2="Number(armed.values.x) + Number(armed.values.width)" :y1="splitY" :y2="splitY" />
          <text class="split-line-label" :x="Number(armed.values.x) + 6" :y="splitY - 7" font-size="15">y = {{ splitY }}</text>
        </template>
      </svg>
      <div v-if="armed" class="split-preview">
        <label class="field"><span>拆线纵坐标<small>px</small></span>
          <input v-model.number="splitY" type="number" :min="Number(armed.values.y) + 1" :max="Number(armed.values.y) + Number(armed.values.height) - 1" step="1" />
        </label>
        <template v-if="plan">
          <dl>
            <dt>上半 · {{ plan.op.upper.name }}</dt>
            <dd>y {{ plan.op.upper.values.y }} 起，高 {{ plan.op.upper.values.height }} px，紧接着先读。</dd>
            <dt>下半 · {{ plan.op.lower.name }}</dt>
            <dd>y {{ plan.op.lower.values.y }} 起，高 {{ plan.op.lower.values.height }} px。两格拼合正好是原格。</dd>
            <dt>先读要求</dt>
            <dd>{{ outgoing.length ? `原格的 ${outgoing.length} 条先读要求对两半都算数` : '原格没有向后的先读要求' }}；{{ plan.op.incoming.length ? `${plan.op.incoming.length} 格指向原格的先读要求改指两半` : '没有指向原格的先读要求' }}。</dd>
          </dl>
          <p v-if="conflict" class="feedback" role="alert">{{ conflict }}</p>
          <p v-else class="split-ok">两种横向阅读版读序均无新增冲突，可以落稿。</p>
        </template>
        <p v-else-if="planError" class="feedback" role="alert">{{ planError }}</p>
        <div class="actions action-row">
          <AppButton primary :disabled="!plan || !!conflict" @click="confirm">确认落稿</AppButton>
          <AppButton @click="cancel">取消试拆</AppButton>
        </div>
      </div>
      <p v-else class="muted">在左侧底稿点选要试拆的长格，或在下方表格里点「试拆」。</p>
    </div>
    <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    <p v-if="notice" class="split-ok" role="status">{{ notice }}</p>
    <div v-if="app.state.splits.length" class="split-log">
      <h3>已确认拆分</h3>
      <ul>
        <li v-for="op in app.state.splits" :key="op.id">
          <span>{{ op.original.name }} → {{ op.upper.name }} ＋ {{ op.lower.name }} <small>拆线 y = {{ op.splitY }}</small></span>
          <AppButton class="small-button" :aria-label="'撤销拆分 ' + op.original.name" @click="undo(op.id)">撤销拆分</AppButton>
        </li>
      </ul>
    </div>
  </section>
</template>
