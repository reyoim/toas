<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { siteReleases, RELEASE_ITEM_TYPES, RSS_URL } from '../data/site'

const TYPE_ORDER = {
  feat: 0,
  fix: 1,
  improve: 2,
  docs: 3,
  other: 4
}

const releases = siteReleases.list
const RELEASE_FILTER_CACHE_KEY = 'toas:changelog:release-filter'
const RELEASE_FILTERS = [
  { value: 'all', label: '全部' },
  { value: 'stable', label: '正式版' },
  { value: 'beta', label: '测试版' }
]

function readCachedReleaseFilter() {
  try {
    const saved = window.localStorage.getItem(RELEASE_FILTER_CACHE_KEY)
    if (saved && RELEASE_FILTERS.some((item) => item.value === saved)) return saved
  } catch {
    // 浏览器禁用存储时忽略
  }
  return 'all'
}

function isStableRelease(release) {
  return String(release?.status || '').includes('正式')
}

function filterForRelease(release) {
  return isStableRelease(release) ? 'stable' : 'beta'
}

const route = useRoute()
const selectedIndex = ref(0)
const releaseFilter = ref(readCachedReleaseFilter())
const itemType = ref('all')
const keyword = ref('')
const selected = computed(() => releases[selectedIndex.value] || releases[0] || { version: '', date: '', status: '', current: false, downloadUrl: '', downloadFileName: '', items: [] })
const searchKey = computed(() => String(keyword.value || '').trim().toLowerCase())

function releaseMatchesSearch(release, key) {
  if (!key) return true
  const haystack = [
    release.version,
    release.versionTitle,
    release.status,
    release.summary,
    ...(release.items || []).map((item) => item.text)
  ].join('\n').toLowerCase()
  return haystack.includes(key)
}

function releaseMatchesType(release) {
  if (itemType.value === 'all') return true
  return (release.items || []).some((item) => item.type === itemType.value)
}

const filteredReleases = computed(() => {
  let list = releases
  if (releaseFilter.value === 'stable') list = list.filter(isStableRelease)
  else if (releaseFilter.value === 'beta') list = list.filter((item) => !isStableRelease(item))
  if (searchKey.value) list = list.filter((item) => releaseMatchesSearch(item, searchKey.value))
  if (itemType.value !== 'all') list = list.filter(releaseMatchesType)
  return list
})
const hasDownload = computed(() => Boolean(String(selected.value?.downloadUrl || '').trim()))
const downloadModalOpen = ref(false)
const downloadWarning = computed(() => {
  const status = String(selected.value?.status || '')
  const lower = status.toLowerCase()
  if (lower.includes('alpha')) return '此版本为 Alpha 测试版，请慎重选择'
  if (lower.includes('beta')) return '此版本为 Beta 测试版，请慎重选择'
  return ''
})

// 当前版本各类型条目数量
const typeCounts = computed(() => {
  const counts = { all: (selected.value.items || []).length }
  for (const filter of RELEASE_ITEM_TYPES) {
    if (filter.value !== 'all') counts[filter.value] = 0
  }
  for (const item of selected.value.items || []) {
    if (item.type && item.type !== 'all' && item.type in counts) counts[item.type] += 1
  }
  return counts
})

// 按条目类型与关键词筛选，并优先显示新增条目
const visibleItems = computed(() => {
  const key = searchKey.value
  const items = (selected.value.items || []).filter((item) => {
    if (itemType.value !== 'all' && item.type !== itemType.value) return false
    if (key && !String(item.text || '').toLowerCase().includes(key)) return false
    return true
  })
  return [...items].sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9))
})

function selectRelease(release) {
  const index = releases.indexOf(release)
  selectedIndex.value = index >= 0 ? index : 0
  downloadModalOpen.value = false
}

function setItemType(value) {
  itemType.value = RELEASE_ITEM_TYPES.some((item) => item.value === value) ? value : 'all'
}

