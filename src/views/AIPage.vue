<script>
import { showDialog } from '../utils/dialog'

const DEFAULT_CONFIG = {
  apiKey: '',
  url: '',
  model: '',
  contextLength: 8192,
  maxTokens: 2048,
  temperature: 0.7,
  topP: 1,
  presencePenalty: 0,
  frequencyPenalty: 0,
  systemPrompt: '',
  outputDir: ''
}

const PROMPT_TEMPLATES = [
  { id: 'explain-code', name: '代码解释', prompt: '请逐段解释下面的代码，说明其整体作用、关键实现与可能的注意点：\n\n' },
  { id: 'review-code', name: '代码审查', prompt: '请审查下面的代码，从正确性、安全性、性能和可维护性角度指出问题，并给出改进后的示例：\n\n' },
  { id: 'fix-bug', name: 'Bug 排查', prompt: '请帮我排查下面的问题，先列出可能原因，再给出验证步骤和最小修复方案。\n问题描述：\n\n相关代码或报错：\n\n' },
  { id: 'weekly-report', name: '工作周报', prompt: '请根据以下要点整理一份结构清晰的工作周报，包含本周完成、进行中、风险问题与下周计划：\n\n' },
  { id: 'translate', name: '翻译润色', prompt: '请将下面的内容翻译为自然的简体中文，并在保持原意的前提下润色表达：\n\n' },
  { id: 'shell', name: '命令行助手', prompt: '请提供完成以下任务的命令行方案，说明每一步的作用，并在有风险时给出提示：\n\n' },
  { id: 'sql', name: 'SQL 生成', prompt: '请根据以下需求编写 SQL，并说明表结构假设与索引建议：\n需求：\n\n表结构：\n\n' },
  { id: 'summary', name: '内容总结', prompt: '请总结下面的内容，先给出三句话以内的结论，再列出关键要点：\n\n' }
]

const MAX_ATTACHMENTS = 8
const MAX_TOTAL_ATTACHMENT_IMAGE_CHARS = 24 * 1024 * 1024
const MAX_TOTAL_ATTACHMENT_TEXT_CHARS = 240000

const SUGGESTIONS = [
  '用简洁的语言解释一下量子纠缠',
  '帮我写一个 PowerShell 批量重命名的脚本',
  '把下面这段文字润色得更通顺：',
  '分析一下这段代码可能的性能问题'
]

function numOr(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

// 上下文长度与回复长度：空值、0 或负数表示无限制
function limitOrUnlimited(value, minPositive) {
  if (value === '' || value === null || value === undefined) return 0
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.max(minPositive, Math.round(num))
}

function pickNumber(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function normalizeConfigForUI(config) {
  const source = config && typeof config === 'object' ? config : {}
  return {
    apiKey: String(source.apiKey ?? ''),
    url: String(source.url ?? ''),
    model: String(source.model ?? ''),
    contextLength: limitOrUnlimited(source.contextLength, 512),
    maxTokens: limitOrUnlimited(source.maxTokens, 64),
    temperature: Math.min(2, Math.max(0, numOr(source.temperature, DEFAULT_CONFIG.temperature))),
    topP: Math.min(1, Math.max(0, numOr(source.topP, DEFAULT_CONFIG.topP))),
    presencePenalty: Math.min(2, Math.max(-2, numOr(source.presencePenalty, DEFAULT_CONFIG.presencePenalty))),
    frequencyPenalty: Math.min(2, Math.max(-2, numOr(source.frequencyPenalty, DEFAULT_CONFIG.frequencyPenalty))),
    systemPrompt: String(source.systemPrompt ?? ''),
    outputDir: String(source.outputDir ?? '')
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const INLINE_TOKEN_START = '\uE000'
const INLINE_TOKEN_END = '\uE001'

function renderEmphasis(escaped) {
  return escaped
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1<em>$2</em>')
}

function renderInline(raw) {
  const escaped = escapeHtml(raw)
  const tokens = []
  const save = (html) => {
    const index = tokens.push(html) - 1
    return `${INLINE_TOKEN_START}${index}${INLINE_TOKEN_END}`
  }
  let result = escaped
  result = result.replace(/`([^`\n]+)`/g, (_match, code) => save(`<code>${code}</code>`))
  result = result.replace(/\[([^\]\n]+)\]\(([^\s)]+)\)/g, (match, label, url) => {
    const rawUrl = url.replace(/&amp;/g, '&')
    if (!/^(https?:\/\/|mailto:)/i.test(rawUrl)) return match
    return save(
      `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer">${renderEmphasis(label)}</a>`
    )
  })
  result = renderEmphasis(result)
  return result.replace(
    new RegExp(`${INLINE_TOKEN_START}(\\d+)${INLINE_TOKEN_END}`, 'g'),
    (_match, index) => tokens[Number(index)] ?? ''
  )
}

function renderInlineWithBreaks(text) {
  return renderInline(text).replace(/\n/g, '<br />')
}

function splitTableRow(line) {
  let trimmed = String(line || '').trim()
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1)
  return trimmed.split('|').map((cell) => cell.trim())
}

function parseTableSeparator(line) {
  const trimmed = String(line || '').trim()
  if (!trimmed.includes('-') || !trimmed.includes('|')) return null
  const cells = splitTableRow(trimmed)
  if (!cells.length) return null
  const aligns = []
  for (const cell of cells) {
    if (!/^:?-{2,}:?$/.test(cell)) return null
    if (cell.startsWith(':') && cell.endsWith(':')) aligns.push('center')
    else if (cell.endsWith(':')) aligns.push('right')
    else aligns.push('left')
  }
  return aligns
}

function isHorizontalRule(line) {
  return /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)
}

