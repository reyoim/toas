<script>
export default {
  name: 'DayEventsModal',
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    events: { type: Array, default: () => [] }
  },
  emits: ['update:open', 'add', 'edit'],
  methods: {
    close() {
      this.$emit('update:open', false)
    },
    frequencyLabel(event) {
      if (event.frequency === 'daily') return '每日'
      if (event.frequency === 'weekly') return '每周'
      if (event.frequency === 'once') return '一次'
      return '指定日期'
    }
  }
}
</script>

<template>
  <transition name="fade">
    <div v-if="open" class="modal-mask">
      <div class="modal">
        <div class="modal-header">
          <span>{{ title || '当日事件' }}</span>
          <div class="row">
            <button class="btn sm primary" type="button" @click="$emit('add')">新增事件</button>
            <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="!events.length" class="empty">当日暂无事件</div>
          <ul v-else class="event-list">
            <li v-for="event in events" :key="event.id" class="event-item">
              <span class="event-time mono">{{ event.time }}</span>
              <div class="event-main">
                <div class="event-title">{{ event.title }}</div>
                <div class="event-meta">
                  <span>{{ frequencyLabel(event) }}</span>
                  <span v-if="event.triggerMode === 'click'">点击触发</span>
                  <span v-else-if="event.triggerMode === 'both'">定时 + 点击</span>
                  <span v-else>定时触发</span>
                </div>
              </div>
              <button class="btn sm" type="button" @click="$emit('edit', event)">编辑</button>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.event-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.event-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 9px;
  transition: border-color var(--transition), background var(--transition);
}

.event-item:hover {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--panel-soft);
}

.event-time {
  font-size: 13px;
  color: var(--primary);
  flex: none;
}

.event-main {
  flex: 1;
  min-width: 0;
}

.event-title {
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-meta {
  display: flex;
  gap: 10px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-2);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 180ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
