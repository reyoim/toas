const http = require('node:http')
const https = require('node:https')
const crypto = require('node:crypto')
const { createGeneratedFile } = require('./ai-file-generator')

// AI 配置与上下文独立保存在数据目录的 ai.ryiod 中
const AI_FILE_NAME = 'ai.ryiod'
const DEFAULT_AI_CONFIG = {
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
const FILE_TOOL_PROMPT =
  '你可以调用 create_file 工具直接在用户电脑上创建文件（包括 Word .docx 文档、Markdown、TXT、HTML、JSON、CSV 等）。当用户要求生成、导出、保存 Word 文档或任何文件时，必须调用 create_file 工具完成并写入用户配置的生成目录，不要回答无法附加或无法生成文件。生成 Word 文档时 filename 使用 .docx 结尾，content 提供完整文档内容，可使用 Markdown 标题、列表、表格和代码块，系统会自动转换为 Word 文档。'
const CREATE_FILE_TOOL = {
  type: 'function',
  function: {
    name: 'create_file',
    description:
      '在用户配置的 AI 生成文件目录中创建文件。生成 Word 文档时 filename 使用 .docx 结尾，content 使用 Markdown 或纯文本完整内容；也支持 .md、.txt、.html、.json、.csv 等文本文件。',
    parameters: {
      type: 'object',
      properties: {
        filename: {
          type: 'string',
          description: '文件名（含扩展名），例如：项目周报.docx、数据.csv'
        },
        content: {
          type: 'string',
          description: '文件完整内容。.docx 支持 Markdown 标题、列表、代码块等格式'
        }
      },
      required: ['filename', 'content']
    }
  }
}
const MAX_STORED_MESSAGES = 300
const MAX_MESSAGE_CHARS = 200000
const MAX_CONVERSATION_NAME_CHARS = 50
const MAX_ATTACHMENTS_PER_MESSAGE = 8
const MAX_IMAGE_ATTACHMENT_DATA_URL_CHARS = 12 * 1024 * 1024
const MAX_TOTAL_IMAGE_ATTACHMENT_CHARS = 24 * 1024 * 1024
const MAX_TEXT_ATTACHMENT_CHARS = 120000
const MAX_TOTAL_TEXT_ATTACHMENT_CHARS = 240000
const REQUEST_TIMEOUT_MS = 120000

function newId(prefix) {
  return `${prefix || 'm'}${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function clampNumber(value, min, max, fallback) {
  const num = toFiniteNumber(value)
  if (num === null) return fallback
  return Math.min(max, Math.max(min, num))
}

// 上下文长度与回复长度：空值、0 或负数表示无限制；未配置时使用默认值
function normalizeLimitValue(value, minPositive, max, defaultValue) {
  if (value === undefined) return defaultValue
  if (value === '' || value === null) return 0
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 0
  return Math.min(max, Math.max(minPositive, Math.round(num)))
}

function normalizeConfig(input) {
  const source = input && typeof input === 'object' ? input : {}
  const contextLength = normalizeLimitValue(source.contextLength, 512, 1000000, DEFAULT_AI_CONFIG.contextLength)
  let maxTokens = normalizeLimitValue(source.maxTokens, 64, 65536, DEFAULT_AI_CONFIG.maxTokens)
  // 两者都有限制时，回复预算不挤占全部上下文，至少给输入与系统提示词保留一半空间
  if (contextLength > 0 && maxTokens > 0) {
    maxTokens = Math.min(maxTokens, Math.max(64, Math.floor(contextLength / 2)))
  }
  const temperature = Math.round(clampNumber(source.temperature, 0, 2, DEFAULT_AI_CONFIG.temperature) * 100) / 100
  const topP = Math.round(clampNumber(source.topP, 0, 1, DEFAULT_AI_CONFIG.topP) * 100) / 100
  const presencePenalty = Math.round(clampNumber(source.presencePenalty, -2, 2, DEFAULT_AI_CONFIG.presencePenalty) * 100) / 100
  const frequencyPenalty = Math.round(clampNumber(source.frequencyPenalty, -2, 2, DEFAULT_AI_CONFIG.frequencyPenalty) * 100) / 100
  return {
    apiKey: String(source.apiKey ?? '').trim().slice(0, 2000),
    url: String(source.url ?? '').trim().slice(0, 2000),
    model: String(source.model ?? '').trim().slice(0, 200),
    contextLength,
    maxTokens,
    temperature,
    topP,
    presencePenalty,
    frequencyPenalty,
    systemPrompt: String(source.systemPrompt ?? '').slice(0, 8000),
    outputDir: String(source.outputDir ?? '').trim().slice(0, 1000)
  }
}

function normalizeAttachments(list) {
  const result = []
  let totalImageChars = 0
  let totalTextChars = 0
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    if (result.length >= MAX_ATTACHMENTS_PER_MESSAGE) break
    const kind = item.kind === 'image' ? 'image' : item.kind === 'text' ? 'text' : ''
    if (!kind) continue
    const id = String(item.id || '').trim().slice(0, 80) || newId('f')
    const name =
      String(item.name || '').trim().slice(0, 200) || (kind === 'image' ? 'image.png' : 'file.txt')
    const mime = String(item.mime || (kind === 'image' ? 'image/png' : 'text/plain')).trim().slice(0, 100)
    const size = Math.max(0, Number(item.size) || 0)
    if (kind === 'image') {
      const dataUrl = typeof item.dataUrl === 'string' ? item.dataUrl.trim() : ''
      if (!/^data:image\/(?:png|jpe?g|webp|gif|bmp);base64,/i.test(dataUrl)) continue
      if (dataUrl.length > MAX_IMAGE_ATTACHMENT_DATA_URL_CHARS) continue
      if (totalImageChars + dataUrl.length > MAX_TOTAL_IMAGE_ATTACHMENT_CHARS) continue
      totalImageChars += dataUrl.length
      result.push({ id, kind, name, mime, size, dataUrl })
    } else {
      let text = typeof item.text === 'string' ? item.text : ''
      if (!text.trim()) continue
      let truncated = Boolean(item.truncated)
      if (text.length > MAX_TEXT_ATTACHMENT_CHARS) {
        text = text.slice(0, MAX_TEXT_ATTACHMENT_CHARS)
        truncated = true
      }
      const remaining = MAX_TOTAL_TEXT_ATTACHMENT_CHARS - totalTextChars
      if (remaining <= 0) continue
      if (text.length > remaining) {
        text = text.slice(0, remaining)
        truncated = true
      }
      if (!text.trim()) continue
      totalTextChars += text.length
      result.push({ id, kind, name, mime, size, text, truncated })
    }
  }
  return result
}

function normalizeGeneratedFiles(list) {
  const result = []
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    const filePath = String(item.path || '').trim().slice(0, 1000)
    if (!filePath) continue
    const name = String(item.name || '').trim().slice(0, 240) || filePath.replace(/^.*[\\/]/, '')
    const ext = String(item.ext || name.match(/\.[^.]+$/)?.[0] || '').trim().toLowerCase().slice(0, 20)
    const size = Math.max(0, Number(item.size) || 0)
    const createdAt = Number(item.createdAt)
    result.push({
      id: String(item.id || '').trim().slice(0, 80) || newId('f'),
      name,
      path: filePath,
      dir: String(item.dir || '').trim().slice(0, 1000),
      ext,
      size,
      createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now()
    })
    if (result.length >= 20) break
  }
  return result
}

function normalizeMessages(list) {
  const result = []
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    const role = item.role === 'user' ? 'user' : item.role === 'assistant' ? 'assistant' : ''
    if (!role) continue
    let content = typeof item.content === 'string' ? item.content : String(item.content ?? '')
    if (content.length > MAX_MESSAGE_CHARS) content = content.slice(0, MAX_MESSAGE_CHARS)
    const attachments = normalizeAttachments(item.attachments)
    const generatedFiles = normalizeGeneratedFiles(item.generatedFiles)
    if (!content.trim() && !attachments.length && !generatedFiles.length) continue
    const createdAt = Number(item.createdAt)
    const message = {
      id: String(item.id || '').trim().slice(0, 80) || newId(role === 'user' ? 'u' : 'a'),
      role,
      content,
      createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now()
    }
    if (attachments.length) message.attachments = attachments
    if (generatedFiles.length) message.generatedFiles = generatedFiles
    result.push(message)
  }
  return result.slice(-MAX_STORED_MESSAGES)
}

function sanitizeConversationName(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CONVERSATION_NAME_CHARS)
}

function nextConversationName(conversations) {
  const names = new Set(
    (Array.isArray(conversations) ? conversations : [])
      .map((item) => sanitizeConversationName(item?.name).toLowerCase())
      .filter(Boolean)
  )
  if (!names.has('新对话')) return '新对话'
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `新对话 ${index}`
    if (!names.has(candidate.toLowerCase())) return candidate
  }
  return `新对话 ${Date.now().toString(36)}`
}

function normalizeConversationConfig(value) {
  if (!value || typeof value !== 'object') return null
  return normalizeConfig(value)
}

function createConversation(config, options = {}) {
  const now = Date.now()
  const createdAt = Number(options.createdAt)
  const updatedAt = Number(options.updatedAt)
  const conversationConfig = normalizeConversationConfig(options.config)
  const effective = conversationConfig || config
  return {
    id: newId('c'),
    name: sanitizeConversationName(options.name) || '新对话',
    model: String(options.model ?? effective?.model ?? '').trim().slice(0, 200),
    config: conversationConfig,
    messages: normalizeMessages(Array.isArray(options.messages) ? options.messages : []),
    createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : now,
    updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : now
  }
}

function normalizeConversations(list, config) {
  const result = []
  const usedIds = new Set()
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    let id = String(item.id || '').trim().slice(0, 80)
    if (!id || usedIds.has(id)) id = newId('c')
    const createdAt = Number(item.createdAt)
    const updatedAt = Number(item.updatedAt)
    const baseTime = Date.now()
    const conversationConfig = normalizeConversationConfig(item.config)
    const effective = conversationConfig || config
    result.push({
      id,
      name: sanitizeConversationName(item.name) || '未命名对话',
      model: String(item.model ?? effective?.model ?? '').trim().slice(0, 200),
      config: conversationConfig,
      messages: normalizeMessages(Array.isArray(item.messages) ? item.messages : []),
      createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : baseTime,
      updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : baseTime
    })
    usedIds.add(id)
  }
  return result
}

function resolveChatUrl(input) {
  let raw = String(input || '').trim()
  if (!raw) throw new Error('请先配置 API URL')
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`
  let parsed
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error('API URL 格式不正确')
  }
  if (!/^https?:$/.test(parsed.protocol)) throw new Error('API URL 仅支持 http/https')
  parsed.hash = ''
  const pathname = parsed.pathname.replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(pathname)) {
    parsed.pathname = pathname
  } else if (/\/v\d+(?:\.\d+)?$/i.test(pathname)) {
    parsed.pathname = `${pathname}/chat/completions`
  } else if (!pathname) {
    parsed.pathname = '/v1/chat/completions'
  } else {
    parsed.pathname = `${pathname}/chat/completions`
  }
  return parsed
}

