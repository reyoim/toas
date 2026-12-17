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
    },
    compatibility() {
      const rows = this.allRows.filter((row) => row.partId)
      const checks = []
      const addCheck = (level, text) => checks.push({ level, text })
      const partsByCategory = (category) => rows
        .filter((row) => row.category === category)
        .map((row) => ({ row, part: this.partOf(row) }))
        .filter((item) => item.part)

      const cpuItems = partsByCategory('cpu')
      const gpuItems = partsByCategory('gpu')
      const mbItems = partsByCategory('motherboard')
      const ramItems = partsByCategory('ram')
      const romItems = partsByCategory('rom')
      const coolerItems = partsByCategory('cooling')
      const powerItems = partsByCategory('power')
      const cpu = cpuItems[0]?.part || null
      const mb = mbItems[0]?.part || null

      if (cpuItems.length && mbItems.length) {
        if (cpu.socket === mb.socket) {
          addCheck('ok', `CPU 插槽兼容：${cpu.socket}`)
        } else {
          addCheck('error', `CPU 插槽不兼容：CPU 为 ${cpu.socket}，主板为 ${mb.socket}`)
        }
        if (cpu.vendor && mb.platform && !String(mb.platform).toLowerCase().includes(String(cpu.vendor).toLowerCase())) {
          addCheck('error', `主板平台不匹配：${cpu.vendor} CPU 搭配 ${mb.platform} 平台主板`)
        }
      }

      if (mb && ramItems.length) {
        ramItems.forEach(({ part }) => {
          if (part.type === mb.memoryType) {
            addCheck('ok', `内存类型兼容：${part.type}`)
          } else {
            addCheck('error', `内存类型不兼容：${part.name} 为 ${part.type}，主板支持 ${mb.memoryType}`)
          }
        })
        const modules = ramItems.reduce((sum, { row, part }) => {
          const match = String(part.kit || '').match(/[×x]\s*(\d+)/)
          const count = match ? Number(match[1]) : 1
          return sum + count * Math.max(1, Number(row.quantity) || 1)
        }, 0)
        if (mb.memorySlots && modules > mb.memorySlots) {
          addCheck('error', `内存插槽不足：需要 ${modules} 条，主板仅有 ${mb.memorySlots} 个插槽`)
        } else if (mb.memorySlots) {
          addCheck('ok', `内存插槽足够：占用 ${modules} / ${mb.memorySlots}`)
        }
        const totalMemory = ramItems.reduce((sum, { row, part }) => sum + (Number(part.capacity) || 0) * Math.max(1, Number(row.quantity) || 1), 0)
        if (mb.maxMemory && totalMemory > mb.maxMemory) {
          addCheck('error', `内存容量超出主板上限：${totalMemory} GB > ${mb.maxMemory} GB`)
        } else if (totalMemory) {
          addCheck('ok', `内存容量 ${totalMemory} GB，主板最大支持 ${mb.maxMemory || '—'} GB`)
        }
      }

      if (cpu && coolerItems.length) {
        coolerItems.forEach(({ part }) => {
          const supported = Array.isArray(part.socketSupport)
            ? part.socketSupport.map((item) => String(item).toUpperCase())
            : []
          if (supported.length && !supported.includes(String(cpu.socket).toUpperCase())) {
            addCheck('error', `散热器接口不兼容：${part.name} 不支持 ${cpu.socket}`)
          } else if (supported.length) {
            addCheck('ok', `散热器接口兼容：${part.name} 支持 ${cpu.socket}`)
          }
          if (part.tdpRating && cpu.tdp && Number(part.tdpRating) < Number(cpu.tdp)) {
            addCheck('warn', `散热器解热能力偏低：${part.tdpRating}W < CPU 功耗 ${cpu.tdp}W`)
          }
        })
      }

      if (mb && romItems.length) {
        const m2Count = romItems.reduce((sum, { row, part }) => {
          const isM2 = /M\.2/i.test(`${part.formFactor || ''} ${part.type || ''}`)
          return sum + (isM2 ? Math.max(1, Number(row.quantity) || 1) : 0)
        }, 0)
        const sataCount = romItems.reduce((sum, { row, part }) => {
          const isM2 = /M\.2/i.test(`${part.formFactor || ''} ${part.type || ''}`)
          return sum + (!isM2 ? Math.max(1, Number(row.quantity) || 1) : 0)
        }, 0)
        if (mb.m2Slots && m2Count > mb.m2Slots) {
          addCheck('error', `M.2 插槽不足：需要 ${m2Count} 个，主板提供 ${mb.m2Slots} 个`)
        } else if (m2Count) {
          addCheck('ok', `M.2 插槽足够：占用 ${m2Count} / ${mb.m2Slots || '—'}`)
        }
        if (mb.sataPorts && sataCount > mb.sataPorts) {
          addCheck('error', `SATA 接口不足：需要 ${sataCount} 个，主板提供 ${mb.sataPorts} 个`)
        } else if (sataCount) {
          addCheck('ok', `SATA 接口足够：占用 ${sataCount} / ${mb.sataPorts || '—'}`)
        }
      }

      let estimatedPower = 0
      if (cpu || gpuItems.length || mb || ramItems.length || romItems.length) {
        estimatedPower += 70 // 主板、风扇、内存与硬盘的基础功耗
        cpuItems.forEach(({ row, part }) => {
          estimatedPower += (Number(part.tdp) || 0) * Math.max(1, Number(row.quantity) || 1)
        })
        gpuItems.forEach(({ row, part }) => {
          estimatedPower += (Number(part.tdp) || 0) * Math.max(1, Number(row.quantity) || 1)
        })
        ramItems.forEach(({ row }) => {
          estimatedPower += 4 * Math.max(1, Number(row.quantity) || 1)
        })
        romItems.forEach(({ row }) => {
          estimatedPower += 8 * Math.max(1, Number(row.quantity) || 1)
        })
        estimatedPower = Math.round(estimatedPower)
      }
      const recommendedPsu = estimatedPower ? Math.ceil((estimatedPower * 1.3) / 50) * 50 : 0
      let selectedPsu = 0
      if (powerItems.length) {
        selectedPsu = powerItems.reduce((sum, { row, part }) => sum + (Number(part.wattage) || 0) * Math.max(1, Number(row.quantity) || 1), 0)
        if (selectedPsu < estimatedPower) {
          addCheck('error', `电源功率不足：已选 ${selectedPsu}W，低于预估功耗 ${estimatedPower}W`)
        } else if (selectedPsu < recommendedPsu) {
          addCheck('warn', `电源余量偏小：已选 ${selectedPsu}W，建议至少 ${recommendedPsu}W`)
        } else {
          addCheck('ok', `电源功率充足：已选 ${selectedPsu}W，建议 ≥ ${recommendedPsu}W`)
        }
      } else if (estimatedPower) {
        addCheck('warn', `尚未选择电源，预估功耗 ${estimatedPower}W，建议选择 ${recommendedPsu}W 以上电源`)
      }

      return {
        checks,
        estimatedPower,
        recommendedPsu,
        selectedPsu,
        hasSelection: rows.length > 0
      }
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
      return this.rowPrice(row) * Math.max(1, Number(row.quantity) || 1)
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

    <section class="card compat-card">
      <div class="compat-head">
        <div>
          <div class="compat-title">兼容性与功耗</div>
          <div class="muted small">根据已选配件自动检查插槽、内存、散热与电源功率</div>
        </div>
        <div class="compat-power">
          <div class="compat-power-item">
            <span>预估功耗</span>
            <strong class="mono">{{ compatibility.estimatedPower ? `${compatibility.estimatedPower} W` : '—' }}</strong>
          </div>
          <div class="compat-power-item">
            <span>建议电源</span>
            <strong class="mono">{{ compatibility.recommendedPsu ? `≥ ${compatibility.recommendedPsu} W` : '—' }}</strong>
          </div>
          <div v-if="compatibility.selectedPsu" class="compat-power-item">
            <span>已选电源</span>
            <strong class="mono">{{ compatibility.selectedPsu }} W</strong>
          </div>
        </div>
      </div>

      <div v-if="!compatibility.hasSelection" class="compat-empty muted">选择配件后显示兼容性检查结果</div>
      <div v-else class="compat-list">
        <div v-for="(check, index) in compatibility.checks" :key="index" class="compat-item" :class="check.level">
          <span class="compat-dot"></span>
          <span>{{ check.text }}</span>
        </div>
      </div>
    </section>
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

.compat-card {
  margin-top: 16px;
  padding: 16px;
}

.compat-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.compat-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
}

.compat-power {
  display: flex;
  gap: 18px;
  flex-wrap: wrap;
}

.compat-power-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.compat-power-item span {
  font-size: 11.5px;
  color: var(--text-3);
}

.compat-power-item strong {
  font-size: 15px;
  color: var(--text);
}

.compat-empty {
  padding: 18px 0 4px;
  font-size: 12.5px;
}

.compat-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
}

.compat-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-2);
  line-height: 1.55;
}

.compat-dot {
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-radius: 50%;
  flex: none;
  background: var(--text-3);
}

.compat-item.ok .compat-dot {
  background: #16a34a;
}

.compat-item.warn {
  color: #b45309;
}

.compat-item.warn .compat-dot {
  background: #d97706;
}

.compat-item.error {
  color: #dc2626;
}

.compat-item.error .compat-dot {
  background: #dc2626;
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