function isFenceStart(line) {
  return /^\s{0,3}(`{3,}|~{3,})/.test(line)
}

function isListLine(line) {
  return /^\s{0,3}(?:[-*+]|\d+[.)])\s+/.test(line)
}

function isTableStart(lines, index) {
  const line = lines[index]
  if (!line || !line.includes('|')) return false
  if (index + 1 >= lines.length) return false
  return Boolean(parseTableSeparator(lines[index + 1]))
}

const HIGHLIGHT_KEYWORDS = new Set([
  'abstract', 'and', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'def', 'default', 'del', 'delete', 'do', 'elif', 'else', 'enum', 'except', 'export', 'extends',
  'false', 'finally', 'fn', 'for', 'from', 'func', 'function', 'global', 'go', 'if', 'impl',
  'import', 'in', 'instanceof', 'interface', 'is', 'lambda', 'let', 'local', 'match', 'mod', 'mut',
  'new', 'nil', 'none', 'not', 'null', 'object', 'or', 'override', 'package', 'pass', 'print',
  'private', 'protected', 'pub', 'public', 'raise', 'return', 'select', 'self', 'static', 'struct',
  'super', 'switch', 'then', 'this', 'throw', 'trait', 'true', 'try', 'type', 'typeof', 'use', 'val',
  'var', 'void', 'when', 'while', 'with', 'yield', 'echo', 'fi', 'done', 'esac', 'set', 'readonly'
])

const HASH_COMMENT_LANGS = new Set(['py', 'python', 'sh', 'bash', 'shell', 'zsh', 'yaml', 'yml', 'rb', 'ruby', 'ps1', 'powershell', 'perl', 'r', 'toml', 'ini', 'conf', 'dockerfile', 'makefile'])
const HTML_COMMENT_LANGS = new Set(['html', 'xml', 'svg', 'vue', 'svelte', 'md', 'markdown'])

function highlightCode(raw, language = '') {
  const code = String(raw ?? '')
  const lang = String(language || '').toLowerCase()
  const hashComment = HASH_COMMENT_LANGS.has(lang)
  const htmlComment = HTML_COMMENT_LANGS.has(lang)
  const sqlComment = ['sql', 'mysql', 'postgres', 'postgresql', 'sqlite'].includes(lang)
  const parts = [
    '\\/\\*[\\s\\S]*?\\*\\/',
    htmlComment ? '<!--[\\s\\S]*?-->' : null,
    sqlComment ? '--[^\\n]*' : null,
    /^(py|python|sh|bash|shell|zsh|yaml|yml|rb|ruby|ps1|powershell|perl|r|toml|ini|conf|dockerfile|makefile)$/.test(lang) || hashComment
      ? '#[^\\n]*'
      : null,
    hashComment ? null : '\\/\\/[^\\n]*',
    '"(?:\\\\.|[^"\\\\\\n])*"',
    "'(?:\\\\.|[^'\\\\\\n])*'",
    '`(?:\\\\.|[^`\\\\])*`',
    '\\b\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b',
    '\\b[A-Za-z_$][\\w$]*\\b'
  ].filter(Boolean)
  const pattern = new RegExp(parts.join('|'), 'g')
  let html = ''
  let lastIndex = 0
  for (const match of code.matchAll(pattern)) {
    const token = match[0]
    const start = match.index ?? 0
    if (start > lastIndex) html += escapeHtml(code.slice(lastIndex, start))
    let cls = ''
    if (/^(\/\/|\/\*|<!--|--|#)/.test(token)) cls = 'comment'
    else if (/^["'`]/.test(token)) cls = 'string'
    else if (/^\d/.test(token)) cls = 'number'
    else {
      const after = code.slice(start + token.length).match(/^\s*(.)/)?.[1] || ''
      if (HIGHLIGHT_KEYWORDS.has(token.toLowerCase())) cls = 'keyword'
      else if (after === '(') cls = 'function'
      else if (/^[A-Z]/.test(token)) cls = 'type'
    }
    html += cls ? `<span class="tok-${cls}">${escapeHtml(token)}</span>` : escapeHtml(token)
    lastIndex = start + token.length
  }
  if (lastIndex < code.length) html += escapeHtml(code.slice(lastIndex))
  return html
}

function isBlockStart(lines, index) {
  const line = lines[index]
  if (!line) return false
  if (isFenceStart(line)) return true
  if (/^\s{0,3}#{1,6}\s+/.test(line)) return true
  if (isHorizontalRule(line)) return true
  if (/^\s{0,3}>/.test(line)) return true
  if (isListLine(line)) return true
  if (isTableStart(lines, index)) return true
  return false
}

function renderTable(headerLine, separatorLine, rows) {
  const headerCells = splitTableRow(headerLine)
  const aligns = parseTableSeparator(separatorLine) || []
  const columnCount = Math.max(headerCells.length, aligns.length, 1)
  const renderRow = (cells, tag) =>
    `<tr>${Array.from({ length: columnCount }, (_, column) => {
      const align = aligns[column] || 'left'
      const content = cells[column] !== undefined ? renderInline(cells[column]) : ''
      return `<${tag} class="align-${align}">${content}</${tag}>`
    }).join('')}</tr>`
  const body = rows.map((row) => renderRow(splitTableRow(row), 'td')).join('')
  return `<div class="ai-table-wrap"><table><thead>${renderRow(headerCells, 'th')}</thead><tbody>${body}</tbody></table></div>`
}

function renderMarkdownBlocks(lines) {
  let html = ''
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) {
      index += 1
      continue
    }

    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})\s*([a-zA-Z0-9_+#.-]*)\s*$/)
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0]
      const language = fenceMatch[2] || ''
      index += 1
      const codeLines = []
      const closePattern = fenceChar === '`' ? /^\s{0,3}`{3,}\s*$/ : /^\s{0,3}~{3,}\s*$/
      while (index < lines.length && !closePattern.test(lines[index])) {
        codeLines.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      const lang = language ? `<span class="ai-code-lang">${escapeHtml(language)}</span>` : ''
      html += `<div class="ai-code-wrap">${lang}<pre class="ai-code"><code class="hl">${highlightCode(
        codeLines.join('\n'),
        language
      )}</code></pre></div>`
      continue
    }

    const headingMatch = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      html += `<h${level}>${renderInline(headingMatch[2])}</h${level}>`
      index += 1
      continue
    }

    if (isHorizontalRule(line)) {
      html += '<hr class="ai-md-hr" />'
      index += 1
      continue
    }

    if (line.trim() && index + 1 < lines.length && !line.includes('|')) {
      if (/^\s{0,3}=+\s*$/.test(lines[index + 1])) {
        html += `<h1>${renderInline(line.trim())}</h1>`
        index += 2
        continue
      }
      if (/^\s{0,3}-{3,}\s*$/.test(lines[index + 1])) {
        html += `<h2>${renderInline(line.trim())}</h2>`
        index += 2
        continue
      }
    }

    if (isTableStart(lines, index)) {
      const headerLine = line
      const separatorLine = lines[index + 1]
      const rows = []
      index += 2
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
        rows.push(lines[index])
        index += 1
      }
      html += renderTable(headerLine, separatorLine, rows)
      continue
    }

    if (/^\s{0,3}>/.test(line)) {
      const quoteLines = []
      while (index < lines.length && /^\s{0,3}>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s{0,3}>\s?/, ''))
        index += 1
      }
      html += `<blockquote>${renderMarkdownBlocks(quoteLines)}</blockquote>`
      continue
    }

    const unorderedMatch = line.match(/^\s{0,3}[-*+]\s+(.*)$/)
    const orderedMatch = line.match(/^\s{0,3}(\d+)[.)]\s+(.*)$/)
    if (unorderedMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch)
      const startNumber = ordered ? Number(orderedMatch[1]) : 1
      const itemPattern = ordered ? /^\s{0,3}\d+[.)]\s+(.*)$/ : /^\s{0,3}[-*+]\s+(.*)$/
      const itemsHtml = []
      while (index < lines.length) {
        const itemMatch = lines[index].match(itemPattern)
        if (!itemMatch) break
        let itemText = itemMatch[1]
        index += 1
        const continuation = []
        while (
          index < lines.length &&
          lines[index].trim() &&
          !isListLine(lines[index]) &&
          !isBlockStart(lines, index)
        ) {
          continuation.push(lines[index].trim())
          index += 1
        }
        if (continuation.length) itemText += `\n${continuation.join('\n')}`
        const taskMatch = itemText.match(/^\[([ xX])\]\s*(.*)$/s)
        let taskHtml = ''
        let className = ''
        if (taskMatch) {
          className = ' class="is-task"'
          const checked = taskMatch[1].toLowerCase() === 'x'
          taskHtml = `<span class="ai-task-box${checked ? ' checked' : ''}" aria-hidden="true">${checked ? '✓' : ''}</span>`
          itemText = taskMatch[2]
        }
        itemsHtml.push(`<li${className}>${taskHtml}${renderInlineWithBreaks(itemText)}</li>`)
        let lookahead = index
        while (lookahead < lines.length && !lines[lookahead].trim()) lookahead += 1
        if (lookahead < lines.length && itemPattern.test(lines[lookahead])) {
          index = lookahead
          continue
        }
        break
      }
      html += ordered
        ? `<ol${startNumber !== 1 ? ` start="${startNumber}"` : ''}>${itemsHtml.join('')}</ol>`
        : `<ul>${itemsHtml.join('')}</ul>`
      continue
    }

    const paragraphLines = []
    while (index < lines.length && lines[index].trim()) {
      if (paragraphLines.length && isBlockStart(lines, index)) break
      paragraphLines.push(lines[index].trim())
      index += 1
    }
    if (!paragraphLines.length) {
      html += `<p>${renderInline(line.trim())}</p>`
      index += 1
    } else {
      html += `<p>${renderInlineWithBreaks(paragraphLines.join('\n'))}</p>`
    }
  }
  return html
}

function renderMessageContent(text) {
  const raw = String(text ?? '').replace(/\r\n?/g, '\n')
  if (!raw) return ''
  return renderMarkdownBlocks(raw.split('\n'))
}

function formatTokenCount(value) {
  const num = Number(value) || 0
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`
  return String(Math.round(num))
}

export default {
  name: 'AIPage',
  data() {
    return {
      loaded: false,
      loadError: '',
      config: { ...DEFAULT_CONFIG },
      conversations: [],
      activeId: '',
      filePath: '',
      defaultOutputDir: '',
      stats: {
        messageCount: 0,
        usedTokens: 0,
        contextLength: DEFAULT_CONFIG.contextLength,
        maxTokens: DEFAULT_CONFIG.maxTokens,
        trimmed: false
      },
      input: '',
      drafts: {},
      pendingAttachments: [],
      attachmentDrafts: {},
      attachmentLoading: false,
      dragActive: false,
      previewAttachment: null,
      dragConversationId: '',
      dragOverConversationId: '',
      dragOverPosition: '',
      generating: false,
      sending: false,
      autoScroll: true,
      generatingConversationId: '',
      activeRequestId: '',
      errorMessage: '',
      showKey: false,
      configModalOpen: false,
      configModalMode: 'default',
      conversationForm: { ...DEFAULT_CONFIG },
      showModalKey: false,
      configModalSaving: false,
      configModalError: '',
      configDirty: false,
      configSaving: false,
      configSavedAt: 0,
      configSaveError: '',
      configRevision: 0,
      suppressConfigWatch: false,
      saveTimer: null,
      unsubscribeStream: null,
      suggestions: SUGGESTIONS,
      promptTemplates: PROMPT_TEMPLATES,
      selectedTemplate: '',
      exportingConversation: false,
      toastMessage: '',
      toastTimer: null
    }
  },
  computed: {
    activeConversation() {
      return this.conversations.find((item) => item.id === this.activeId) || null
    },
    messages() {
      return this.activeConversation?.messages || []
    },
    hasIndependentConfig() {
      return Boolean(this.activeConversation && this.activeConversation.config)
    },
    effectiveConfig() {
      const conversation = this.activeConversation
      if (conversation && conversation.config) return conversation.config
      return this.config
    },
    activeModelLabel() {
      const model = String(this.effectiveConfig.model || '').trim()
      return model || '未配置模型'
    },
    busy() {
      return this.generating || this.sending
    },
    canSend() {
      return (
        !this.busy &&
        !this.attachmentLoading &&
        Boolean(this.input.trim() || this.pendingAttachments.length) &&
        Boolean(this.activeConversation)
      )
    },
    canCreateConversation() {
      return !this.busy
    },
    contextUnlimited() {
      return !(Number(this.effectiveConfig.contextLength) > 0)
    },
    contextLabel() {
      const used = Number(this.stats.usedTokens) || 0
      const total = Number(this.effectiveConfig.contextLength) || 0
      if (!total) return `${formatTokenCount(used)} / 不限`
      return `${formatTokenCount(used)} / ${formatTokenCount(total)}`
    },
    contextPercent() {
      const used = Number(this.stats.usedTokens) || 0
      const total = Number(this.effectiveConfig.contextLength) || 0
      if (!total) return 0
      return Math.max(0, Math.min(100, Math.round((used / total) * 100)))
    },
    contextFootLabel() {
      const used = formatTokenCount(this.stats.usedTokens)
      const total = Number(this.effectiveConfig.contextLength) || 0
      if (!total) return `上下文约 ${used} tokens · 不限制长度`
      return `上下文约 ${used} / ${formatTokenCount(total)} tokens`
    },
    apiReady() {
      return Boolean(this.config.url.trim() && this.config.model.trim())
    },
    activeConfigReady() {
      const source = this.effectiveConfig
      return Boolean(String(source.url || '').trim() && String(source.model || '').trim())
    },
    configHintText() {
      return this.hasIndependentConfig
        ? '当前对话的独立配置缺少 API URL 或模型名称'
        : '请先在右侧配置 API URL 与模型名称'
    },
    saveStatusText() {
      if (this.configSaving) return '正在保存…'
      if (this.configDirty) return '等待自动保存…'
      if (this.configSavedAt) return `已自动保存 ${this.formatClock(this.configSavedAt)}`
      return '配置与上下文保存在 ai.ryiod'
    }
  },
  watch: {
    config: {
      deep: true,
      handler() {
        if (!this.loaded || this.suppressConfigWatch) return
        this.configRevision += 1
        this.configDirty = true
        this.configSaveError = ''
        this.scheduleConfigSave()
      }
    },
    messages: {
      deep: true,
      handler() {
        this.scrollToBottom()
      }
    },
    input() {
      this.$nextTick(() => this.resizeComposer())
    }
  },
  mounted() {
    this.unsubscribeStream = window.electronAPI?.onAIStream?.((payload) => this.handleStream(payload))
    this.loadState()
  },
  beforeUnmount() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    // 离开页面前把未保存的配置立即写入 ai.ryiod，避免快速切换页面丢失修改
    if (this.loaded && this.configDirty) {
      try {
        window.electronAPI?.updateAIConfig?.(this.configPayload())?.catch?.(() => {})
      } catch {
        // 忽略离开页面时的保存异常
      }
    }
    if (this.toastTimer) {
      clearTimeout(this.toastTimer)
      this.toastTimer = null
    }
    try {
      this.unsubscribeStream?.()
    } catch {
      // 忽略取消监听异常
    }
    this.unsubscribeStream = null
    if (this.generating && this.activeRequestId) {
      window.electronAPI?.stopAIChat?.(this.activeRequestId)?.catch?.(() => {})
    }
  },
  methods: {
    normalizeConversationsForUI(list) {
      return (Array.isArray(list) ? list : [])
        .map((item) => ({
          id: String(item?.id || ''),
          name: String(item?.name || '未命名对话'),
          model: String(item?.model || ''),
          config:
            item?.config && typeof item.config === 'object' ? normalizeConfigForUI(item.config) : null,
          messages: Array.isArray(item?.messages)
            ? item.messages.map((msg) => ({
                ...msg,
                attachments: Array.isArray(msg?.attachments)
                  ? msg.attachments.map((attachment) => ({ ...attachment }))
                  : [],
                generatedFiles: Array.isArray(msg?.generatedFiles)
                  ? msg.generatedFiles.map((file) => ({ ...file }))
                  : []
              }))
            : [],
          createdAt: Number(item?.createdAt) || Date.now(),
          updatedAt: Number(item?.updatedAt) || Date.now()
        }))
        .filter((item) => item.id)
    },
    emptyStats() {
      const source = this.effectiveConfig || this.config
      return {
        messageCount: 0,
        usedTokens: 0,
        contextLength: Math.max(0, Number(source.contextLength) || 0),
        maxTokens: Math.max(0, Number(source.maxTokens) || 0),
        trimmed: false
      }
    },
    applyState(result, { applyConfig = false, preserveActive = false, noSelection = false } = {}) {
      if (!result || typeof result !== 'object') return
      if (applyConfig && result.config) {
        this.suppressConfigWatch = true
        this.config = normalizeConfigForUI(result.config)
        this.$nextTick(() => {
          this.suppressConfigWatch = false
        })
      }
      if (Array.isArray(result.conversations)) {
        this.conversations = this.normalizeConversationsForUI(result.conversations)
      }
      let nextActive = String(result.activeId || '')
      if (noSelection) {
        nextActive = ''
      } else if (preserveActive) {
        if (this.activeId === '') {
          nextActive = ''
        } else if (this.activeId && this.conversations.some((item) => item.id === this.activeId)) {
          nextActive = this.activeId
        } else {
          nextActive = ''
        }
      } else if (!this.conversations.some((item) => item.id === nextActive)) {
        nextActive = this.conversations[0]?.id || ''
      }
      this.activeId = nextActive
      if (result.filePath) this.filePath = result.filePath
      if (typeof result.defaultOutputDir === 'string' && result.defaultOutputDir) {
        this.defaultOutputDir = result.defaultOutputDir
      }
      if (!nextActive) {
        this.stats = this.emptyStats()
      } else if (result.stats) {
        this.stats = this.normalizeStats(result.stats)
      } else {
        this.stats = this.emptyStats()
      }
    },
    async loadState() {
      this.loadError = ''
      try {
        const api = window.electronAPI
        if (!api?.getAIState) {
          this.loadError = '当前环境不支持 AI 功能'
          return
        }
        const result = await api.getAIState()
        if (!result?.ok) {
          this.loadError = result?.error || '读取 AI 配置失败'
          return
        }
        const configReady = Boolean(
          String(result.config?.url || '').trim() && String(result.config?.model || '').trim()
        )
        const hasRecentConversation =
          Array.isArray(result.conversations) &&
          result.conversations.some((item) => item && item.id === result.activeId)
        // 默认配置缺失或不完整时不选中对话；配置完整时进入最近使用的对话
        this.applyState(result, {
          applyConfig: true,
          noSelection: !configReady || !hasRecentConversation
        })
        this.filePath = result.filePath || ''
        this.loaded = true
        this.scrollToBottom(true)
      } catch (error) {
        this.loadError = `读取 AI 配置失败：${error?.message || error || '未知错误'}`
      }
    },
    normalizeStats(stats) {
      const source = stats && typeof stats === 'object' ? stats : {}
      const fallback = this.effectiveConfig || this.config
      return {
        messageCount: Number(source.messageCount) || 0,
        usedTokens: Number(source.usedTokens) || 0,
        contextLength: Math.max(0, pickNumber(source.contextLength, pickNumber(fallback.contextLength, DEFAULT_CONFIG.contextLength))),
        maxTokens: Math.max(0, pickNumber(source.maxTokens, pickNumber(fallback.maxTokens, DEFAULT_CONFIG.maxTokens))),
        trimmed: Boolean(source.trimmed)
      }
    },
    conversationModel(conversation) {
      const source = conversation && conversation.config ? conversation.config : this.config
      return String(source.model || '').trim() || '未配置模型'
    },
    formatClock(timestamp) {
      const date = new Date(timestamp)
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    },
    formatTime(timestamp) {
      const date = new Date(timestamp)
      if (!Number.isFinite(date.getTime())) return ''
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    renderContent(text) {
      return renderMessageContent(text)
    },
    buildConfigPayload(source, includeOutputDir = true) {
      const input = source && typeof source === 'object' ? source : {}
      const payload = {
        apiKey: String(input.apiKey ?? '').trim(),
        url: String(input.url ?? '').trim(),
        model: String(input.model ?? '').trim(),
        contextLength: limitOrUnlimited(input.contextLength, 512),
        maxTokens: limitOrUnlimited(input.maxTokens, 64),
        temperature: Math.min(2, Math.max(0, numOr(input.temperature, DEFAULT_CONFIG.temperature))),
        topP: Math.min(1, Math.max(0, numOr(input.topP, DEFAULT_CONFIG.topP))),
        presencePenalty: Math.min(2, Math.max(-2, numOr(input.presencePenalty, DEFAULT_CONFIG.presencePenalty))),
        frequencyPenalty: Math.min(2, Math.max(-2, numOr(input.frequencyPenalty, DEFAULT_CONFIG.frequencyPenalty))),
        systemPrompt: String(input.systemPrompt ?? '')
      }
      if (includeOutputDir) payload.outputDir = String(input.outputDir ?? '').trim()
      return payload
    },
    configPayload() {
      return this.buildConfigPayload(this.config, true)
    },
    configNeedsSync(local, server) {
      const next = normalizeConfigForUI(server)
      return [
        'apiKey',
        'url',
        'model',
        'contextLength',
        'maxTokens',
        'temperature',
        'topP',
        'presencePenalty',
        'frequencyPenalty',
        'systemPrompt',
        'outputDir'
      ].some((key) => String(local[key]) !== String(next[key]))
    },
    async pickOutputDir() {
      const api = window.electronAPI
      if (!api?.pickAIDirectory) {
        this.configSaveError = '当前环境不支持选择目录'
        return
      }
      try {
        const result = await api.pickAIDirectory()
        if (!result || result.canceled || !result.path) return
        this.config.outputDir = result.path
        this.configRevision += 1
        this.configDirty = true
        this.scheduleConfigSave()
      } catch (error) {
        this.configSaveError = `选择目录失败：${error?.message || error || '未知错误'}`
      }
    },
    scheduleConfigSave() {
      if (this.saveTimer) clearTimeout(this.saveTimer)
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null
        this.saveConfig({ silent: true })
      }, 600)
    },
    async saveConfig({ silent = false } = {}) {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer)
        this.saveTimer = null
      }
      const api = window.electronAPI
      if (!api?.updateAIConfig) {
        this.configSaveError = '当前环境不支持保存 AI 配置'
        return false
      }
      const revision = this.configRevision
      const snapshot = this.configPayload()
      this.configSaving = true
      this.configSaveError = ''
      try {
        const result = await api.updateAIConfig(snapshot)
        if (!result?.ok) throw new Error(result?.error || '保存配置失败')
        this.configSavedAt = Date.now()
        if (result.filePath) this.filePath = result.filePath
        if (typeof result.defaultOutputDir === 'string' && result.defaultOutputDir) {
          this.defaultOutputDir = result.defaultOutputDir
        }
        if (this.configRevision === revision) {
          this.configDirty = false
          if (!this.activeConversation) this.stats = this.emptyStats()
          else if (result.stats) this.stats = this.normalizeStats(result.stats)
          if (result.config && this.configNeedsSync(snapshot, result.config)) {
            this.suppressConfigWatch = true
            this.config = normalizeConfigForUI(result.config)
            this.$nextTick(() => {
              this.suppressConfigWatch = false
            })
          }
        }
        if (!silent) this.configSaveError = ''
        return true
      } catch (error) {
        this.configSaveError = error?.message || '保存配置失败'
        return false
      } finally {
        this.configSaving = false
      }
    },
    openConversationConfigModal() {
      if (!this.activeConversation || this.busy) return
      const conversation = this.activeConversation
      this.conversationForm = normalizeConfigForUI(conversation.config || this.config)
      this.configModalMode = conversation.config ? 'independent' : 'default'
      this.showModalKey = false
      this.configModalError = ''
      this.configModalOpen = true
    },
    closeConversationConfigModal() {
      if (this.configModalSaving) return
      this.configModalOpen = false
      this.configModalError = ''
    },
    async saveConversationConfig() {
      if (this.configModalSaving) return
      const conversation = this.activeConversation
      if (!conversation) {
        this.configModalError = '请先选择或新建一个对话'
        return
      }
      let payload = null
      if (this.configModalMode === 'independent') {
        const normalized = this.buildConfigPayload(this.conversationForm, false)
        if (!normalized.url) {
          this.configModalError = '独立配置需要填写 API URL'
          return
        }
        if (!normalized.model) {
          this.configModalError = '独立配置需要填写模型名称'
          return
        }
        payload = normalized
      }
      if (!window.electronAPI?.setAIConversationConfig) {
        this.configModalError = '当前环境不支持保存独立模型配置'
        return
      }
      this.configModalSaving = true
      this.configModalError = ''
      try {
        const result = await window.electronAPI.setAIConversationConfig(conversation.id, payload)
        if (!result?.ok) {
          this.configModalError = result?.error || '保存独立模型配置失败'
          return
        }
        this.applyState(result, { preserveActive: true })
        this.configModalOpen = false
        this.errorMessage = ''
      } catch (error) {
        this.configModalError = `保存独立模型配置失败：${error?.message || error || '未知错误'}`
      } finally {
        this.configModalSaving = false
      }
    },
    focusConversationName(id) {
      this.$nextTick(() => {
        const list = this.$refs.conversationList
        if (!list || !id) return
        const escapedId = String(id).replace(/"/g, '\\"')
        const input = list.querySelector(`.ai-conv-item[data-id="${escapedId}"] .ai-conv-name`)
        if (input && !input.disabled) {
          input.focus()
          input.select?.()
        }
      })
    },
    async createConversation() {
      if (this.busy) return
      try {
        const result = await window.electronAPI?.createAIConversation?.()
        if (!result?.ok) {
          this.errorMessage = result?.error || '新建对话失败'
          return
        }
        if (this.activeId) {
          this.drafts[this.activeId] = this.input
          this.attachmentDrafts[this.activeId] = [...this.pendingAttachments]
        }
        this.applyState(result)
        this.errorMessage = ''
        this.input = ''
        this.pendingAttachments = []
        this.autoScroll = true
        this.focusConversationName(result.activeId)
        this.scrollToBottom(true)
      } catch (error) {
        this.errorMessage = `新建对话失败：${error?.message || error || '未知错误'}`
      }
    },
    onConversationClick(conversation) {
      if (this.busy || !conversation) return
      if (conversation.id === this.activeId) {
        this.deselectConversation()
        return
      }
      this.switchConversation(conversation.id)
    },
    deselectConversation() {
      if (!this.activeId) return
      this.drafts[this.activeId] = this.input
      this.attachmentDrafts[this.activeId] = [...this.pendingAttachments]
      this.activeId = ''
      this.input = ''
      this.pendingAttachments = []
      this.dragActive = false
      this.errorMessage = ''
      this.autoScroll = true
      this.stats = this.emptyStats()
    },
    onConversationInputFocus(conversation) {
      if (!conversation || this.busy) return
      if (conversation.id !== this.activeId) this.switchConversation(conversation.id)
    },
    onConvDragHandleClick() {},
    clearConversationDrag() {
      this.dragConversationId = ''
      this.dragOverConversationId = ''
      this.dragOverPosition = ''
    },
    onConvDragStart(conversation, event) {
      if (this.busy || !conversation) {
        event?.preventDefault?.()
        return
      }
      this.dragConversationId = conversation.id
      this.dragOverConversationId = ''
      this.dragOverPosition = ''
      if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        try {
          event.dataTransfer.setData('text/plain', conversation.id)
        } catch {
          // 忽略剪贴板写入异常
        }
      }
    },
    onConvDragOver(conversation, event) {
      if (this.busy || !this.dragConversationId || !conversation) return
      if (conversation.id === this.dragConversationId) {
        this.dragOverConversationId = ''
        this.dragOverPosition = ''
        return
      }
      if (event?.dataTransfer) event.dataTransfer.dropEffect = 'move'
      const target = event?.currentTarget
      if (target) {
        const rect = target.getBoundingClientRect()
        this.dragOverPosition = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
      } else {
        this.dragOverPosition = 'after'
      }
      this.dragOverConversationId = conversation.id
    },
    async onConvDrop(conversation, event) {
      const draggedId = this.dragConversationId
      const targetId = conversation?.id
      const position = this.dragOverPosition || 'after'
      this.clearConversationDrag()
      if (this.busy || !draggedId || !targetId || draggedId === targetId) return
      if (event?.preventDefault) event.preventDefault()
      const previousItems = [...this.conversations]
      const items = [...this.conversations]
      const fromIndex = items.findIndex((item) => item.id === draggedId)
      if (fromIndex < 0) return
      const [moved] = items.splice(fromIndex, 1)
      let insertIndex = items.findIndex((item) => item.id === targetId)
      if (insertIndex < 0) insertIndex = items.length
      if (position === 'after') insertIndex += 1
      items.splice(insertIndex, 0, moved)
      const nextIds = items.map((item) => item.id)
      if (nextIds.join('|') === previousItems.map((item) => item.id).join('|')) return
      this.conversations = items
      try {
        const result = await window.electronAPI?.reorderAIConversations?.(nextIds)
        if (!result?.ok) {
          this.conversations = previousItems
          this.errorMessage = result?.error || '调整对话顺序失败'
          return
        }
        this.applyState(result, { preserveActive: true })
      } catch (error) {
        this.conversations = previousItems
        this.errorMessage = `调整对话顺序失败：${error?.message || error || '未知错误'}`
      }
    },
    onConvDragEnd() {
      this.clearConversationDrag()
    },
    async switchConversation(id) {
      if (this.busy || !id || id === this.activeId) return
      const previous = this.activeId
      const previousInput = this.input
      const previousAttachments = [...this.pendingAttachments]
      if (previous) {
        this.drafts[previous] = previousInput
        this.attachmentDrafts[previous] = previousAttachments
      }
      this.activeId = id
      this.input = this.drafts[id] || ''
      this.pendingAttachments = [...(this.attachmentDrafts[id] || [])]
      this.dragActive = false
      this.autoScroll = true
      this.errorMessage = ''
      try {
        const result = await window.electronAPI?.switchAIConversation?.(id)
        if (!result?.ok) {
          this.errorMessage = result?.error || '切换对话失败'
          if (this.conversations.some((item) => item.id === previous)) {
            this.activeId = previous
            this.input = previousInput
            this.pendingAttachments = previousAttachments
          } else if (result) {
            this.applyState(result)
          }
          return
        }
        this.applyState(result, { preserveActive: true })
        this.scrollToBottom(true)
      } catch (error) {
        this.errorMessage = `切换对话失败：${error?.message || error || '未知错误'}`
        if (this.conversations.some((item) => item.id === previous)) {
          this.activeId = previous
          this.input = previousInput
          this.pendingAttachments = previousAttachments
        }
      }
    },
    async renameConversation(conversation, event) {
      const input = event?.target
      if (!conversation) return
      if (this.busy) {
        if (input) input.value = conversation.name
        return
      }
      const nextName = String(input ? input.value : conversation.name || '').trim()
      if (nextName === conversation.name) return
      try {
        const result = await window.electronAPI?.renameAIConversation?.(conversation.id, nextName)
        if (!result?.ok) {
          if (input) input.value = conversation.name
          this.errorMessage = result?.error || '修改对话名称失败'
          return
        }
        this.applyState(result, { preserveActive: true })
        this.errorMessage = ''
      } catch (error) {
        if (input) input.value = conversation.name
        this.errorMessage = `修改对话名称失败：${error?.message || error || '未知错误'}`
      }
    },
    async deleteConversation(conversation) {
      if (!conversation || this.busy) return
      if (this.conversations.length <= 1) {
        this.errorMessage = '至少保留一个对话'
        return
      }
      const confirmed = await showDialog({
        title: '删除对话',
        message: `确定删除对话「${conversation.name}」吗？该对话的历史消息也会从 ai.ryiod 中删除。`,
        confirmText: '删除',
        cancelText: '取消'
      })
      if (!confirmed) return
      const previousActive = this.activeId
      try {
        const result = await window.electronAPI?.deleteAIConversation?.(conversation.id)
        if (!result?.ok) {
          this.errorMessage = result?.error || '删除对话失败'
          return
        }
        // 删除非当前选中的对话（或当前未选中任何对话）时保持原来的选中状态
        this.applyState(result, { preserveActive: previousActive !== conversation.id })
        delete this.drafts[conversation.id]
        delete this.attachmentDrafts[conversation.id]
        if (conversation.id === previousActive) {
          this.input = this.drafts[this.activeId] || ''
          this.pendingAttachments = [...(this.attachmentDrafts[this.activeId] || [])]
        }
        this.errorMessage = ''
        this.autoScroll = true
        this.$nextTick(() => {
          this.focusInput()
          this.scrollToBottom(true)
        })
      } catch (error) {
        this.errorMessage = `删除对话失败：${error?.message || error || '未知错误'}`
      }
    },
    handleStream(payload) {
      if (!this.generating || !payload) return
      if (payload.requestId !== this.activeRequestId) return
      const conversation = this.conversations.find((item) => item.id === this.generatingConversationId)
      if (!conversation) return
      const messages = conversation.messages
      const last = messages[messages.length - 1]
      if (!last || last.role !== 'assistant' || !last.streaming) return
      last.content += String(payload.delta || '')
    },
    onMessageScroll() {
      const el = this.$refs.messageList
      if (!el) return
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight
      this.autoScroll = distance <= 80
    },
    scrollToMessageTop(messageId) {
      const el = this.$refs.messageList
      if (!el) return
      const target = Array.from(el.querySelectorAll('.ai-message')).find(
        (node) => node.dataset.messageId === String(messageId)
      )
      if (!target) return
      this.autoScroll = false
      const containerRect = el.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      const top = Math.max(0, el.scrollTop + targetRect.top - containerRect.top - 12)
      el.scrollTo({ top, behavior: 'smooth' })
    },
    scrollToBottom(force = false) {
      if (force) this.autoScroll = true
      this.$nextTick(() => {
        const el = this.$refs.messageList
        if (!el || !this.autoScroll) return
        el.scrollTop = el.scrollHeight
      })
    },
    resizeComposer() {
      const el = this.$refs.input
      if (!el) return
      el.style.height = 'auto'
      el.style.height = `${Math.min(160, Math.max(46, el.scrollHeight))}px`
    },
    attachmentBadge(attachment) {
      const name = String(attachment?.name || '')
      const match = name.match(/\.([a-zA-Z0-9]+)$/)
      const ext = match ? match[1].toUpperCase() : 'TXT'
      const labelMap = {
        MARKDOWN: 'MD',
        JAVASCRIPT: 'JS',
        TYPESCRIPT: 'TS',
        PLAINTEXT: 'TXT'
      }
      const label = labelMap[ext] || ext
      return label.length > 4 ? label.slice(0, 4) : label
    },
    formatFileSize(size) {
      const bytes = Math.max(0, Number(size) || 0)
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes >= 100 * 1024 ? 0 : 1)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    },
    addPendingAttachments(result) {
      const incoming = Array.isArray(result?.attachments) ? result.attachments : []
      const errors = Array.isArray(result?.errors) ? result.errors.filter(Boolean) : []
      const added = []
      let imageChars = this.pendingAttachments.reduce(
        (total, item) => total + (item.kind === 'image' ? String(item.dataUrl || '').length : 0),
        0
      )
      let textChars = this.pendingAttachments.reduce(
        (total, item) => total + (item.kind === 'text' ? String(item.text || '').length : 0),
        0
      )
      for (const attachment of incoming) {
        if (!attachment || (attachment.kind !== 'image' && attachment.kind !== 'text')) continue
        if (this.pendingAttachments.length + added.length >= MAX_ATTACHMENTS) {
          errors.push(`单条消息最多添加 ${MAX_ATTACHMENTS} 个附件，已忽略：${attachment.name || '未命名文件'}`)
          continue
        }
        if (attachment.kind === 'image') {
          const length = String(attachment.dataUrl || '').length
          if (imageChars + length > MAX_TOTAL_ATTACHMENT_IMAGE_CHARS) {
            errors.push(`图片总大小超出限制，已忽略：${attachment.name || '未命名图片'}`)
            continue
          }
          imageChars += length
        } else {
          const length = String(attachment.text || '').length
          if (textChars + length > MAX_TOTAL_ATTACHMENT_TEXT_CHARS) {
            errors.push(`文本文件总内容超出限制，已忽略：${attachment.name || '未命名文件'}`)
            continue
          }
          textChars += length
        }
        added.push({ ...attachment })
      }
      if (added.length) {
        this.pendingAttachments.push(...added)
        this.$nextTick(() => this.scrollToBottom())
      }
      if (errors.length) this.errorMessage = errors.join('；')
    },
    async pickAttachments() {
      if (this.busy || this.attachmentLoading) return
      if (!this.activeConversation) {
        this.errorMessage = '请先选择或新建对话后再添加附件'
        return
      }
      const api = window.electronAPI
      if (!api?.pickAIAttachments) {
        this.errorMessage = '当前环境不支持上传附件'
        return
      }
      this.attachmentLoading = true
      this.errorMessage = ''
      try {
        const result = await api.pickAIAttachments()
        if (!result || result.canceled) return
        this.addPendingAttachments(result)
      } catch (error) {
        this.errorMessage = `选择附件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.attachmentLoading = false
      }
    },
    async readAttachmentsFromPaths(paths) {
      const api = window.electronAPI
      if (!api?.readAIAttachments) {
        this.errorMessage = '当前环境不支持上传附件'
        return
      }
      this.attachmentLoading = true
      this.errorMessage = ''
      try {
        const result = await api.readAIAttachments(paths)
        this.addPendingAttachments(result)
      } catch (error) {
        this.errorMessage = `读取附件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.attachmentLoading = false
      }
    },
    removePendingAttachment(id) {
      this.pendingAttachments = this.pendingAttachments.filter((attachment) => attachment.id !== id)
    },
    async openGeneratedFile(file) {
      const api = window.electronAPI
      if (!api?.openAIFile) {
        this.errorMessage = '当前环境不支持打开生成的文件'
        return
      }
      try {
        const result = await api.openAIFile(file?.path)
        if (!result?.ok) this.errorMessage = result?.error || '打开文件失败'
      } catch (error) {
        this.errorMessage = `打开文件失败：${error?.message || error || '未知错误'}`
      }
    },
    async showGeneratedFile(file) {
      const api = window.electronAPI
      if (!api?.showAIFileInFolder) {
        this.errorMessage = '当前环境不支持打开所在文件夹'
        return
      }
      try {
        const result = await api.showAIFileInFolder(file?.path)
        if (!result?.ok) this.errorMessage = result?.error || '打开所在文件夹失败'
      } catch (error) {
        this.errorMessage = `打开所在文件夹失败：${error?.message || error || '未知错误'}`
      }
    },
    onChatDragOver(event) {
      if (this.busy || this.attachmentLoading || !this.activeConversation) return
      const types = event?.dataTransfer?.types
      if (types && !Array.from(types).includes('Files')) return
      this.dragActive = true
    },
    onChatDragLeave(event) {
      const current = event?.currentTarget
      const related = event?.relatedTarget
      if (current && related && current.contains(related)) return
      this.dragActive = false
    },
    async onChatDrop(event) {
      this.dragActive = false
      if (this.busy || this.attachmentLoading) return
      if (!this.activeConversation) {
        this.errorMessage = '请先选择或新建对话后再上传附件'
        return
      }
      const files = Array.from(event?.dataTransfer?.files || [])
      if (!files.length) return
      const paths = files.map((file) => file.path).filter(Boolean)
      if (!paths.length) {
        this.errorMessage = '无法读取拖入的文件路径，请使用附件按钮选择文件'
        return
      }
      await this.readAttachmentsFromPaths(paths)
    },
    openAttachmentPreview(attachment) {
      if (!attachment || attachment.kind !== 'image' || !attachment.dataUrl) return
      this.previewAttachment = attachment
    },
    closeAttachmentPreview() {
      this.previewAttachment = null
    },
    onAttachmentImageLoad() {
      this.scrollToBottom()
    },
    focusInput() {
      this.$refs.input?.focus()
    },
    showToast(message) {
      this.toastMessage = message
      if (this.toastTimer) clearTimeout(this.toastTimer)
      this.toastTimer = setTimeout(() => {
        this.toastMessage = ''
        this.toastTimer = null
      }, 3200)
    },
    applyPromptTemplate() {
      const id = this.selectedTemplate
      this.selectedTemplate = ''
      if (!id) return
      const template = this.promptTemplates.find((item) => item.id === id)
      if (!template) return
      const current = String(this.input || '')
      this.input = current.trim() ? `${current.replace(/\s+$/, '')}\n\n${template.prompt}` : template.prompt
      this.$nextTick(() => {
        this.focusInput()
        const el = this.$refs.input
        if (el) el.setSelectionRange(el.value.length, el.value.length)
      })
    },
    async exportConversation(format = 'markdown') {
      if (!this.activeConversation || this.exportingConversation) return
      const api = window.electronAPI
      if (!api?.exportAIConversation) {
        this.errorMessage = '当前环境不支持导出对话'
        return
      }
      this.exportingConversation = true
      try {
        const result = await api.exportAIConversation({ id: this.activeConversation.id, format })
        if (!result || result.canceled) return
        if (!result.ok) {
          this.errorMessage = result.error || '导出对话失败'
          return
        }
        this.showToast(`对话已导出：${result.path}`)
      } catch (error) {
        this.errorMessage = `导出对话失败：${error?.message || error || '未知错误'}`
      } finally {
        this.exportingConversation = false
      }
    },
    useSuggestion(text) {
      this.input = text
      this.$nextTick(() => {
        this.focusInput()
        const el = this.$refs.input
        if (el) el.setSelectionRange(el.value.length, el.value.length)
      })
    },
    onComposerKeydown(event) {
      if (event.key !== 'Enter' || event.shiftKey) return
      if (event.isComposing || event.keyCode === 229) return
      // 生成或发送中允许正常换行，避免输入被吞掉
      if (this.busy) return
      event.preventDefault()
      this.sendMessage()
    },
    async sendMessage() {
      if (this.busy || this.attachmentLoading) return
      const content = String(this.input || '').trim()
      const attachments = this.pendingAttachments.map((attachment) => ({ ...attachment }))
      if (!content && !attachments.length) return
      if (attachments.length > MAX_ATTACHMENTS) {
        this.errorMessage = `单条消息最多添加 ${MAX_ATTACHMENTS} 个附件`
        return
      }
      const conversation = this.activeConversation
      if (!conversation) {
        this.errorMessage = '请先选择或新建对话'
        return
      }
      const effectiveBeforeSave = this.effectiveConfig
      if (!String(effectiveBeforeSave.url || '').trim()) {
        this.errorMessage = '请先配置 API URL'
        return
      }
      if (!String(effectiveBeforeSave.model || '').trim()) {
        this.errorMessage = '请先配置模型名称'
        return
      }
      this.errorMessage = ''
      // 立即上锁，避免保存配置期间重复点击或回车导致重复发送
      this.sending = true
      try {
        const saved = await this.saveConfig({ silent: true })
        if (!saved) {
          this.errorMessage = this.configSaveError || '保存 AI 配置失败'
          return
        }
        const targetConversation =
          this.conversations.find((item) => item.id === conversation.id) || conversation
        const targetId = targetConversation.id
        const requestId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
        this.activeRequestId = requestId
        this.generatingConversationId = targetId
        this.generating = true
        this.input = ''
        this.pendingAttachments = []
        delete this.drafts[targetId]
        delete this.attachmentDrafts[targetId]
        const now = Date.now()
        const userLocal = { id: `local-u-${now}`, role: 'user', content, createdAt: now }
        if (attachments.length) {
          userLocal.attachments = attachments.map((attachment) => ({ ...attachment }))
        }
        const assistantLocal = {
          id: `local-a-${now}`,
          role: 'assistant',
          content: '',
          createdAt: now,
          streaming: true
        }
        targetConversation.messages.push(userLocal, assistantLocal)
        const activeEffective = this.effectiveConfig
        targetConversation.model = String(activeEffective.model || '').trim() || targetConversation.model
        this.scrollToBottom(true)

        try {
          const result = await window.electronAPI?.sendAIChat?.({
            content,
            attachments,
            requestId,
            conversationId: targetId
          })
          if (!result) throw new Error('当前环境不支持 AI 对话')
          this.applyState(result, { preserveActive: true })
          if (!result.ok) {
            this.errorMessage = result.error || '请求失败'
            if (result.restoreInput !== false) {
              if (!this.input.trim()) this.input = content
              if (!this.pendingAttachments.length && attachments.length) {
                this.pendingAttachments = attachments.map((attachment) => ({ ...attachment }))
              }
            }
          }
        } catch (error) {
          const currentConversation = this.conversations.find((item) => item.id === targetId)
          if (currentConversation) {
            currentConversation.messages = currentConversation.messages.filter(
              (item) => item.id !== userLocal.id && item.id !== assistantLocal.id
            )
          }
          this.errorMessage = `请求失败：${error?.message || error || '未知错误'}`
          if (!this.input.trim()) this.input = content
          if (!this.pendingAttachments.length && attachments.length) {
            this.pendingAttachments = attachments.map((attachment) => ({ ...attachment }))
          }
        } finally {
          this.generating = false
          this.generatingConversationId = ''
          this.activeRequestId = ''
          this.$nextTick(() => {
            this.scrollToBottom()
            this.focusInput()
          })
        }
      } finally {
        this.sending = false
      }
    },
    async stopGeneration() {
      if (!this.generating || !this.activeRequestId) return
      try {
        await window.electronAPI?.stopAIChat?.(this.activeRequestId)
      } catch {
        // 忽略停止请求异常
      }
    }
  }
}
</script>