function estimateTokens(text) {
  const str = String(text || '')
  if (!str) return 0
  let tokens = 0
  for (const char of str) {
    const code = char.codePointAt(0)
    if (code >= 0x2e80) tokens += 1
    else if (/\s/.test(char)) tokens += 0.25
    else tokens += 0.28
  }
  return Math.max(1, Math.ceil(tokens))
}

function sliceTextToTokens(text, maxTokens) {
  if (!(maxTokens > 0)) return ''
  const str = String(text || '')
  let tokens = 0
  let result = ''
  for (const char of str) {
    const code = char.codePointAt(0)
    const weight = code >= 0x2e80 ? 1 : /\s/.test(char) ? 0.25 : 0.28
    if (tokens + weight > maxTokens) break
    tokens += weight
    result += char
  }
  return result
}

function buildUserTextWithAttachments(content, attachments) {
  const blocks = []
  if (String(content || '').trim()) blocks.push(String(content))
  for (const attachment of Array.isArray(attachments) ? attachments : []) {
    if (attachment?.kind !== 'text') continue
    blocks.push(
      `【文件：${attachment.name}】\n${attachment.text}${attachment.truncated ? '\n（文件内容过长，已截断）' : ''}`
    )
  }
  return blocks.join('\n\n')
}

// 将消息转换为接口所需格式：图片转为 image_url 多模态内容，文本文件拼接到提示词中
function buildOutgoingMessage(item) {
  const role = item?.role === 'user' ? 'user' : 'assistant'
  const content = String(item?.content || '')
  if (role === 'assistant') {
    return { role, content, text: content, imageCount: 0, imageParts: [] }
  }
  const attachments = normalizeAttachments(item?.attachments)
  const text = buildUserTextWithAttachments(content, attachments)
  const images = attachments.filter((attachment) => attachment.kind === 'image')
  const imageParts = images.map((image) => ({
    type: 'image_url',
    image_url: { url: image.dataUrl }
  }))
  if (!imageParts.length) {
    return { role, content: text, text, imageCount: 0, imageParts: [] }
  }
  const parts = []
  if (text.trim()) parts.push({ type: 'text', text })
  parts.push(...imageParts)
  return { role, content: parts, text, imageCount: imageParts.length, imageParts }
}

