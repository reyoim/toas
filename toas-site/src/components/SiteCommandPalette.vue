<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { siteRelease, siteReleases, HOME_SECTIONS, TOOLS, releaseItemTypeMeta } from '../data/site'
import { fetchTechFeatures } from '../api/site'
import { FALLBACK_TECH_FEATURES } from '../data/fallbackTech'
import { filterSearchItems } from '../utils/search'

const props = defineProps({
  open: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])
const router = useRouter()

const query = ref('')
const activeIndex = ref(0)
const inputRef = ref(null)
const listRef = ref(null)
const techFeatures = ref(FALLBACK_TECH_FEATURES.map(normalizeTechFeature))
let techLoaded = false

function normalizeTechFeature(raw, index) {
  const rawStack = raw?.techStack ?? raw?.tech_stack ?? []
  const rawSteps = raw?.flowSteps ?? raw?.flow_steps ?? []
  const techStack = Array.isArray(rawStack)
    ? rawStack.map((item) => String(item || '').trim()).filter(Boolean)
    : String(rawStack || '').split(/[\r\n|]+/).map((item) => item.trim()).filter(Boolean)
  const flowSteps = (Array.isArray(rawSteps) ? rawSteps : [])
    .map((step) => ({
      title: String(step?.title || '').trim(),
      description: String(step?.description ?? step?.desc ?? '').trim()
    }))
    .filter((step) => step.title || step.description)
  return {
    featureKey: String(raw?.featureKey || raw?.feature_key || `feature-${index}`),
    featureName: String(raw?.featureName || raw?.feature_name || '未命名功能'),
    tagline: String(raw?.tagline || '').trim(),
    description: String(raw?.description || '').trim(),
    techStack,
    flowSteps
  }
}

async function ensureTechFeatures() {
  if (techLoaded) return
  techLoaded = true
  try {
    const list = await fetchTechFeatures()
    if (Array.isArray(list) && list.length) {
      techFeatures.value = list.map(normalizeTechFeature)
    }
  } catch {
    // 接口失败时保留内置技术说明
  }
}

const pages = computed(() =>
  router
    .getRoutes()
    .filter((route) => route.meta?.search)
    .map((route) => ({
      key: `page-${route.name}`,
      kind: 'page',
      tag: route.meta.search.badge || '页面',
      title: route.meta.search.title,
      desc: route.meta.search.desc,
      keywords: route.meta.search.keywords,
      order: Number(route.meta.search.order ?? 99),
      to: route.path
    }))
    .sort((left, right) => left.order - right.order)
)

const releaseEntries = computed(() => {
  const list = []
  for (const release of siteReleases.list) {
    for (const item of release.items || []) {
      list.push({
        key: `log-${release.version}-${list.length}`,
        kind: 'log',
        tag: releaseItemTypeMeta(item.type).label,
        title: item.text,
        desc: `版本 ${release.version} 更新内容`,
        keywords: `${release.version} ${releaseItemTypeMeta(item.type).label} 更新 版本 日志`,
        to: { path: '/changelog', query: { version: release.version } }
      })
    }
  }
  return list
})

const groups = computed(() => {
  const pageItems = filterSearchItems(pages.value, query.value, (item) => [
    { text: item.title, weight: 3 },
    { text: item.desc, weight: 1.5 },
    { text: item.tag, weight: 1 },
    { text: item.keywords, weight: 2.2 },
    { text: '页面', weight: 0.4 }
  ])

  const sectionItems = filterSearchItems(HOME_SECTIONS, query.value, (item) => [
    { text: item.label, weight: 3 },
    { text: item.desc, weight: 1.5 },
    { text: item.keywords, weight: 2.2 },
    { text: '首页 功能 导览', weight: 0.4 }
  ]).map((item) => ({
    key: `section-${item.index}`,
    kind: 'section',
    tag: '首页导览',
    title: item.label,
    desc: item.desc,
    to: { path: '/', query: { page: String(item.index) } }
  }))

  const toolItems = filterSearchItems(TOOLS, query.value, (tool) => [
    { text: tool.name, weight: 3 },
    { text: tool.desc, weight: 1.5 },
    { text: '实用工具 工具', weight: 0.4 }
  ]).map((tool) => ({
    key: `tool-${tool.id}`,
    kind: 'tool',
    tag: '实用工具',
    title: tool.name,
    desc: tool.desc,
    to: { path: '/', query: { page: '8', tool: tool.id } }
  }))

  const techItems = filterSearchItems(techFeatures.value, query.value, (item) => [
    { text: item.featureName, weight: 3 },
    { text: item.tagline, weight: 1.6 },
    { text: item.description, weight: 1.4 },
    { text: item.techStack.join(' '), weight: 2.2 },
    { text: item.flowSteps.flatMap((step) => [step.title, step.description]).join(' '), weight: 1.2 },
    { text: '技术实现 技术 实现 流程', weight: 0.4 }
  ]).map((item) => ({
    key: `tech-${item.featureKey}`,
    kind: 'tech',
    tag: '技术实现',
    title: item.featureName,
    desc: item.tagline || item.description || '查看技术栈与实现流程',
    to: { path: '/tech', query: { feature: item.featureKey } }
  }))

  const logItems = filterSearchItems(releaseEntries.value, query.value, (item) => [
    { text: item.title, weight: 3 },
    { text: item.desc, weight: 1.4 },
    { text: item.keywords, weight: 2 },
    { text: '版本 更新 日志 亮点', weight: 0.4 }
  ])
    .slice(0, 20)
    .map((item) => ({
      ...item,
      key: item.key
    }))

  return [
    { label: '页面', items: pageItems },
    { label: '首页导览', items: sectionItems },
    { label: '实用工具', items: toolItems },
    { label: '技术实现', items: techItems },
    { label: '版本动态', items: logItems }
  ].filter((group) => group.items.length)
})