function resetDetailFilters() {
  keyword.value = ''
  itemType.value = 'all'
}

function setReleaseFilter(value) {
  if (!RELEASE_FILTERS.some((item) => item.value === value)) return
  releaseFilter.value = value
}

function ensureSelectionVisible() {
  const list = filteredReleases.value
  if (!list.length) return
  if (!list.some((item) => item.version === selected.value?.version)) {
    selectRelease(list[0])
  }
}

function openDownloadModal() {
  if (!hasDownload.value) return
  downloadModalOpen.value = true
}

function closeDownloadModal() {
  downloadModalOpen.value = false
}

function confirmDownload() {
  const release = selected.value
  const url = String(release?.downloadUrl || '').trim()
  if (!url) {
    closeDownloadModal()
    return
  }
  const link = document.createElement('a')
  link.href = url
  if (release.downloadFileName) link.download = release.downloadFileName
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  closeDownloadModal()
}

function onDownloadModalKeydown(event) {
  if (event.key === 'Escape' && downloadModalOpen.value) closeDownloadModal()
}

watch(downloadModalOpen, (open) => {
  if (open) window.addEventListener('keydown', onDownloadModalKeydown)
  else window.removeEventListener('keydown', onDownloadModalKeydown)
})
onUnmounted(() => window.removeEventListener('keydown', onDownloadModalKeydown))

function applyRouteVersion() {
  const version = String(route.query.version || '')
  if (!version) return
  const index = releases.findIndex((item) => item.version === version)
  if (index >= 0) {
    selectedIndex.value = index
    resetDetailFilters()
    const target = releases[index]
    if (releaseFilter.value !== 'all' && releaseFilter.value !== filterForRelease(target)) {
      releaseFilter.value = filterForRelease(target)
    }
  }
}

watch(releaseFilter, (value) => {
  try {
    window.localStorage.setItem(RELEASE_FILTER_CACHE_KEY, value)
  } catch {
    // 浏览器禁用存储时忽略
  }
})
watch(filteredReleases, ensureSelectionVisible)
watch(() => route.query.version, applyRouteVersion)
watch(
  () => siteReleases.loaded,
  (loaded) => {
    if (loaded) {
      applyRouteVersion()
      ensureSelectionVisible()
    }
  }
)
watch(
  () => releases.length,
  (length) => {
    if (selectedIndex.value >= length) selectedIndex.value = 0
  }
)
onMounted(() => {
  applyRouteVersion()
  ensureSelectionVisible()
})
</script>

