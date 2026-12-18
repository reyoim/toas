<script>
import { TOOLS } from '../utils/tools'
import { NAV_PAGES, QUICK_ACTIONS } from '../utils/navigation'
import { filterSearchItems } from '../utils/search'

export default {
  name: 'CommandPaletteModal',
  props: {
    open: { type: Boolean, default: false },
    events: { type: Array, default: () => [] },
    openHotkey: { type: String, default: '' }
  },
  emits: ['close', 'run'],
  data() {
    return {
      query: '',
      activeIndex: 0
    }
  },
  computed: {
    groups() {
      const query = this.query
      const pages = filterSearchItems(NAV_PAGES, query, (item) => [
        { text: item.title, weight: 3 },
        { text: item.sub, weight: 1.5 },
        { text: item.badge, weight: 1 },
        { text: item.keywords, weight: 2.2 },
        { text: '页面 功能', weight: 0.4 }
      ]).map((item) => ({
        ...item,
        type: 'page',
        key: `page-${item.id}`
      }))
      const tools = filterSearchItems(TOOLS, query, (tool) => [
        { text: tool.name, weight: 3 },
        { text: tool.desc, weight: 1.5 },
        { text: tool.badge, weight: 1 },
        { text: Array.isArray(tool.keywords) ? tool.keywords.join(' ') : tool.keywords, weight: 2.2 },
        { text: '工具 实用工具', weight: 0.4 }
      ]).map((tool) => ({
        key: `tool-${tool.id}`,
        id: tool.id,
        title: tool.name,
        sub: tool.desc,
        badge: tool.badge,
        action: 'openTools',
        toolQuery: { tool: tool.id },
        type: 'tool'
      }))
      const actions = filterSearchItems(QUICK_ACTIONS, query, (item) => [
        { text: item.title, weight: 3 },
        { text: item.sub, weight: 1.5 },
        { text: item.badge, weight: 1 },
        { text: item.keywords, weight: 2.2 },
        { text: '快捷动作 动作', weight: 0.4 }
      ]).map((item) => ({
        ...item,
        type: 'action',
        key: `action-${item.id}`
      }))
      const eventItems = filterSearchItems(this.events, query, (event) => [
        { text: event.title || '未命名事件', weight: 3 },
        { text: `${event.time || ''} ${event.frequency || 'daily'}`, weight: 1.2 },
        { text: '事件', weight: 0.4 }
      ])
        .slice(0, 20)
        .map((event) => ({
          key: `event-${event.id}`,
          id: event.id,
          title: event.title || '未命名事件',
          sub: `${event.time || ''} · ${event.frequency || 'daily'}`,
          badge: '事件',
          type: 'event',
          event
        }))
      return [
        { label: '页面', items: pages },
        { label: '实用工具', items: tools },
        { label: '事件', items: eventItems },
        { label: '快捷动作', items: actions }
      ].filter((group) => group.items.length)
    },
    flatItems() {
      return this.groups.flatMap((group) => group.items)
    }
  },
  watch: {
    open(value) {
      if (value) {
        this.query = ''
        this.activeIndex = 0
        this.$nextTick(() => this.$refs.searchInput?.focus())
      }
    },
    flatItems() {
      if (this.activeIndex >= this.flatItems.length) this.activeIndex = 0
    }
  },
  methods: {
    move(step) {
      const total = this.flatItems.length
      if (!total) return
      this.activeIndex = (this.activeIndex + step + total) % total
      this.$nextTick(() => {
        const el = this.$refs.list?.querySelector('.palette-item.active')
        el?.scrollIntoView({ block: 'nearest' })
      })
    },
    select(item) {
      if (!item) return
      this.$emit('run', item)
      this.$emit('close')
    },
    onKeydown(event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        this.move(1)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        this.move(-1)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        this.select(this.flatItems[this.activeIndex])
      } else if (event.key === 'Escape') {
        event.preventDefault()
        this.$emit('close')
      }
    },
    itemIndex(item) {
      return this.flatItems.findIndex((entry) => entry.key === item.key)
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="open" class="palette-mask" @mousedown.self="$emit('close')">
        <div class="palette-panel" @keydown="onKeydown">
          <div class="palette-search">
            <span class="palette-icon">⌕</span>
            <input
              ref="searchInput"
              v-model="query"
              class="palette-input"
              type="text"
              placeholder="搜索页面、事件、工具或快捷动作…"
              @input="activeIndex = 0"
            />
            <kbd class="palette-kbd">Esc</kbd>
          </div>
          <div ref="list" class="palette-list scroll-area">
            <div v-if="!flatItems.length" class="palette-empty">没有找到匹配项</div>
            <template v-for="group in groups" :key="group.label">
              <div class="palette-group-label">{{ group.label }}</div>
              <button
                v-for="item in group.items"
                :key="item.key"
                class="palette-item"
                :class="{ active: itemIndex(item) === activeIndex }"
                type="button"
                @mouseenter="activeIndex = itemIndex(item)"
                @click="select(item)"
              >
                <span class="palette-badge">{{ item.badge }}</span>
                <span class="palette-info">
                  <span class="palette-title">{{ item.title }}</span>
                  <span class="palette-sub truncate">{{ item.sub }}</span>
                </span>
                <span class="palette-enter">↵</span>
              </button>
            </template>
          </div>
          <div class="palette-footer">
            <span>↑↓ 选择</span>
            <span>Enter 打开</span>
            <span>Ctrl + K 随时呼出</span>
            <span v-if="openHotkey" class="muted">{{ openHotkey }}</span>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.palette-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(12, 20, 32, 0.42);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 12vh;
}

.palette-panel {
  width: min(620px, 92vw);
  max-height: 68vh;
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--border-strong, #d8dee8);
  border-radius: 14px;
  box-shadow: 0 24px 80px rgba(10, 24, 48, 0.28);
  overflow: hidden;
}

.palette-search {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}

.palette-icon {
  font-size: 18px;
  color: var(--text-3);
}

.palette-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
}

.palette-kbd {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--border);
  color: var(--text-3);
  font-family: inherit;
}

.palette-list {
  flex: 1;
  min-height: 120px;
  overflow: auto;
  padding: 6px 8px 10px;
}

.palette-group-label {
  padding: 8px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-3);
  letter-spacing: 0.4px;
}

.palette-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: none;
  border-radius: 9px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: inherit;
}

.palette-item.active {
  background: var(--primary-soft, rgba(47, 111, 237, 0.12));
}

.palette-badge {
  flex: none;
  min-width: 36px;
  height: 26px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: var(--primary-soft, rgba(47, 111, 237, 0.12));
  color: var(--primary, #2f6fed);
  font-size: 11px;
  font-weight: 600;
}

.palette-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.palette-title {
  font-size: 13px;
  font-weight: 600;
}

.palette-sub {
  font-size: 11px;
  color: var(--text-2);
}

.palette-enter {
  flex: none;
  font-size: 11px;
  color: var(--text-3);
  opacity: 0;
}

.palette-item.active .palette-enter {
  opacity: 1;
}

.palette-empty {
  padding: 26px;
  text-align: center;
  font-size: 12px;
  color: var(--text-2);
}

.palette-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 14px;
  border-top: 1px solid var(--border);
  background: var(--panel-soft, #f7f9fc);
  font-size: 11px;
  color: var(--text-3);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 140ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
