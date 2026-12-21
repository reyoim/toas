const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const JSZip = require('jszip')
const pdfParse = require('pdf-parse')

let nativeImage = null
try {
  nativeImage = require('electron')?.nativeImage || null
} catch {
  nativeImage = null
}

const AI_IMAGE_EXTENSIONS = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.bmp', 'image/bmp']
])
const AI_TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.jsonc', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue',
  '.html', '.htm', '.css', '.scss', '.less', '.xml', '.yaml', '.yml', '.csv', '.tsv', '.log', '.ini',
  '.conf', '.toml', '.env', '.py', '.java', '.kt', '.c', '.h', '.cpp', '.cc', '.hpp', '.cs', '.go',
  '.rs', '.php', '.rb', '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.sql', '.properties',
  '.gradle', '.gitignore', '.dockerignore', '.editorconfig'
])
const AI_DOCUMENT_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.pptx', '.xlsx', '.zip'])
const AI_BLOCKED_EXTENSIONS = new Set([
  '.ppt', '.xls', '.odt', '.odp', '.ods', '.rtf', '.rar', '.7z', '.tar', '.gz',
  '.exe', '.dll', '.msi', '.bin', '.iso'
])
const AI_MEDIA_EXTENSIONS = new Set([
  '.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a', '.wma', '.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm'
])
const AI_MAX_ATTACHMENTS = 8
const AI_MAX_IMAGE_BYTES = 8 * 1024 * 1024
const AI_MAX_TEXT_BYTES = 5 * 1024 * 1024
const AI_MAX_DOCUMENT_BYTES = 40 * 1024 * 1024
const AI_MAX_TEXT_CHARS = 120000
const AI_MAX_DATA_URL_CHARS = 12 * 1024 * 1024

function createAttachmentId() {
  return `f${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`
}

function isProbablyTextBuffer(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192))
  if (!sample.length) return false
  if (sample.includes(0)) return false
  let suspicious = 0
  for (const byte of sample) {
    if (byte < 7 || (byte > 13 && byte < 32)) suspicious += 1
  }
  return suspicious / sample.length < 0.02
}

function buildTextAttachmentFromText(filePath, rawText, size) {
  let text = String(rawText || '').replace(/^\uFEFF/, '')
  if (!text.trim()) throw new Error('文件中未提取到可读文本')
  let truncated = false
  if (text.length > AI_MAX_TEXT_CHARS) {
    text = text.slice(0, AI_MAX_TEXT_CHARS)
    truncated = true
  }
  return {
    id: createAttachmentId(),
    kind: 'text',
    name: path.basename(filePath),
    mime: 'text/plain',
    size,
    text,
    truncated
  }
}

function buildTextAttachment(filePath, buffer, size) {
  return buildTextAttachmentFromText(filePath, buffer.toString('utf8'), size)
}