function estimateOutgoingTokens(outgoing) {
  return estimateTokens(outgoing.text) + outgoing.imageCount * 256 + 4
}

// 按上下文长度裁剪最近消息，优先保留系统提示词与最新对话；上下文长度为 0 时不裁剪
function buildRequestMessages(config, history) {
  const contextLength = config.contextLength > 0 ? config.contextLength : 0
  let maxTokens = config.maxTokens > 0 ? config.maxTokens : 0
  if (contextLength > 0 && maxTokens > 0) {
    maxTokens = Math.min(maxTokens, Math.max(64, Math.floor(contextLength / 2)))
  }
  const source = []
  for (const item of Array.isArray(history) ? history : []) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue
    const outgoing = buildOutgoingMessage(item)
    if (!outgoing.text.trim() && !outgoing.imageCount) continue
    source.push(outgoing)
  }
  const systemPrompt = String(config.systemPrompt || '').trim()
  const requestMessages = []
  let usedTokens = 0

  // 上下文长度为空或 0：不裁剪历史消息与系统提示词
  if (!contextLength) {
    if (systemPrompt) {
      requestMessages.push({ role: 'system', content: systemPrompt })
      usedTokens += estimateTokens(systemPrompt)
    }
    for (const outgoing of source) {
      requestMessages.push({ role: outgoing.role, content: outgoing.content })
      usedTokens += estimateOutgoingTokens(outgoing)
    }
    return { messages: requestMessages, usedTokens, maxTokens, budget: 0, trimmed: false }
  }

  const budget = Math.max(64, contextLength - maxTokens - 64)
  let remaining = budget

  if (systemPrompt) {
    let systemText = systemPrompt
    let systemTokens = estimateTokens(systemText)
    const systemLimit = Math.max(32, Math.floor(budget * 0.7))
    if (systemTokens > systemLimit) {
      systemText = sliceTextToTokens(systemText, systemLimit)
      systemTokens = estimateTokens(systemText)
    }
    if (systemText.trim()) {
      requestMessages.push({ role: 'system', content: systemText })
      usedTokens += systemTokens
      remaining = Math.max(0, remaining - systemTokens)
    }
  }

  const picked = []
  for (let index = source.length - 1; index >= 0; index -= 1) {
    const outgoing = source[index]
    const tokens = estimateOutgoingTokens(outgoing)
    if (tokens <= remaining) {
      picked.unshift({ role: outgoing.role, content: outgoing.content })
      remaining -= tokens
      usedTokens += tokens
    } else if (!picked.length) {
      // 最新消息本身超出剩余上下文时截断文本后发送，保证请求仍可继续
      const textBudget = Math.max(16, remaining - 4 - outgoing.imageCount * 256)
      const clipped = sliceTextToTokens(outgoing.text, textBudget)
      if (outgoing.role === 'assistant' || !outgoing.imageCount) {
        if (clipped.trim()) {
          picked.unshift({ role: outgoing.role, content: clipped })
          usedTokens += estimateTokens(clipped) + 4
        }
      } else {
        const parts = []
        if (clipped.trim()) parts.push({ type: 'text', text: clipped })
        parts.push(...outgoing.imageParts)
        if (parts.length) {
          picked.unshift({ role: outgoing.role, content: parts })
          usedTokens += estimateTokens(clipped) + outgoing.imageCount * 256 + 4
        }
      }
      break
    } else {
      break
    }
  }
  requestMessages.push(...picked)
  return {
    messages: requestMessages,
    usedTokens: Math.min(usedTokens, contextLength),
    maxTokens,
    budget,
    trimmed: picked.length < source.length
  }
}

