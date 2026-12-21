const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const JSZip = require('jszip')

const MAX_GENERATED_CONTENT_CHARS = 500000
const GENERATED_TEXT_EXTENSIONS = new Set([
  '.md', '.markdown', '.txt', '.json', '.csv', '.tsv', '.html', '.htm', '.xml', '.yaml', '.yml',
  '.ini', '.log', '.sql', '.js', '.mjs', '.cjs', '.ts', '.jsx', '.tsx', '.vue', '.css', '.scss',
  '.less', '.py', '.java', '.kt', '.c', '.h', '.cpp', '.hpp', '.cs', '.go', '.rs', '.php', '.rb',
  '.sh', '.bash', '.zsh', '.properties', '.toml'
])
const BLOCKED_GENERATED_EXTENSIONS = new Set([
  '.exe', '.dll', '.msi', '.bat', '.cmd', '.ps1', '.vbs', '.scr', '.lnk', '.com', '.pif', '.jar',
  '.com', '.application', '.reg', '.hta'
])

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function parseInlineRuns(text, options = {}) {
  const source = String(text ?? '')
  const runs = []
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g
  let lastIndex = 0
  let match
  while ((match = pattern.exec(source))) {
    if (match.index > lastIndex) {
      runs.push({ text: source.slice(lastIndex, match.index), bold: Boolean(options.bold), code: Boolean(options.code) })
    }
    if (match[1] !== undefined) {
      runs.push({ text: match[1], bold: true, code: Boolean(options.code) })
    } else if (match[2] !== undefined) {
      runs.push({ text: match[2], bold: Boolean(options.bold), code: true })
    } else if (match[3] !== undefined) {
      runs.push({ text: match[3], bold: Boolean(options.bold), code: Boolean(options.code) })
    }
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < source.length) {
    runs.push({ text: source.slice(lastIndex), bold: Boolean(options.bold), code: Boolean(options.code) })
  }
  if (!runs.length) runs.push({ text: source, bold: Boolean(options.bold), code: Boolean(options.code) })
  return runs
}

function buildRunXml(run, size) {
  const props = []
  if (run.bold) props.push('<w:b/>')
  if (run.code) {
    props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:eastAsia="微软雅黑"/>')
  } else {
    props.push('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑"/>')
  }
  props.push(`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`)
  return `<w:r><w:rPr>${props.join('')}</w:rPr><w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`
}

function buildParagraphXml(text, style = 'normal') {
  const normalizedStyle = String(style || 'normal')
  let size = 24
  let paragraphProps = '<w:spacing w:after="140" w:line="320" w:lineRule="auto"/>'
  let content = String(text ?? '')
  let bold = false
  let code = false
  if (normalizedStyle === 'h1') {
    size = 36
    bold = true
    paragraphProps = '<w:spacing w:before="120" w:after="200"/><w:outlineLvl w:val="0"/>'
  } else if (normalizedStyle === 'h2') {
    size = 32
    bold = true
    paragraphProps = '<w:spacing w:before="100" w:after="160"/><w:outlineLvl w:val="1"/>'
  } else if (normalizedStyle === 'h3') {
    size = 28
    bold = true
    paragraphProps = '<w:spacing w:before="80" w:after="120"/><w:outlineLvl w:val="2"/>'
  } else if (normalizedStyle === 'bullet') {
    content = `• ${content}`
    paragraphProps = '<w:ind w:left="360"/><w:spacing w:after="100" w:line="300" w:lineRule="auto"/>'
  } else if (normalizedStyle === 'code') {
    size = 20
    code = true
    paragraphProps = '<w:ind w:left="240"/><w:spacing w:after="40" w:line="260" w:lineRule="auto"/><w:shd w:fill="F3F4F6"/>'
  } else if (normalizedStyle === 'quote') {
    paragraphProps = '<w:ind w:left="360"/><w:spacing w:after="120" w:line="300" w:lineRule="auto"/>'
  }
  const runs = parseInlineRuns(content, { bold, code })
  return `<w:p><w:pPr>${paragraphProps}</w:pPr>${runs
    .map((run) => buildRunXml(run, size))
    .join('')}</w:p>`
}