<template>
  <div class="page ai-page">
    <div class="ai-layout">
      <aside class="card ai-conversations">
        <div class="ai-conv-head">
          <div class="ai-conv-head-title">
            <h3>对话</h3>
            <span class="ai-conv-total">{{ conversations.length }} 个</span>
          </div>
          <button
            class="btn sm primary"
            type="button"
            :disabled="!canCreateConversation"
            title="新建对话"
            @click="createConversation"
          >新建对话</button>
        </div>
        <div ref="conversationList" class="ai-conv-list scroll-area">
          <div
            v-for="conv in conversations"
            :key="conv.id"
            class="ai-conv-item"
            :class="{
              active: conv.id === activeId,
              'is-disabled': busy,
              dragging: dragConversationId === conv.id,
              'drag-over-before': dragOverConversationId === conv.id && dragOverPosition === 'before',
              'drag-over-after': dragOverConversationId === conv.id && dragOverPosition === 'after'
            }"
            :data-id="conv.id"
            @click="onConversationClick(conv)"
            @dragover.prevent="onConvDragOver(conv, $event)"
            @drop.prevent="onConvDrop(conv, $event)"
          >
            <span
              class="ai-conv-drag"
              :class="{ disabled: busy }"
              draggable="true"
              title="拖拽调整顺序"
              @click.stop="onConvDragHandleClick"
              @dragstart.stop="onConvDragStart(conv, $event)"
              @dragend.stop="onConvDragEnd"
            >
              <svg viewBox="0 0 10 16" width="8" height="14" aria-hidden="true">
                <circle cx="3" cy="3" r="1.2" />
                <circle cx="7" cy="3" r="1.2" />
                <circle cx="3" cy="8" r="1.2" />
                <circle cx="7" cy="8" r="1.2" />
                <circle cx="3" cy="13" r="1.2" />
                <circle cx="7" cy="13" r="1.2" />
              </svg>
            </span>
            <div class="ai-conv-main">
              <input
                class="ai-conv-name"
                :value="conv.name"
                maxlength="50"
                placeholder="对话名称"
                title="点击编辑对话名称"
                :disabled="busy"
                @click.stop="onConversationInputFocus(conv)"
                @focus="onConversationInputFocus(conv)"
                @keydown.enter.prevent="$event.target.blur()"
                @blur="renameConversation(conv, $event)"
              />
              <div class="ai-conv-model" :title="conversationModel(conv)">
                <span
                  class="ai-conv-model-dot"
                  :class="{ generating: busy && generatingConversationId === conv.id }"
                ></span>
                <span class="truncate">{{ conversationModel(conv) }}</span>
              </div>
            </div>
            <button
              class="ai-conv-delete"
              type="button"
              :disabled="busy || conversations.length <= 1"
              :title="conversations.length <= 1 ? '至少保留一个对话' : '删除对话'"
              aria-label="删除对话"
              @click.stop="deleteConversation(conv)"
            >×</button>
          </div>
        </div>
      </aside>

      <section
        class="card ai-chat"
        :class="{ 'is-drag-active': dragActive && activeConversation }"
        @dragover.prevent="onChatDragOver"
        @dragleave="onChatDragLeave"
        @drop.prevent="onChatDrop"
      >
        <div class="ai-chat-head">
          <div class="ai-chat-title">
            <template v-if="activeConversation">
              <h2 class="truncate" :title="activeConversation.name">{{ activeConversation.name }}</h2>
              <p>
                <span class="ai-model-name">{{ activeModelLabel }}</span>
                <span
                  class="ai-source-tag"
                  :class="{ independent: hasIndependentConfig }"
                >{{ hasIndependentConfig ? '独立配置' : '默认配置' }}</span>
                <span class="ai-dot">·</span>
                <span>上下文 {{ contextLabel }} tokens</span>
                <span class="ai-dot">·</span>
                <span>{{ messages.length }} 条消息</span>
              </p>
            </template>
            <template v-else>
              <h2>未选择对话</h2>
              <p>选择左侧对话或新建对话开始聊天，右侧为默认模型配置</p>
            </template>
          </div>
          <div class="ai-chat-head-actions">
            <span
              v-if="activeConversation && !contextUnlimited"
              class="ai-context-chip"
              :title="`上下文占用约 ${contextPercent}%`"
            >
              <i :style="{ width: contextPercent + '%' }"></i>
            </span>
            <template v-if="activeConversation && messages.length">
              <button
                class="btn sm"
                type="button"
                :disabled="exportingConversation"
                title="导出当前对话为 Markdown 文件"
                @click="exportConversation('markdown')"
              >导出 MD</button>
              <button
                class="btn sm"
                type="button"
                :disabled="exportingConversation"
                title="导出当前对话为 JSON 文件"
                @click="exportConversation('json')"
              >JSON</button>
            </template>
            <button
              class="btn sm ai-model-config-btn"
              :class="{ active: hasIndependentConfig }"
              type="button"
              :disabled="!activeConversation || busy"
              :title="!activeConversation ? '请先选择或新建一个对话' : '为当前对话单独配置 API、模型、上下文等参数'"
              @click="openConversationConfigModal"
            >配置独立对话模型</button>
          </div>
        </div>

        <div v-if="dragActive && activeConversation" class="ai-drop-overlay">
          <div class="ai-drop-inner">
            <strong>松开以上传图片或文件</strong>
            <span>支持图片、PDF、Word、PPT、Excel、ZIP 压缩包以及文本/代码文件</span>
          </div>
        </div>

        <div ref="messageList" class="ai-messages scroll-area" @scroll.passive="onMessageScroll">
          <div v-if="!loaded && !loadError" class="ai-state muted">正在读取 AI 配置…</div>
          <div v-else-if="loadError" class="ai-state">
            <span class="ai-state-error">{{ loadError }}</span>
            <button class="btn sm" type="button" @click="loadState">重新读取</button>
          </div>
          <template v-else>
            <div v-if="!activeConversation" class="ai-welcome">
              <div class="ai-welcome-badge">AI</div>
              <h3>选择或新建一个对话</h3>
              <p>
                当前未选中对话，右侧显示的是默认模型配置。每个对话都可以独立配置模型，未配置时自动使用默认配置；对话名称、独立配置和上下文都会保存在 ai.ryiod 中。
              </p>
            </div>
            <div v-else-if="!messages.length" class="ai-welcome">
              <div class="ai-welcome-badge">AI</div>
              <h3>有什么可以帮你？</h3>
              <p>
                配置好 API 地址与模型后即可开始对话，支持上传图片、PDF、Word、PPT、Excel、ZIP 压缩包和文本/代码文件提问，也可以直接要求 AI 生成 Word、Markdown、TXT、HTML 等文件并保存到指定目录。
              </p>
              <div class="ai-suggestions">
                <button
                  v-for="text in suggestions"
                  :key="text"
                  class="ai-suggestion"
                  type="button"
                  @click="useSuggestion(text)"
                >{{ text }}</button>
              </div>
            </div>

            <div
              v-for="msg in messages"
              :key="msg.id"
              class="ai-message"
              :class="msg.role === 'user' ? 'is-user' : 'is-assistant'"
              :data-message-id="msg.id"
            >
              <div class="ai-avatar">{{ msg.role === 'user' ? '我' : 'AI' }}</div>
              <div class="ai-bubble">
                <div
                  v-if="msg.role === 'user' && msg.attachments && msg.attachments.length"
                  class="ai-message-attachments"
                >
                  <template v-for="attachment in msg.attachments" :key="attachment.id">
                    <button
                      v-if="attachment.kind === 'image'"
                      class="ai-message-image"
                      type="button"
                      :title="attachment.name"
                      @click="openAttachmentPreview(attachment)"
                    >
                      <img
                        :src="attachment.dataUrl"
                        :alt="attachment.name"
                        loading="lazy"
                        @load="onAttachmentImageLoad"
                      />
                    </button>
                    <div v-else class="ai-message-file">
                      <span class="ai-message-file-icon">{{ attachmentBadge(attachment) }}</span>
                      <div class="ai-message-file-meta">
                        <strong class="truncate" :title="attachment.name">{{ attachment.name }}</strong>
                        <small>
                          {{ formatFileSize(attachment.size) }}<template v-if="attachment.truncated"> · 已截断</template>
                        </small>
                      </div>
                    </div>
                  </template>
                </div>
                <div v-if="msg.role === 'assistant' && !msg.content && msg.streaming" class="ai-thinking">
                  <span></span><span></span><span></span>
                  <em>正在思考…</em>
                </div>
                <div v-else-if="msg.content" class="ai-message-content" v-html="renderContent(msg.content)"></div>
                <div
                  v-if="msg.role === 'assistant' && msg.generatedFiles && msg.generatedFiles.length"
                  class="ai-generated-files"
                >
                  <div
                    v-for="file in msg.generatedFiles"
                    :key="file.id"
                    class="ai-generated-file"
                  >
                    <span class="ai-generated-file-icon">{{ attachmentBadge({ name: file.name }) }}</span>
                    <div class="ai-generated-file-meta">
                      <strong class="truncate" :title="file.name">{{ file.name }}</strong>
                      <small class="truncate" :title="file.path">{{ file.path }}</small>
                    </div>
                    <div class="ai-generated-file-actions">
                      <button class="btn sm" type="button" @click="openGeneratedFile(file)">打开</button>
                      <button class="btn sm" type="button" @click="showGeneratedFile(file)">文件夹</button>
                    </div>
                  </div>
                </div>
                <div class="ai-message-meta">
                  <span>{{ formatTime(msg.createdAt) }}</span>
                  <button
                    class="ai-message-top"
                    type="button"
                    title="回到这条消息开头"
                    aria-label="回到这条消息开头"
                    @click="scrollToMessageTop(msg.id)"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="12"
                      height="12"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M6 15l6-6 6 6" />
                    </svg>
                  </button>
                  <span v-if="msg.streaming" class="ai-streaming-tag">生成中</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <div v-if="activeConversation" class="ai-composer">
          <div v-if="errorMessage" class="ai-error" role="alert">
            <span>{{ errorMessage }}</span>
            <button class="ai-error-close" type="button" aria-label="关闭提示" @click="errorMessage = ''">×</button>
          </div>
          <div v-if="!activeConfigReady" class="ai-config-hint">{{ configHintText }}</div>
          <div class="ai-composer-toolbar">
            <button
              class="btn sm ai-attach-btn"
              type="button"
              :disabled="busy || attachmentLoading"
              title="上传图片、PDF、Office 文档、ZIP 或文本文件（也可直接拖拽文件到聊天区域）"
              @click="pickAttachments"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.82-2.83l8.49-8.48" />
              </svg>
              <span>附件</span>
            </button>
            <select
              v-model="selectedTemplate"
              class="select ai-template-select"
              title="插入提示词模板"
              :disabled="busy"
              @change="applyPromptTemplate"
            >
              <option value="">提示词模板</option>
              <option v-for="tpl in promptTemplates" :key="tpl.id" :value="tpl.id">{{ tpl.name }}</option>
            </select>
            <div v-if="pendingAttachments.length || attachmentLoading" class="ai-pending-attachments">
              <div
                v-for="attachment in pendingAttachments"
                :key="attachment.id"
                class="ai-pending-item"
                :class="attachment.kind"
              >
                <button
                  v-if="attachment.kind === 'image'"
                  class="ai-pending-thumb"
                  type="button"
                  :title="attachment.name"
                  @click="openAttachmentPreview(attachment)"
                >
                  <img :src="attachment.dataUrl" :alt="attachment.name" />
                </button>
                <span v-else class="ai-pending-file-icon">{{ attachmentBadge(attachment) }}</span>
                <div class="ai-pending-meta">
                  <span class="truncate" :title="attachment.name">{{ attachment.name }}</span>
                  <small>
                    {{ formatFileSize(attachment.size) }}<template v-if="attachment.truncated"> · 内容已截断</template>
                  </small>
                </div>
                <button
                  class="ai-pending-remove"
                  type="button"
                  title="移除附件"
                  :disabled="busy"
                  @click="removePendingAttachment(attachment.id)"
                >×</button>
              </div>
              <div v-if="attachmentLoading" class="ai-pending-loading">正在读取附件…</div>
            </div>
          </div>
          <div class="ai-composer-box">
            <textarea
              ref="input"
              v-model="input"
              class="textarea ai-textarea"
              rows="2"
              placeholder="输入消息或拖入图片/文件，Enter 发送，Shift+Enter 换行"
              @keydown="onComposerKeydown"
            ></textarea>
            <button
              v-if="generating"
              class="btn danger ai-send-btn"
              type="button"
              @click="stopGeneration"
            >停止</button>
            <button
              v-else
              class="btn primary ai-send-btn"
              type="button"
              :disabled="!canSend"
              @click="sendMessage()"
            >{{ sending ? '发送中…' : '发送' }}</button>
          </div>
          <div class="ai-composer-foot">
            <span>{{ contextFootLabel }} · 支持图片、PDF、Word/PPT/Excel、ZIP、文本文件（单条最多 8 个）</span>
            <span v-if="stats.trimmed" class="ai-trimmed-tip">超出上下文长度的早期消息不会发送给模型</span>
          </div>
        </div>
      </section>

      <aside v-if="!activeConversation" class="card ai-config-panel">
        <div class="ai-config-head">
          <div>
            <h3>默认模型配置</h3>
            <p>未选择对话时显示，未配置独立模型的对话使用此配置</p>
          </div>
          <span class="badge" :class="apiReady ? 'success' : 'warning'">{{ apiReady ? '已配置' : '待配置' }}</span>
        </div>

        <div class="ai-config-body scroll-area">
          <div class="field">
            <label class="label">API Key</label>
            <div class="ai-key-row">
              <input
                v-model="config.apiKey"
                class="input"
                :type="showKey ? 'text' : 'password'"
                placeholder="sk-..."
                autocomplete="off"
                spellcheck="false"
              />
              <button class="btn sm" type="button" @click="showKey = !showKey">
                {{ showKey ? '隐藏' : '显示' }}
              </button>
            </div>
            <span class="ai-hint">仅保存在本机 ai.ryiod，本地模型可留空</span>
          </div>

          <div class="field">
            <label class="label">API URL</label>
            <input
              v-model="config.url"
              class="input"
              placeholder="https://api.openai.com/v1"
              autocomplete="off"
              spellcheck="false"
            />
            <span class="ai-hint">自动补全 /chat/completions，也可填写完整接口地址</span>
          </div>

          <div class="field">
            <label class="label">模型名称</label>
            <input
              v-model="config.model"
              class="input"
              placeholder="gpt-4o-mini / deepseek-chat"
              autocomplete="off"
              spellcheck="false"
            />
          </div>

          <div class="ai-field-grid">
            <div class="field">
              <label class="label">上下文长度</label>
              <input
                v-model.number="config.contextLength"
                class="input"
                type="number"
                min="0"
                step="512"
                placeholder="0 = 不限制"
              />
              <span class="ai-hint">tokens，0 或留空表示不限制</span>
            </div>
            <div class="field">
              <label class="label">最大回复长度</label>
              <input
                v-model.number="config.maxTokens"
                class="input"
                type="number"
                min="0"
                step="64"
                placeholder="0 = 不限制"
              />
              <span class="ai-hint">tokens，0 或留空表示不限制</span>
            </div>
          </div>

          <div class="ai-field-grid">
            <div class="field">
              <label class="label">温度：{{ Number(config.temperature).toFixed(1) }}</label>
              <input
                v-model.number="config.temperature"
                class="ai-range"
                type="range"
                min="0"
                max="2"
                step="0.1"
              />
            </div>
            <div class="field">
              <label class="label">Top P：{{ Number(config.topP).toFixed(2) }}</label>
              <input
                v-model.number="config.topP"
                class="ai-range"
                type="range"
                min="0"
                max="1"
                step="0.05"
              />
            </div>
          </div>

          <div class="ai-field-grid">
            <div class="field">
              <label class="label">存在惩罚：{{ Number(config.presencePenalty).toFixed(1) }}</label>
              <input
                v-model.number="config.presencePenalty"
                class="ai-range"
                type="range"
                min="-2"
                max="2"
                step="0.1"
              />
            </div>
            <div class="field">
              <label class="label">频率惩罚：{{ Number(config.frequencyPenalty).toFixed(1) }}</label>
              <input
                v-model.number="config.frequencyPenalty"
                class="ai-range"
                type="range"
                min="-2"
                max="2"
                step="0.1"
              />
            </div>
          </div>

          <div class="field">
            <label class="label">系统提示词</label>
            <textarea
              v-model="config.systemPrompt"
              class="textarea ai-system-prompt"
              rows="4"
              placeholder="可选，例如：你是一个简洁专业的中文助手"
            ></textarea>
          </div>

          <div class="field">
            <label class="label">AI 生成文件目录</label>
            <div class="ai-dir-row">
              <input
                v-model="config.outputDir"
                class="input"
                placeholder="留空 = 下载目录/aigen"
                autocomplete="off"
                spellcheck="false"
              />
              <button class="btn sm" type="button" @click="pickOutputDir">选择目录</button>
            </div>
            <span class="ai-hint" :title="defaultOutputDir || ''">
              生成 Word/文档时保存到此目录；留空时默认保存到 {{ defaultOutputDir || '系统下载目录/aigen' }}
            </span>
          </div>

          <div v-if="filePath" class="ai-file-path" :title="filePath">{{ filePath }}</div>
          <div class="ai-config-actions">
            <span class="ai-save-state" :class="{ error: Boolean(configSaveError) }">
              {{ configSaveError || saveStatusText }}
            </span>
            <button
              class="btn sm primary"
              type="button"
              :disabled="configSaving"
              @click="saveConfig()"
            >{{ configSaving ? '保存中…' : '保存配置' }}</button>
          </div>
        </div>
      </aside>
    </div>

    <transition name="ai-modal">
      <div
        v-if="configModalOpen"
        class="ai-modal-mask"
        @click.self="closeConversationConfigModal"
      >
        <div class="card ai-modal" role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
          <div class="ai-modal-head">
            <div class="ai-modal-head-text">
              <h3 id="ai-modal-title">配置独立对话模型</h3>
              <p class="truncate">对话：{{ activeConversation?.name || '' }}</p>
            </div>
            <button
              class="ai-modal-close"
              type="button"
              aria-label="关闭"
              :disabled="configModalSaving"
              @click="closeConversationConfigModal"
            >×</button>
          </div>

          <div class="ai-modal-body scroll-area">
            <div class="ai-modal-modes">
              <label class="ai-modal-option" :class="{ active: configModalMode === 'default' }">
                <input v-model="configModalMode" type="radio" value="default" :disabled="configModalSaving" />
                <div>
                  <strong>使用默认配置</strong>
                  <span>跟随默认模型配置，默认配置修改后自动生效</span>
                </div>
              </label>
              <label class="ai-modal-option" :class="{ active: configModalMode === 'independent' }">
                <input v-model="configModalMode" type="radio" value="independent" :disabled="configModalSaving" />
                <div>
                  <strong>独立配置</strong>
                  <span>仅当前对话使用以下 API、模型、上下文长度等配置</span>
                </div>
              </label>
            </div>

            <template v-if="configModalMode === 'independent'">
              <div class="field">
                <label class="label">API Key</label>
                <div class="ai-key-row">
                  <input
                    v-model="conversationForm.apiKey"
                    class="input"
                    :type="showModalKey ? 'text' : 'password'"
                    placeholder="sk-..."
                    autocomplete="off"
                    spellcheck="false"
                  />
                  <button class="btn sm" type="button" @click="showModalKey = !showModalKey">
                    {{ showModalKey ? '隐藏' : '显示' }}
                  </button>
                </div>
                <span class="ai-hint">仅保存在本机 ai.ryiod，本地模型可留空</span>
              </div>

              <div class="field">
                <label class="label">API URL</label>
                <input
                  v-model="conversationForm.url"
                  class="input"
                  placeholder="https://api.openai.com/v1"
                  autocomplete="off"
                  spellcheck="false"
                />
                <span class="ai-hint">自动补全 /chat/completions，也可填写完整接口地址</span>
              </div>

              <div class="field">
                <label class="label">模型名称</label>
                <input
                  v-model="conversationForm.model"
                  class="input"
                  placeholder="gpt-4o-mini / deepseek-chat"
                  autocomplete="off"
                  spellcheck="false"
                />
              </div>

              <div class="ai-field-grid">
                <div class="field">
                  <label class="label">上下文长度</label>
                  <input
                    v-model.number="conversationForm.contextLength"
                    class="input"
                    type="number"
                    min="0"
                    step="512"
                    placeholder="0 = 不限制"
                  />
                  <span class="ai-hint">tokens，0 或留空表示不限制</span>
                </div>
                <div class="field">
                  <label class="label">最大回复长度</label>
                  <input
                    v-model.number="conversationForm.maxTokens"
                    class="input"
                    type="number"
                    min="0"
                    step="64"
                    placeholder="0 = 不限制"
                  />
                  <span class="ai-hint">tokens，0 或留空表示不限制</span>
                </div>
              </div>

              <div class="ai-field-grid">
                <div class="field">
                  <label class="label">温度：{{ Number(conversationForm.temperature).toFixed(1) }}</label>
                  <input
                    v-model.number="conversationForm.temperature"
                    class="ai-range"
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                  />
                </div>
                <div class="field">
                  <label class="label">Top P：{{ Number(conversationForm.topP).toFixed(2) }}</label>
                  <input
                    v-model.number="conversationForm.topP"
                    class="ai-range"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                  />
                </div>
              </div>

              <div class="ai-field-grid">
                <div class="field">
                  <label class="label">存在惩罚：{{ Number(conversationForm.presencePenalty).toFixed(1) }}</label>
                  <input
                    v-model.number="conversationForm.presencePenalty"
                    class="ai-range"
                    type="range"
                    min="-2"
                    max="2"
                    step="0.1"
                  />
                </div>
                <div class="field">
                  <label class="label">频率惩罚：{{ Number(conversationForm.frequencyPenalty).toFixed(1) }}</label>
                  <input
                    v-model.number="conversationForm.frequencyPenalty"
                    class="ai-range"
                    type="range"
                    min="-2"
                    max="2"
                    step="0.1"
                  />
                </div>
              </div>

              <div class="field">
                <label class="label">系统提示词</label>
                <textarea
                  v-model="conversationForm.systemPrompt"
                  class="textarea ai-system-prompt"
                  rows="4"
                  placeholder="可选，例如：你是一个简洁专业的中文助手"
                ></textarea>
              </div>
            </template>
            <div v-else class="ai-modal-default-tip">
              当前对话将使用默认模型配置：{{ config.model.trim() || '未配置模型' }}，上下文长度
              {{ Number(config.contextLength) > 0 ? `${config.contextLength} tokens` : '不限制' }}。
            </div>

            <div v-if="configModalError" class="ai-error" role="alert">
              <span>{{ configModalError }}</span>
            </div>
          </div>

          <div class="ai-modal-foot">
            <button
              class="btn sm"
              type="button"
              :disabled="configModalSaving"
              @click="closeConversationConfigModal"
            >取消</button>
            <button
              class="btn sm primary"
              type="button"
              :disabled="configModalSaving"
              @click="saveConversationConfig"
            >{{ configModalSaving ? '保存中…' : '保存配置' }}</button>
          </div>
        </div>
      </div>
    </transition>

    <transition name="ai-modal">
      <div
        v-if="previewAttachment"
        class="ai-preview-mask"
        @click="closeAttachmentPreview"
      >
        <div class="ai-preview-box" @click.stop>
          <div class="ai-preview-head">
            <span class="truncate" :title="previewAttachment.name">{{ previewAttachment.name }}</span>
            <button
              class="ai-preview-close"
              type="button"
              aria-label="关闭图片预览"
              @click="closeAttachmentPreview"
            >×</button>
          </div>
          <img :src="previewAttachment.dataUrl" :alt="previewAttachment.name" />
        </div>
      </div>
    </transition>

    <transition name="ai-toast">
      <div v-if="toastMessage" class="ai-toast" role="status" aria-live="polite">{{ toastMessage }}</div>
    </transition>
  </div>