function extractText(value) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object') {
          return extractText(part.text ?? part.content ?? part.value ?? '')
        }
        return ''
      })
      .join('')
  }
  if (value && typeof value === 'object') return extractText(value.text ?? value.content ?? '')
  return ''
}

function extractCompletionText(data) {
  const choice = Array.isArray(data?.choices) ? data.choices[0] : null
  return extractText(choice?.message?.content ?? choice?.text ?? data?.content ?? data?.output_text ?? '')
}

function extractApiError(status, body) {
  const text = String(body || '').trim()
  let message = ''
  if (text) {
    try {
      const data = JSON.parse(text)
      const detail = data?.error ?? data?.message ?? data?.msg ?? data?.detail ?? data?.error_msg
      if (typeof detail === 'string') message = detail
      else if (detail && typeof detail === 'object') message = detail.message || detail.msg || detail.code || ''
    } catch {
      message = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    }
  }
  if (message.length > 500) message = message.slice(0, 500)
  return message ? `${message}（HTTP ${status}）` : `接口请求失败（HTTP ${status}）`
}

function formatRequestError(error) {
  const message = String(error?.message || error || '请求失败')
  if (/ENOTFOUND|EAI_AGAIN/i.test(message)) return '无法解析 API 域名，请检查 URL 或网络连接'
  if (/ECONNREFUSED/i.test(message)) return '无法连接到 API 服务器，请检查 URL 和端口'
  if (/ECONNRESET|socket hang up/i.test(message)) return '连接被中断，请检查网络或代理设置'
  if (/ETIMEDOUT/i.test(message)) return '请求超时，请检查网络或接口地址'
  if (/certificate|self[- ]signed|CERT_/i.test(message)) return `HTTPS 证书校验失败：${message}`
  return message
}