function markdownToParagraphs(content) {
  const lines = String(content ?? '').replace(/\r\n?/g, '\n').split('\n')
  const paragraphs = []
  let codeFence = false
  for (const rawLine of lines) {
    const line = rawLine.replace(/\t/g, '  ')
    if (/^\s*```/.test(line)) {
      codeFence = !codeFence
      continue
    }
    if (codeFence) {
      paragraphs.push(buildParagraphXml(rawLine.trimEnd() || ' ', 'code'))
      continue
    }
    if (!line.trim()) {
      paragraphs.push(buildParagraphXml('', 'normal'))
      continue
    }
    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const style = level <= 1 ? 'h1' : level === 2 ? 'h2' : 'h3'
      paragraphs.push(buildParagraphXml(headingMatch[2], style))
      continue
    }
    if (/^\s*([-*_])\s*\1\s*\1+\s*$/.test(line)) {
      paragraphs.push(buildParagraphXml('────────────────────', 'normal'))
      continue
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      paragraphs.push(buildParagraphXml(line.replace(/^\s*[-*+]\s+/, ''), 'bullet'))
      continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      paragraphs.push(buildParagraphXml(line.trim(), 'normal'))
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      paragraphs.push(buildParagraphXml(line.replace(/^\s*>\s?/, ''), 'quote'))
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      paragraphs.push(buildParagraphXml(line.trim(), 'code'))
      continue
    }
    paragraphs.push(buildParagraphXml(line, 'normal'))
  }
  if (!paragraphs.length) paragraphs.push(buildParagraphXml('', 'normal'))
  return paragraphs.join('')
}

async function buildDocxBuffer(content) {
  const bodyXml = markdownToParagraphs(content)
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  const zip = new JSZip()
  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rootRels)
  zip.file('word/document.xml', documentXml)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

function sanitizeFilename(filename) {
  let raw = String(filename ?? '').trim() || '生成文档.docx'
  raw = raw.replace(/^.*[\\/]/, '')
  raw = raw.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim()
  if (!raw) raw = '生成文档.docx'
  let ext = path.extname(raw).toLowerCase()
  if (!ext) {
    raw = `${raw}.docx`
    ext = '.docx'
  }
  if (ext === '.doc') {
    raw = `${raw.slice(0, -4)}.docx`
    ext = '.docx'
  }
  if (BLOCKED_GENERATED_EXTENSIONS.has(ext)) {
    throw new Error(`出于安全考虑，不支持生成 ${ext} 文件`)
  }
  if (ext !== '.docx' && !GENERATED_TEXT_EXTENSIONS.has(ext)) {
    throw new Error(`暂不支持生成 ${ext} 文件，支持的格式包括 .docx、.md、.txt、.html、.json、.csv 等文本文件`)
  }
  if (Buffer.byteLength(raw, 'utf8') > 180) {
    const stem = raw.slice(0, -ext.length).slice(0, 120)
    raw = `${stem}${ext}`
  }
  return raw
}

async function resolveUniquePath(outputDir, baseName) {
  const ext = path.extname(baseName)
  const stem = baseName.slice(0, -ext.length) || '生成文档'
  for (let index = 0; index < 1000; index += 1) {
    const name = index === 0 ? baseName : `${stem}-${index}${ext}`
    const fullPath = path.join(outputDir, name)
    try {
      await fs.promises.access(fullPath)
    } catch {
      return { name, path: fullPath }
    }
  }
  const fallbackName = `${stem}-${Date.now()}${ext}`
  return { name: fallbackName, path: path.join(outputDir, fallbackName) }
}

async function createGeneratedFile({ filename, content, outputDir, defaultDir }) {
  const rawContent = String(content ?? '')
  if (!rawContent.trim()) throw new Error('文件内容为空，无法生成文件')
  if (rawContent.length > MAX_GENERATED_CONTENT_CHARS) {
    throw new Error(`生成内容过长（超过 ${MAX_GENERATED_CONTENT_CHARS} 字符），请拆分为多个文件`)
  }
  let targetDir = String(outputDir ?? '').trim() || String(defaultDir ?? '').trim()
  if (!targetDir) throw new Error('未配置生成文件目录，且无法获取系统下载目录')
  if (targetDir.startsWith('~')) {
    targetDir = path.join(require('node:os').homedir(), targetDir.slice(1))
  }
  targetDir = path.resolve(targetDir)
  await fs.promises.mkdir(targetDir, { recursive: true })
  const safeName = sanitizeFilename(filename)
  const ext = path.extname(safeName).toLowerCase()
  const target = await resolveUniquePath(targetDir, safeName)
  const buffer =
    ext === '.docx'
      ? await buildDocxBuffer(rawContent)
      : Buffer.from(rawContent, 'utf8')
  await fs.promises.writeFile(target.path, buffer)
  return {
    id: `f${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`,
    name: target.name,
    path: target.path,
    dir: targetDir,
    ext,
    size: buffer.length,
    createdAt: Date.now()
  }
}

module.exports = {
  createGeneratedFile,
  buildDocxBuffer,
  sanitizeFilename,
  parseInlineRuns,
  markdownToParagraphs
}
