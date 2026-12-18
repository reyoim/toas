<script>
const TABS = [
  { value: 'cpu', label: 'CPU' },
  { value: 'gpu', label: 'GPU' },
  { value: 'motherboard', label: '主板' },
  { value: 'ram', label: '内存' },
  { value: 'rom', label: '硬盘' },
  { value: 'power', label: '电源' },
  { value: 'cooling', label: '散热' }
]

const COLUMNS = {
  cpu: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'socket', label: '插槽' },
    { key: 'cores', label: '核心/线程', format: (row) => `${row.cores ?? '—'} / ${row.threads ?? '—'}` },
    { key: 'baseClock', label: '基础频率', format: (row) => (row.baseClock ? `${row.baseClock} GHz` : '—') },
    { key: 'boostClock', label: '加速频率', format: (row) => (row.boostClock ? `${row.boostClock} GHz` : '—') },
    { key: 'tdp', label: 'TDP', format: (row) => (row.tdp ? `${row.tdp} W` : '—') },
    { key: 'igpu', label: '核显', format: (row) => row.igpu || '无' },
    { key: 'release', label: '发布' },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  gpu: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'architecture', label: '架构' },
    { key: 'vram', label: '显存', format: (row) => `${row.vram ?? '—'} GB ${row.memoryType || ''}` },
    { key: 'busWidth', label: '位宽', format: (row) => (row.busWidth ? `${row.busWidth} bit` : '—') },
    { key: 'baseClock', label: '基础频率', format: (row) => (row.baseClock ? `${row.baseClock} MHz` : '—') },
    { key: 'boostClock', label: '加速频率', format: (row) => (row.boostClock ? `${row.boostClock} MHz` : '—') },
    { key: 'tdp', label: '功耗', format: (row) => (row.tdp ? `${row.tdp} W` : '—') },
    { key: 'release', label: '发布' },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  motherboard: [
    { key: 'name', label: '型号', width: 'minmax(240px, 1.6fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'platform', label: '平台' },
    { key: 'socket', label: '插槽' },
    { key: 'chipset', label: '芯片组' },
    { key: 'formFactor', label: '板型' },
    { key: 'memoryType', label: '内存' },
    { key: 'memorySlots', label: '内存槽', format: (row) => (row.memorySlots ? `${row.memorySlots} 条` : '—') },
    { key: 'maxMemory', label: '最大内存', format: (row) => (row.maxMemory ? `${row.maxMemory} GB` : '—') },
    { key: 'm2Slots', label: 'M.2' },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  ram: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'type', label: '类型' },
    { key: 'capacity', label: '容量', format: (row) => `${row.capacity ?? '—'} GB` },
    { key: 'speed', label: '频率', format: (row) => (row.speed ? `${row.speed} MHz` : '—') },
    { key: 'kit', label: '套条' },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  rom: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'type', label: '类型' },
    { key: 'interface', label: '接口' },
    { key: 'formFactor', label: '规格' },
    { key: 'capacity', label: '容量', format: (row) => (row.capacity ? `${row.capacity} GB` : '—') },
    { key: 'readSpeed', label: '读取', format: (row) => (row.readSpeed ? `${row.readSpeed} MB/s` : '—') },
    { key: 'writeSpeed', label: '写入', format: (row) => (row.writeSpeed ? `${row.writeSpeed} MB/s` : '—') },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  power: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'wattage', label: '额定功率', format: (row) => (row.wattage ? `${row.wattage} W` : '—') },
    { key: 'efficiency', label: '认证' },
    { key: 'modular', label: '模组' },
    { key: 'formFactor', label: '规格' },
    { key: 'length', label: '长度', format: (row) => (row.length ? `${row.length} mm` : '—') },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ],
  cooling: [
    { key: 'name', label: '型号', width: 'minmax(220px, 1.4fr)' },
    { key: 'vendor', label: '品牌' },
    { key: 'type', label: '类型' },
    { key: 'height', label: '高度', format: (row) => (row.height ? `${row.height} mm` : '—') },
    { key: 'radiatorSize', label: '冷排', format: (row) => (row.radiatorSize ? `${row.radiatorSize} mm` : '—') },
    { key: 'tdpRating', label: '解热能力', format: (row) => (row.tdpRating ? `${row.tdpRating} W` : '—') },
    { key: 'socketSupport', label: '支持插槽', format: (row) => (Array.isArray(row.socketSupport) ? row.socketSupport.join(' / ') : '—') },
    { key: 'price', label: '参考价', format: (row) => (row.price ? `￥${row.price}` : '—') }
  ]
}