const flatItems = computed(() => groups.value.flatMap((group) => group.items))

watch(
  () => props.open,
  (value) => {
    if (!value) return
    ensureTechFeatures()
    query.value = ''
    activeIndex.value = 0
    nextTick(() => inputRef.value?.focus())
  }
)

watch(flatItems, () => {
  if (activeIndex.value >= flatItems.value.length) activeIndex.value = 0
})

function itemIndex(item) {
  return flatItems.value.findIndex((entry) => entry.key === item.key)
}

function move(step) {
  const total = flatItems.value.length
  if (!total) return
  activeIndex.value = (activeIndex.value + step + total) % total
  nextTick(() => {
    listRef.value?.querySelector('.sp-item.active')?.scrollIntoView({ block: 'nearest' })
  })
}

function select(item) {
  if (!item) return
  emit('close')
  router.push(item.to)
}

function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    select(flatItems.value[activeIndex.value])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <transition name="sp-fade">
      <div v-if="open" class="sp-mask" @mousedown.self="$emit('close')">
        <div class="sp-panel" role="dialog" aria-label="站内搜索" @keydown="onKeydown">
          <div class="sp-search">
            <svg class="sp-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref="inputRef"
              v-model="query"
              class="sp-input"
              type="text"
              placeholder="搜索页面、首页功能、工具、技术实现或版本更新…"
              @input="activeIndex = 0"
            />
            <kbd class="sp-kbd">Esc</kbd>
          </div>

          <div ref="listRef" class="sp-list">
            <div v-if="!flatItems.length" class="sp-empty">没有找到匹配内容，换个关键词试试</div>
            <template v-for="group in groups" :key="group.label">
              <div class="sp-group-label">{{ group.label }}</div>
              <button
                v-for="item in group.items"
                :key="item.key"
                class="sp-item"
                :class="{ active: itemIndex(item) === activeIndex }"
                type="button"
                @mouseenter="activeIndex = itemIndex(item)"
                @click="select(item)"
              >
                <span class="sp-tag">{{ item.tag }}</span>
                <span class="sp-info">
                  <span class="sp-title">{{ item.title }}</span>
                  <span class="sp-desc">{{ item.desc }}</span>
                </span>
                <span class="sp-enter">↵</span>
              </button>
            </template>
          </div>

          <div class="sp-footer">
            <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
            <span><kbd>Enter</kbd> 打开</span>
            <span><kbd>Esc</kbd> 关闭</span>
            <span class="sp-footer-brand">ToAS工具箱 · {{ siteRelease.version }}</span>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.sp-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 12vh;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(5px);
}

.sp-panel {
  width: min(620px, calc(100vw - 32px));
  max-height: 68vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 28px 80px rgba(15, 23, 42, 0.26);
}

.sp-search {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--border);
}

.sp-search-icon {
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--text-3);
}

.sp-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 15px;
  color: var(--text);
}

.sp-kbd,
.sp-footer kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 5px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--bg-soft);
  color: var(--text-3);
  font-family: inherit;
  font-size: 10.5px;
}

.sp-list {
  flex: 1;
  min-height: 140px;
  overflow-y: auto;
  padding: 6px 8px 10px;
}

.sp-group-label {
  padding: 9px 10px 4px;
  color: var(--text-3);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.5px;
}

.sp-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border: none;
  border-radius: 9px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.sp-item.active {
  background: var(--primary-soft);
}

.sp-tag {
  flex: none;
  min-width: 54px;
  height: 24px;
  padding: 0 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 600;
}

.sp-item.active .sp-tag {
  background: #fff;
  color: var(--primary);
}

.sp-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sp-title {
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sp-desc {
  color: var(--text-3);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sp-enter {
  flex: none;
  color: var(--primary);
  font-size: 13px;
  opacity: 0;
}

.sp-item.active .sp-enter {
  opacity: 1;
}

.sp-empty {
  padding: 36px 20px;
  text-align: center;
  color: var(--text-3);
  font-size: 13px;
}

.sp-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 9px 16px;
  border-top: 1px solid var(--border);
  background: var(--panel-soft);
  color: var(--text-3);
  font-size: 11.5px;
}

.sp-footer span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sp-footer-brand {
  margin-left: auto;
  color: var(--text-3);
}

.sp-fade-enter-active,
.sp-fade-leave-active {
  transition: opacity 150ms ease;
}

.sp-fade-enter-active .sp-panel,
.sp-fade-leave-active .sp-panel {
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease;
}

.sp-fade-enter-from,
.sp-fade-leave-to {
  opacity: 0;
}

.sp-fade-enter-from .sp-panel {
  transform: translateY(-10px) scale(0.985);
}

@media (max-width: 640px) {
  .sp-mask {
    padding-top: 8vh;
    padding-left: 8px;
    padding-right: 8px;
  }

  .sp-panel {
    width: calc(100vw - 16px);
    max-height: 78vh;
  }

  .sp-footer {
    display: none;
  }

  .sp-tag {
    min-width: 46px;
    padding: 0 5px;
  }
}
</style>