<template>
  <div class="log-page">
    <div class="log-shell">
      <aside class="log-side">
        <div class="log-side-top">
          <div class="log-filter" role="tablist" aria-label="版本类型筛选">
            <button
              v-for="item in RELEASE_FILTERS"
              :key="item.value"
              class="log-filter-btn"
              :class="{ active: releaseFilter === item.value }"
              type="button"
              role="tab"
              :aria-selected="releaseFilter === item.value"
              @click="setReleaseFilter(item.value)"
            >{{ item.label }}</button>
          </div>
          <div class="log-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input v-model="keyword" type="search" placeholder="搜索版本或更新内容…" aria-label="搜索版本或更新内容" />
            <button v-if="keyword" type="button" aria-label="清空搜索" @click="keyword = ''">×</button>
          </div>
          <div class="log-side-meta">
            <span>{{ filteredReleases.length }} 个版本</span>
            <a class="log-rss" :href="RSS_URL" target="_blank" rel="noopener noreferrer" title="RSS 订阅版本更新">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M5 19a1 1 0 1 0 2 0 1 1 0 0 0-2 0M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14" />
              </svg>
              RSS 订阅
            </a>
          </div>
        </div>
        <div class="log-version-list">
          <button
            v-for="release in filteredReleases"
            :key="release.version"
            class="log-version"
            :class="{ active: release.version === selected.version }"
            type="button"
            @click="selectRelease(release)"
          >
            <span class="version-row">
              <span class="version mono">{{ release.version }}</span>
              <span v-if="release.current" class="badge current">最新</span>
              <span class="badge">{{ release.status }}</span>
            </span>
            <span class="version-date mono">{{ release.date }}</span>
          </button>
          <div v-if="!filteredReleases.length" class="log-filter-empty">暂无符合条件的版本</div>
        </div>
      </aside>

      <div class="log-detail">
        <transition name="detail" mode="out-in">
          <div :key="selected.version" class="detail-inner">
            <div class="detail-labels">
              <span class="status-title" :class="{ beta: selected.status === 'BETA测试版', alpha: selected.status === 'Alpha测试版' }">{{ selected.status }}</span>
              <span class="status-divider"></span>
              <div class="type-filters" role="tablist" aria-label="更新条目类型筛选">
                <button
                  v-for="filter in RELEASE_ITEM_TYPES"
                  :key="filter.value"
                  class="label"
                  :class="[filter.className, { active: itemType === filter.value }]"
                  type="button"
                  role="tab"
                  :aria-selected="itemType === filter.value"
                  @click="setItemType(filter.value)"
                >
                  {{ filter.label }}
                  <em>{{ typeCounts[filter.value] ?? 0 }}</em>
                </button>
              </div>
              <button v-if="hasDownload" class="log-download-btn" type="button" @click="openDownloadModal">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M8 2v8M4.5 6.8L8 10.3l3.5-3.5M2.5 13.5h11" />
                </svg>
                下载
              </button>
            </div>

            <div class="detail-head">
              <span class="detail-version mono">{{ selected.version }}</span>
              <span v-if="selected.current" class="badge current">最新</span>
              <span class="detail-date mono">{{ selected.date }}</span>
              <span class="detail-count">{{ visibleItems.length }} / {{ selected.items.length }} 条</span>
              <span v-if="keyword || itemType !== 'all'" class="detail-active-filter">
                {{ keyword ? `关键词：${keyword}` : '' }}{{ keyword && itemType !== 'all' ? ' · ' : '' }}{{ itemType !== 'all' ? `类型：${RELEASE_ITEM_TYPES.find((item) => item.value === itemType)?.label || itemType}` : '' }}
                <button type="button" aria-label="清空筛选" @click="resetDetailFilters">×</button>
              </span>
            </div>

            <ul v-if="visibleItems.length" class="detail-list">
              <li v-for="item in visibleItems" :key="item.text">
                <span class="bullet" :class="item.type"></span>
                <span class="item-text">{{ item.text }}</span>
              </li>
            </ul>
            <div v-else class="detail-empty">
              <template v-if="filteredReleases.length === 0">没有找到符合条件的版本，试试更换关键词或版本状态筛选。</template>
              <template v-else>没有找到匹配的更新条目，试试清空关键词或切换条目类型。</template>
              <button v-if="keyword || itemType !== 'all'" class="detail-reset-btn" type="button" @click="resetDetailFilters">清空关键词与类型筛选</button>
            </div>
          </div>
        </transition>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="downloadModalOpen" class="download-mask" @click.self="closeDownloadModal">
        <div class="download-modal" role="dialog" aria-modal="true" aria-label="下载确认">
          <div class="download-modal-icon">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M8 2v8M4.5 6.8L8 10.3l3.5-3.5M2.5 13.5h11" />
            </svg>
          </div>
          <h3 class="download-modal-title">即将开始下载ToAS工具箱 {{ selected.version }}版本</h3>
          <p v-if="downloadWarning" class="download-modal-warning">{{ downloadWarning }}</p>
          <div class="download-modal-actions">
            <button class="modal-btn ghost" type="button" @click="closeDownloadModal">取消</button>
            <button class="modal-btn primary" type="button" @click="confirmDownload">确认开始下载</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.log-page {
  padding: calc(var(--nav-height) + 20px) 24px 20px;
  height: 100vh;
}

.log-shell {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
}

