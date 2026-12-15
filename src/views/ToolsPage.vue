<script>
const TOOLS = [
  {
    id: 'json',
    name: 'JSON格式化',
    badge: '{}',
    desc: 'JSON 美化、压缩与语法校验',
    keywords: ['json', '格式化', '美化', '压缩', '校验', 'format']
  },
  {
    id: 'encoding',
    name: '编码转换',
    badge: 'AB',
    desc: 'UTF8 / Unicode / 时间戳 / BASE64',
    keywords: ['utf8', 'utf-8', 'unicode', 'time', '时间戳', '时间', 'base64', '编码', '图片转base64']
  },
  {
    id: 'radix',
    name: '进制转换',
    badge: '10',
    desc: '二进制 / 八进制 / 十进制 / 十六进制互转',
    keywords: ['进制', '二进制', '八进制', '十进制', '十六进制', 'radix', 'bin', 'hex']
  },
  {
    id: 'unit',
    name: '单位转换',
    badge: 'm',
    desc: '长度、重量、体积、温度等单位换算',
    keywords: ['单位', '长度', '重量', '体积', '温度', '换算', '米', '千克', '摄氏度']
  }
]

const UNIT_GROUPS = {
  length: {
    label: '长度',
    units: [
      { value: 'm', label: '米 (m)', factor: 1 },
      { value: 'km', label: '千米 (km)', factor: 1000 },
      { value: 'cm', label: '厘米 (cm)', factor: 0.01 },
      { value: 'mm', label: '毫米 (mm)', factor: 0.001 },
      { value: 'li', label: '里', factor: 500 },
      { value: 'mile', label: '英里 (mi)', factor: 1609.344 },
      { value: 'foot', label: '英尺 (ft)', factor: 0.3048 },
      { value: 'inch', label: '英寸 (in)', factor: 0.0254 }
    ]
  },
  weight: {
    label: '重量',
    units: [
      { value: 'kg', label: '千克 (kg)', factor: 1 },
      { value: 'g', label: '克 (g)', factor: 0.001 },
      { value: 'mg', label: '毫克 (mg)', factor: 0.000001 },
      { value: 'ton', label: '吨 (t)', factor: 1000 },
      { value: 'jin', label: '斤', factor: 0.5 },
      { value: 'lb', label: '磅 (lb)', factor: 0.45359237 }
    ]
  },
  volume: {
    label: '体积',
    units: [
      { value: 'L', label: '升 (L)', factor: 1 },
      { value: 'mL', label: '毫升 (mL)', factor: 0.001 },
      { value: 'm3', label: '立方米 (m³)', factor: 1000 },
      { value: 'cm3', label: '立方厘米 (cm³)', factor: 0.001 },
      { value: 'gal', label: '加仑 (美制)', factor: 3.785411784 }
    ]
  },
  temperature: {
    label: '温度',
    units: [
      { value: 'c', label: '摄氏度 (℃)' },
      { value: 'f', label: '华氏度 (℉)' },
      { value: 'k', label: '开尔文 (K)' }
    ]
  }
}

function parseRadix(text, base) {
  const raw = String(text ?? '').trim()
  if (!raw) return null
  let negative = false
  let body = raw
  if (body[0] === '-' || body[0] === '+') {
    negative = body[0] === '-'
    body = body.slice(1)
  }
  if (!body) return null
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz'
  const radix = BigInt(base)
  let value = 0n
  for (const char of body.toLowerCase()) {
    const digit = digits.indexOf(char)
    if (digit < 0 || digit >= base) return null
    value = value * radix + BigInt(digit)
  }
  return negative ? -value : value
}

