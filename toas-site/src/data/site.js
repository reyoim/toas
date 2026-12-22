import { reactive } from 'vue'
import { FALLBACK_RELEASES } from './fallbackReleases'
import { fetchReleases, fetchSiteConfig } from '../api/site'

export const SITE_URL = 'http://8.148.5.18'
export const GITEE_REPO_URL = 'https://gitee.com/reyv/toas'
export const GITEE_ISSUES_URL = 'https://gitee.com/reyv/toas/issues'
export const GITEE_RELEASES_URL = 'https://gitee.com/reyv/toas/releases'
export const RSS_URL = '/rss.xml'

export const RELEASE_ITEM_TYPES = [
  { value: 'all', label: '全部', className: '' },
  { value: 'feat', label: '新增', className: 'feat' },
  { value: 'fix', label: '修复', className: 'fix' },
  { value: 'improve', label: '优化', className: 'improve' },
  { value: 'docs', label: '文档', className: 'docs' }
]

export function releaseItemTypeMeta(type) {
  const value = String(type || '').trim()
  return RELEASE_ITEM_TYPES.find((item) => item.value === value && item.value !== 'all') || { value: value || 'other', label: '其他', className: 'other' }
}

export const HOME_SECTIONS = [
  { index: 0, label: '首页', shortLabel: '首页', desc: '总体介绍与功能预览', keywords: '总览 首页 介绍' },
  { index: 1, label: 'IOnly 监测', shortLabel: 'IOnly', desc: '全屏硬件监控与自定义卡片', keywords: 'ionly 监控 硬件 卡片 布局 全屏' },
  { index: 2, label: '远程', shortLabel: '远程', desc: 'P2P 远程桌面、键鼠控制与文件访问', keywords: 'p2p 远程 桌面 键鼠 控制 文件 传输' },
  { index: 3, label: '服务器', shortLabel: '服务器', desc: '多标签 SSH、SFTP 与服务器监控', keywords: 'ssh sftp 终端 服务器 监控 文件 上传 下载' },
  { index: 4, label: '事件', shortLabel: '事件', desc: '定时、条件触发与多步骤动作', keywords: '事件 定时 条件 触发 动作 提醒 日历' },
  { index: 5, label: 'AI 助手', shortLabel: 'AI', desc: '多对话、文档解析、图片提问与文件生成', keywords: 'ai 助手 对话 模型 文档 pdf word ppt excel zip 生成 文件' },
  { index: 6, label: '一键截图', shortLabel: '截图', desc: '区域截图、贴图、文字提取与全局快捷键', keywords: '截图 贴图 文字识别 快捷键' },
  { index: 7, label: '更多功能', shortLabel: '更多', desc: '硬件信息库、电脑组装、装机兼容性与 CPU 测试', keywords: '更多功能 装机 硬件 cpu 跑分 兼容性 配置 电脑组装' },
  { index: 8, label: '实用工具', shortLabel: '工具', desc: '13 项内置开发与文件工具', keywords: '工具 json 编码 对比 哈希 正则 文件' },
  { index: 9, label: '纯本地', shortLabel: '本地', desc: '本地存储、备份恢复与隐私安全', keywords: '本地 存储 备份 恢复 隐私 离线' },
  { index: 10, label: '下载', shortLabel: '下载', desc: '获取最新版本安装包', keywords: '下载 安装包 版本 windows' }
]

export const TOOLS = [
  { id: 'json', name: 'JSON 格式化', desc: '格式化、压缩与语法校验' },
  { id: 'encoding', name: '编码转换', desc: 'UTF-8 / Unicode / Base64 / 时间戳' },
  { id: 'radix', name: '进制转换', desc: '二 / 八 / 十 / 十六进制互转' },
  { id: 'unit', name: '单位转换', desc: '长度、重量、体积、温度换算' },
  { id: 'diff', name: '文本 / JSON 对比', desc: '逐行差异与 JSON 结构对比' },
  { id: 'regex', name: '正则测试', desc: '匹配、分组与替换预览' },
  { id: 'hash', name: '哈希计算', desc: '文本与文件 MD5 / SHA1 / SHA256' },
  { id: 'clipboard', name: '剪贴板历史', desc: '自动记录最近复制的文本' },
  { id: 'notes', name: '便签', desc: '多便签自动保存到本地' },
  { id: 'color', name: '取色器', desc: '颜色选择与 HEX / RGB / HSL 互转' },
  { id: 'rename', name: '批量重命名', desc: '查找替换、前后缀与序号重命名' },
  { id: 'duplicates', name: '重复文件查找', desc: '按大小与哈希扫描重复文件' },
  { id: 'emptydirs', name: '空目录清理', desc: '递归扫描并清理空文件夹' }
]

function normalizeRelease(raw) {
  const version = String(raw?.version || raw?.versionName || '').trim()
  const releaseDate = String(raw?.releaseDate || raw?.date || '').trim()
  const items = Array.isArray(raw?.items)
    ? raw.items.map((item) => ({
        type: String(item?.type || 'feat'),
        text: String(item?.text || '')
      }))
    : []
  return {
    id: raw?.id ?? null,
    version,
    versionName: String(raw?.versionName || version),
    versionTitle: String(raw?.versionTitle || (version ? `ToAS工具箱 ${version}` : '')),
    releaseDate,
    date: String(raw?.date || releaseDate),
    status: String(raw?.status || ''),
    current: Boolean(raw?.current),
    summary: String(raw?.summary || ''),
    versionDetails: String(raw?.versionDetails || ''),
    downloadUrl: String(raw?.downloadUrl || ''),
    downloadFileName: String(raw?.downloadFileName || ''),
    fileSize: String(raw?.fileSize || ''),
    sha256: String(raw?.sha256 || ''),
    updatedAt: String(raw?.updatedAt || ''),
    items
  }
}

const fallbackList = FALLBACK_RELEASES.map(normalizeRelease)
const fallbackCurrent = fallbackList.find((item) => item.current) || fallbackList[0] || normalizeRelease({})

export const siteReleases = reactive({
  list: fallbackList.map((item) => ({ ...item, items: [...item.items] })),
  loaded: false,
  fromApi: false
})

export const siteRelease = reactive({
  ...fallbackCurrent,
  items: [...(fallbackCurrent.items || [])],
  loaded: false,
  fromApi: false
})

let loadPromise = null

export function loadSiteData() {
  if (loadPromise) return loadPromise
  loadPromise = Promise.all([fetchReleases(), fetchSiteConfig().catch(() => ({}))])
    .then(([list, config]) => {
      if (!Array.isArray(list) || !list.length) {
        siteReleases.loaded = true
        siteRelease.loaded = true
        return
      }
      const normalized = list.map(normalizeRelease)
      siteReleases.list.splice(0, siteReleases.list.length, ...normalized)
      siteReleases.loaded = true
      siteReleases.fromApi = true
      const showVersion = String(config?.show_version || '').trim().replace(/^v/i, '')
      const shown =
        (showVersion &&
          normalized.find((item) => item.version.replace(/^v/i, '') === showVersion)) ||
        normalized.find((item) => item.current) ||
        normalized[0]
      Object.assign(siteRelease, {
        ...shown,
        items: [...shown.items],
        loaded: true,
        fromApi: true
      })
    })
    .catch((error) => {
      siteReleases.loaded = true
      siteRelease.loaded = true
      console.warn('[site] 版本接口加载失败，使用本地兜底版本信息：', error?.message || error)
    })
  return loadPromise
}