</template>

<style scoped>
.ai-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: none;
  height: 100%;
  min-height: 0;
  margin: 0;
  padding: 14px 18px 16px;
  overflow: hidden;
}

.ai-page > * {
  animation: none;
}

.ai-layout {
  display: flex;
  gap: 14px;
  flex: 1;
  min-height: 0;
}

/* ---------------- 对话列表 ---------------- */
.ai-conversations {
  display: flex;
  flex-direction: column;
  width: 248px;
  flex: none;
  min-height: 0;
  overflow: hidden;
}

.ai-conv-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  padding: 13px 14px 12px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.45));
}

.ai-conv-head-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.ai-conv-head-title h3 {
  font-size: 13.5px;
  font-weight: 600;
}

.ai-conv-total {
  font-size: 10.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.ai-conv-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
  min-height: 0;
  padding: 10px 10px 12px;
  overflow-y: auto;
}

.ai-conv-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 8px 9px 6px;
  border: 1px solid transparent;
  border-radius: 11px;
  cursor: pointer;
  transition: background var(--transition), border-color var(--transition), box-shadow var(--transition), opacity var(--transition);
}

.ai-conv-item.dragging {
  opacity: 0.45;
}

.ai-conv-item.drag-over-before::before,
.ai-conv-item.drag-over-after::after {
  content: "";
  position: absolute;
  left: 8px;
  right: 8px;
  height: 2px;
  border-radius: 2px;
  background: var(--primary);
  box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.12);
}

