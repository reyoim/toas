<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { siteReleases } from '../data/site'

const TYPE_LABEL = {
  feat: '功能迭代',
  fix: 'BUG修复'
}

const TYPE_ORDER = {
  feat: 0,
  fix: 1
}

const releases = siteReleases.list
const RELEASE_FILTER_CACHE_KEY = 'toas:changelog:release-filter'
const RELEASE_FILTERS = [
  { value: 'all', label: '全部' },
  { value: 'stable', label: '正式版' },
  { value: 'beta', label: '测试版' }
]
const LABEL_CLASS = {
  功能迭代: 'feat',
  BUG修复: 'fix'
}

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
const activeFilter = ref('')
const keyword = ref('')
const selected = computed(() => releases[selectedIndex.value] || releases[0] || { version: '', date: '', status: '', current: false, downloadUrl: '', downloadFileName: '', items: [] })
const filteredReleases = computed(() => {
  if (releaseFilter.value === 'stable') return releases.filter(isStableRelease)
  if (releaseFilter.value === 'beta') return releases.filter((item) => !isStableRelease(item))
  return releases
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

// 版本内存在的分类标签
const labels = computed(() => {
  const present = new Set(selected.value.items.map((item) => TYPE_LABEL[item.type]))
  return Object.values(TYPE_LABEL).filter((label) => present.has(label))
})

// 按分类与关键词筛选，并优先显示功能迭代
const visibleItems = computed(() => {
  const key = String(keyword.value || '').trim().toLowerCase()
  const items = selected.value.items.filter((item) => {
    if (activeFilter.value && TYPE_LABEL[item.type] !== activeFilter.value) return false
    if (key && !item.text.toLowerCase().includes(key)) return false
    return true
  })
  return [...items].sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type])
})

function selectRelease(release) {
  const index = releases.indexOf(release)
  selectedIndex.value = index >= 0 ? index : 0
  activeFilter.value = ''
  keyword.value = ''
  downloadModalOpen.value = false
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

function toggleFilter(label) {
  activeFilter.value = activeFilter.value === label ? '' : label
}

function applyRouteVersion() {
  const version = String(route.query.version || '')
  if (!version) return
  const index = releases.findIndex((item) => item.version === version)
  if (index >= 0) {
    selectedIndex.value = index
    activeFilter.value = ''
    keyword.value = ''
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
              <button
                v-for="label in labels"
                :key="label"
                class="label"
                :class="[LABEL_CLASS[label], { active: activeFilter === label }]"
                type="button"
                @click="toggleFilter(label)"
              >{{ label }}</button>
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
              <div class="detail-search">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input v-model="keyword" type="text" placeholder="搜索本版本更新…" aria-label="搜索本版本更新" />
                <button v-if="keyword" type="button" aria-label="清空搜索" @click="keyword = ''">×</button>
              </div>
            </div>

            <ul v-if="visibleItems.length" class="detail-list">
              <li v-for="item in visibleItems" :key="item.text">
                <span class="bullet" :class="item.type"></span>
                <span class="item-text">{{ item.text }}</span>
              </li>
            </ul>
            <div v-else class="detail-empty">没有找到匹配的更新条目，试试其他关键词或切换分类。</div>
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

.log-filter {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft);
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

.detail-search {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  transition: border-color var(--transition), background var(--transition);
}

.detail-search:focus-within {
  border-color: rgba(47, 111, 237, 0.45);
  background: #fff;
}

.detail-search svg {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--text-3);
}

.detail-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 13px;
}

.detail-search button {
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

.detail-search button:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.detail-empty {
  padding: 28px 0;
  text-align: center;
  color: var(--text-3);
  font-size: 13px;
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
    height: 100%;
  }

  .log-side {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .log-filter {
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
}
</style>
