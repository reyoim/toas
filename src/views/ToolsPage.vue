<script>
import { TOOLS } from '../utils/tools'
import { showDialog } from '../utils/dialog'
import { filterSearchItems } from '../utils/search'
import { parseLooseJson } from '../utils/looseJson'

// 逐行文本差异（LCS），超过上限时退化为逐行对比，避免页面卡顿
function computeLineDiff(leftText, rightText) {
  const left = String(leftText || '').split(/\r?\n/)
  const right = String(rightText || '').split(/\r?\n/)
  if (left.length > 1200 || right.length > 1200) {
    const max = Math.max(left.length, right.length)
    const rows = []
    for (let index = 0; index < max; index += 1) {
      const a = left[index]
      const b = right[index]
      if (a === b) rows.push({ type: 'same', left: a ?? '', right: b ?? '', leftNo: index + 1, rightNo: index + 1 })
      else {
        if (a !== undefined) rows.push({ type: 'del', left: a, right: '', leftNo: index + 1, rightNo: null })
        if (b !== undefined) rows.push({ type: 'add', left: '', right: b, leftNo: null, rightNo: index + 1 })
      }
    }
    return rows
  }
  const m = left.length
  const n = right.length
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1))
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = left[i] === right[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const rows = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (left[i] === right[j]) {
      rows.push({ type: 'same', left: left[i], right: right[j], leftNo: i + 1, rightNo: j + 1 })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: 'del', left: left[i], right: '', leftNo: i + 1, rightNo: null })
      i += 1
    } else {
      rows.push({ type: 'add', left: '', right: right[j], leftNo: null, rightNo: j + 1 })
      j += 1
    }
  }
  while (i < m) {
    rows.push({ type: 'del', left: left[i], right: '', leftNo: i + 1, rightNo: null })
    i += 1
  }
  while (j < n) {
    rows.push({ type: 'add', left: '', right: right[j], leftNo: null, rightNo: j + 1 })
    j += 1
  }
  return rows
}

function formatDiffValue(value) {
  if (value === undefined) return '（不存在）'
  if (typeof value === 'string') return JSON.stringify(value)
  return JSON.stringify(value)
}

// JSON 结构对比：递归列出每个路径两侧的值
function computeJsonDiff(left, right, path = '', rows = []) {
  if (rows.length > 1500) return rows
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
  if (isObj(left) && isObj(right)) {
    const keys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)]))
    for (const key of keys) {
      const nextPath = path ? `${path}.${key}` : key
      if (!(key in left)) rows.push({ type: 'add', path: nextPath, left: undefined, right: right[key] })
      else if (!(key in right)) rows.push({ type: 'del', path: nextPath, left: left[key], right: undefined })
      else computeJsonDiff(left[key], right[key], nextPath, rows)
    }
    return rows
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    const max = Math.max(left.length, right.length)
    for (let index = 0; index < max; index += 1) {
      const nextPath = `${path}[${index}]`
      if (index >= left.length) rows.push({ type: 'add', path: nextPath, left: undefined, right: right[index] })
      else if (index >= right.length) rows.push({ type: 'del', path: nextPath, left: left[index], right: undefined })
      else computeJsonDiff(left[index], right[index], nextPath, rows)
    }
    return rows
  }
  if (JSON.stringify(left) !== JSON.stringify(right)) {
    rows.push({ type: left === undefined ? 'add' : right === undefined ? 'del' : 'change', path: path || '$', left, right })
  }
  return rows
}