function requestChatCompletion({ url, config, messages, state, onDelta, tools }) {
  return new Promise((resolve, reject) => {
    let settled = false
    let content = ''
    let rawBody = ''
    let lineBuffer = ''
    let mode = 'unknown'
    const toolCalls = []
    const initialOrigin = url.origin
    const requestPayload = {
      model: config.model,
      messages,
      temperature: config.temperature,
      stream: true
    }
    if (Array.isArray(tools) && tools.length) requestPayload.tools = tools
    // 回复长度为 0 时不传 max_tokens，由模型自行决定
    if (config.maxTokens > 0) requestPayload.max_tokens = config.maxTokens
    if (Number.isFinite(config.topP) && config.topP !== 1) requestPayload.top_p = config.topP
    if (Number.isFinite(config.presencePenalty) && config.presencePenalty !== 0) {
      requestPayload.presence_penalty = config.presencePenalty
    }
    if (Number.isFinite(config.frequencyPenalty) && config.frequencyPenalty !== 0) {
      requestPayload.frequency_penalty = config.frequencyPenalty
    }
    const body = JSON.stringify(requestPayload)

    const finish = (handler, value) => {
      if (settled) return
      settled = true
      handler(value)
    }
    const emit = (delta) => {
      const text = String(delta || '')
      if (!text) return
      content += text
      if (typeof onDelta === 'function') {
        try {
          onDelta(text)
        } catch {
          // 忽略渲染进程回调异常
        }
      }
    }
    const accumulateToolCalls = (list) => {
      if (!Array.isArray(list)) return
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const index = Number.isInteger(item.index) ? item.index : toolCalls.length
        while (toolCalls.length <= index) {
          toolCalls.push({ id: '', type: 'function', function: { name: '', arguments: '' } })
        }
        const entry = toolCalls[index]
        if (item.id) entry.id = String(item.id)
        if (item.type) entry.type = String(item.type)
        if (item.function && typeof item.function === 'object') {
          if (item.function.name) entry.function.name += String(item.function.name)
          if (item.function.arguments) entry.function.arguments += String(item.function.arguments)
        }
      }
    }
    const pendingToolCalls = () =>
      toolCalls.filter(
        (item) => item && item.function && (item.function.name || item.function.arguments)
      )
    const buildResult = (cancelled) => ({
      content,
      cancelled: Boolean(cancelled),
      toolCalls: pendingToolCalls()
    })
    const handleSsePayload = (payload) => {
      if (settled) return
      const trimmed = String(payload || '').trim()
      if (!trimmed || trimmed === '[DONE]') return
      let data
      try {
        data = JSON.parse(trimmed)
      } catch {
        return
      }
      if (data?.error) {
        const message =
          typeof data.error === 'string' ? data.error : data.error.message || 'AI 接口返回错误'
        finish(reject, new Error(message))
        return
      }
      const choice = Array.isArray(data?.choices) ? data.choices[0] : null
      const delta = extractText(
        choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? data?.content ?? ''
      )
      emit(delta)
      accumulateToolCalls(choice?.delta?.tool_calls ?? choice?.message?.tool_calls)
    }
    const handleSseLine = (line) => {
      const normalized = String(line || '').replace(/\r$/, '')
      if (!normalized || normalized.startsWith(':') || !normalized.startsWith('data:')) return
      handleSsePayload(normalized.slice(5))
    }
    const consumeSseChunk = (chunk) => {
      lineBuffer += chunk
      let newlineIndex
      while ((newlineIndex = lineBuffer.indexOf('\n')) >= 0) {
        const line = lineBuffer.slice(0, newlineIndex)
        lineBuffer = lineBuffer.slice(newlineIndex + 1)
        handleSseLine(line)
        if (settled) return
      }
    }
    const parseBufferedSse = (text) => {
      for (const line of String(text || '').split(/\r?\n/)) {
        handleSseLine(line)
        if (settled) return
      }
    }
    const buildHeaders = (target) => {
      const headers = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'ToAS-AI/1.0'
      }
      // 仅向原始接口同源地址携带密钥，避免重定向泄露
      if (config.apiKey && target.origin === initialOrigin) {
        headers.Authorization = `Bearer ${config.apiKey}`
      }
      return headers
    }

    const send = (targetUrl, redirects = 0) => {
      if (settled) return
      if (state.aborted) {
        finish(resolve, buildResult(true))
        return
      }
      const client = targetUrl.protocol === 'https:' ? https : http
      const req = client.request(
        targetUrl,
        { method: 'POST', headers: buildHeaders(targetUrl) },
        (res) => {
          const status = res.statusCode || 0
          if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && redirects < 3) {
            res.resume()
            let nextUrl
            try {
              nextUrl = new URL(res.headers.location, targetUrl)
            } catch {
              finish(reject, new Error('接口重定向地址无效'))
              return
            }
            send(nextUrl, redirects + 1)
            return
          }
          if (status < 200 || status >= 300) {
            let errorBody = ''
            res.setEncoding('utf8')
            res.on('data', (chunk) => {
              if (errorBody.length < 20000) errorBody += chunk
            })
            res.on('end', () => finish(reject, new Error(extractApiError(status, errorBody))))
            res.on('error', (error) => finish(reject, error))
            return
          }

          const contentType = String(res.headers['content-type'] || '').toLowerCase()
          const isSseHeader = contentType.includes('text/event-stream')
          res.setEncoding('utf8')
          res.on('data', (chunk) => {
            if (settled) return
            if (mode === 'raw') {
              rawBody += chunk
            } else if (mode === 'sse' || isSseHeader) {
              mode = 'sse'
              consumeSseChunk(chunk)
            } else {
              mode = 'raw'
              rawBody += chunk
            }
          })
          res.on('end', () => {
            if (settled) return
            if (mode === 'sse') {
              if (lineBuffer.trim()) handleSseLine(lineBuffer)
              if (settled) return
              finish(resolve, buildResult(false))
              return
            }
            const raw = rawBody.trim()
            // 兼容未声明 text/event-stream 但实际返回 SSE 的接口
            if (/^data:/m.test(raw) && !raw.startsWith('{')) {
              parseBufferedSse(raw)
              if (settled) return
              finish(resolve, buildResult(false))
              return
            }
            if (!raw) {
              finish(reject, new Error('接口返回空响应'))
              return
            }
            try {
              const data = JSON.parse(raw)
              if (data?.error) {
                const message =
                  typeof data.error === 'string' ? data.error : data.error.message || 'AI 接口返回错误'
                finish(reject, new Error(message))
                return
              }
              const nonStreamChoice = Array.isArray(data?.choices) ? data.choices[0] : null
              accumulateToolCalls(nonStreamChoice?.message?.tool_calls)
              emit(extractCompletionText(data))
              finish(resolve, buildResult(false))
            } catch (error) {
              finish(reject, new Error(`解析接口响应失败：${error?.message || '未知错误'}`))
            }
          })
          res.on('aborted', () => {
            if (settled) return
            if (state.aborted) finish(resolve, buildResult(true))
          })
          res.on('error', (error) => {
            if (settled) return
            if (state.aborted) finish(resolve, buildResult(true))
            else finish(reject, error)
          })
        }
      )
      state.req = req
      req.setTimeout(REQUEST_TIMEOUT_MS, () => {
        req.destroy(new Error('请求超时，请检查网络或接口地址'))
      })
      req.on('error', (error) => {
        if (settled) return
        if (state.aborted) finish(resolve, buildResult(true))
        else finish(reject, error)
      })
      req.end(body)
    }

    send(url)
  })
}

