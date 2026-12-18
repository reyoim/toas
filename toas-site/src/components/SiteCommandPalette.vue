<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { siteRelease, HOME_SECTIONS, TOOLS } from '../data/site'

const props = defineProps({
  open: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])
const router = useRouter()

const query = ref('')
const activeIndex = ref(0)
const inputRef = ref(null)
const listRef = ref(null)

const pages = [
  { title: '首页', desc: '产品总览与功能预览', tag: '页面', to: '/' },
  { title: '下载中心', desc: '获取最新 Windows 安装包', tag: '页面', to: '/download' },
  { title: '技术实现', desc: '各功能使用的技术与实现流程', tag: '页面', to: '/tech' },
  { title: '版本日志', desc: '查看全部版本更新记录', tag: '页面', to: '/changelog' },
  { title: '关于项目', desc: '运行环境、技术栈与开源许可', tag: '页面', to: '/about' }
]

const groups = computed(() => {
  const tokens = String(query.value || '').toLowerCase().split(/\s+/).filter(Boolean)
  const match = (text) => !tokens.length || tokens.every((token) => text.toLowerCase().includes(token))

  const pageItems = pages
    .filter((item) => match(`${item.title} ${item.desc} 页面`))
    .map((item) => ({ ...item, key: `page-${item.to}`, kind: 'page' }))

  const sectionItems = HOME_SECTIONS.filter((item) =>
    match(`${item.label} ${item.desc} 首页 功能 导览`)
  ).map((item) => ({
    key: `section-${item.index}`,
    kind: 'section',
    tag: '首页导览',
    title: item.label,
    desc: item.desc,
    to: { path: '/', query: { page: String(item.index) } }
  }))

  const toolItems = TOOLS.filter((tool) =>
    match(`${tool.name} ${tool.desc} 实用工具 工具`)
  ).map((tool) => ({
    key: `tool-${tool.id}`,
    kind: 'tool',
    tag: '实用工具',
    title: tool.name,
    desc: tool.desc,
    to: { path: '/', query: { page: '5', tool: tool.id } }
  }))

  const logItems = siteRelease.items
    .slice(0, 8)
    .filter((item) => match(`${item.text} ${siteRelease.version} 更新 版本 亮点`))
    .map((item, index) => ({
      key: `log-${index}`,
      kind: 'log',
      tag: item.type === 'fix' ? '修复' : '更新',
      title: item.text,
      desc: `版本 ${siteRelease.version} 更新内容`,
      to: { path: '/changelog', query: { version: siteRelease.version } }
    }))

  return [
    { label: '页面', items: pageItems },
    { label: '首页导览', items: sectionItems },
    { label: '实用工具', items: toolItems },
    { label: '版本动态', items: logItems }
  ].filter((group) => group.items.length)
})

const flatItems = computed(() => groups.value.flatMap((group) => group.items))

watch(
  () => props.open,
  (value) => {
    if (!value) return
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
              placeholder="搜索页面、首页功能、实用工具或版本更新…"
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
  }

  .sp-footer {
    display: none;
  }
}
</style>