export default {
  name: 'ToolsPage',
  data() {
    return {
      tools: TOOLS,
      keyword: '',
      page: 1,
      pageSize: 12,
      activeTool: null,
      copied: '',
      // JSON
      jsonInput: '',
      jsonOutput: '',
      jsonError: '',
      // 编码转换
      encTab: 'utf8',
      encInput: '',
      encOutput: '',
      timeInput: '',
      timeResult: '',
      dateInput: '',
      dateResult: '',
      base64Input: '',
      base64Output: '',
      imageBase64: '',
      // 进制转换
      radixInput: '255',
      radixBase: 10,
      // 单位转换
      unitCategory: 'length',
      unitValue: 1,
      unitFrom: 'm',
      unitTo: 'km'
    }
  },
  computed: {
    filteredTools() {
      const tokens = String(this.keyword || '')
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
      const list = tokens.length
        ? this.tools.filter((tool) => {
            const haystack = `${tool.name} ${tool.desc} ${tool.keywords.join(' ')}`.toLowerCase()
            return tokens.every((token) => haystack.includes(token))
          })
        : this.tools.slice()
      return list
    },
    totalPages() {
      return Math.max(1, Math.ceil(this.filteredTools.length / this.pageSize))
    },
    pagedTools() {
      const start = (this.page - 1) * this.pageSize
      return this.filteredTools.slice(start, start + this.pageSize)
    },
    unitOptions() {
      return UNIT_GROUPS[this.unitCategory]?.units || []
    },
    radixResults() {
      const value = parseRadix(this.radixInput, Number(this.radixBase))
      if (value === null) return null
      return {
        2: value.toString(2),
        8: value.toString(8),
        10: value.toString(10),
        16: value.toString(16).toUpperCase()
      }
    },
    unitResult() {
      const group = UNIT_GROUPS[this.unitCategory]
      const value = Number(this.unitValue)
      if (!group || !Number.isFinite(value)) return '—'
      if (this.unitCategory === 'temperature') {
        let celsius = value
        if (this.unitFrom === 'f') celsius = ((value - 32) * 5) / 9
        else if (this.unitFrom === 'k') celsius = value - 273.15
        let result = celsius
        if (this.unitTo === 'f') result = (celsius * 9) / 5 + 32
        else if (this.unitTo === 'k') result = celsius + 273.15
        return this.formatNumber(result)
      }
      const from = group.units.find((item) => item.value === this.unitFrom)
      const to = group.units.find((item) => item.value === this.unitTo)
      if (!from || !to) return '—'
      return this.formatNumber((value * from.factor) / to.factor)
    }
  },
  watch: {
    keyword() {
      this.page = 1
    },
    unitCategory() {
      const units = this.unitOptions
      if (units.length >= 2) {
        this.unitFrom = units[0].value
        this.unitTo = units[1].value
      }
    }
  },
  methods: {
    formatNumber(value) {
      if (!Number.isFinite(value)) return '—'
      const rounded = Number(value.toPrecision(10))
      return String(rounded)
    },
    prevPage() {
      if (this.page > 1) this.page -= 1
    },
    nextPage() {
      if (this.page < this.totalPages) this.page += 1
    },
    openTool(tool) {
      this.activeTool = tool
      this.copied = ''
    },
    closeTool() {
      this.activeTool = null
    },
    async copyText(text, field) {
      if (!text) return
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        const textarea = document.createElement('textarea')
        textarea.value = text
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      this.copied = field
      setTimeout(() => {
        if (this.copied === field) this.copied = ''
      }, 1200)
    },
    // ---------- JSON ----------
    formatJson(compact = false) {
      const text = this.jsonInput.trim()
      if (!text) {
        this.jsonError = '请输入 JSON 内容'
        this.jsonOutput = ''
        return
      }
      try {
        const parsed = JSON.parse(text)
        this.jsonOutput = JSON.stringify(parsed, null, compact ? 0 : 2)
        this.jsonError = ''
      } catch (error) {
        this.jsonError = `JSON 解析失败：${error.message}`
        this.jsonOutput = ''
      }
    },
    // ---------- 编码转换 ----------
    encodeUtf8() {
      const bytes = new TextEncoder().encode(this.encInput)
      this.encOutput = Array.from(bytes, (byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join('')
    },
    decodeUtf8() {
      const text = this.encInput
      const bytes = []
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index]
        if (char === '%' && /^[0-9a-fA-F]{2}$/.test(text.slice(index + 1, index + 3))) {
          bytes.push(Number.parseInt(text.slice(index + 1, index + 3), 16))
          index += 2
        } else {
          bytes.push(...new TextEncoder().encode(char))
        }
      }
      try {
        this.encOutput = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes))
      } catch {
        this.encOutput = '解码失败：不是有效的 UTF-8 编码'
      }
    },
    encodeUnicode() {
      this.encOutput = Array.from(this.encInput)
        .map((char) => `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`)
        .join('')
    },
    decodeUnicode() {
      this.encOutput = String(this.encInput).replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
        String.fromCharCode(Number.parseInt(hex, 16))
      )
    },
    timestampToTime() {
      const raw = String(this.timeInput || '').trim()
      if (!raw) {
        this.timeResult = '请输入时间戳'
        return
      }
      const numeric = Number(raw)
      if (!Number.isFinite(numeric)) {
        this.timeResult = '时间戳格式不正确'
        return
      }
      const ms = raw.replace(/^-/, '').length >= 13 ? numeric : numeric * 1000
      const date = new Date(ms)
      if (Number.isNaN(date.getTime())) {
        this.timeResult = '时间戳超出范围'
        return
      }
      const pad = (value) => String(value).padStart(2, '0')
      this.timeResult = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    },
    nowTimestamp() {
      this.timeInput = String(Date.now())
      this.timestampToTime()
    },
    timeToTimestamp() {
      const raw = String(this.dateInput || '').trim()
      if (!raw) {
        this.dateResult = '请输入时间'
        return
      }
      const date = new Date(raw.replace(/-/g, '/'))
      if (Number.isNaN(date.getTime())) {
        this.dateResult = '时间格式不正确，例如 2026-01-01 12:00:00'
        return
      }
      this.dateResult = `秒：${Math.floor(date.getTime() / 1000)}    毫秒：${date.getTime()}`
    },
    encodeBase64() {
      const bytes = new TextEncoder().encode(this.base64Input)
      let binary = ''
      bytes.forEach((byte) => {
        binary += String.fromCharCode(byte)
      })
      this.base64Output = btoa(binary)
    },
    decodeBase64() {
      try {
        const binary = atob(String(this.base64Input || '').trim())
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
        this.base64Output = new TextDecoder('utf-8').decode(bytes)
      } catch {
        this.base64Output = 'BASE64 解码失败：内容格式不正确'
      }
    },
    onImageChange(event) {
      const file = event.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = () => {
        this.imageBase64 = String(reader.result || '')
        this.base64Output = this.imageBase64
      }
      reader.readAsDataURL(file)
    }
  }
}
</script>