.ai-conv-item.drag-over-before::before {
  top: -4px;
}

.ai-conv-item.drag-over-after::after {
  bottom: -4px;
}

.ai-conv-drag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 24px;
  flex: none;
  color: var(--text-3);
  cursor: grab;
  opacity: 0.45;
  user-select: none;
  transition: opacity var(--transition), color var(--transition);
}

.ai-conv-item:hover .ai-conv-drag {
  opacity: 1;
}

.ai-conv-drag:active {
  cursor: grabbing;
}

.ai-conv-drag.disabled {
  opacity: 0.2;
  cursor: default;
}

.ai-conv-drag svg {
  display: block;
  fill: currentColor;
}

.ai-conv-item:hover {
  background: var(--bg-soft);
}

.ai-conv-item.active {
  background: var(--primary-soft);
  border-color: rgba(47, 111, 237, 0.32);
  box-shadow: 0 2px 8px rgba(47, 111, 237, 0.08);
}

.ai-conv-item.is-disabled {
  cursor: default;
}

.ai-conv-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 0;
}

.ai-conv-name {
  width: calc(100% + 6px);
  height: 23px;
  margin-left: -3px;
  padding: 0 3px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
  outline: none;
  text-overflow: ellipsis;
  user-select: text;
  transition: background var(--transition), border-color var(--transition), box-shadow var(--transition);
}

