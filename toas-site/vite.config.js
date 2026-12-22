import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { FALLBACK_RELEASES } from './src/data/fallbackReleases.js'

const SITE_ORIGIN = 'http://8.148.5.18'
const RSS_ITEM_LIMIT = 30
const RELEASE_TYPE_LABELS = {
  feat: '新增',
  fix: '修复',
  improve: '优化',
  docs: '文档'
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function toRfc822(dateText) {
  const raw = String(dateText || '').trim()
  const date = raw ? new Date(`${raw}T00:00:00+08:00`) : new Date()
  return Number.isNaN(date.getTime()) ? new Date().toUTCString() : date.toUTCString()
}

// 构建时读取 fallbackReleases.js 生成 dist/rss.xml，避免 RSS 内容过期
function buildRssXml() {
  const releases = FALLBACK_RELEASES
    .map((release) => ({ ...release, version: String(release.version || '').trim() }))
    .filter((release) => release.version)
    .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')))
  const latestDate = String(releases[0]?.date || '')
  const items = releases
    .slice(0, RSS_ITEM_LIMIT)
    .map((release) => {
      const link = `${SITE_ORIGIN}/changelog?version=${encodeURIComponent(release.version)}`
      const summary = String(release.summary || '').trim()
      const lines = (release.items || [])
        .map((item) => {
          const text = String(item?.text || '').trim()
          if (!text) return ''
          return `[${RELEASE_TYPE_LABELS[item?.type] || '更新'}] ${text}`
        })
        .filter(Boolean)
      const description = [summary, ...lines].filter(Boolean).join('\n')
      const title = `${release.version} ${release.status || ''} · ${release.versionTitle || `ToAS工具箱 ${release.version}`}`.trim()
      return [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="false">${escapeXml(`toas-release-${release.version}`)}</guid>`,
        `      <pubDate>${toRfc822(release.date)}</pubDate>`,
        `      <description>${escapeXml(description)}</description>`,
        '    </item>'
      ].join('\n')
    })
    .join('\n')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>ToAS工具箱 · 版本日志</title>',
    `    <link>${SITE_ORIGIN}/changelog</link>`,
    '    <description>ToAS工具箱版本更新与发布记录</description>',
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${toRfc822(latestDate)}</lastBuildDate>`,
    `    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    ''
  ].join('\n')
}

function toasRssPlugin() {
  let outDir = path.resolve(process.cwd(), 'dist')
  return {
    name: 'toas-generate-rss',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      fs.mkdirSync(outDir, { recursive: true })
      fs.writeFileSync(path.join(outDir, 'rss.xml'), buildRssXml(), 'utf8')
    }
  }
}

export default defineConfig({
  plugins: [vue(), toasRssPlugin()],
  server: {
    port: 5175,
    open: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true
      },
      '/checkversion': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true
      }
    }
  }
})