function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '').trim()
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  }
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  let h = 0
  let s = 0
  const l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h /= 6
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  }
}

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
      pageSize: 16,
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
      unitTo: 'km',
      // 对比
      diffTab: 'text',
      diffLeft: '',
      diffRight: '',
      // 正则
      regexPattern: '',
      regexFlagList: ['g'],
      regexInput: '',
      regexReplace: '',
      // 哈希
      hashInput: '',
      hashResult: null,
      hashFileInfo: null,
      hashError: '',
      // 剪贴板
      clipboardItems: [],
      clipboardTimer: null,
      clipboardMessage: '',
      // 便签
      notes: [],
      activeNoteId: '',
      noteSaveTimer: null,
      noteMessage: '',
      noteLoaded: false,
      // 取色器
      colorHex: '#2f6fed',
      colorRecent: [],
      colorMessage: '',
      // 重命名
      renameDir: '',
      renameFiles: [],
      renameMode: 'replace',
      renameFind: '',
      renameReplace: '',
      renamePrefix: '',
      renameSuffix: '',
      renameStart: 1,
      renamePad: 3,
      renameMessage: '',
      renameBusy: false,
      // 重复文件
      dupDir: '',
      dupGroups: [],
      dupScanning: false,
      dupMessage: '',
      dupBusy: false,
      // 空目录
      emptyDir: '',
      emptyDirs: [],
      emptyScanning: false,
      emptyMessage: '',
      emptyBusy: false,
      // 截图
      captureStatus: {
        enabled: true,
        regionHotkey: 'Ctrl+Alt+A',
        copyHotkey: 'Ctrl+Alt+S',
        pinHotkey: 'Ctrl+Alt+P',
        regionRegistered: false,
        copyRegistered: false,
        pinRegistered: false,
        pinDoubleClickClose: true,
        active: false
      },
      captureBusy: false,
      captureCopyBusy: false,
      capturePinBusy: false,
      captureMessage: '',
      captureMessageTimer: null
    }
  },
  computed: {
    filteredTools() {
      return filterSearchItems(this.tools, this.keyword, (tool) => [
        { text: tool.name, weight: 3 },
        { text: tool.desc, weight: 1.5 },
        { text: tool.keywords.join(' '), weight: 2.2 },
        { text: '工具 实用工具', weight: 0.4 }
      ])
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
    },
    diffJsonError() {
      if (this.diffTab !== 'json') return ''
      try {
        parseLooseJson(this.diffLeft || '')
      } catch (error) {
        return `左侧 JSON 解析失败：${error.message}`
      }
      try {
        parseLooseJson(this.diffRight || '')
      } catch (error) {
        return `右侧 JSON 解析失败：${error.message}`
      }
      return ''
    },
    diffRows() {
      if (this.diffTab === 'json') {
        if (this.diffJsonError) return []
        let left = null
        let right = null
        try {
          left = parseLooseJson(this.diffLeft || 'null')
          right = parseLooseJson(this.diffRight || 'null')
        } catch {
          return []
        }
        return computeJsonDiff(left, right)
      }
      return computeLineDiff(this.diffLeft, this.diffRight)
    },
    diffStats() {
      const rows = this.diffRows
      return {
        added: rows.filter((row) => row.type === 'add').length,
        removed: rows.filter((row) => row.type === 'del').length,
        changed: rows.filter((row) => row.type === 'change').length
      }
    },
    regexFlags() {
      return this.regexFlagList.join('')
    },
    regexResult() {
      if (!this.regexPattern) return { error: '', matches: [], replaced: '' }
      let re
      try {
        re = new RegExp(this.regexPattern, this.regexFlags)
      } catch (error) {
        return { error: `正则表达式无效：${error.message}`, matches: [], replaced: '' }
      }
      const matches = []
      const input = this.regexInput || ''
      try {
        if (this.regexFlags.includes('g')) {
          const globalRe = new RegExp(this.regexPattern, this.regexFlags)
          let match
          while ((match = globalRe.exec(input)) && matches.length < 500) {
            matches.push({ text: match[0], index: match.index, groups: match.slice(1) })
            if (match[0] === '') globalRe.lastIndex += 1
          }
        } else {
          const match = re.exec(input)
          if (match) matches.push({ text: match[0], index: match.index, groups: match.slice(1) })
        }
      } catch (error) {
        return { error: `匹配失败：${error.message}`, matches: [], replaced: '' }
      }
      let replaced = ''
      try {
        replaced = input.replace(re, this.regexReplace || '')
      } catch (error) {
        return { error: `替换失败：${error.message}`, matches, replaced: '' }
      }
      return { error: '', matches, replaced }
    },
    colorRgb() {
      return hexToRgb(this.colorHex)
    },
    colorHsl() {
      const rgb = this.colorRgb
      return rgb ? rgbToHsl(rgb) : null
    },
    colorHexValid() {
      return Boolean(this.colorRgb)
    },
    colorRgbText() {
      const rgb = this.colorRgb
      return rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : '—'
    },
    colorHslText() {
      const hsl = this.colorHsl
      return hsl ? `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` : '—'
    },
    activeNote() {
      return this.notes.find((note) => note.id === this.activeNoteId) || null
    },
    renamePreview() {
      let seq = Math.max(0, Number(this.renameStart) || 0)
      const rows = this.renameFiles.map((file) => {
        const dot = file.name.lastIndexOf('.')
        const base = dot > 0 ? file.name.slice(0, dot) : file.name
        const ext = dot > 0 ? file.name.slice(dot) : ''
        let nextBase = base
        if (this.renameMode === 'replace') {
          nextBase = this.renameFind ? base.split(this.renameFind).join(this.renameReplace ?? '') : base
        } else if (this.renameMode === 'affix') {
          nextBase = `${this.renamePrefix || ''}${base}${this.renameSuffix || ''}`
        } else if (this.renameMode === 'sequence') {
          nextBase = `${this.renamePrefix || ''}${String(seq).padStart(Math.max(1, Number(this.renamePad) || 1), '0')}${this.renameSuffix || ''}`
          seq += 1
        }
        const next = `${nextBase}${ext}`
        const invalid = !next.trim() || /[<>:"/\\|?*]/.test(next) || next === '.' || next === '..'
        return {
          from: file.name,
          to: next,
          changed: next !== file.name,
          invalid,
          duplicate: false,
          conflict: false
        }
      })
      const existingNames = new Set(this.renameFiles.map((file) => file.name.toLowerCase()))
      const changingSources = new Set(
        rows.filter((row) => row.changed && !row.invalid).map((row) => row.from.toLowerCase())
      )
      const outputCounts = new Map()
      rows.forEach((row) => {
        if (!row.changed || row.invalid) return
        const key = row.to.toLowerCase()
        outputCounts.set(key, (outputCounts.get(key) || 0) + 1)
        if (existingNames.has(key) && !changingSources.has(key)) row.conflict = true
      })
      rows.forEach((row) => {
        if (!row.changed || row.invalid) return
        if ((outputCounts.get(row.to.toLowerCase()) || 0) > 1) row.duplicate = true
      })
      return rows
    },
    renameApplyCount() {
      return this.renamePreview.filter((row) => row.changed && !row.invalid && !row.duplicate && !row.conflict).length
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
    },
    '$route.query.tool'(value) {
      this.applyRouteTool(value)
    },
    captureMessage(value) {
      if (this.captureMessageTimer) {
        clearTimeout(this.captureMessageTimer)
        this.captureMessageTimer = null
      }
      if (!value) return
      this.captureMessageTimer = setTimeout(() => {
        this.captureMessageTimer = null
        this.captureMessage = ''
      }, 3000)
    }
  },
  mounted() {
    this.api = window.electronAPI
    try {
      const saved = JSON.parse(localStorage.getItem('toas-color-recent') || '[]')
      if (Array.isArray(saved)) this.colorRecent = saved.filter((item) => typeof item === 'string').slice(0, 12)
    } catch {
      this.colorRecent = []
    }
    this.clipboardTimer = setInterval(() => {
      if (this.activeTool?.id === 'clipboard') this.loadClipboardHistory()
    }, 2000)
    this.applyRouteTool(this.$route?.query?.tool)
  },
  beforeUnmount() {
    clearInterval(this.clipboardTimer)
    if (this.captureMessageTimer) {
      clearTimeout(this.captureMessageTimer)
      this.captureMessageTimer = null
    }
    if (this.noteSaveTimer) {
      clearTimeout(this.noteSaveTimer)
      this.noteSaveTimer = null
      this.saveNotesNow()
    }
  },
  methods: {
    applyRouteTool(value) {
      const id = Array.isArray(value) ? value[0] : value
      if (!id) return
      const tool = this.tools.find((item) => item.id === id)
      if (tool) this.openTool(tool)
    },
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
      // 网络工具独立成页，便于同时展示 Ping、端口、hosts 与本机 IP
      if (tool.id === 'network') {
        this.$router.push('/network').catch(() => {})
        return
      }
      this.activeTool = tool
      this.copied = ''
      if (tool.id === 'clipboard') this.loadClipboardHistory()
      if (tool.id === 'notes') this.loadNotes()
      if (tool.id === 'screenshot') {
        this.captureMessage = ''
        this.loadCaptureStatus()
      }
    },
    closeTool() {
      if (this.activeTool?.id === 'notes') this.saveNotesNow()
      this.captureMessage = ''
      this.activeTool = null
      if (this.$route?.query?.tool) this.$router.replace({ path: '/tools' }).catch(() => {})
    },
    async loadCaptureStatus() {
      if (!this.api?.getCaptureStatus) return
      try {
        const status = await this.api.getCaptureStatus()
        if (status) this.captureStatus = { ...this.captureStatus, ...status }
      } catch {
        // 获取快捷键状态失败时保留默认提示
      }
    },
    async startRegionCapture() {
      if (this.captureBusy) return
      this.captureMessage = ''
      this.captureBusy = true
      try {
        const result = await this.api?.startRegionCapture?.()
        if (!result) this.captureMessage = '当前环境不支持截图'
        else if (!result.ok) this.captureMessage = result.error || '启动截图失败'
      } catch (error) {
        this.captureMessage = error?.message || '启动截图失败'
      } finally {
        this.captureBusy = false
      }
    },
    async quickCaptureCopy() {
      if (this.captureCopyBusy) return
      this.captureMessage = ''
      this.captureCopyBusy = true
      try {
        const result = await this.api?.quickCaptureCopy?.()
        if (!result) this.captureMessage = '当前环境不支持截图'
        else if (!result.ok) this.captureMessage = result.canceled ? '已取消截图' : result.error || '截图失败'
        else this.captureMessage = `已复制选区截图到剪贴板（${result.width} × ${result.height}）`
      } catch (error) {
        this.captureMessage = error?.message || '截图失败'
      } finally {
        this.captureCopyBusy = false
      }
    },
    async quickCapturePin() {
      if (this.capturePinBusy) return
      this.captureMessage = ''
      this.capturePinBusy = true
      try {
        const result = await this.api?.quickCapturePin?.()
        if (!result) this.captureMessage = '当前环境不支持截图'
        else if (!result.ok) this.captureMessage = result.canceled ? '已取消贴图' : result.error || '贴图失败'
        else this.captureMessage = `已贴图到桌面（${result.width} × ${result.height}）`
      } catch (error) {
        this.captureMessage = error?.message || '贴图失败'
      } finally {
        this.capturePinBusy = false
      }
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
        const parsed = parseLooseJson(text)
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
        .map((char) => {
          const codePoint = char.codePointAt(0)
          if (codePoint > 0xffff) {
            // 补充平面字符（如 emoji）输出 UTF-16 代理对，保证可还原
            return Array.from({ length: char.length }, (_, index) =>
              `\\u${char.charCodeAt(index).toString(16).toUpperCase().padStart(4, '0')}`
            ).join('')
          }
          return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`
        })
        .join('')
    },
    decodeUnicode() {
      this.encOutput = String(this.encInput).replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})/g, (match, code, hex) => {
        const codePoint = Number.parseInt(code || hex, 16)
        if (!Number.isFinite(codePoint) || codePoint > 0x10ffff) return match
        return String.fromCodePoint(codePoint)
      })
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
      // 按数量级区分秒与毫秒，兼容带小数的秒级时间戳
      const ms = Math.abs(numeric) >= 1e11 ? numeric : numeric * 1000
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
      // 仅对 YYYY-MM-DD [HH:mm:ss] 格式做斜杠替换，保留 ISO 字符串的 T / Z 解析规则
      const normalized =
        /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:$|\s)/.test(raw) && !raw.includes('T') ? raw.replace(/-/g, '/') : raw
      const date = new Date(normalized)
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
        const raw = String(this.base64Input || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
        const normalized = raw + '='.repeat((4 - (raw.length % 4)) % 4)
        const binary = atob(normalized)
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
    },
    // ---------- 哈希计算 ----------
    async calcTextHash() {
      if (!this.api) return
      this.hashError = ''
      this.hashFileInfo = null
      this.hashResult = await this.api.hashText(this.hashInput)
    },
    async pickHashFile() {
      if (!this.api) return
      this.hashError = ''
      const result = await this.api.hashFile()
      if (result?.canceled) return
      if (!result?.ok) {
        this.hashError = result?.error || '读取文件失败'
        return
      }
      this.hashFileInfo = { name: result.name, path: result.path }
      this.hashResult = { md5: result.md5, sha1: result.sha1, sha256: result.sha256, sha512: '' }
    },
    // ---------- 剪贴板历史 ----------
    async loadClipboardHistory() {
      if (!this.api?.getClipboardHistory) return
      const list = await this.api.getClipboardHistory()
      this.clipboardItems = Array.isArray(list) ? list : []
    },
    async copyClipboardItem(item) {
      await this.api?.copyClipboardItem?.(item.text)
      this.clipboardMessage = '已复制到剪贴板'
      setTimeout(() => {
        if (this.clipboardMessage === '已复制到剪贴板') this.clipboardMessage = ''
      }, 1500)
    },
    async deleteClipboardItem(item) {
      const list = await this.api?.deleteClipboardItem?.(item.id)
      if (Array.isArray(list)) this.clipboardItems = list
    },
    async clearClipboardHistory() {
      const confirmed = await showDialog({
        title: '清空剪贴板历史',
        message: '确定清空全部剪贴板历史记录吗？',
        confirmText: '清空'
      })
      if (!confirmed) return
      const list = await this.api?.clearClipboardHistory?.()
      this.clipboardItems = Array.isArray(list) ? list : []
    },
    formatTime(stamp) {
      const date = new Date(Number(stamp) || Date.now())
      const p = (value) => String(value).padStart(2, '0')
      return `${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`
    },
    // ---------- 便签 ----------
    async loadNotes() {
      if (!this.api?.getNotes) return
      const list = await this.api.getNotes()
      this.notes = Array.isArray(list) ? list : []
      if (!this.notes.some((note) => note.id === this.activeNoteId)) {
        this.activeNoteId = this.notes[0]?.id || ''
      }
      this.noteLoaded = true
    },
    addNote() {
      const note = {
        id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: '新便签',
        content: '',
        updatedAt: Date.now()
      }
      this.notes.unshift(note)
      this.activeNoteId = note.id
      this.scheduleNotesSave()
    },
    selectNote(note) {
      this.activeNoteId = note.id
    },
    async removeNote(note) {
      const confirmed = await showDialog({
        title: '删除便签',
        message: `确定删除「${note.title || '未命名便签'}」吗？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      this.notes = this.notes.filter((item) => item.id !== note.id)
      if (this.activeNoteId === note.id) this.activeNoteId = this.notes[0]?.id || ''
      this.scheduleNotesSave()
    },
    scheduleNotesSave() {
      const note = this.activeNote
      if (note) note.updatedAt = Date.now()
      this.noteMessage = '正在保存…'
      if (this.noteSaveTimer) clearTimeout(this.noteSaveTimer)
      this.noteSaveTimer = setTimeout(() => {
        this.noteSaveTimer = null
        this.saveNotesNow()
      }, 500)
    },
    async saveNotesNow() {
      if (!this.api?.saveNotes || !this.noteLoaded) return
      if (this.noteSaveTimer) {
        clearTimeout(this.noteSaveTimer)
        this.noteSaveTimer = null
      }
      const payload = JSON.parse(JSON.stringify(this.notes))
      const result = await this.api.saveNotes(payload)
      if (result?.ok) {
        // 保存期间可能继续输入，不能用旧结果覆盖当前便签内容
        this.noteMessage = this.noteSaveTimer ? '正在保存…' : '已自动保存'
      } else {
        this.noteMessage = '保存失败'
      }
    },
    // ---------- 取色器 ----------
    setColorHex(value) {
      this.colorHex = value
      this.rememberColor(value)
    },
    onColorPick(event) {
      const value = String(event.target.value || '').toUpperCase()
      this.colorHex = value
      this.rememberColor(value)
    },
    applyHexInput() {
      const raw = String(this.colorHex || '').trim()
      const rgb = hexToRgb(raw)
      if (!rgb) return
      const normalized = `#${raw.replace('#', '')}`.toLowerCase()
      this.colorHex = normalized.length === 4
        ? `#${normalized.slice(1).split('').map((c) => c + c).join('')}`
        : normalized
      this.rememberColor(this.colorHex)
    },
    rememberColor(value) {
      const hex = String(value || '').toLowerCase()
      if (!hexToRgb(hex)) return
      this.colorRecent = [hex, ...this.colorRecent.filter((item) => item !== hex)].slice(0, 12)
      try {
        localStorage.setItem('toas-color-recent', JSON.stringify(this.colorRecent))
      } catch {
        // 忽略本地存储失败
      }
    },
    // ---------- 批量重命名 ----------
    async pickRenameDir() {
      const result = await this.api?.pickToolDirectory?.()
      if (!result?.ok) return
      this.renameDir = result.path
      await this.refreshRenameFiles()
    },
    async refreshRenameFiles() {
      if (!this.renameDir) return
      const result = await this.api?.listDirectoryFiles?.(this.renameDir)
      this.renameFiles = result?.ok ? result.files : []
      if (!result?.ok) this.renameMessage = result?.error || '读取目录失败'
      else this.renameMessage = ''
    },
    async applyRename() {
      if (this.renameBusy || !this.renameDir) return
      const renames = this.renamePreview
        .filter((row) => row.changed && !row.invalid && !row.duplicate && !row.conflict)
        .map((row) => ({ from: row.from, to: row.to }))
      if (!renames.length) {
        this.renameMessage = '没有可应用的重命名'
        return
      }
      const confirmed = await showDialog({
        title: '批量重命名',
        message: `确定重命名 ${renames.length} 个文件吗？`,
        confirmText: '重命名'
      })
      if (!confirmed) return
      this.renameBusy = true
      const result = await this.api?.batchRenameFiles?.({ dir: this.renameDir, renames })
      this.renameBusy = false
      await this.refreshRenameFiles()
      if (result?.ok) {
        this.renameMessage = `已重命名 ${result.renamed} 个文件`
      } else {
        this.renameMessage = `已重命名 ${result?.renamed || 0} 个，失败 ${result?.failed?.length || 0} 个：${result?.failed?.[0]?.error || result?.error || ''}`
      }
    },
    // ---------- 重复文件查找 ----------
    async pickDupDir() {
      const result = await this.api?.pickToolDirectory?.()
      if (!result?.ok) return
      this.dupDir = result.path
      this.dupGroups = []
      this.dupMessage = ''
    },
    async scanDuplicates() {
      if (this.dupScanning || !this.dupDir) return
      this.dupScanning = true
      this.dupMessage = '正在按文件大小与哈希扫描…'
      const result = await this.api?.findDuplicateFiles?.(this.dupDir)
      this.dupScanning = false
      if (!result?.ok) {
        this.dupMessage = result?.error || '扫描失败'
        return
      }
      this.dupGroups = result.groups || []
      this.dupMessage = this.dupGroups.length
        ? `发现 ${this.dupGroups.length} 组重复文件`
        : '未发现重复文件'
    },
    async deleteDuplicateGroup(group) {
      const targets = group.files.slice(1).map((item) => item.path)
      if (!targets.length) return
      const confirmed = await showDialog({
        title: '删除重复文件',
        message: `将保留第一个文件，删除其余 ${targets.length} 个重复文件，是否继续？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      this.dupBusy = true
      const result = await this.api?.deleteFiles?.({ dir: this.dupDir, files: targets })
      this.dupBusy = false
      const failed = Array.isArray(result?.failed) ? result.failed : []
      await this.scanDuplicates()
      if (failed.length) {
        this.dupMessage = `已删除 ${result?.deleted || 0} 个，失败 ${failed.length} 个：${failed[0]?.error || result?.error || ''}`
      } else if (!result?.ok) {
        this.dupMessage = result?.error || '删除失败'
      }
    },
    async deleteDuplicateFile(group, file) {
      const confirmed = await showDialog({
        title: '删除文件',
        message: `确定删除「${file.name}」吗？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      this.dupBusy = true
      const result = await this.api?.deleteFiles?.({ dir: this.dupDir, files: [file.path] })
      this.dupBusy = false
      if (!result?.ok) {
        const failed = Array.isArray(result?.failed) ? result.failed : []
        this.dupMessage = `删除失败：${failed[0]?.error || result?.error || '未知错误'}`
        return
      }
      await this.scanDuplicates()
    },
    formatFileSize(bytes) {
      const value = Number(bytes) || 0
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
      if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`
      return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
    },
    // ---------- 空目录清理 ----------
    async pickEmptyDir() {
      const result = await this.api?.pickToolDirectory?.()
      if (!result?.ok) return
      this.emptyDir = result.path
      this.emptyDirs = []
      this.emptyMessage = ''
    },
    async scanEmptyDirs() {
      if (this.emptyScanning || !this.emptyDir) return
      this.emptyScanning = true
      this.emptyMessage = '正在扫描…'
      const result = await this.api?.findEmptyDirs?.(this.emptyDir)
      this.emptyScanning = false
      if (!result?.ok) {
        this.emptyMessage = result?.error || '扫描失败'
        return
      }
      this.emptyDirs = result.dirs || []
      this.emptyMessage = this.emptyDirs.length ? `发现 ${this.emptyDirs.length} 个空目录` : '未发现空目录'
    },
    async cleanEmptyDirs() {
      if (this.emptyBusy || !this.emptyDirs.length) return
      const confirmed = await showDialog({
        title: '清理空目录',
        message: `确定删除 ${this.emptyDirs.length} 个空目录吗？`,
        confirmText: '清理'
      })
      if (!confirmed) return
      this.emptyBusy = true
      const result = await this.api?.deleteEmptyDirs?.({ dir: this.emptyDir, dirs: [...this.emptyDirs] })
      this.emptyBusy = false
      await this.scanEmptyDirs()
      this.emptyMessage = `已清理 ${result?.deleted || 0} 个空目录${result?.failed?.length ? `，失败 ${result.failed.length} 个` : ''}`
    }
  }
}
</script>

<template>
  <div v-if="!activeTool" class="page tools-page">
    <!-- <div class="page-title">
      <div>
        <h2>实用工具</h2>
        <div class="desc">常用开发与日常小工具，输入关键词快速查找</div>
      </div>
    </div> -->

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
      <article
        v-for="tool in pagedTools"
        :key="tool.id"
        class="card hoverable tool-card"
        role="button"
        tabindex="0"
        @click="openTool(tool)"
        @keydown.enter.prevent="openTool(tool)"
        @keydown.space.prevent="openTool(tool)"
      >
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
            <!-- 截图 / 贴图 / 文字提取 -->
            <template v-if="activeTool.id === 'screenshot'">
              <div class="shot-hero">
                <div class="shot-hero-info">
                  <div class="shot-hero-title">桌面截图与贴图</div>
                  <div class="shot-hero-desc">
                    框选区域后可贴图到桌面、复制到剪贴板、保存为 PNG，或提取文字。默认在鼠标所在的显示器截图，截图时会暂时隐藏工具箱窗口。
                  </div>
                </div>
                <div class="row wrap tool-actions">
                  <button class="btn primary" type="button" :disabled="captureBusy" @click="startRegionCapture">
                    {{ captureBusy ? '正在启动…' : '区域截图' }}
                  </button>
                  <button class="btn" type="button" :disabled="captureCopyBusy" @click="quickCaptureCopy">
                    {{ captureCopyBusy ? '正在截图…' : '一键截图并复制' }}
                  </button>
                  <button class="btn" type="button" :disabled="capturePinBusy" @click="quickCapturePin">
                    {{ capturePinBusy ? '正在贴图…' : '一键贴图' }}
                  </button>
                </div>
              </div>
              <transition name="toast-fade">
                <div v-if="captureMessage" class="app-top-toast" role="status" aria-live="polite">
                  <span class="app-top-toast-dot" aria-hidden="true"></span>
                  <span class="app-top-toast-text">{{ captureMessage }}</span>
                  <button class="app-top-toast-close" type="button" @click="captureMessage = ''">关闭</button>
                </div>
              </transition>
              <div class="shot-grid">
                <div class="shot-item">
                  <div class="shot-item-head">
                    <span class="shot-item-title">区域截图</span>
                    <span class="shot-kbd" :class="{ inactive: captureStatus.enabled !== false && !captureStatus.regionRegistered }">
                      <template v-if="captureStatus.enabled === false">快捷键已关闭</template>
                      <template v-else>{{ captureStatus.regionHotkey }}<template v-if="!captureStatus.regionRegistered"> 未生效</template></template>
                    </span>
                  </div>
                  <div class="shot-item-desc">拖动鼠标框选区域，可拖动手柄调整选区，双击或按 Enter 直接复制。</div>
                </div>
                <div class="shot-item">
                  <div class="shot-item-head">
                    <span class="shot-item-title">一键截图并复制</span>
                    <span class="shot-kbd" :class="{ inactive: captureStatus.enabled !== false && !captureStatus.copyRegistered }">
                      <template v-if="captureStatus.enabled === false">快捷键已关闭</template>
                      <template v-else>{{ captureStatus.copyHotkey }}<template v-if="!captureStatus.copyRegistered"> 未生效</template></template>
                    </span>
                  </div>
                  <div class="shot-item-desc">在鼠标所在屏幕框选区域，松开鼠标后自动复制到剪贴板，按 Esc 或右键取消。</div>
                </div>
                <div class="shot-item">
                  <div class="shot-item-head">
                    <span class="shot-item-title">一键贴图</span>
                    <span class="shot-kbd" :class="{ inactive: captureStatus.enabled !== false && !captureStatus.pinRegistered }">
                      <template v-if="captureStatus.enabled === false">快捷键已关闭</template>
                      <template v-else>{{ captureStatus.pinHotkey }}<template v-if="!captureStatus.pinRegistered"> 未生效</template></template>
                    </span>
                  </div>
                  <div class="shot-item-desc">在鼠标所在屏幕框选区域，松开鼠标后直接贴图到桌面，可拖动、滚轮缩放、双击关闭。</div>
                </div>
                <div class="shot-item">
                  <div class="shot-item-head">
                    <span class="shot-item-title">贴图与文字提取</span>
                    <span class="shot-badge">选区工具栏</span>
                  </div>
                  <div class="shot-item-desc">
                    选区后点击「贴图」置顶显示在桌面，可拖动、滚轮缩放、双击关闭；点击「提取文字」识别选区中的中英文并一键复制。
                  </div>
                </div>
              </div>
              <div class="shot-tips">
                <span>选区快捷键：Enter 复制</span>
                <span>Ctrl + P 贴图</span>
                <span>Ctrl + S 保存</span>
                <span>一键截图并复制：松开鼠标自动复制</span>
                <span>一键贴图：松开鼠标自动贴图</span>
                <span>Esc / 右键取消</span>
              </div>
            </template>

            <!-- JSON 格式化 -->
            <template v-else-if="activeTool.id === 'json'">
              <textarea v-model="jsonInput" class="textarea code-area" rows="8" placeholder="粘贴 JSON 内容（支持未加引号的键名、单引号、尾随逗号与注释，可直接粘贴 JS 对象片段）"></textarea>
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
                <div v-if="timeResult" class="tool-output output-row">
                  <span>{{ timeResult }}</span>
                  <button class="btn sm" type="button" @click="copyText(timeResult, 'time')">
                    {{ copied === 'time' ? '已复制' : '复制' }}
                  </button>
                </div>
                <div class="tool-row">
                  <input v-model="dateInput" class="input mono" placeholder="时间，例如：2026-01-01 12:00:00" />
                  <button class="btn primary" type="button" @click="timeToTimestamp">时间 → 时间戳</button>
                </div>
                <div v-if="dateResult" class="tool-output output-row">
                  <span>{{ dateResult }}</span>
                  <button class="btn sm" type="button" @click="copyText(dateResult, 'date')">
                    {{ copied === 'date' ? '已复制' : '复制' }}
                  </button>
                </div>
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
              <div class="tool-output big output-row">
                <span>{{ unitResult }}</span>
                <button
                  v-if="unitResult !== '—'"
                  class="btn sm"
                  type="button"
                  @click="copyText(unitResult, 'unit')"
                >
                  {{ copied === 'unit' ? '已复制' : '复制' }}
                </button>
              </div>
            </template>

            <!-- 文本 / JSON 对比 -->
            <template v-else-if="activeTool.id === 'diff'">
              <div class="row wrap tabs">
                <button class="btn sm" :class="{ primary: diffTab === 'text' }" type="button" @click="diffTab = 'text'">文本逐行对比</button>
                <button class="btn sm" :class="{ primary: diffTab === 'json' }" type="button" @click="diffTab = 'json'">JSON 结构对比</button>
              </div>
              <div class="diff-inputs">
                <textarea
                  v-model="diffLeft"
                  class="textarea code-area"
                  rows="7"
                  :placeholder="diffTab === 'json' ? '左侧 JSON' : '原始文本'"
                ></textarea>
                <textarea
                  v-model="diffRight"
                  class="textarea code-area"
                  rows="7"
                  :placeholder="diffTab === 'json' ? '右侧 JSON' : '对比文本'"
                ></textarea>
              </div>
              <div v-if="diffJsonError" class="notice error">{{ diffJsonError }}</div>
              <template v-else>
                <div class="row wrap diff-summary">
                  <span class="badge success">仅右侧 {{ diffStats.added }}</span>
                  <span class="badge danger">仅左侧 {{ diffStats.removed }}</span>
                  <span v-if="diffStats.changed" class="badge primary">不同 {{ diffStats.changed }}</span>
                  <span class="muted small">{{ diffRows.length }} 条结果</span>
                </div>
                <div v-if="diffRows.length" class="diff-view scroll-area">
                  <template v-if="diffTab === 'text'">
                    <div v-for="(row, index) in diffRows" :key="index" class="diff-row" :class="row.type">
                      <span class="diff-line-no">{{ row.leftNo || '' }}</span>
                      <span class="diff-line-no">{{ row.rightNo || '' }}</span>
                      <span class="diff-mark">{{ row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' ' }}</span>
                      <span class="diff-text mono">{{ row.type === 'add' ? row.right : row.left }}</span>
                    </div>
                  </template>
                  <template v-else>
                    <div v-for="(row, index) in diffRows" :key="index" class="diff-row json" :class="row.type">
                      <span class="badge" :class="row.type === 'add' ? 'success' : row.type === 'del' ? 'danger' : 'primary'">
                        {{ row.type === 'add' ? '仅右侧' : row.type === 'del' ? '仅左侧' : '不同' }}
                      </span>
                      <span class="diff-path mono">{{ row.path }}</span>
                      <span class="diff-json mono">左：{{ row.left === undefined ? '（不存在）' : JSON.stringify(row.left) }}</span>
                      <span class="diff-json mono">右：{{ row.right === undefined ? '（不存在）' : JSON.stringify(row.right) }}</span>
                    </div>
                  </template>
                </div>
                <div v-else-if="diffLeft || diffRight" class="tool-output output-row">
                  <span>两侧内容一致，没有差异</span>
                </div>
              </template>
            </template>

            <!-- 正则测试 -->
            <template v-else-if="activeTool.id === 'regex'">
              <div class="tool-row">
                <input v-model="regexPattern" class="input mono" placeholder="正则表达式，例如：(\\w+)@(\\w+)" />
              </div>
              <div class="row wrap flag-row">
                <label class="flag-check"><input v-model="regexFlagList" type="checkbox" value="g" /> 全局 g</label>
                <label class="flag-check"><input v-model="regexFlagList" type="checkbox" value="i" /> 忽略大小写 i</label>
                <label class="flag-check"><input v-model="regexFlagList" type="checkbox" value="m" /> 多行 m</label>
                <label class="flag-check"><input v-model="regexFlagList" type="checkbox" value="s" /> 点匹配换行 s</label>
              </div>
              <textarea v-model="regexInput" class="textarea code-area" rows="6" placeholder="粘贴待匹配的文本"></textarea>
              <div class="tool-row">
                <input v-model="regexReplace" class="input mono" placeholder="替换为（支持 $1、$&amp; 等）" />
              </div>
              <div v-if="regexResult.error" class="notice error">{{ regexResult.error }}</div>
              <template v-else-if="regexPattern">
                <div class="muted small">匹配到 {{ regexResult.matches.length }} 处</div>
                <div v-if="regexResult.matches.length" class="match-list scroll-area">
                  <div v-for="(match, index) in regexResult.matches" :key="index" class="match-item">
                    <span class="badge primary">#{{ index + 1 }}</span>
                    <span class="mono">{{ match.text || '（空匹配）' }}</span>
                    <span class="muted tiny">位置 {{ match.index }}</span>
                    <span v-if="match.groups.some((group) => group !== undefined)" class="muted tiny">
                      分组：{{ match.groups.join(' | ') }}
                    </span>
                  </div>
                </div>
                <div class="tool-output output-row">
                  <span class="mono break">{{ regexResult.replaced }}</span>
                  <button
                    class="btn sm"
                    type="button"
                    :disabled="!regexResult.replaced"
                    @click="copyText(regexResult.replaced, 'regex')"
                  >
                    {{ copied === 'regex' ? '已复制' : '复制替换结果' }}
                  </button>
                </div>
              </template>
            </template>

            <!-- 哈希计算 -->
            <template v-else-if="activeTool.id === 'hash'">
              <textarea v-model="hashInput" class="textarea code-area" rows="5" placeholder="输入文本计算哈希"></textarea>
              <div class="row wrap tool-actions">
                <button class="btn primary" type="button" @click="calcTextHash">计算文本哈希</button>
                <button class="btn" type="button" @click="pickHashFile">选择文件计算哈希</button>
              </div>
              <div v-if="hashError" class="notice error">{{ hashError }}</div>
              <div v-if="hashFileInfo" class="notice">文件：{{ hashFileInfo.name }}</div>
              <div v-if="hashResult" class="result-grid">
                <div
                  v-for="item in [{ key: 'md5', label: 'MD5' }, { key: 'sha1', label: 'SHA1' }, { key: 'sha256', label: 'SHA256' }, { key: 'sha512', label: 'SHA512' }]"
                  :key="item.key"
                  class="result-item wide"
                >
                  <div class="result-label">
                    <span>{{ item.label }}</span>
                    <button
                      class="btn sm"
                      type="button"
                      :disabled="!hashResult[item.key]"
                      @click="copyText(hashResult[item.key], item.key)"
                    >
                      {{ copied === item.key ? '已复制' : '复制' }}
                    </button>
                  </div>
                  <div class="result-value mono break">{{ hashResult[item.key] || '（文件模式不计算 SHA512）' }}</div>
                </div>
              </div>
            </template>

            <!-- 剪贴板历史 -->
            <template v-else-if="activeTool.id === 'clipboard'">
              <div class="row wrap tool-actions">
                <button class="btn" type="button" @click="loadClipboardHistory">刷新</button>
                <button class="btn danger" type="button" :disabled="!clipboardItems.length" @click="clearClipboardHistory">清空历史</button>
                <span class="muted small">自动记录最近 30 条复制的文本</span>
                <span v-if="clipboardMessage" class="badge success">{{ clipboardMessage }}</span>
              </div>
              <div v-if="!clipboardItems.length" class="empty">暂无剪贴板记录，复制任意文本后会自动出现在这里</div>
              <div v-else class="clip-list scroll-area">
                <div v-for="item in clipboardItems" :key="item.id" class="clip-item">
                  <div class="clip-text mono">{{ item.text }}</div>
                  <div class="clip-meta">
                    <span class="muted tiny">{{ formatTime(item.at) }}</span>
                    <button class="btn sm primary" type="button" @click="copyClipboardItem(item)">复制</button>
                    <button class="btn sm" type="button" @click="deleteClipboardItem(item)">删除</button>
                  </div>
                </div>
              </div>
            </template>

            <!-- 便签 -->
            <template v-else-if="activeTool.id === 'notes'">
              <div class="notes-layout">
                <aside class="notes-side">
                  <button class="btn sm primary" type="button" @click="addNote">新建便签</button>
                  <div class="notes-list scroll-area">
                    <div
                      v-for="note in notes"
                      :key="note.id"
                      class="note-item"
                      :class="{ active: note.id === activeNoteId }"
                      @click="selectNote(note)"
                    >
                      <div class="note-item-title truncate">{{ note.title || '未命名便签' }}</div>
                      <div class="note-item-meta">
                        <span class="muted tiny">{{ formatTime(note.updatedAt) }}</span>
                        <button class="btn sm danger" type="button" @click.stop="removeNote(note)">删</button>
                      </div>
                    </div>
                    <div v-if="!notes.length" class="muted small notes-empty">还没有便签</div>
                  </div>
                </aside>
                <section v-if="activeNote" class="notes-main">
                  <input v-model="activeNote.title" class="input note-title" placeholder="便签标题" @input="scheduleNotesSave" />
                  <textarea
                    v-model="activeNote.content"
                    class="textarea note-content"
                    placeholder="记录内容，修改后自动保存到 notes.ryiod"
                    @input="scheduleNotesSave"
                  ></textarea>
                  <div class="row"><span class="muted tiny">{{ noteMessage || '自动保存' }}</span></div>
                </section>
                <div v-else class="empty notes-empty">点击「新建便签」开始记录</div>
              </div>
            </template>

            <!-- 取色器 -->
            <template v-else-if="activeTool.id === 'color'">
              <div class="color-layout">
                <div class="color-preview" :style="{ background: colorHexValid ? colorHex : '#e5e7eb' }"></div>
                <div class="color-controls">
                  <div class="tool-row">
                    <input
                      type="color"
                      class="color-input"
                      :value="colorHexValid ? colorHex : '#000000'"
                      @input="onColorPick"
                    />
                    <input v-model="colorHex" class="input mono" placeholder="#2f6fed" @change="applyHexInput" />
                  </div>
                  <div class="result-grid">
                    <div class="result-item">
                      <div class="result-label">
                        <span>HEX</span>
                        <button class="btn sm" type="button" :disabled="!colorHexValid" @click="copyText(colorHex, 'colorHex')">
                          {{ copied === 'colorHex' ? '已复制' : '复制' }}
                        </button>
                      </div>
                      <div class="result-value mono">{{ colorHexValid ? colorHex : '无效颜色' }}</div>
                    </div>
                    <div class="result-item">
                      <div class="result-label">
                        <span>RGB</span>
                        <button class="btn sm" type="button" :disabled="!colorHexValid" @click="copyText(colorRgbText, 'colorRgb')">
                          {{ copied === 'colorRgb' ? '已复制' : '复制' }}
                        </button>
                      </div>
                      <div class="result-value mono">{{ colorRgbText }}</div>
                    </div>
                    <div class="result-item">
                      <div class="result-label">
                        <span>HSL</span>
                        <button class="btn sm" type="button" :disabled="!colorHexValid" @click="copyText(colorHslText, 'colorHsl')">
                          {{ copied === 'colorHsl' ? '已复制' : '复制' }}
                        </button>
                      </div>
                      <div class="result-value mono">{{ colorHslText }}</div>
                    </div>
                  </div>
                  <div v-if="colorRecent.length" class="recent-row">
                    <span class="muted small">最近使用</span>
                    <button
                      v-for="color in colorRecent"
                      :key="color"
                      class="color-chip"
                      type="button"
                      :style="{ background: color }"
                      :title="color"
                      @click="setColorHex(color)"
                    ></button>
                  </div>
                </div>
              </div>
            </template>

            <!-- 批量重命名 -->
            <template v-else-if="activeTool.id === 'rename'">
              <div class="tool-row">
                <input class="input mono" :value="renameDir" readonly placeholder="选择要处理的目录" />
                <button class="btn primary" type="button" @click="pickRenameDir">选择目录</button>
                <button class="btn" type="button" :disabled="!renameDir" @click="refreshRenameFiles">刷新</button>
              </div>
              <div class="tool-row wrap">
                <select v-model="renameMode" class="select rename-mode">
                  <option value="replace">查找替换</option>
                  <option value="affix">添加前后缀</option>
                  <option value="sequence">按序号重命名</option>
                </select>
                <template v-if="renameMode === 'replace'">
                  <input v-model="renameFind" class="input mono" placeholder="查找内容（不含扩展名）" />
                  <span class="muted">→</span>
                  <input v-model="renameReplace" class="input mono" placeholder="替换为" />
                </template>
                <template v-else-if="renameMode === 'affix'">
                  <input v-model="renamePrefix" class="input mono" placeholder="前缀" />
                  <input v-model="renameSuffix" class="input mono" placeholder="后缀" />
                </template>
                <template v-else>
                  <input v-model.number="renameStart" class="input mono num-input" type="number" min="0" placeholder="起始" />
                  <input v-model.number="renamePad" class="input mono num-input" type="number" min="1" max="8" placeholder="位数" />
                  <input v-model="renamePrefix" class="input mono" placeholder="前缀" />
                  <input v-model="renameSuffix" class="input mono" placeholder="后缀" />
                </template>
              </div>
              <div class="row wrap tool-actions">
                <button class="btn primary" type="button" :disabled="renameBusy || !renameApplyCount" @click="applyRename">
                  {{ renameBusy ? '处理中…' : `应用重命名（${renameApplyCount}）` }}
                </button>
                <span v-if="renameMessage" class="muted small">{{ renameMessage }}</span>
              </div>
              <div v-if="!renameFiles.length" class="empty">{{ renameDir ? '目录中没有文件' : '请选择目录' }}</div>
              <div v-else class="rename-list scroll-area">
                <div
                  v-for="row in renamePreview"
                  :key="row.from"
                  class="rename-row"
                  :class="{ changed: row.changed, invalid: row.invalid || row.duplicate }"
                >
                  <span class="mono truncate">{{ row.from }}</span>
                  <span class="muted">→</span>
                  <span class="mono truncate" :class="{ 'new-name': row.changed }">{{ row.changed ? row.to : '（不变）' }}</span>
                  <span v-if="row.invalid" class="badge danger">非法名称</span>
                  <span v-else-if="row.duplicate" class="badge danger">名称重复</span>
                  <span v-else-if="row.conflict" class="badge danger">目标已存在</span>
                </div>
              </div>
            </template>

            <!-- 重复文件查找 -->
            <template v-else-if="activeTool.id === 'duplicates'">
              <div class="tool-row">
                <input class="input mono" :value="dupDir" readonly placeholder="选择要扫描的目录" />
                <button class="btn primary" type="button" @click="pickDupDir">选择目录</button>
                <button class="btn" type="button" :disabled="dupScanning || !dupDir" @click="scanDuplicates">
                  {{ dupScanning ? '扫描中…' : '开始扫描' }}
                </button>
              </div>
              <div v-if="dupMessage" class="muted small">{{ dupMessage }}</div>
              <div v-if="dupGroups.length" class="dup-list scroll-area">
                <div v-for="(group, groupIndex) in dupGroups" :key="groupIndex" class="dup-group">
                  <div class="dup-head">
                    <span class="badge primary">{{ group.files.length }} 个文件</span>
                    <span class="muted small">
                      每个 {{ formatFileSize(group.size) }}，可释放 {{ formatFileSize(group.size * (group.files.length - 1)) }}
                    </span>
                    <button class="btn sm danger" type="button" :disabled="dupBusy" @click="deleteDuplicateGroup(group)">
                      保留首项并删除其余
                    </button>
                  </div>
                  <div v-for="(file, fileIndex) in group.files" :key="file.path" class="dup-file">
                    <span class="mono truncate flex-1" :title="file.path">{{ file.path }}</span>
                    <span v-if="fileIndex === 0" class="badge success">保留</span>
                    <button v-else class="btn sm danger" type="button" :disabled="dupBusy" @click="deleteDuplicateFile(group, file)">
                      删除
                    </button>
                  </div>
                </div>
              </div>
            </template>

            <!-- 空目录清理 -->
            <template v-else-if="activeTool.id === 'emptydirs'">
              <div class="tool-row">
                <input class="input mono" :value="emptyDir" readonly placeholder="选择要清理的目录" />
                <button class="btn primary" type="button" @click="pickEmptyDir">选择目录</button>
                <button class="btn" type="button" :disabled="emptyScanning || !emptyDir" @click="scanEmptyDirs">
                  {{ emptyScanning ? '扫描中…' : '扫描空目录' }}
                </button>
              </div>
              <div class="row wrap tool-actions">
                <button class="btn danger" type="button" :disabled="emptyBusy || !emptyDirs.length" @click="cleanEmptyDirs">
                  {{ emptyBusy ? '清理中…' : `清理全部空目录（${emptyDirs.length}）` }}
                </button>
                <span v-if="emptyMessage" class="muted small">{{ emptyMessage }}</span>
              </div>
              <div v-if="emptyDirs.length" class="empty-list scroll-area">
                <div v-for="dir in emptyDirs" :key="dir" class="empty-dir-item mono truncate" :title="dir">{{ dir }}</div>
              </div>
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

.tool-card:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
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

.tool-output.output-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.tool-output.output-row > span {
  min-width: 0;
  flex: 1;
  word-break: break-all;
  user-select: text;
}

.tool-output.output-row .btn {
  flex: none;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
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

.wide {
  grid-column: span 2;
}

.break {
  word-break: break-all;
}

/* 对比 */
.diff-inputs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.diff-summary {
  gap: 8px;
  align-items: center;
}

.diff-view {
  max-height: 360px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
  padding: 6px 0;
}

.diff-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 2px 10px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}

.diff-row.add {
  background: rgba(34, 181, 115, 0.12);
  color: #176f47;
}

.diff-row.del {
  background: rgba(209, 73, 91, 0.1);
  color: #a12b3a;
}

.diff-line-no {
  flex: none;
  width: 34px;
  text-align: right;
  font-size: 11px;
  color: var(--text-3);
  font-family: "Cascadia Mono", Consolas, monospace;
}

.diff-mark {
  flex: none;
  width: 12px;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-weight: 700;
}

.diff-text {
  min-width: 0;
  flex: 1;
}

.diff-row.json {
  flex-wrap: wrap;
  align-items: center;
}

.diff-path {
  font-size: 12px;
  font-weight: 600;
}

.diff-json {
  font-size: 11.5px;
  color: var(--text-2);
  max-width: 46%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 正则 */
.flag-row {
  gap: 14px;
}

.flag-check {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-2);
  cursor: pointer;
}

.match-list {
  max-height: 180px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.match-item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 6px 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
  font-size: 12px;
}

/* 剪贴板 */
.clip-list {
  max-height: 420px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.clip-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
}

.clip-text {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 120px;
  overflow: auto;
  user-select: text;
}

.clip-meta {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

/* 便签 */
.notes-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 12px;
  min-height: 380px;
}

.notes-side {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.notes-list {
  flex: 1;
  max-height: 420px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.note-item {
  padding: 8px 9px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition);
}

.note-item:hover {
  background: var(--panel-soft);
}

.note-item.active {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.note-item-title {
  font-size: 12px;
  font-weight: 600;
}

.note-item-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 5px;
}

.notes-empty {
  padding: 16px;
  text-align: center;
}

.notes-main {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.note-title {
  height: 36px;
  font-size: 14px;
  font-weight: 600;
}

.note-content {
  flex: 1;
  min-height: 320px;
  resize: vertical;
  line-height: 1.7;
}

/* 取色器 */
.color-layout {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.color-preview {
  width: 100%;
  height: 160px;
  border-radius: 12px;
  border: 1px solid var(--border);
}

.color-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.color-input {
  width: 52px;
  height: 36px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}

.recent-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.color-chip {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  cursor: pointer;
  transition: transform var(--transition);
}

.color-chip:hover {
  transform: scale(1.12);
}

/* 文件工具 */
.rename-mode {
  flex: none !important;
  width: 150px;
}

.num-input {
  flex: none !important;
  width: 90px;
  min-width: 90px !important;
}

.rename-list,
.dup-list,
.empty-list {
  max-height: 360px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rename-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
  font-size: 12px;
}

.rename-row.invalid {
  border-color: rgba(209, 73, 91, 0.4);
}

.new-name {
  color: var(--primary);
  font-weight: 600;
}

.dup-group {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  background: var(--panel-soft);
}

.dup-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.dup-head .btn {
  margin-left: auto;
}

.dup-file {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 12px;
  border-top: 1px dashed var(--border);
}

.dup-file:first-of-type {
  border-top: none;
}

.flex-1 {
  flex: 1;
  min-width: 0;
}

.empty-dir-item {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
  font-size: 12px;
}

/* 截图 */
.shot-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(47, 111, 237, 0.08), rgba(47, 111, 237, 0.02));
}

.shot-hero-info {
  min-width: 240px;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.shot-hero-title {
  font-size: 15px;
  font-weight: 600;
}

.shot-hero-desc {
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-2);
}

.shot-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.shot-item {
  padding: 13px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.shot-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.shot-item-title {
  font-size: 13px;
  font-weight: 600;
}

.shot-item-desc {
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-2);
}

.shot-kbd,
.shot-badge {
  flex: none;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
  background: #fff;
  color: var(--text-2);
  font-size: 11px;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.shot-kbd.inactive {
  color: var(--danger);
  border-color: rgba(220, 38, 38, 0.35);
  background: var(--danger-soft);
}

.shot-badge {
  font-family: inherit;
}

.shot-tips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--panel-soft);
  border: 1px dashed var(--border);
  color: var(--text-2);
  font-size: 12px;
}

@media (max-width: 900px) {
  .shot-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .diff-inputs,
  .notes-layout,
  .color-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 1100px) {
  .tools-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