.ai-conv-name:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.75);
  border-color: var(--border);
}

.ai-conv-name:focus {
  background: var(--panel);
  border-color: var(--primary);
  box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.14);
}

.ai-conv-name:disabled {
  color: inherit;
  opacity: 1;
  cursor: default;
}

.ai-conv-model {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 10.5px;
  line-height: 1.3;
  color: var(--text-3);
}

.ai-conv-model-dot {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.65;
}

.ai-conv-model-dot.generating {
  background: var(--primary);
  opacity: 1;
  animation: ai-pulse 1.1s infinite ease-in-out;
}

@keyframes ai-pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.9);
  }
  50% {
    opacity: 1;
    transform: scale(1.2);
  }
}

.ai-conv-delete {
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-3);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--transition), background var(--transition), color var(--transition);
}

.ai-conv-item:hover .ai-conv-delete,
.ai-conv-item.active .ai-conv-delete {
  opacity: 1;
}

.ai-conv-delete:hover:not(:disabled) {
  background: var(--danger-soft);
  color: var(--danger);
}

.ai-conv-delete:disabled {
  opacity: 0;
  cursor: default;
}

/* ---------------- 对话主区域 ---------------- */
.ai-chat {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.ai-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  border: 2px dashed rgba(47, 111, 237, 0.5);
  border-radius: inherit;
  background: rgba(47, 111, 237, 0.1);
  backdrop-filter: blur(1px);
  pointer-events: none;
}