function decodeXmlEntities(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16))
      } catch {
        return ''
      }
    })
    .replace(/&#(\d+);/g, (_match, code) => {
      try {
        return String.fromCodePoint(parseInt(code, 10))
      } catch {
        return ''
      }
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function extractDocxXmlText(xml) {
  const paragraphs = []
  const paragraphRegex = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g
  const tokenRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g
  let paragraphMatch
  while ((paragraphMatch = paragraphRegex.exec(xml))) {
    let line = ''
    let token
    tokenRegex.lastIndex = 0
    while ((token = tokenRegex.exec(paragraphMatch[0]))) {
      if (token[1] !== undefined) line += decodeXmlEntities(token[1])
      else if (token[0].includes('w:tab')) line += '\t'
      else line += '\n'
    }
    if (line.trim()) paragraphs.push(line.trimEnd())
  }
  if (!paragraphs.length) {
    const fallback = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((match) => decodeXmlEntities(match[1]))
      .join('')
    if (fallback.trim()) paragraphs.push(fallback)
  }
  return paragraphs.join('\n')
}

async function extractDocxText(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const documentFile = zip.file('word/document.xml')
  if (!documentFile) throw new Error('无法解析 Word 文档内容')
  const parts = []
  const bodyText = extractDocxXmlText(await documentFile.async('string'))
  if (bodyText.trim()) parts.push(bodyText)
  const extraFiles = Object.keys(zip.files)
    .filter((name) => /^word\/(?:header|footer)\d*\.xml$/i.test(name))
    .sort()
  for (const name of extraFiles.slice(0, 10)) {
    const file = zip.file(name)
    if (!file) continue
    const extraText = extractDocxXmlText(await file.async('string'))
    if (extraText.trim()) parts.push(extraText)
  }
  return parts.join('\n\n')
}

async function extractWordDocText(source) {
  const WordExtractor = require('word-extractor')
  const document = await new WordExtractor().extract(source)
  const parts = [
    document.getBody(),
    document.getHeaders(),
    document.getFootnotes(),
    document.getEndnotes(),
    document.getTextboxes()
  ]
  return parts.filter((item) => item && String(item).trim()).join('\n\n')
}

function extractPptxXmlText(xml) {
  const paragraphs = []
  const paragraphRegex = /<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g
  const tokenRegex = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\s*\/>/g
  let paragraphMatch
  while ((paragraphMatch = paragraphRegex.exec(xml))) {
    let line = ''
    let token
    tokenRegex.lastIndex = 0
    while ((token = tokenRegex.exec(paragraphMatch[0]))) {
      if (token[1] !== undefined) line += decodeXmlEntities(token[1])
      else line += '\n'
    }
    if (line.trim()) paragraphs.push(line.trimEnd())
  }
  if (!paragraphs.length) {
    const fallback = [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
      .map((match) => decodeXmlEntities(match[1]))
      .join('')
    if (fallback.trim()) paragraphs.push(fallback)
  }
  return paragraphs.join('\n')
}

async function extractPptxText(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const aNum = Number(a.match(/slide(\d+)\.xml$/i)?.[1] || 0)
      const bNum = Number(b.match(/slide(\d+)\.xml$/i)?.[1] || 0)
      return aNum - bNum
    })
  if (!slideFiles.length) throw new Error('无法解析 PPT 文档内容')
  const parts = []
  for (const name of slideFiles) {
    const slideNumber = Number(name.match(/slide(\d+)\.xml$/i)?.[1] || 0)
    const file = zip.file(name)
    if (!file) continue
    const slideText = extractPptxXmlText(await file.async('string'))
    if (slideText.trim()) parts.push(`【第 ${slideNumber} 页】\n${slideText}`)
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${slideNumber}.xml`)
    if (notesFile) {
      const notesText = extractPptxXmlText(await notesFile.async('string'))
      if (notesText.trim()) parts.push(`【第 ${slideNumber} 页备注】\n${notesText}`)
    }
  }
  return parts.join('\n\n')
}

function parseSpreadsheetSharedStrings(xml) {
  const strings = []
  const siRegex = /<(?:[A-Za-z0-9]+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?si>/g
  let match
  while ((match = siRegex.exec(xml))) {
    const texts = [...match[1].matchAll(/<(?:[A-Za-z0-9]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?t>/g)]
      .map((item) => decodeXmlEntities(item[1]))
    strings.push(texts.join(''))
  }
  return strings
}

function parseSpreadsheetWorkbookRels(xml) {
  const rels = new Map()
  const relRegex = /<(?:[A-Za-z0-9]+:)?Relationship\b([^>]*?)\/?>/g
  let match
  while ((match = relRegex.exec(xml))) {
    const attrs = match[1]
    const id = attrs.match(/\bId="([^"]+)"/)?.[1]
    const target = attrs.match(/\bTarget="([^"]+)"/)?.[1]
    if (!id || !target) continue
    let normalized = target.replace(/\\/g, '/')
    if (normalized.startsWith('/')) normalized = normalized.slice(1)
    else normalized = path.posix.normalize(`xl/${normalized}`)
    rels.set(id, normalized)
  }
  return rels
}

function spreadsheetColumnIndex(ref) {
  const letters = String(ref || '').match(/^[A-Za-z]+/)?.[0]?.toUpperCase() || ''
  let index = 0
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64)
  return Math.max(0, index - 1)
}

function spreadsheetEscapeCell(value) {
  const text = String(value ?? '')
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function parseSpreadsheetSheetXml(xml, sharedStrings) {
  const lines = []
  const rowRegex = /<(?:[A-Za-z0-9]+:)?row\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?row>/g
  const cellRegex = /<(?:[A-Za-z0-9]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?c>)/g
  let rowMatch
  while ((rowMatch = rowRegex.exec(xml))) {
    const cells = []
    let cellMatch
    cellRegex.lastIndex = 0
    while ((cellMatch = cellRegex.exec(rowMatch[1]))) {
      const attrs = cellMatch[1]
      const inner = cellMatch[2] || ''
      const ref = attrs.match(/\br="([A-Za-z]+\d+)"/)?.[1] || ''
      const type = attrs.match(/\bt="([^"]+)"/)?.[1] || ''
      let value = ''
      if (type === 'inlineStr') {
        value = [...inner.matchAll(/<(?:[A-Za-z0-9]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?t>/g)]
          .map((item) => decodeXmlEntities(item[1]))
          .join('')
      } else {
        const raw = inner.match(/<(?:[A-Za-z0-9]+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:[A-Za-z0-9]+:)?v>/)?.[1] || ''
        if (type === 's') value = sharedStrings[Number(raw)] ?? ''
        else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE'
        else value = decodeXmlEntities(raw)
      }
      const colIndex = ref ? spreadsheetColumnIndex(ref) : cells.length
      cells[colIndex] = value
    }
    if (!cells.some((cell) => String(cell ?? '').trim())) continue
    lines.push(cells.map((cell) => spreadsheetEscapeCell(cell)).join(','))
    if (lines.join('\n').length > AI_MAX_TEXT_CHARS * 2) break
  }
  return lines.join('\n')
}

async function extractSpreadsheetText(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const workbookFile = zip.file('xl/workbook.xml')
  if (!workbookFile) throw new Error('无法解析表格内容')
  const workbookXml = await workbookFile.async('string')
  const sheetEntries = []
  const sheetRegex = /<(?:[A-Za-z0-9]+:)?sheet\b([^>]*?)\/?>/g
  let sheetMatch
  while ((sheetMatch = sheetRegex.exec(workbookXml))) {
    const attrs = sheetMatch[1]
    const name = decodeXmlEntities(attrs.match(/\bname="([^"]*)"/)?.[1] || '')
    const relId =
      attrs.match(/\br:id="([^"]+)"/)?.[1] ||
      attrs.match(/\bId="([^"]+)"/)?.[1] ||
      ''
    if (!name) continue
    sheetEntries.push({ name, relId })
  }
  if (!sheetEntries.length) throw new Error('无法解析表格内容')
  const relsFile = zip.file('xl/_rels/workbook.xml.rels')
  const rels = relsFile ? parseSpreadsheetWorkbookRels(await relsFile.async('string')) : new Map()
  const sharedFile = zip.file('xl/sharedStrings.xml')
  const sharedStrings = sharedFile ? parseSpreadsheetSharedStrings(await sharedFile.async('string')) : []
  const parts = []
  for (let index = 0; index < sheetEntries.length; index += 1) {
    const entry = sheetEntries[index]
    const sheetPath = rels.get(entry.relId) || `xl/worksheets/sheet${index + 1}.xml`
    const sheetFile = zip.file(sheetPath)
    if (!sheetFile) continue
    const csv = parseSpreadsheetSheetXml(await sheetFile.async('string'), sharedStrings)
    if (csv.trim()) parts.push(`【工作表：${entry.name}】\n${csv}`)
    if (parts.join('\n\n').length > AI_MAX_TEXT_CHARS * 2) break
  }
  return parts.join('\n\n')
}

async function extractPdfText(buffer) {
  // 传入独立 Uint8Array 副本，避免 Node Buffer 内存池偏移导致 pdf.js 解析异常
  const data = await pdfParse(new Uint8Array(buffer), { max: 200 })
  return String(data?.text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function extractZipText(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const entries = Object.values(zip.files)
    .filter((entry) => !entry.dir)
    .sort((a, b) => a.name.localeCompare(b.name))
  const parts = []
  for (const entry of entries.slice(0, 40)) {
    if (entry.name.startsWith('__MACOSX/') || path.posix.basename(entry.name).startsWith('._')) continue
    const ext = path.extname(entry.name).toLowerCase()
    const uncompressedSize = Number(entry._data?.uncompressedSize || 0)
    if (uncompressedSize > 15 * 1024 * 1024) continue
    try {
      let text = ''
      if (AI_TEXT_EXTENSIONS.has(ext)) {
        const entryBuffer = await entry.async('nodebuffer')
        if (!isProbablyTextBuffer(entryBuffer)) continue
        text = entryBuffer.toString('utf8')
      } else if (ext === '.docx') {
        text = await extractDocxText(await entry.async('nodebuffer'))
      } else if (ext === '.doc') {
        text = await extractWordDocText(await entry.async('nodebuffer'))
      } else if (ext === '.pptx') {
        text = await extractPptxText(await entry.async('nodebuffer'))
      } else if (ext === '.xlsx') {
        text = await extractSpreadsheetText(await entry.async('nodebuffer'))
      } else if (ext === '.pdf') {
        text = await extractPdfText(await entry.async('nodebuffer'))
      } else {
        continue
      }
      if (!text || !text.trim()) continue
      parts.push(`【压缩包内文件：${entry.name}】\n${text.trim()}`)
      if (parts.join('\n\n').length > AI_MAX_TEXT_CHARS * 2) break
    } catch {
      // 压缩包内单个文件解析失败时跳过
    }
  }
  if (!parts.length) {
    throw new Error('压缩包内未找到可提取文本的文件（支持文本、Word、PPT、Excel、PDF）')
  }
  return parts.join('\n\n')
}

async function extractDocumentText(ext, buffer, filePath) {
  if (ext === '.pdf') return extractPdfText(buffer)
  if (ext === '.docx') return extractDocxText(buffer)
  if (ext === '.doc') return extractWordDocText(filePath)
  if (ext === '.pptx') return extractPptxText(buffer)
  if (ext === '.xlsx') return extractSpreadsheetText(buffer)
  if (ext === '.zip') return extractZipText(buffer)
  return ''
}

async function readAIAttachmentFile(filePath) {
  const stat = await fs.promises.stat(filePath)
  if (!stat.isFile()) throw new Error('不是有效文件')
  const ext = path.extname(filePath).toLowerCase()
  if (AI_IMAGE_EXTENSIONS.has(ext)) {
    if (stat.size > AI_MAX_IMAGE_BYTES) throw new Error('图片不能超过 8MB')
    const originalBuffer = await fs.promises.readFile(filePath)
    const originalMime = AI_IMAGE_EXTENSIONS.get(ext)
    let outputBuffer = originalBuffer
    let outputMime = originalMime
    try {
      if (nativeImage) {
        const image = nativeImage.createFromBuffer(originalBuffer)
        if (!image.isEmpty()) {
          const { width, height } = image.getSize()
          const maxDimension = 2048
          const scale = Math.min(1, maxDimension / Math.max(width || 1, height || 1))
          const needsResize = scale < 1 || originalBuffer.length > 3 * 1024 * 1024
          if (needsResize) {
            const targetWidth = Math.max(1, Math.round((width || 1) * scale))
            const targetHeight = Math.max(1, Math.round((height || 1) * scale))
            const resized =
              scale < 1
                ? image.resize({ width: targetWidth, height: targetHeight, quality: 'good' })
                : image
            if (originalMime === 'image/png') {
              const png = resized.toPNG()
              if (png && png.length && png.length < outputBuffer.length) {
                outputBuffer = png
                outputMime = 'image/png'
              }
            } else {
              const jpeg = resized.toJPEG(85)
              if (jpeg && jpeg.length && jpeg.length < outputBuffer.length) {
                outputBuffer = jpeg
                outputMime = 'image/jpeg'
              }
            }
            if (outputBuffer.length > AI_MAX_IMAGE_BYTES) {
              const jpeg = resized.toJPEG(80)
              if (jpeg && jpeg.length && jpeg.length < outputBuffer.length) {
                outputBuffer = jpeg
                outputMime = 'image/jpeg'
              }
            }
          }
        }
      }
    } catch {
      // nativeImage 无法解析时保留原始图片数据
    }
    if (outputBuffer.length > AI_MAX_IMAGE_BYTES) throw new Error('图片压缩后仍超过 8MB 限制')
    const dataUrl = `data:${outputMime};base64,${outputBuffer.toString('base64')}`
    if (dataUrl.length > AI_MAX_DATA_URL_CHARS) throw new Error('图片过大，无法上传')
    return {
      id: createAttachmentId(),
      kind: 'image',
      name: path.basename(filePath),
      mime: outputMime,
      size: outputBuffer.length,
      dataUrl
    }
  }
  if (AI_TEXT_EXTENSIONS.has(ext)) {
    if (stat.size > AI_MAX_TEXT_BYTES) throw new Error('文本文件不能超过 5MB')
    const buffer = await fs.promises.readFile(filePath)
    if (!isProbablyTextBuffer(buffer)) throw new Error('暂不支持二进制文件，请上传图片、PDF、Office 文档或文本文件')
    return buildTextAttachment(filePath, buffer, stat.size)
  }
  if (AI_DOCUMENT_EXTENSIONS.has(ext)) {
    if (stat.size > AI_MAX_DOCUMENT_BYTES) throw new Error('文档不能超过 40MB')
    const buffer = await fs.promises.readFile(filePath)
    let text = ''
    try {
      text = await extractDocumentText(ext, buffer, filePath)
    } catch (error) {
      if (error && error.message && !/无法解析|未提取|未找到/.test(error.message)) {
        throw new Error(`解析 ${ext} 文档失败：${error.message}`)
      }
      throw error
    }
    if (!String(text || '').trim()) {
      if (ext === '.pdf') throw new Error('PDF 未提取到文本，可能是扫描件或纯图片 PDF')
      throw new Error(`无法从 ${ext} 文件中提取到可读文本`)
    }
    return buildTextAttachmentFromText(filePath, text, stat.size)
  }
  if (AI_BLOCKED_EXTENSIONS.has(ext)) {
    if (ext === '.ppt') throw new Error('暂不支持旧版 .ppt 文件，请另存为 .pptx 后再上传')
    if (ext === '.xls') throw new Error('暂不支持旧版 .xls 文件，请另存为 .xlsx 后再上传')
    if (ext === '.rar' || ext === '.7z' || ext === '.tar' || ext === '.gz') {
      throw new Error(`暂不支持 ${ext} 压缩包，请使用 ZIP 压缩包`)
    }
    throw new Error(`暂不支持 ${ext} 文件，请上传图片、PDF、Office 文档、ZIP 或文本文件`)
  }
  if (AI_MEDIA_EXTENSIONS.has(ext)) {
    throw new Error('暂不支持音视频文件，当前对话模型无法直接解析音频和视频内容')
  }
  if (stat.size > AI_MAX_TEXT_BYTES) throw new Error('文件不能超过 5MB')
  const buffer = await fs.promises.readFile(filePath)
  if (!isProbablyTextBuffer(buffer)) throw new Error('暂不支持该二进制文件，请上传图片、PDF、Office 文档、ZIP 或文本文件')
  return buildTextAttachment(filePath, buffer, stat.size)
}

async function readAIAttachments(filePaths) {
  const rawPaths = Array.isArray(filePaths)
    ? filePaths.filter((item) => typeof item === 'string' && item.trim())
    : []
  const uniquePaths = [...new Set(rawPaths)]
  const paths = uniquePaths.slice(0, AI_MAX_ATTACHMENTS)
  const attachments = []
  const errors = []
  for (const filePath of paths) {
    try {
      attachments.push(await readAIAttachmentFile(filePath))
    } catch (error) {
      errors.push(`${path.basename(filePath)}：${error?.message || error || '读取失败'}`)
    }
  }
  if (uniquePaths.length > AI_MAX_ATTACHMENTS) {
    errors.push(`单次最多选择 ${AI_MAX_ATTACHMENTS} 个附件，已忽略多余文件`)
  }
  return { attachments, errors }
}

const AI_SUPPORTED_EXTENSIONS = [
  ...new Set([...AI_IMAGE_EXTENSIONS.keys(), ...AI_TEXT_EXTENSIONS, ...AI_DOCUMENT_EXTENSIONS])
].map((ext) => ext.replace(/^\./, ''))

module.exports = {
  AI_IMAGE_EXTENSIONS,
  AI_TEXT_EXTENSIONS,
  AI_DOCUMENT_EXTENSIONS,
  AI_SUPPORTED_EXTENSIONS,
  readAIAttachments,
  readAIAttachmentFile,
  extractDocumentText
}
