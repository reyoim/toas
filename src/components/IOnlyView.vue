<script>
import IOnlyCard from './IOnlyCard.vue'

export default {
  name: 'IOnlyView',
  components: { IOnlyCard },
  props: {
    fullscreen: { type: Boolean, default: false },
    editMode: { type: Boolean, default: false },
    layoutMessage: { type: String, default: '' },
    layoutDir: { type: String, default: '' },
    layoutFiles: { type: Array, default: () => [] },
    currentLayoutFile: { type: String, default: '' },
    layoutDirty: { type: Boolean, default: false },
    layoutSaving: { type: Boolean, default: false },
    layoutColumns: { type: Array, default: () => [] },
    bottomSlots: { type: Array, default: () => [] },
    layout: { type: Object, required: true },
    slotCommands: { type: Object, default: () => ({}) },
    modeLabel: { type: Function, required: true },
    modeOptions: { type: Function, required: true },
    status: { type: Object, default: null },
    systemUptime: { type: Number, default: null },
    appUptime: { type: Number, default: null },
    diaries: { type: Array, default: () => [] },
    logs: { type: Array, default: () => [] },
    clockTime: { type: String, default: '' },
    clockDate: { type: String, default: '' }
  },
  emits: [
    'change-layout',
    'save-layout',
    'create-layout',
    'import-layout',
    'export-layout',
    'toggle-fullscreen',
    'update-mode',
    'update-commands',
    'show-hardware',
    'open-smtp',
    'add-event',
    'select-day',
    'edit-event',
    'remove-event',
    'click-event'
  ],
  data() {
    return {
      clockSlotHeight: 0,
      topRowEl: null,
      topRowObserver: null
    }
  },
  mounted() {
    this.topRowEl = this.$refs.topRow
    if (!this.topRowEl || typeof ResizeObserver === 'undefined') return
    this.topRowObserver = new ResizeObserver((entries) => {
      const height = entries[0]?.contentRect?.height || 0
      // 时钟卡片固定占上排高度的约 20%，并保留可读的最小高度
      this.clockSlotHeight = Math.max(78, Math.round(height * 0.2))
    })
    this.topRowObserver.observe(this.topRowEl)
  },
  beforeUnmount() {
    this.topRowObserver?.disconnect()
  },
  methods: {
    onChange(event) {
      this.$emit('change-layout', event)
    },
    cardProps(slot) {
      return {
        slotKey: slot.key,
        size: slot.size,
        mode: this.layout[slot.key] || 'empty',
        commands: this.slotCommands?.[slot.key] || [],
        fullscreen: this.fullscreen,
        editMode: this.editMode,
        status: this.status,
        systemUptime: this.systemUptime,
        appUptime: this.appUptime,
        diaries: this.diaries,
        logs: this.logs,
        clockTime: this.clockTime,
        clockDate: this.clockDate,
        modeLabel: this.modeLabel,
        options: this.modeOptions(slot.size)
      }
    },
    // 中上卡片显示时钟时只占上排高度约 20%，其余模式保持自适应
    cardStyle(slot) {
      const mode = this.layout[slot.key] || 'empty'
      if (slot.key === 'centerTop' && mode === 'clock') {
        return {
          flex: '0 0 auto',
          height: this.clockSlotHeight ? `${this.clockSlotHeight}px` : '20%',
          maxHeight: 'none'
        }
      }
      return { flex: slot.flex, maxHeight: slot.maxHeight || 'none' }
    }
  }
}
</script>