.ai-drop-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 24px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 12px 32px rgba(47, 111, 237, 0.18);
  text-align: center;
}

.ai-drop-inner strong {
  font-size: 14px;
  color: var(--primary);
}

.ai-drop-inner span {
  font-size: 11.5px;
  color: var(--text-2);
}

.ai-chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
  padding: 12px 18px 11px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.45));
}

.ai-chat-title {
  min-width: 0;
}

.ai-chat-title h2 {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.38;
}

.ai-chat-title p {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--text-2);
}

.ai-model-name {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
  font-weight: 500;
}

.ai-dot {
  color: var(--text-3);
}

.ai-chat-head-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}

.ai-model-config-btn {
  white-space: nowrap;
}

.ai-model-config-btn.active {
  border-color: rgba(47, 111, 237, 0.45);
  background: var(--primary-soft);
  color: var(--primary);
}

.ai-source-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-3);
  font-size: 10px;
  line-height: 1.5;
  white-space: nowrap;
}

.ai-source-tag.independent {
  background: rgba(47, 111, 237, 0.12);
  color: var(--primary);
}

.ai-context-chip {
  position: relative;
  display: block;
  width: 86px;
  height: 6px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.ai-context-chip i {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
  transition: width 220ms ease;
}

.ai-messages {
  display: flex;
  flex-direction: column;
  gap: 20px;
  flex: 1;
  min-height: 0;
  padding: 22px 24px 28px;
  overflow-y: auto;
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.72), rgba(255, 255, 255, 0.3));
}

.ai-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex: 1;
  min-height: 160px;
  font-size: 13px;
}

.ai-state-error {
  color: var(--danger);
  user-select: text;
}

.ai-welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex: 1;
  min-height: 260px;
  padding: 20px 12px;
  text-align: center;
}

.ai-welcome-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 14px;
  background: linear-gradient(135deg, #4f8cff, #2f6fed 55%, #7c5cff);
  color: #fff;
  font-size: 17px;
  font-weight: 700;
  box-shadow: 0 8px 20px rgba(47, 111, 237, 0.22);
}

.ai-welcome h3 {
  font-size: 16px;
  font-weight: 600;
}

.ai-welcome p {
  max-width: 480px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
}

.ai-suggestions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: min(580px, 100%);
  margin-top: 8px;
}

.ai-suggestion {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.8);
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), color var(--transition), transform var(--transition);
}

.ai-suggestion:hover {
  border-color: rgba(47, 111, 237, 0.4);
  background: var(--primary-soft);
  color: var(--primary);
  transform: translateY(-1px);
}

.ai-message {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  max-width: 100%;
}

.ai-message.is-user {
  flex-direction: row-reverse;
}

.ai-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2px;
}

.ai-message.is-user .ai-avatar {
  background: var(--primary);
  color: #fff;
}

.ai-message.is-assistant .ai-avatar {
  background: linear-gradient(135deg, #4f8cff, #2f6fed 55%, #7c5cff);
  color: #fff;
}

.ai-bubble {
  max-width: min(84%, 800px);
  padding: 12px 15px;
  border-radius: 14px;
  min-width: 0;
}

.ai-message.is-assistant .ai-bubble {
  max-width: min(86%, 820px);
}

.ai-message.is-user .ai-bubble {
  max-width: min(74%, 680px);
}

.ai-message.is-user .ai-bubble {
  background: linear-gradient(180deg, #3d7cf2, var(--primary));
  color: #fff;
  border-top-right-radius: 4px;
  box-shadow: 0 4px 12px rgba(47, 111, 237, 0.18);
}

.ai-message.is-assistant .ai-bubble {
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--text);
  border-top-left-radius: 4px;
  box-shadow: 0 2px 8px rgba(16, 24, 40, 0.04);
}

.ai-message-content {
  font-size: 14px;
  line-height: 1.78;
  white-space: normal;
  word-break: break-word;
  user-select: text;
}

.ai-message-content :deep(p) {
  margin: 0 0 10px;
}

.ai-message-content :deep(p:last-child) {
  margin-bottom: 0;
}

.ai-message-content :deep(h1),
.ai-message-content :deep(h2),
.ai-message-content :deep(h3),
.ai-message-content :deep(h4),
.ai-message-content :deep(h5),
.ai-message-content :deep(h6) {
  margin: 16px 0 8px;
  font-weight: 650;
  line-height: 1.4;
  color: var(--text);
}

.ai-message-content :deep(h1:first-child),
.ai-message-content :deep(h2:first-child),
.ai-message-content :deep(h3:first-child),
.ai-message-content :deep(h4:first-child) {
  margin-top: 0;
}

.ai-message-content :deep(h1) {
  font-size: 20px;
}

.ai-message-content :deep(h2) {
  font-size: 17px;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--border);
}

.ai-message-content :deep(h3) {
  font-size: 15.5px;
}

.ai-message-content :deep(h4) {
  font-size: 14.5px;
}

.ai-message-content :deep(h5),
.ai-message-content :deep(h6) {
  font-size: 13px;
}

.ai-message-content :deep(ul),
.ai-message-content :deep(ol) {
  margin: 8px 0 12px;
  padding-left: 24px;
}

.ai-message-content :deep(li) {
  margin: 4px 0;
}

.ai-message-content :deep(li > p) {
  margin: 0;
}

.ai-message-content :deep(blockquote) {
  margin: 10px 0;
  padding: 8px 12px;
  border-left: 3px solid var(--primary);
  border-radius: 0 8px 8px 0;
  background: var(--bg-soft);
  color: var(--text-2);
}

.ai-message-content :deep(blockquote p:last-child) {
  margin-bottom: 0;
}

.ai-message-content :deep(.ai-md-hr) {
  margin: 18px 0;
  border: none;
  border-top: 1px solid var(--border);
  height: 0;
}

.ai-message-content :deep(a) {
  color: var(--primary);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-all;
}

.ai-message-content :deep(del) {
  opacity: 0.65;
}

.ai-message-content :deep(em) {
  font-style: italic;
}

.ai-message-content :deep(.ai-table-wrap) {
  margin: 12px 0;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
}

.ai-message-content :deep(table) {
  width: 100%;
  min-width: 280px;
  border-collapse: collapse;
  font-size: 12.5px;
  line-height: 1.6;
}

.ai-message-content :deep(th),
.ai-message-content :deep(td) {
  padding: 8px 11px;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}

.ai-message-content :deep(th) {
  background: var(--bg-soft);
  font-weight: 600;
  color: var(--text);
}

.ai-message-content :deep(th:last-child),
.ai-message-content :deep(td:last-child) {
  border-right: none;
}

.ai-message-content :deep(tbody tr:last-child td) {
  border-bottom: none;
}

.ai-message-content :deep(.align-left) {
  text-align: left;
}

.ai-message-content :deep(.align-center) {
  text-align: center;
}

.ai-message-content :deep(.align-right) {
  text-align: right;
}

.ai-message-content :deep(.ai-task-box) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  margin-right: 5px;
  border: 1px solid var(--border-strong, var(--border));
  border-radius: 3px;
  font-size: 10px;
  line-height: 1;
  vertical-align: -2px;
  color: var(--primary);
}

.ai-message.is-user .ai-message-content :deep(h1),
.ai-message.is-user .ai-message-content :deep(h2),
.ai-message.is-user .ai-message-content :deep(h3),
.ai-message.is-user .ai-message-content :deep(h4),
.ai-message.is-user .ai-message-content :deep(h5),
.ai-message.is-user .ai-message-content :deep(h6),
.ai-message.is-user .ai-message-content :deep(a) {
  color: #fff;
}

.ai-message.is-user .ai-message-content :deep(h2) {
  border-bottom-color: rgba(255, 255, 255, 0.32);
}

.ai-message.is-user .ai-message-content :deep(.ai-md-hr) {
  border-top-color: rgba(255, 255, 255, 0.35);
}

.ai-message.is-user .ai-message-content :deep(.ai-table-wrap) {
  border-color: rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.08);
}

.ai-message.is-user .ai-message-content :deep(th),
.ai-message.is-user .ai-message-content :deep(td) {
  border-color: rgba(255, 255, 255, 0.24);
}

.ai-message.is-user .ai-message-content :deep(th) {
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
}

.ai-message.is-user .ai-message-content :deep(blockquote) {
  border-left-color: rgba(255, 255, 255, 0.75);
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.92);
}

.ai-message.is-user .ai-message-content :deep(.ai-task-box) {
  border-color: rgba(255, 255, 255, 0.55);
  color: #fff;
}

.ai-message-content :deep(code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(31, 41, 55, 0.08);
  font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
  font-size: 12.5px;
}