<template>
  <div v-if="!activeTool" class="page tools-page">
    <div class="page-title">
      <div>
        <h2>实用工具</h2>
        <div class="desc">常用开发与日常小工具，输入关键词快速查找</div>
      </div>
    </div>

    <div class="search-bar">
      <input
        v-model="keyword"
        class="input search-input"
        type="search"
        placeholder="搜索工具，例如：json、格式化、utf8、时间戳、base64、进制、单位"
      />
    </div>

    <div v-if="!pagedTools.length" class="card">
      <div class="empty">没有找到匹配的工具</div>
    </div>

    <div v-else class="tools-grid">
      <article v-for="tool in pagedTools" :key="tool.id" class="card hoverable tool-card" @click="openTool(tool)">
        <div class="tool-badge">{{ tool.badge }}</div>
        <div class="tool-info">
          <div class="tool-name">{{ tool.name }}</div>
          <div class="tool-desc">{{ tool.desc }}</div>
        </div>
      </article>
    </div>

    <div v-if="totalPages > 1" class="pager">
      <button class="btn sm" type="button" :disabled="page <= 1" @click="prevPage">上一页</button>
      <span class="muted pager-text">第 {{ page }} / {{ totalPages }} 页</span>
      <button class="btn sm" type="button" :disabled="page >= totalPages" @click="nextPage">下一页</button>
    </div>
  </div>

  <div v-else class="page tools-detail-page">
    <div class="tool-detail-header">
      <button class="btn sm primary" type="button" @click="closeTool">返回列表</button>
      <h2>{{ activeTool.name }}</h2>
      <span class="detail-header-placeholder"></span>
    </div>

    <section class="card tool-detail-card">
      <div class="tool-body">
            <!-- JSON 格式化 -->
            <template v-if="activeTool.id === 'json'">
              <textarea v-model="jsonInput" class="textarea code-area" rows="8" placeholder="粘贴 JSON 内容"></textarea>
              <div class="row wrap tool-actions">
                <button class="btn primary" type="button" @click="formatJson(false)">格式化</button>
                <button class="btn" type="button" @click="formatJson(true)">压缩</button>
                <button class="btn" type="button" :disabled="!jsonOutput" @click="copyText(jsonOutput, 'json')">
                  {{ copied === 'json' ? '已复制' : '复制结果' }}
                </button>
              </div>
              <div v-if="jsonError" class="notice error">{{ jsonError }}</div>
              <textarea :value="jsonOutput" class="textarea code-area" rows="10" readonly placeholder="结果"></textarea>
            </template>

            <!-- 编码转换 -->
            <template v-else-if="activeTool.id === 'encoding'">
              <div class="row wrap tabs">
                <button class="btn sm" :class="{ primary: encTab === 'utf8' }" type="button" @click="encTab = 'utf8'">UTF8 汉文互转</button>
                <button class="btn sm" :class="{ primary: encTab === 'unicode' }" type="button" @click="encTab = 'unicode'">UNICODE 汉文互转</button>
                <button class="btn sm" :class="{ primary: encTab === 'time' }" type="button" @click="encTab = 'time'">时间戳转时间</button>
                <button class="btn sm" :class="{ primary: encTab === 'base64' }" type="button" @click="encTab = 'base64'">BASE64 编解码</button>
              </div>

              <template v-if="encTab === 'utf8'">
                <textarea v-model="encInput" class="textarea code-area" rows="6" placeholder="输入汉字或 UTF8 编码（%E4%B8%AD）"></textarea>
                <div class="row wrap tool-actions">
                  <button class="btn primary" type="button" @click="encodeUtf8">汉字 → UTF8</button>
                  <button class="btn" type="button" @click="decodeUtf8">UTF8 → 汉字</button>
                  <button class="btn" type="button" :disabled="!encOutput" @click="copyText(encOutput, 'enc')">
                    {{ copied === 'enc' ? '已复制' : '复制结果' }}
                  </button>
                </div>
                <textarea :value="encOutput" class="textarea code-area" rows="5" readonly placeholder="结果"></textarea>
              </template>

              <template v-else-if="encTab === 'unicode'">
                <textarea v-model="encInput" class="textarea code-area" rows="6" placeholder="输入汉字或 Unicode 编码（\u4E2D）"></textarea>
                <div class="row wrap tool-actions">
                  <button class="btn primary" type="button" @click="encodeUnicode">汉字 → UNICODE</button>
                  <button class="btn" type="button" @click="decodeUnicode">UNICODE → 汉字</button>
                  <button class="btn" type="button" :disabled="!encOutput" @click="copyText(encOutput, 'enc')">
                    {{ copied === 'enc' ? '已复制' : '复制结果' }}
                  </button>
                </div>
                <textarea :value="encOutput" class="textarea code-area" rows="5" readonly placeholder="结果"></textarea>
              </template>

              <template v-else-if="encTab === 'time'">
                <div class="tool-row">
                  <input v-model="timeInput" class="input mono" placeholder="时间戳（秒或毫秒）" />
                  <button class="btn primary" type="button" @click="timestampToTime">时间戳 → 时间</button>
                  <button class="btn" type="button" @click="nowTimestamp">当前时间戳</button>
                </div>
                <div v-if="timeResult" class="tool-output">{{ timeResult }}</div>
                <div class="tool-row">
                  <input v-model="dateInput" class="input mono" placeholder="时间，例如：2026-01-01 12:00:00" />
                  <button class="btn primary" type="button" @click="timeToTimestamp">时间 → 时间戳</button>
                </div>
                <div v-if="dateResult" class="tool-output">{{ dateResult }}</div>
              </template>

              <template v-else>
                <textarea v-model="base64Input" class="textarea code-area" rows="5" placeholder="输入文本或 BASE64 内容"></textarea>
                <div class="row wrap tool-actions">
                  <button class="btn primary" type="button" @click="encodeBase64">文本 → BASE64</button>
                  <button class="btn" type="button" @click="decodeBase64">BASE64 → 文本</button>
                  <label class="btn sm upload-btn">
                    选择图片转 BASE64
                    <input type="file" accept="image/*" hidden @change="onImageChange" />
                  </label>
                  <button class="btn" type="button" :disabled="!base64Output" @click="copyText(base64Output, 'b64')">
                    {{ copied === 'b64' ? '已复制' : '复制结果' }}
                  </button>
                </div>
                <textarea :value="base64Output" class="textarea code-area" rows="5" readonly placeholder="结果"></textarea>
                <img v-if="imageBase64" :src="imageBase64" alt="预览" class="image-preview" />
              </template>
            </template>

            <!-- 进制转换 -->
            <template v-else-if="activeTool.id === 'radix'">
              <div class="tool-row">
                <input v-model="radixInput" class="input mono" placeholder="输入数值" />
                <select v-model.number="radixBase" class="select radix-select">
                  <option :value="2">二进制 (2)</option>
                  <option :value="8">八进制 (8)</option>
                  <option :value="10">十进制 (10)</option>
                  <option :value="16">十六进制 (16)</option>
                </select>
              </div>
              <div v-if="!radixResults" class="notice error">输入内容不是有效的 {{ radixBase }} 进制数</div>
              <div v-else class="result-grid">
                <div v-for="item in [{ key: 10, label: '十进制' }, { key: 2, label: '二进制' }, { key: 8, label: '八进制' }, { key: 16, label: '十六进制' }]" :key="item.key" class="result-item">
                  <div class="result-label">
                    <span>{{ item.label }}</span>
                    <button class="btn sm" type="button" @click="copyText(radixResults[item.key], `radix${item.key}`)">
                      {{ copied === `radix${item.key}` ? '已复制' : '复制' }}
                    </button>
                  </div>
                  <div class="result-value mono">{{ radixResults[item.key] }}</div>
                </div>
              </div>
            </template>

            <!-- 单位转换 -->
            <template v-else-if="activeTool.id === 'unit'">
              <div class="tool-row">
                <select v-model="unitCategory" class="select">
                  <option v-for="(group, key) in { length: '长度', weight: '重量', volume: '体积', temperature: '温度' }" :key="key" :value="key">
                    {{ group }}
                  </option>
                </select>
                <input v-model.number="unitValue" class="input mono" type="number" placeholder="数值" />
              </div>
              <div class="tool-row">
                <select v-model="unitFrom" class="select">
                  <option v-for="unit in unitOptions" :key="unit.value" :value="unit.value">{{ unit.label }}</option>
                </select>
                <span class="muted">→</span>
                <select v-model="unitTo" class="select">
                  <option v-for="unit in unitOptions" :key="unit.value" :value="unit.value">{{ unit.label }}</option>
                </select>
              </div>
              <div class="tool-output big">{{ unitResult }}</div>
            </template>

      </div>
    </section>
  </div>