<template>
  <div class="ionly" :class="{ fullscreen }">
    <div v-if="editMode" class="layout-toolbar">
      <div class="row wrap">
        <span class="toolbar-label">布局</span>
        <select class="select layout-select" :value="currentLayoutFile" @change="onChange">
          <option v-for="file in layoutFiles" :key="file" :value="file">{{ file }}</option>
        </select>
        <button class="btn sm" type="button" :disabled="layoutSaving" @click="$emit('create-layout')">新增</button>
        <button class="btn sm" type="button" :disabled="layoutSaving" @click="$emit('import-layout')">导入</button>
        <button class="btn sm" type="button" :disabled="layoutSaving" @click="$emit('export-layout')">导出</button>
        <button
          class="btn sm primary"
          type="button"
          :disabled="!layoutDirty || layoutSaving"
          :title="layoutDirty ? '保存当前布局到文件' : '当前没有未保存的修改'"
          @click="$emit('save-layout')"
        >{{ layoutSaving ? '保存中…' : '保存' }}</button>
        <span v-if="layoutDirty" class="badge warning">未保存</span>
      </div>
      <div class="row wrap toolbar-meta">
        <span v-if="layoutMessage" class="layout-message">{{ layoutMessage }}</span>
        <span class="layout-dir truncate" :title="layoutDir">{{ layoutDir }}</span>
      </div>
    </div>

    <div class="ionly-body">
      <div ref="topRow" class="top-row">
        <div v-for="(column, index) in layoutColumns" :key="index" class="layout-column">
          <IOnlyCard
            v-for="slot in column"
            :key="slot.key"
            v-bind="cardProps(slot)"
            :style="cardStyle(slot)"
            :class="{ 'is-clock-slot': slot.key === 'centerTop' && layout[slot.key] === 'clock' }"
            @update-mode="(key, mode) => $emit('update-mode', key, mode)"
            @update-commands="(key, commands) => $emit('update-commands', key, commands)"
            @show-hardware="$emit('show-hardware')"
            @open-smtp="$emit('open-smtp')"
            @add-event="$emit('add-event')"
            @select-day="(date) => $emit('select-day', date)"
            @edit-event="(event) => $emit('edit-event', event)"
            @remove-event="(id) => $emit('remove-event', id)"
            @click-event="(event) => $emit('click-event', event)"
            @toggle-fullscreen="$emit('toggle-fullscreen')"
          />
        </div>
      </div>

      <div class="bottom-row">
        <IOnlyCard
          v-for="slot in bottomSlots"
          :key="slot.key"
          v-bind="cardProps(slot)"
          class="bottom-card"
          @update-mode="(key, mode) => $emit('update-mode', key, mode)"
          @update-commands="(key, commands) => $emit('update-commands', key, commands)"
          @show-hardware="$emit('show-hardware')"
          @open-smtp="$emit('open-smtp')"
          @add-event="$emit('add-event')"
          @select-day="(date) => $emit('select-day', date)"
          @edit-event="(event) => $emit('edit-event', event)"
          @remove-event="(id) => $emit('remove-event', id)"
          @click-event="(event) => $emit('click-event', event)"
          @toggle-fullscreen="$emit('toggle-fullscreen')"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ionly {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 12px 14px 14px;
  background: linear-gradient(180deg, #f8fafd 0%, #f2f5fa 100%);
  overflow: hidden;
}

.ionly.fullscreen {
  gap: 12px;
  padding: 14px 16px 16px;
  background: linear-gradient(180deg, #f0f3f8 0%, #e9edf4 100%);
}

.layout-toolbar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}

.toolbar-label {
  font-size: 12px;
  color: var(--text-2);
}

.layout-select {
  width: 190px;
  height: 30px;
}

.toolbar-meta {
  justify-content: space-between;
  font-size: 12px;
}

.layout-message {
  color: var(--primary);
}

.layout-dir {
  max-width: 60%;
  color: var(--text-3);
}

.ionly-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
}

.top-row {
  display: grid;
  /* 用 fr 代替百分比，避免 gap 叠加导致总宽度超出容器、右侧卡片被裁切 */
  grid-template-columns: 3fr 4fr 3fr;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.layout-column {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* 卡片入场错峰动画 */
.layout-column > .ionly-card:nth-child(1) {
  animation-delay: 20ms;
}

.layout-column > .ionly-card:nth-child(2) {
  animation-delay: 70ms;
}

.layout-column > .ionly-card:nth-child(3) {
  animation-delay: 120ms;
}

.bottom-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  height: 150px;
  flex: none;
}

.bottom-card {
  min-width: 0;
  min-height: 0;
}

.bottom-row .bottom-card:nth-child(1) {
  animation-delay: 90ms;
}

.bottom-row .bottom-card:nth-child(2) {
  animation-delay: 130ms;
}

.bottom-row .bottom-card:nth-child(3) {
  animation-delay: 170ms;
}

.bottom-row .bottom-card:nth-child(4) {
  animation-delay: 210ms;
}

@media (max-width: 1100px) {
  .ionly-body {
    overflow-y: auto;
  }

  .top-row {
    grid-template-columns: 1fr;
    grid-auto-rows: minmax(220px, auto);
    flex: none;
    overflow: visible;
  }

  .bottom-row {
    height: auto;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: 150px;
  }
}
</style>