function createAIService({
  getFilePath,
  existsFile,
  loadData,
  saveContent,
  serializeSection,
  getDefaultOutputDir
}) {
  const activeRequests = new Map()
  const serialize =
    typeof serializeSection === 'function'
      ? serializeSection
      : (name, items) => `[${name};${items.map((item) => JSON.stringify(item)).join(',')}]`

  function resolveDefaultOutputDir() {
    try {
      return typeof getDefaultOutputDir === 'function' ? String(getDefaultOutputDir() || '') : ''
    } catch {
      return ''
    }
  }

  function saveState(config, conversations, activeId) {
    const content = [
      serialize('aiconfig', [config]),
      serialize('aiconversations', conversations || []),
      serialize('ai', [{ activeId: activeId || '' }])
    ].join('\n')
    try {
      return Boolean(saveContent(content))
    } catch {
      return false
    }
  }

  function ensureFile() {
    try {
      if (typeof existsFile === 'function' && existsFile()) return true
      const config = normalizeConfig({})
      const conversation = createConversation(config, { name: '新对话' })
      return saveState(config, [conversation], conversation.id)
    } catch {
      return false
    }
  }

  function loadState() {
    let data = {}
    try {
      data = (typeof loadData === 'function' ? loadData() : null) || {}
    } catch {
      data = {}
    }
    const savedConfig = Array.isArray(data.aiconfig) ? data.aiconfig[0] : null
    const config = normalizeConfig(savedConfig)
    const hasConversationSection = Array.isArray(data.aiconversations) && data.aiconversations.length > 0
    let conversations = normalizeConversations(hasConversationSection ? data.aiconversations : [], config)
    let migrated = !hasConversationSection || !Array.isArray(data.ai)
    if (!conversations.length) {
      const legacyMessages = normalizeMessages(Array.isArray(data.aimessages) ? data.aimessages : [])
      conversations = [
        createConversation(config, {
          name: legacyMessages.length ? '历史对话' : '新对话',
          messages: legacyMessages
        })
      ]
      migrated = true
    }
    // 每个对话的模型显示与生效配置保持一致：有独立配置用独立配置，否则用默认配置
    for (const conversation of conversations) {
      const effective = conversation.config || config
      conversation.model = String(effective.model || '').trim()
    }
    const savedState = Array.isArray(data.ai) ? data.ai[0] : null
    let activeId = String(savedState?.activeId || '').trim()
    if (!conversations.some((item) => item.id === activeId)) activeId = conversations[0].id
    return { config, conversations, activeId, migrated }
  }

  function computeStats(config, messages) {
    const built = buildRequestMessages(config, messages)
    return {
      messageCount: messages.length,
      usedTokens: built.usedTokens,
      contextLength: config.contextLength,
      maxTokens: built.maxTokens,
      trimmed: built.trimmed
    }
  }

  function snapshot(state, ok, extra = {}) {
    const config = state?.config || normalizeConfig({})
    const conversations = Array.isArray(state?.conversations) ? state.conversations : []
    let activeId = state?.activeId || ''
    const active = conversations.find((item) => item.id === activeId) || conversations[0] || null
    if (active) activeId = active.id
    const messages = active?.messages || []
    const activeConfig = active?.config ? normalizeConfig(active.config) : config
    return {
      ok,
      config: clone(config),
      conversations: clone(conversations),
      activeId,
      filePath: typeof getFilePath === 'function' ? getFilePath() : '',
      defaultOutputDir: resolveDefaultOutputDir(),
      stats: computeStats(activeConfig, messages),
      ...extra
    }
  }

  function getState() {
    ensureFile()
    const state = loadState()
    if (state.migrated) saveState(state.config, state.conversations, state.activeId)
    return snapshot(state, true)
  }

  function updateConfig(patch) {
    const current = loadState()
    const merged = { ...current.config, ...(patch && typeof patch === 'object' ? patch : {}) }
    const config = normalizeConfig(merged)
    for (const conversation of current.conversations) {
      const effective = conversation.config || config
      conversation.model = String(effective.model || '').trim()
    }
    const saved = saveState(config, current.conversations, current.activeId)
    return snapshot(
      { config, conversations: current.conversations, activeId: current.activeId },
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function setConversationConfig(id, configPatch) {
    const current = loadState()
    const target = current.conversations.find((item) => item.id === id)
    if (!target) return snapshot(current, false, { error: '对话不存在' })
    if (configPatch === null || configPatch === undefined || configPatch?.inherit === true) {
      target.config = null
    } else if (configPatch && typeof configPatch === 'object') {
      const merged = { ...(target.config || current.config) }
      for (const [key, value] of Object.entries(configPatch)) {
        if (value !== undefined && key !== 'inherit') merged[key] = value
      }
      target.config = normalizeConfig(merged)
    } else {
      return snapshot(current, false, { error: '模型配置格式不正确' })
    }
    const effective = target.config || current.config
    target.model = String(effective.model || '').trim()
    target.updatedAt = Date.now()
    const saved = saveState(current.config, current.conversations, current.activeId)
    return snapshot(
      current,
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function createConversationEntry(options = {}) {
    const source = options && typeof options === 'object' ? options : {}
    const current = loadState()
    const conversation = createConversation(current.config, {
      name: sanitizeConversationName(source.name) || nextConversationName(current.conversations),
      model: source.model !== undefined ? source.model : current.config.model
    })
    const conversations = [conversation, ...current.conversations]
    const activeId = conversation.id
    const saved = saveState(current.config, conversations, activeId)
    return snapshot(
      { config: current.config, conversations, activeId },
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function renameConversation(id, name) {
    const current = loadState()
    const target = current.conversations.find((item) => item.id === id)
    if (!target) return snapshot(current, false, { error: '对话不存在' })
    const nextName = sanitizeConversationName(name) || '未命名对话'
    if (nextName === target.name) return snapshot(current, true)
    target.name = nextName
    target.updatedAt = Date.now()
    const saved = saveState(current.config, current.conversations, current.activeId)
    return snapshot(
      current,
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function deleteConversation(id) {
    const current = loadState()
    const index = current.conversations.findIndex((item) => item.id === id)
    if (index < 0) return snapshot(current, false, { error: '对话不存在' })
    if (current.conversations.length <= 1) {
      return snapshot(current, false, { error: '至少保留一个对话' })
    }
    for (const request of activeRequests.values()) {
      if (request.conversationId === id) {
        return snapshot(current, false, { error: '该对话正在生成回复，请先停止生成' })
      }
    }
    const conversations = current.conversations.filter((item) => item.id !== id)
    let activeId = current.activeId
    if (activeId === id) {
      const next = conversations[Math.min(index, conversations.length - 1)] || conversations[0]
      activeId = next.id
    }
    const saved = saveState(current.config, conversations, activeId)
    return snapshot(
      { config: current.config, conversations, activeId },
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function switchConversation(id) {
    const current = loadState()
    if (!current.conversations.some((item) => item.id === id)) {
      return snapshot(current, false, { error: '对话不存在' })
    }
    if (current.activeId === id) return snapshot(current, true)
    const saved = saveState(current.config, current.conversations, id)
    return snapshot(
      { config: current.config, conversations: current.conversations, activeId: id },
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  function reorderConversations(ids) {
    const current = loadState()
    const order = Array.isArray(ids) ? ids.map((item) => String(item || '')) : []
    const map = new Map(current.conversations.map((item) => [item.id, item]))
    const ordered = []
    for (const id of order) {
      if (!map.has(id)) continue
      ordered.push(map.get(id))
      map.delete(id)
    }
    for (const item of current.conversations) {
      if (map.has(item.id)) ordered.push(map.get(item.id))
    }
    const saved = saveState(current.config, ordered, current.activeId)
    return snapshot(
      { config: current.config, conversations: ordered, activeId: current.activeId },
      saved,
      saved ? {} : { error: '写入 ai.ryiod 失败' }
    )
  }

  async function chat({ content, attachments, requestId = '', conversationId = '', onDelta } = {}) {
    const text = String(content ?? '').trim()
    const rawAttachmentCount = Array.isArray(attachments) ? attachments.length : 0
    const incomingAttachments = normalizeAttachments(attachments)
    const current = loadState()
    const targetId = String(conversationId || current.activeId || '')
    const target = current.conversations.find((item) => item.id === targetId)
    if (!target) {
      return snapshot(current, false, { error: '对话不存在，请新建对话', restoreInput: true })
    }
    const activeId = target.id
    const currentState = { ...current, activeId }
    const effectiveConfig = target.config ? normalizeConfig(target.config) : current.config
    if (rawAttachmentCount > MAX_ATTACHMENTS_PER_MESSAGE) {
      return snapshot(currentState, false, {
        error: `单条消息最多添加 ${MAX_ATTACHMENTS_PER_MESSAGE} 个附件`,
        restoreInput: true
      })
    }
    if (rawAttachmentCount > 0 && !incomingAttachments.length) {
      return snapshot(currentState, false, {
        error: '附件格式不受支持或文件过大，无法发送',
        restoreInput: true
      })
    }
    if (!text && !incomingAttachments.length) {
      return snapshot(currentState, false, { error: '请输入要发送的内容或添加附件', restoreInput: false })
    }
    if (!effectiveConfig.url) return snapshot(currentState, false, { error: '请先配置 API URL', restoreInput: true })
    if (!effectiveConfig.model) {
      return snapshot(currentState, false, { error: '请先配置模型名称', restoreInput: true })
    }

    let url
    try {
      url = resolveChatUrl(effectiveConfig.url)
    } catch (error) {
      return snapshot(currentState, false, { error: error.message || 'API URL 格式不正确', restoreInput: true })
    }

    const userMessage = {
      id: newId('u'),
      role: 'user',
      content: text.slice(0, MAX_MESSAGE_CHARS),
      createdAt: Date.now()
    }
    if (incomingAttachments.length) userMessage.attachments = incomingAttachments
    target.messages = [...target.messages, userMessage].slice(-MAX_STORED_MESSAGES)
    target.model = String(effectiveConfig.model || '').trim()
    target.updatedAt = Date.now()
    saveState(current.config, current.conversations, activeId)

    const built = buildRequestMessages(effectiveConfig, target.messages)
    const requestMessages = built.messages.map((item) => ({ ...item }))
    let hasSystemMessage = false
    for (const message of requestMessages) {
      if (message.role === 'system') {
        message.content = `${String(message.content || '')}\n\n${FILE_TOOL_PROMPT}`
        hasSystemMessage = true
        break
      }
    }
    if (!hasSystemMessage) {
      requestMessages.unshift({ role: 'system', content: FILE_TOOL_PROMPT })
    }
    const requestState = { req: null, aborted: false, conversationId: target.id }
    const key = String(requestId || '')
    if (key) activeRequests.set(key, requestState)

    try {
      const generatedFiles = []
      let messagesForRequest = requestMessages
      let toolsEnabled = true
      let toolsFallbackTried = false
      let finalContent = ''
      let cancelled = false
      let fallbackReply = ''
      for (let round = 0; round < 4; round += 1) {
        let result
        try {
          result = await requestChatCompletion({
            url,
            config: { ...effectiveConfig, maxTokens: built.maxTokens },
            messages: messagesForRequest,
            state: requestState,
            onDelta,
            tools: toolsEnabled ? [CREATE_FILE_TOOL] : undefined
          })
        } catch (error) {
          const message = String(error?.message || '')
          if (
            toolsEnabled &&
            !toolsFallbackTried &&
            /tool|function/i.test(message) &&
            /not support|unsupported|不支持|unknown|invalid/i.test(message)
          ) {
            toolsFallbackTried = true
            toolsEnabled = false
            fallbackReply =
              '当前模型接口不支持文件生成工具，无法直接创建文件。请更换支持 tools/function calling 的模型后重试。'
            messagesForRequest = messagesForRequest.map((message) => {
              if (message.role !== 'system' || typeof message.content !== 'string') return message
              const cleaned = message.content
                .replace(`\n\n${FILE_TOOL_PROMPT}`, '')
                .replace(FILE_TOOL_PROMPT, '')
                .trim()
              return {
                ...message,
                content: cleaned || '你是一个乐于助人的中文 AI 助手。'
              }
            })
            continue
          }
          throw error
        }
        const toolCalls = Array.isArray(result.toolCalls) ? result.toolCalls : []
        if (result.cancelled) {
          cancelled = true
          finalContent = String(result.content || '')
          break
        }
        if (!toolCalls.length) {
          finalContent = String(result.content || '')
          break
        }
        const normalizedToolCalls = toolCalls.map((call, index) => ({
          id: call.id || `call_${round}_${index}`,
          type: 'function',
          function: {
            name: call.function?.name || '',
            arguments: call.function?.arguments || '{}'
          }
        }))
        messagesForRequest = [
          ...messagesForRequest,
          {
            role: 'assistant',
            content: result.content ? String(result.content) : null,
            tool_calls: normalizedToolCalls
          }
        ]
        for (const call of normalizedToolCalls) {
          let toolArgs = {}
          try {
            toolArgs = JSON.parse(call.function.arguments || '{}')
          } catch {
            toolArgs = {}
          }
          let toolResult
          if (call.function.name === 'create_file') {
            try {
              const latestConfig = loadState().config
              const file = await createGeneratedFile({
                filename: toolArgs.filename,
                content: toolArgs.content,
                outputDir: latestConfig.outputDir,
                defaultDir: resolveDefaultOutputDir()
              })
              generatedFiles.push(file)
              toolResult = {
                ok: true,
                filename: file.name,
                path: file.path,
                message: `文件已成功生成并保存到：${file.path}`
              }
            } catch (error) {
              toolResult = { ok: false, error: error?.message || '生成文件失败' }
            }
          } else {
            toolResult = { ok: false, error: `未知工具：${call.function.name || '未命名工具'}` }
          }
          messagesForRequest = [
            ...messagesForRequest,
            {
              role: 'tool',
              tool_call_id: call.id,
              content: JSON.stringify(toolResult)
            }
          ]
        }
        if (round === 3) {
          finalContent = String(result.content || '')
        }
      }
      const replyText = String(finalContent || '').trim()
      const reply =
        replyText ||
        (generatedFiles.length
          ? `已生成文件：${generatedFiles.map((file) => file.name).join('、')}`
          : fallbackReply)
      if (reply) {
        // 重新读取最新状态再写入回复，避免覆盖生成期间保存的配置、重命名或切换对话
        const latest = loadState()
        const latestConversation = latest.conversations.find((item) => item.id === target.id)
        if (latestConversation) {
          const assistantMessage = {
            id: newId('a'),
            role: 'assistant',
            content: reply.slice(0, MAX_MESSAGE_CHARS),
            createdAt: Date.now()
          }
          if (generatedFiles.length) assistantMessage.generatedFiles = generatedFiles
          latestConversation.messages = [
            ...latestConversation.messages,
            assistantMessage
          ].slice(-MAX_STORED_MESSAGES)
          latestConversation.model = String(effectiveConfig.model || '').trim()
          latestConversation.updatedAt = Date.now()
          saveState(latest.config, latest.conversations, latest.activeId)
        }
        return snapshot(latest, true, { cancelled })
      }
      if (cancelled) {
        // 用户主动停止且尚未输出内容：保留用户消息，便于重新发送
        const latest = loadState()
        return snapshot(latest, true, { cancelled: true })
      }
      // 模型返回空内容时回滚本轮用户消息并提示错误
      const latest = loadState()
      const latestConversation = latest.conversations.find((item) => item.id === target.id)
      if (latestConversation) {
        latestConversation.messages = latestConversation.messages.filter((item) => item.id !== userMessage.id)
        latestConversation.updatedAt = Date.now()
        saveState(latest.config, latest.conversations, latest.activeId)
      }
      return snapshot(latest, false, {
        error: '模型没有返回内容，请检查模型名称或接口配置',
        restoreInput: true
      })
    } catch (error) {
      // 请求失败时撤销本轮用户消息，避免污染后续上下文；前端会把输入还原
      const latest = loadState()
      const latestConversation = latest.conversations.find((item) => item.id === target.id)
      if (latestConversation) {
        latestConversation.messages = latestConversation.messages.filter((item) => item.id !== userMessage.id)
        latestConversation.updatedAt = Date.now()
        saveState(latest.config, latest.conversations, latest.activeId)
      }
      return snapshot(latest, false, { error: formatRequestError(error), restoreInput: true })
    } finally {
      if (key) activeRequests.delete(key)
    }
  }

  function stop(requestId) {
    const key = String(requestId || '')
    if (!key) return false
    const state = activeRequests.get(key)
    if (!state) return false
    state.aborted = true
    try {
      state.req?.destroy(new Error('已停止生成'))
    } catch {
      // 忽略取消请求时的销毁异常
    }
    return true
  }

  return {
    ensureFile,
    getState,
    updateConfig,
    setConversationConfig,
    createConversation: createConversationEntry,
    renameConversation,
    deleteConversation,
    switchConversation,
    reorderConversations,
    chat,
    stop
  }
}

module.exports = {
  AI_FILE_NAME,
  DEFAULT_AI_CONFIG,
  MAX_ATTACHMENTS_PER_MESSAGE,
  createAIService,
  normalizeConfig,
  normalizeMessages,
  normalizeAttachments,
  normalizeGeneratedFiles,
  normalizeConversationConfig,
  normalizeConversations,
  buildRequestMessages,
  buildOutgoingMessage,
  resolveChatUrl,
  estimateTokens
}