export default {
  name: 'HardwarePage',
  data() {
    return {
      tabs: TABS,
      columns: COLUMNS,
      activeTab: 'cpu',
      parts: { cpu: [], gpu: [], motherboard: [], ram: [], rom: [], power: [], cooling: [] },
      loading: true,
      hardwareError: '',
      page: 1,
      pageSize: 100,
      brand: '',
      keyword: '',
      platform: '',
      socket: '',
      chipset: ''
    }
  },
  computed: {
    currentColumns() {
      return this.columns[this.activeTab] || []
    },
    sourceParts() {
      const list = this.parts[this.activeTab] || []
      if (this.activeTab === 'cpu' || this.activeTab === 'gpu') {
        return list.slice().sort((a, b) => String(a.release || '').localeCompare(String(b.release || '')))
      }
      return list
    },
    brands() {
      return [...new Set(this.sourceParts.map((row) => row.vendor).filter(Boolean))].sort()
    },
    platforms() {
      return [...new Set((this.parts.motherboard || []).map((row) => row.platform).filter(Boolean))]
    },
    sockets() {
      return [
        ...new Set(
          (this.parts.motherboard || [])
            .filter((row) => !this.platform || row.platform === this.platform)
            .map((row) => row.socket)
            .filter(Boolean)
        )
      ]
    },
    chipsets() {
      return [
        ...new Set(
          (this.parts.motherboard || [])
            .filter((row) => !this.platform || row.platform === this.platform)
            .filter((row) => !this.socket || row.socket === this.socket)
            .map((row) => row.chipset)
            .filter(Boolean)
        )
      ]
    },
    filteredParts() {
      let list = this.sourceParts
      if (this.brand) list = list.filter((row) => row.vendor === this.brand)
      if (this.keyword) {
        const keyword = this.keyword.trim().toLowerCase()
        list = list.filter((row) => String(row.name || '').toLowerCase().includes(keyword))
      }
      if (this.activeTab === 'motherboard') {
        if (this.platform) list = list.filter((row) => row.platform === this.platform)
        if (this.socket) list = list.filter((row) => row.socket === this.socket)
        if (this.chipset) list = list.filter((row) => row.chipset === this.chipset)
      }
      return list
    },
    pageCount() {
      return Math.max(1, Math.ceil(this.filteredParts.length / this.pageSize))
    },
    pagedParts() {
      const start = (this.page - 1) * this.pageSize
      return this.filteredParts.slice(start, start + this.pageSize)
    }
  },
  watch: {
    activeTab() {
      this.page = 1
      this.brand = ''
      this.keyword = ''
      this.platform = ''
      this.socket = ''
      this.chipset = ''
    },
    platform() {
      if (this.socket && !this.sockets.includes(this.socket)) this.socket = ''
      if (this.chipset && !this.chipsets.includes(this.chipset)) this.chipset = ''
      this.page = 1
    },
    socket() {
      if (this.chipset && !this.chipsets.includes(this.chipset)) this.chipset = ''
      this.page = 1
    },
    chipset() {
      this.page = 1
    },
    brand() {
      this.page = 1
    },
    keyword() {
      this.page = 1
    }
  },
  async mounted() {
    try {
      if (window.electronAPI?.getDiyParts) {
        const data = await window.electronAPI.getDiyParts()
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
    } catch (error) {
      this.hardwareError = error?.message || '读取硬件数据失败，请稍后重试'
    } finally {
      this.loading = false
    }
  },
  methods: {
    cellValue(row, column) {
      if (column.format) return column.format(row)
      const value = row[column.key]
      return value === undefined || value === null || value === '' ? '—' : value
    },
    goPage(page) {
      this.page = Math.min(this.pageCount, Math.max(1, page))
    },
    resetFilters() {
      this.brand = ''
      this.keyword = ''
      this.platform = ''
      this.socket = ''
      this.chipset = ''
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>硬件信息</h2>
        <div class="desc">按分类查看硬件规格与参考价格</div>
      </div>
      <span class="badge primary">{{ filteredParts.length }} 条记录</span>
    </div>

    <div v-if="hardwareError" class="notice error">{{ hardwareError }}</div>

    <div class="hardware-toolbar">
      <div class="tabs">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          class="tab"
          :class="{ active: activeTab === tab.value }"
          type="button"
          @click="activeTab = tab.value"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="filters">
        <select v-model="brand" class="select filter-select">
          <option value="">全部品牌</option>
          <option v-for="item in brands" :key="item" :value="item">{{ item }}</option>
        </select>

        <template v-if="activeTab === 'motherboard'">
          <select v-model="platform" class="select filter-select">
            <option value="">全部平台</option>
            <option v-for="item in platforms" :key="item" :value="item">{{ item }}</option>
          </select>
          <select v-model="socket" class="select filter-select">
            <option value="">全部插槽</option>
            <option v-for="item in sockets" :key="item" :value="item">{{ item }}</option>
          </select>
          <select v-model="chipset" class="select filter-select">
            <option value="">全部芯片组</option>
            <option v-for="item in chipsets" :key="item" :value="item">{{ item }}</option>
          </select>
        </template>

        <input v-model="keyword" class="input search" placeholder="搜索型号" />
        <button class="btn sm" type="button" @click="resetFilters">重置</button>
      </div>
    </div>

    <div class="card table-card">
      <div class="table-scroll">
        <table class="table">
          <thead>
            <tr>
              <th v-for="column in currentColumns" :key="column.key" :style="{ minWidth: column.width || '80px' }">
                {{ column.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in pagedParts" :key="row.id || `${row.name}-${index}`">
              <td v-for="column in currentColumns" :key="column.key">{{ cellValue(row, column) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!loading && !pagedParts.length" class="empty">没有符合条件的硬件数据</div>
        <div v-if="loading" class="empty">正在读取硬件数据…</div>
      </div>

      <div v-if="pageCount > 1" class="pager">
        <button class="btn sm" type="button" :disabled="page <= 1" @click="goPage(page - 1)">上一页</button>
        <span class="muted">第 {{ page }} / {{ pageCount }} 页</span>
        <button class="btn sm" type="button" :disabled="page >= pageCount" @click="goPage(page + 1)">下一页</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hardware-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-select {
  width: 120px;
  height: 32px;
  font-size: 12px;
}

.search {
  width: 180px;
  height: 32px;
  font-size: 12px;
}

.table-card {
  overflow: hidden;
}

.table-scroll {
  max-height: calc(100vh - 260px);
  min-height: 280px;
  overflow: auto;
}

.table td {
  user-select: text;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 12px;
  border-top: 1px solid var(--border);
  font-size: 12px;
}
</style>