</template>

<style scoped>
.tools-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.search-bar {
  display: flex;
}

.search-input {
  height: 42px;
  padding: 0 14px;
  font-size: 13px;
  border-radius: 10px;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.tool-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 16px;
  cursor: pointer;
  min-height: 92px;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1), border-color 240ms ease;
}

.tool-card:hover {
  transform: translateY(-3px);
}

.tool-card:hover .tool-badge {
  background: var(--primary);
  color: #fff;
  transform: scale(1.04);
}

.tool-badge {
  flex: none;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 13px;
  font-weight: 700;
  font-family: "Cascadia Mono", Consolas, monospace;
  transition: background 220ms ease, color 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.tool-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tool-name {
  font-size: 14px;
  font-weight: 600;
}

.tool-desc {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.45;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 4px;
}

.pager-text {
  font-size: 12px;
}

.tools-detail-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.tool-detail-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  min-height: 38px;
}

.tool-detail-header > .btn {
  justify-self: start;
}

.tool-detail-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  text-align: center;
}

.detail-header-placeholder {
  justify-self: end;
}

.tool-detail-card {
  padding: 20px;
  border-radius: 14px;
}

.tool-detail-card .tool-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.code-area {
  width: 100%;
  min-height: 110px;
  padding: 10px;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  resize: vertical;
}

.tool-actions {
  gap: 8px;
}

.tabs {
  gap: 6px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--border);
}

.tool-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tool-row .input,
.tool-row .select {
  flex: 1;
  min-width: 140px;
}

.radix-select {
  flex: none !important;
  width: 150px;
}

.tool-output {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
  border: 1px solid var(--border);
  font-size: 13px;
  word-break: break-all;
  user-select: text;
}

.tool-output.big {
  font-size: 18px;
  font-weight: 600;
  color: var(--primary);
  font-family: "Cascadia Mono", Consolas, monospace;
}

.tool-output.preserve {
  white-space: pre-wrap;
}

.result-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.result-item {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
  min-width: 0;
}

.result-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--text-2);
  margin-bottom: 4px;
}

.result-value {
  font-size: 13px;
  word-break: break-all;
  user-select: text;
}

.upload-btn {
  cursor: pointer;
}

.image-preview {
  max-width: 100%;
  max-height: 180px;
  object-fit: contain;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  align-self: flex-start;
}

@media (max-width: 1100px) {
  .tools-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