/* 左侧版本列表（固定高度，内部滚动） */
.log-side {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--border);
  background: var(--bg-soft);
  overflow: hidden;
}

.log-side-top {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft);
}

.log-filter {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}

.log-search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  transition: border-color var(--transition), box-shadow var(--transition);
}

.log-search:focus-within {
  border-color: rgba(47, 111, 237, 0.5);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.12);
}

.log-search svg {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--text-3);
}

.log-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
}

.log-search button {
  flex: none;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-3);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.log-search button:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.log-side-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--text-3);
  font-size: 11.5px;
}

.log-rss {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff;
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 600;
  transition: background var(--transition), border-color var(--transition);
}

.log-rss svg {
  width: 12px;
  height: 12px;
}

.log-rss:hover {
  background: var(--primary-soft);
  border-color: rgba(47, 111, 237, 0.4);
}

.log-filter-btn {
  height: 32px;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--transition), background var(--transition), border-color var(--transition), box-shadow var(--transition);
}

.log-filter-btn:hover {
  color: var(--text);
  background: var(--panel);
}

.log-filter-btn.active {
  border-color: var(--primary);
  background: var(--primary);
  color: #fff;
  box-shadow: 0 2px 8px rgba(47, 111, 237, 0.22);
}

.log-version-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px 12px;
  overflow-y: auto;
}

.log-filter-empty {
  padding: 24px 8px;
  text-align: center;
  color: var(--text-3);
  font-size: 12.5px;
}

.log-version {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition);
}

.version-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.log-version:hover {
  border-color: var(--border-strong);
}

.log-version.active {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.version {
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--text);
}

.log-version.active .version {
  color: var(--primary);
}

.version-date {
  color: var(--text-3);
  font-size: 12px;
}

.badge.current {
  background: var(--primary);
  color: #fff;
}

/* 右侧详情（固定高度，内部滚动） */
.log-detail {
  min-height: 0;
  overflow-y: auto;
  padding: 24px 26px;
}

.detail-labels {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.type-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.status-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--primary);
  letter-spacing: 0.2px;
}

.status-title.beta {
  color: #b8791a;
}

.status-title.alpha {
  color: #c0504d;
}

.status-divider {
  width: 1px;
  height: 14px;
  background: var(--border-strong);
}

.label {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text-2);
  background: var(--bg-soft);
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), color var(--transition), opacity var(--transition);
}

.label:hover {
  border-color: var(--border-strong);
}

.label em {
  margin-left: 4px;
  font-style: normal;
  font-size: 10.5px;
  opacity: 0.75;
}

.label.active {
  box-shadow: 0 0 0 2px currentColor inset;
  opacity: 0.9;
}

.label.fix {
  color: #e05252;
  border-color: rgba(224, 82, 82, 0.35);
  background: rgba(224, 82, 82, 0.1);
}

.label.feat {
  color: var(--primary);
  border-color: rgba(64, 158, 255, 0.35);
  background: rgba(64, 158, 255, 0.1);
}

.label.improve {
  color: #16a34a;
  border-color: rgba(22, 163, 74, 0.35);
  background: rgba(22, 163, 74, 0.1);
}

.label.docs {
  color: #b8791a;
  border-color: rgba(184, 121, 26, 0.35);
  background: rgba(184, 121, 26, 0.1);
}

.label.other {
  color: var(--text-2);
  border-color: var(--border-strong);
  background: var(--bg-soft);
}

.label.major {
  color: #b8791a;
  border-color: rgba(184, 121, 26, 0.35);
  background: rgba(184, 121, 26, 0.1);
}

.log-download-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid var(--primary);
  border-radius: 7px;
  background: var(--primary);
  color: #fff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition), border-color var(--transition), transform var(--transition), box-shadow var(--transition);
}

.log-download-btn svg {
  width: 13px;
  height: 13px;
}

.log-download-btn:hover {
  background: var(--primary-dark);
  border-color: var(--primary-dark);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(47, 111, 237, 0.25);
}

