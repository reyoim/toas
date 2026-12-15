<script>
import { formatEventFrequency, formatTriggerMode, getEventActions } from '../utils/events'

export default {
  name: 'EventsPage',
  props: {
    diaries: { type: Array, default: () => [] }
  },
  emits: ['new-event', 'open-smtp', 'open-detail', 'edit-event', 'remove-event'],
  computed: {
    sortedEvents() {
      return this.diaries.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)))
    }
  },
  methods: {
    formatEventFrequency,
    formatTriggerMode,
    actionCount(event) {
      return getEventActions(event).length
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>事件提醒</h2>
        <div class="desc">支持定时 / 点击触发、提示音、多步骤动作与邮件提醒</div>
      </div>
      <div class="btn-group">
        <button class="btn" type="button" @click="$emit('open-smtp')">邮件配置</button>
        <button class="btn primary" type="button" @click="$emit('new-event')">新增事件</button>
      </div>
    </div>

    <div v-if="!sortedEvents.length" class="card">
      <div class="empty">
        <span>还没有事件</span>
        <button class="btn sm primary" type="button" @click="$emit('new-event')">创建第一个事件</button>
      </div>
    </div>

    <div v-else class="event-grid">
      <article
        v-for="event in sortedEvents"
        :key="event.id"
        class="card hoverable event-card"
        :class="{ disabled: !event.enabled }"
        @click="$emit('open-detail', event)"
      >
        <div class="event-top">
          <div class="event-title truncate" :title="event.title">{{ event.title }}</div>
          <span class="badge" :class="event.enabled ? 'success' : 'danger'">
            {{ event.enabled ? '已启用' : '已结束' }}
          </span>
        </div>

        <div class="event-time mono">{{ event.time }}</div>

        <div class="event-tags">
          <span class="badge">{{ formatEventFrequency(event) }}</span>
          <span class="badge">{{ formatTriggerMode(event.triggerMode) }}</span>
          <span v-if="event.email" class="badge primary">邮件</span>
          <span v-if="event.soundCount" class="badge">提示音 ×{{ event.soundCount }}</span>
        </div>

        <div class="event-foot">
          <span class="muted small">
            {{ actionCount(event) ? `${actionCount(event)} 个动作` : '无附加动作' }}
            <template v-if="event.lastTriggeredAt"> · 最近触发 {{ event.lastTriggeredAt }}</template>
          </span>
          <div class="row" @click.stop>
            <button class="btn sm" type="button" @click="$emit('edit-event', event)">编辑</button>
            <button class="btn sm danger" type="button" @click="$emit('remove-event', event.id)">删除</button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.event-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 14px;
}

.event-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  cursor: pointer;
}

.event-card.disabled {
  opacity: 0.62;
}

.event-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.event-title {
  font-size: 14px;
  font-weight: 600;
  min-width: 0;
}

.event-time {
  font-size: 26px;
  font-weight: 600;
  color: var(--primary);
  line-height: 1;
}

.event-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.event-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 2px;
}

.small {
  font-size: 11px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
