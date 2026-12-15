<script>
export default {
  name: 'HardwareInfoModal',
  props: {
    open: { type: Boolean, default: false },
    groups: { type: Array, default: () => [] }
  },
  emits: ['update:open'],
  methods: {
    close() {
      this.$emit('update:open', false)
    }
  }
}
</script>

<template>
  <transition name="fade">
    <div v-if="open" class="modal-mask">
      <div class="modal wide hardware-modal">
        <div class="modal-header">
          <span>硬件与系统信息</span>
          <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
        </div>
        <div class="modal-body">
          <div class="hardware-grid">
            <section v-for="group in groups" :key="group.title" class="hardware-group">
              <h3>{{ group.title }}</h3>
              <dl>
                <template v-for="item in group.items" :key="`${group.title}-${item.label}-${item.value}`">
                  <dt>{{ item.label }}</dt>
                  <dd>{{ item.value }}</dd>
                </template>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.hardware-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.hardware-group {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  min-height: 110px;
}

.hardware-group h3 {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: var(--primary);
}

.hardware-group dl {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 10px;
  margin: 0;
  font-size: 12px;
}

.hardware-group dt {
  color: var(--text-2);
  white-space: nowrap;
}

.hardware-group dd {
  margin: 0;
  color: var(--text);
  word-break: break-all;
  user-select: text;
}

@media (max-width: 900px) {
  .hardware-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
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