.log-download-btn:active {
  transform: translateY(0);
}

.download-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(4px);
}

.download-modal {
  width: min(430px, 100%);
  padding: 26px 24px 22px;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.28);
  text-align: center;
  animation: download-modal-in 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes download-modal-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.download-modal-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  margin: 0 auto 14px;
  border-radius: 50%;
  background: var(--primary-soft);
  color: var(--primary);
}

.download-modal-icon svg {
  width: 22px;
  height: 22px;
}

.download-modal-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text);
}

.download-modal-warning {
  margin-top: 10px;
  color: #dc2626;
  font-size: 13px;
  line-height: 1.6;
}

.download-modal-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 20px;
}

.modal-btn {
  min-width: 108px;
  height: 36px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: #fff;
  color: var(--text-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--transition), border-color var(--transition), color var(--transition), transform var(--transition);
}

.modal-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.modal-btn.primary {
  border-color: var(--primary);
  background: var(--primary);
  color: #fff;
}

.modal-btn.primary:hover {
  background: var(--primary-dark);
  border-color: var(--primary-dark);
  color: #fff;
  transform: translateY(-1px);
}

.detail-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  row-gap: 10px;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

.detail-version {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--primary);
}

.detail-date {
  color: var(--text-3);
  font-size: 13px;
}

.detail-count {
  margin-left: auto;
  color: var(--text-3);
  font-size: 12px;
  white-space: nowrap;
}

.detail-active-filter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 4px 2px 9px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
  word-break: break-all;
}

.detail-active-filter button {
  flex: none;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--primary);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}

.detail-active-filter button:hover {
  background: rgba(47, 111, 237, 0.12);
}

.detail-empty {
  padding: 28px 0;
  text-align: center;
  color: var(--text-3);
  font-size: 13px;
  line-height: 1.8;
}

.detail-reset-btn {
  display: inline-flex;
  align-items: center;
  height: 30px;
  margin-top: 10px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: #fff;
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition);
}

.detail-reset-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.detail-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.detail-list li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.75;
}

.bullet {
  flex: 0 0 auto;
  margin-top: 9px;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--primary);
}

.bullet.fix {
  background: #e05252;
}

.bullet.improve {
  background: #16a34a;
}

.bullet.docs {
  background: #b8791a;
}

.bullet.other {
  background: var(--text-3);
}

.item-text {
  flex: 1 1 auto;
  min-width: 0;
}

/* 切换动画 */
.detail-enter-active,
.detail-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.detail-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.detail-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 720px) {
  .log-page {
    padding: calc(var(--nav-height) + 12px) 12px 12px;
  }

  .log-shell {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100%;
  }

  .log-side {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .log-side-top {
    gap: 8px;
    padding: 10px 10px 8px;
  }

  .log-version-list {
    flex-direction: row;
    gap: 6px;
    padding: 8px 10px 10px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .log-version {
    flex: 0 0 auto;
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
  }

  .log-detail {
    padding: 18px 16px;
  }

  .detail-labels {
    gap: 6px;
    margin-bottom: 10px;
  }

  .log-download-btn {
    margin-left: 0;
  }

  .detail-count {
    margin-left: auto;
  }
}

@media (max-width: 480px) {
  .log-page {
    padding: calc(var(--nav-height) + 8px) 8px 8px;
  }

  .log-shell {
    border-radius: 10px;
  }

  .log-version-list {
    padding: 6px 8px 8px;
  }

  .log-version {
    padding: 9px 11px;
  }

  .log-detail {
    padding: 14px 12px;
  }

  .detail-version {
    font-size: 19px;
  }

  .detail-date {
    font-size: 12px;
  }

  .detail-head {
    gap: 8px;
    padding-bottom: 12px;
    margin-bottom: 12px;
  }

  .detail-list li {
    gap: 9px;
    font-size: 13px;
    line-height: 1.7;
  }

  .label {
    padding: 2px 8px;
    font-size: 11.5px;
  }
}
</style>