.ai-message.is-user .ai-message-content :deep(code) {
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.ai-message-content :deep(.ai-code-wrap) {
  margin: 8px 0;
  border-radius: 9px;
  overflow: hidden;
  background: #111827;
  color: #e5e7eb;
}

.ai-message-content :deep(.ai-code-lang) {
  display: block;
  padding: 5px 10px;
  background: #1f2937;
  color: #9ca3af;
  font-size: 11px;
  line-height: 1.4;
  user-select: none;
}

.ai-message-content :deep(.ai-code) {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
  white-space: pre;
  font-family: "Cascadia Mono", Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.58;
  user-select: text;
}

.ai-message-content :deep(.ai-code code) {
  padding: 0;
  background: transparent;
  color: inherit;
  font-size: inherit;
}

.ai-message-content :deep(.ai-code .tok-keyword) {
  color: #c084fc;
}

.ai-message-content :deep(.ai-code .tok-string) {
  color: #86efac;
}

.ai-message-content :deep(.ai-code .tok-comment) {
  color: #94a3b8;
  font-style: italic;
}

.ai-message-content :deep(.ai-code .tok-number) {
  color: #fbbf24;
}

.ai-message-content :deep(.ai-code .tok-function) {
  color: #60a5fa;
}

.ai-message-content :deep(.ai-code .tok-type) {
  color: #f472b6;
}

.ai-message-content :deep(strong) {
  font-weight: 600;
}

.ai-message-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ai-message-attachments + .ai-message-content {
  margin-top: 8px;
}

.ai-message-image {
  display: block;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 9px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.16);
  cursor: zoom-in;
  transition: transform var(--transition), box-shadow var(--transition);
}

.ai-message-image:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);
}

.ai-message-image img {
  display: block;
  max-width: 220px;
  max-height: 190px;
  min-width: 56px;
  min-height: 56px;
  object-fit: contain;
  background: rgba(15, 23, 42, 0.12);
}

.ai-message-file {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 230px;
  padding: 7px 9px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.16);
}

.ai-message-file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.9);
  color: var(--primary);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.3px;
}

.ai-message-file-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  text-align: left;
}

.ai-message-file-meta strong {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  color: #fff;
}

.ai-message-file-meta small {
  font-size: 10px;
  line-height: 1.3;
  color: rgba(255, 255, 255, 0.75);
}

.ai-generated-files {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.ai-generated-file {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-soft);
}

.ai-generated-file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: 8px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.2px;
}

.ai-generated-file-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.ai-generated-file-meta strong {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
}

.ai-generated-file-meta small {
  font-size: 10.5px;
  color: var(--text-3);
}

.ai-generated-file-actions {
  display: flex;
  gap: 6px;
  flex: none;
}

.ai-message-meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
  font-size: 10.5px;
  line-height: 1.3;
  color: var(--text-3);
}

.ai-message.is-user .ai-message-meta {
  color: rgba(255, 255, 255, 0.72);
}

.ai-message-top {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.78;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.ai-message-top:hover {
  opacity: 1;
  background: rgba(0, 0, 0, 0.07);
}

.ai-message.is-user .ai-message-top:hover {
  background: rgba(255, 255, 255, 0.2);
}

.ai-streaming-tag {
  color: var(--primary);
}

.ai-thinking {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: var(--text-2);
}

.ai-thinking em {
  margin-left: 4px;
  font-style: normal;
}

.ai-thinking span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--primary);
  animation: ai-bounce 1.1s infinite ease-in-out;
}

.ai-thinking span:nth-child(2) {
  animation-delay: 0.15s;
}

.ai-thinking span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes ai-bounce {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  30% {
    transform: translateY(-3px);
    opacity: 1;
  }
}

.ai-composer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: none;
  padding: 12px 18px 13px;
  border-top: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.72), rgba(248, 250, 252, 0.96));
}

.ai-error {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12px;
  line-height: 1.5;
  user-select: text;
}

.ai-error-close {
  flex: none;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 15px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
}

.ai-config-hint {
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(217, 119, 6, 0.1);
  color: var(--warning);
  font-size: 12px;
}

.ai-composer-toolbar {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.ai-composer-toolbar .ai-attach-btn {
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--text-2);
  font-size: 11.5px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.03);
}

.ai-composer-toolbar .ai-attach-btn:hover:not(:disabled) {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--primary-soft);
  color: var(--primary);
}

.ai-template-select {
  width: auto;
  min-width: 108px;
  height: 30px;
  padding: 0 8px;
  font-size: 11.5px;
  color: var(--text-2);
  background-color: var(--panel);
}

.ai-toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 120;
  max-width: 72vw;
  padding: 9px 16px;
  border-radius: 10px;
  background: rgba(17, 24, 39, 0.92);
  color: #fff;
  font-size: 12.5px;
  line-height: 1.5;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.24);
  transform: translateX(-50%);
  word-break: break-all;
}

.ai-toast-enter-active,
.ai-toast-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.ai-toast-enter-from,
.ai-toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

.ai-pending-attachments {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-height: 112px;
  overflow-y: auto;
  padding: 0;
}

.ai-pending-item {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 1 auto;
  width: 208px;
  min-width: 0;
  max-width: 240px;
  padding: 5px 6px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel);
}

.ai-pending-thumb {
  width: 34px;
  height: 34px;
  flex: none;
  padding: 0;
  border: none;
  border-radius: 7px;
  overflow: hidden;
  background: var(--bg-soft);
  cursor: zoom-in;
}

.ai-pending-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ai-pending-file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 7px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.3px;
}

.ai-pending-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.35;
}

.ai-pending-meta > span {
  color: var(--text);
}

.ai-pending-meta small {
  font-size: 10.5px;
  color: var(--text-3);
}

.ai-pending-remove {
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-3);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.ai-pending-remove:hover:not(:disabled) {
  background: var(--danger-soft);
  color: var(--danger);
}

.ai-pending-remove:disabled {
  opacity: 0.4;
  cursor: default;
}

.ai-pending-loading {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-soft);
  font-size: 11.5px;
  color: var(--text-2);
}

.ai-composer-box {
  display: flex;
  align-items: flex-end;
  gap: 7px;
  padding: 7px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: var(--panel);
  box-shadow: 0 2px 8px rgba(16, 24, 40, 0.04);
  transition: border-color var(--transition), box-shadow var(--transition);
}

.ai-composer-box:focus-within {
  border-color: rgba(47, 111, 237, 0.5);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.1);
}

.ai-attach-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex: none;
  height: 36px;
  padding: 0 10px;
  border-color: transparent;
  background: var(--bg-soft);
  color: var(--text-2);
  white-space: nowrap;
}

.ai-attach-btn:hover:not(:disabled) {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary);
}

.ai-composer-box .ai-textarea {
  flex: 1;
  min-height: 40px;
  max-height: 180px;
  padding: 7px 8px;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  resize: none;
  font-size: 13px;
  line-height: 1.6;
}

.ai-send-btn {
  flex: none;
  height: 36px;
  min-width: 74px;
  border-radius: 9px;
}

.ai-composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 0 2px;
  font-size: 10.5px;
  color: var(--text-3);
}

.ai-trimmed-tip {
  color: var(--warning);
}

/* ---------------- 模型配置 ---------------- */
.ai-config-panel {
  display: flex;
  flex-direction: column;
  width: 304px;
  flex: none;
  min-height: 0;
  overflow: hidden;
}

.ai-config-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: none;
  padding: 13px 15px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.45));
}

.ai-config-head h3 {
  font-size: 13.5px;
  font-weight: 600;
}

.ai-config-head p {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--text-3);
}

.ai-config-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-height: 0;
  padding: 14px 15px 16px;
  overflow-y: auto;
}

.ai-key-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ai-key-row .input {
  flex: 1;
  min-width: 0;
}

.ai-hint {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-3);
}

.ai-field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.ai-range {
  width: 100%;
  accent-color: var(--primary);
  cursor: pointer;
}

.ai-system-prompt {
  min-height: 82px;
  resize: vertical;
  line-height: 1.55;
}

.ai-dir-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ai-dir-row .input {
  flex: 1;
  min-width: 0;
}

.ai-dir-row .btn {
  flex: none;
  white-space: nowrap;
}

.ai-config-actions {
  position: sticky;
  bottom: -16px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 2px -15px -16px;
  padding: 10px 15px 14px;
  border-top: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(6px);
}

.ai-save-state {
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-3);
  min-width: 0;
  word-break: break-word;
}

.ai-save-state.error {
  color: var(--danger);
}

.ai-file-path {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--text-3);
  word-break: break-all;
  user-select: text;
}

/* ---------------- 独立模型配置弹窗 ---------------- */
.ai-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(2px);
}

.ai-modal {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: min(84vh, 760px);
  overflow: hidden;
  border-radius: 14px;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.24);
}

.ai-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex: none;
  padding: 16px 18px 13px;
  border-bottom: 1px solid var(--border);
}

.ai-modal-head-text {
  min-width: 0;
}

.ai-modal-head h3 {
  font-size: 15px;
  font-weight: 600;
}

.ai-modal-head p {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
}

.ai-modal-close {
  flex: none;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-2);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.ai-modal-close:hover:not(:disabled) {
  background: var(--bg-soft);
  color: var(--text);
}

.ai-modal-close:disabled {
  opacity: 0.5;
  cursor: default;
}

.ai-modal-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-height: 0;
  padding: 16px 18px;
  overflow-y: auto;
}

.ai-modal-modes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.ai-modal-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), box-shadow var(--transition);
}

.ai-modal-option input {
  margin-top: 2px;
  accent-color: var(--primary);
  cursor: pointer;
}

.ai-modal-option div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ai-modal-option strong {
  font-size: 12.5px;
  font-weight: 600;
}

.ai-modal-option span {
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-3);
}

.ai-modal-option.active {
  border-color: rgba(47, 111, 237, 0.4);
  background: var(--primary-soft);
  box-shadow: 0 2px 8px rgba(47, 111, 237, 0.08);
}

.ai-modal-default-tip {
  padding: 12px;
  border: 1px dashed var(--border);
  border-radius: 9px;
  background: var(--bg-soft);
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-2);
}

.ai-modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: none;
  padding: 12px 18px 15px;
  border-top: 1px solid var(--border);
  background: rgba(248, 250, 252, 0.72);
}

.ai-modal-enter-active,
.ai-modal-leave-active {
  transition: opacity 160ms ease;
}

.ai-modal-enter-active .ai-modal,
.ai-modal-leave-active .ai-modal {
  transition: transform 160ms ease, opacity 160ms ease;
}

.ai-modal-enter-from,
.ai-modal-leave-to {
  opacity: 0;
}

.ai-modal-enter-from .ai-modal,
.ai-modal-leave-to .ai-modal {
  transform: translateY(8px) scale(0.985);
  opacity: 0;
}

/* ---------------- 图片预览 ---------------- */
.ai-preview-mask {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  background: rgba(15, 23, 42, 0.72);
  backdrop-filter: blur(3px);
}

.ai-preview-box {
  display: flex;
  flex-direction: column;
  max-width: min(1100px, 94vw);
  max-height: 92vh;
  overflow: hidden;
  border-radius: 12px;
  background: var(--panel);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
}

.ai-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--text-2);
}

.ai-preview-head span {
  min-width: 0;
}

.ai-preview-close {
  flex: none;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-2);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.ai-preview-close:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.ai-preview-box img {
  display: block;
  max-width: 100%;
  max-height: calc(92vh - 48px);
  min-width: 160px;
  object-fit: contain;
  background: #0f172a;
}

@media (max-width: 1080px) {
  .ai-page {
    height: auto;
    min-height: 100%;
    overflow: auto;
  }

  .ai-layout {
    flex-direction: column;
    flex: none;
  }

  .ai-conversations {
    width: 100%;
    overflow: visible;
  }

  .ai-conv-list {
    flex-direction: row;
    overflow-x: auto;
    overflow-y: visible;
    padding: 10px 12px 12px;
  }

  .ai-conv-item {
    flex: 0 0 210px;
    max-width: 230px;
  }

  .ai-conv-delete {
    opacity: 1;
  }

  .ai-chat {
    min-height: 480px;
  }

  .ai-config-panel {
    width: 100%;
    overflow: visible;
  }

  .ai-config-body {
    overflow: visible;
  }

  .ai-config-actions {
    position: static;
    margin: 2px 0 0;
    padding: 10px 0 0;
    border-top: none;
    background: transparent;
    backdrop-filter: none;
  }
}

@media (max-width: 640px) {
  .ai-page {
    padding: 12px;
  }

  .ai-messages {
    gap: 16px;
    padding: 16px 14px 20px;
  }

  .ai-composer {
    padding: 10px 12px;
  }

  .ai-bubble,
  .ai-message.is-assistant .ai-bubble,
  .ai-message.is-user .ai-bubble {
    max-width: 86%;
  }

  .ai-suggestions {
    grid-template-columns: 1fr;
  }

  .ai-field-grid {
    grid-template-columns: 1fr;
  }

  .ai-modal-modes {
    grid-template-columns: 1fr;
  }

  .ai-modal-mask {
    padding: 14px;
  }
}
</style>
