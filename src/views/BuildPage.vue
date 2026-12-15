<script>
import { showDialog } from '../utils/dialog'

const FIXED_SLOTS = [
  { slot: 'cpu', category: 'cpu', label: 'CPU' },
  { slot: 'cooler', category: 'cooling', label: '散热' },
  { slot: 'motherboard', category: 'motherboard', label: '主板' },
  { slot: 'gpu', category: 'gpu', label: '显卡' },
  { slot: 'ram', category: 'ram', label: '内存' },
  { slot: 'rom', category: 'rom', label: '硬盘' },
  { slot: 'power', category: 'power', label: '电源' }
]

const CATEGORY_OPTIONS = [
  { value: 'cpu', label: 'CPU' },
  { value: 'cooling', label: '散热' },
  { value: 'motherboard', label: '主板' },
  { value: 'gpu', label: '显卡' },
  { value: 'ram', label: '内存' },
  { value: 'rom', label: '硬盘' },
  { value: 'power', label: '电源' }
]

function makeRow(category, partId = '', quantity = 1, custom = false) {
  return {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    category,
    partId,
    quantity,
    custom
  }
}

export default {
  name: 'BuildPage',
  data() {
    return {
      parts: { cpu: [], gpu: [], motherboard: [], ram: [], rom: [], power: [], cooling: [] },
      fixedRows: [],
      extraRows: [],
      loaded: false,
      saving: false,
      categoryOptions: CATEGORY_OPTIONS
    }
  },
  computed: {
    allParts() {
      return this.parts
    },
    total() {
      return this.allRows.reduce((sum, row) => sum + this.rowSubtotal(row), 0)
    },
    allRows() {
      return [...this.fixedRows, ...this.extraRows]
    }
  },
  watch: {
    fixedRows: { handler() { this.scheduleSave() }, deep: true },
    extraRows: { handler() { this.scheduleSave() }, deep: true }
  },
  async mounted() {
    const api = window.electronAPI
    if (api?.getDiyParts) {
      const data = await api.getDiyParts()
      this.parts = {
        cpu: data?.cpu || [],
        gpu: data?.gpu || [],
        motherboard: data?.motherboard || [],
        ram: data?.ram || [],
        rom: data?.rom || [],
        power: data?.power || [],
        cooling: data?.cooling || []
      }
    }

    let saved = []
    if (api?.getBuild) saved = (await api.getBuild()) || []

    this.fixedRows = FIXED_SLOTS.map((slot) => {
      const row = Array.isArray(saved)
        ? saved.find((item) => item && (item.slot === slot.slot || item.category === slot.category))
        : null
      const partId = row?.partId || (slot.slot === 'cooler' ? row?.cooler || row?.cool1 : '') || ''
      return { ...makeRow(slot.category, partId, Number(row?.quantity) || 1, false), slot: slot.slot }
    })

    this.extraRows = (Array.isArray(saved) ? saved : [])
      .filter((item) => item && (item.custom || (item.slot && !FIXED_SLOTS.some((fixed) => fixed.slot === item.slot))))
      .map((item) => makeRow(item.category || 'rom', item.partId || '', Number(item.quantity) || 1, true))

    // 配件栏位默认显示 1 个
    if (!this.extraRows.length) this.extraRows.push(makeRow('rom', '', 1, true))
    this.loaded = true
  },
  beforeUnmount() {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    if (this.loaded) this.saveNow()
  },
  methods: {
    labelFor(row) {
      const fixed = FIXED_SLOTS.find((slot) => slot.slot === row.slot)
      if (fixed) return fixed.label
      const index = this.extraRows.indexOf(row)
      return `配件 ${index + 1}`
    },
    optionsFor(category) {
      const list = this.parts[category === 'cooling' ? 'cooling' : category] || []
      return list.map((part) => ({
        value: part.id,
        label: `${part.name}${part.price ? ` ￥${part.price}` : ''}`
      }))
    },
    partOf(row) {
      const list = this.parts[row.category === 'cooling' ? 'cooling' : row.category] || []
      return list.find((part) => part.id === row.partId) || null
    },
    rowPrice(row) {
      return Number(this.partOf(row)?.price) || 0
    },
    rowSubtotal(row) {
      return this.rowPrice(row) * (Number(row.quantity) || 0)
    },
    addRow() {
      this.extraRows.push(makeRow('rom', '', 1, true))
    },
    async removeRow(row) {
      const index = this.extraRows.indexOf(row)
      if (index < 0) return
      const confirmed = await showDialog({
        title: '删除栏位',
        message: `确定删除「${this.labelFor(row)}」这个栏位吗？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      const currentIndex = this.extraRows.indexOf(row)
      if (currentIndex >= 0) this.extraRows.splice(currentIndex, 1)
    },
    scheduleSave() {
      if (!this.loaded) return
      if (this.saveTimer) clearTimeout(this.saveTimer)
      this.saveTimer = setTimeout(() => this.saveNow(), 600)
    },
    async saveNow() {
      if (!this.loaded || !window.electronAPI?.saveBuild) return
      this.saving = true
      const payload = this.allRows.map((row) => ({
        slot: row.slot || '',
        category: row.category,
        partId: row.partId,
        quantity: Number(row.quantity) || 1,
        // 散热栏位以 cooler 字段存储，兼容旧版 cool1
        ...(row.category === 'cooling' ? { cooler: row.partId, cool1: row.partId } : {}),
        custom: Boolean(row.custom)
      }))
      await window.electronAPI.saveBuild(payload)
      this.saving = false
    },
    formatPrice(value) {
      return `￥${(Number(value) || 0).toLocaleString('zh-CN')}`
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>电脑组装</h2>
        <div class="desc">选择配件自动汇总价格，修改后 600ms 自动保存</div>
      </div>
      <div class="row">
        <span v-if="saving" class="muted small">保存中…</span>
        <button class="btn primary" type="button" @click="addRow">添加配件栏位</button>
      </div>
    </div>

    <div class="card build-card">
      <div class="build-head">
        <span>配件</span>
        <span class="col-category">分类</span>
        <span class="col-part">型号</span>
        <span class="col-qty">数量</span>
        <span class="col-price">单价</span>
        <span class="col-subtotal">小计</span>
        <span class="col-action"></span>
      </div>

      <div
        v-for="row in fixedRows"
        :key="`${row.slot}-${row.id}`"
        class="build-row"
      >
        <span class="slot-label">{{ labelFor(row) }}</span>
        <span class="col-category">
          <span class="badge">{{ row.category === 'cooling' ? '散热' : labelFor(row) }}</span>
        </span>
        <span class="col-part">
          <select v-model="row.partId" class="select">
            <option value="">未选择</option>
            <option v-for="option in optionsFor(row.category)" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </span>
        <span class="col-qty">
          <input v-model.number="row.quantity" class="input qty" type="number" min="1" step="1" />
        </span>
        <span class="col-price mono">{{ row.partId ? formatPrice(rowPrice(row)) : '—' }}</span>
        <span class="col-subtotal mono">{{ row.partId ? formatPrice(rowSubtotal(row)) : '—' }}</span>
        <span class="col-action"></span>
      </div>

      <div
        v-for="(row, index) in extraRows"
        :key="row.id"
        class="build-row extra"
      >
        <span class="slot-label">配件 {{ index + 1 }}</span>
        <span class="col-category">
          <select v-model="row.category" class="select category-select">
            <option v-for="option in categoryOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </span>
        <span class="col-part">
          <select v-model="row.partId" class="select">
            <option value="">未选择</option>
            <option v-for="option in optionsFor(row.category)" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </span>
        <span class="col-qty">
          <input v-model.number="row.quantity" class="input qty" type="number" min="1" step="1" />
        </span>
        <span class="col-price mono">{{ row.partId ? formatPrice(rowPrice(row)) : '—' }}</span>
        <span class="col-subtotal mono">{{ row.partId ? formatPrice(rowSubtotal(row)) : '—' }}</span>
        <span class="col-action">
          <button class="icon-btn" type="button" title="删除栏位" @click="removeRow(row)">✕</button>
        </span>
      </div>

      <div class="build-total">
        <span class="muted">共 {{ allRows.filter((row) => row.partId).length }} 件配件</span>
        <div class="total-value">
          合计 <strong>{{ formatPrice(total) }}</strong>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.build-card {
  overflow: hidden;
}

.build-head,
.build-row {
  display: grid;
  grid-template-columns: 76px 90px minmax(180px, 1fr) 78px 90px 100px 34px;
  align-items: center;
  gap: 10px;
  padding: 11px 16px;
}

.build-head {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.4));
  border-bottom: 1px solid var(--border);
}

.build-row {
  border-bottom: 1px dashed var(--border);
  transition: background 220ms ease;
}

.build-row:hover {
  background: rgba(47, 111, 237, 0.035);
}

.build-row.extra {
  background: rgba(47, 111, 237, 0.025);
  box-shadow: inset 3px 0 0 rgba(47, 111, 237, 0.35);
}

.build-row.extra:hover {
  background: rgba(47, 111, 237, 0.055);
}

.slot-label {
  font-size: 13px;
  font-weight: 500;
}

.col-price,
.col-subtotal {
  text-align: right;
  font-size: 12px;
}

.qty {
  width: 100%;
  height: 30px;
  text-align: center;
}

.category-select {
  height: 30px;
  font-size: 12px;
}

.col-part .select {
  height: 30px;
  font-size: 12px;
}

.col-action {
  display: flex;
  justify-content: flex-end;
}

.build-total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  background: linear-gradient(180deg, rgba(47, 111, 237, 0.05), rgba(47, 111, 237, 0.02));
  border-top: 1px solid var(--border);
}

.total-value {
  font-size: 13px;
  color: var(--text-2);
}

.total-value strong {
  margin-left: 6px;
  font-size: 22px;
  color: var(--primary);
  letter-spacing: -0.3px;
}

.small {
  font-size: 12px;
}

@media (max-width: 1000px) {
  .build-head,
  .build-row {
    grid-template-columns: 64px 80px minmax(140px, 1fr) 64px 76px 88px 30px;
    gap: 8px;
    padding: 10px;
  }
}
</style>
