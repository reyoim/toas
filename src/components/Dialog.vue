<script>
export default {
  name: 'AppDialog',
  props: {
    modelValue: { type: Boolean, default: false },
    title: { type: String, default: '提示' },
    message: { type: String, default: '' },
    confirmText: { type: String, default: '确定' },
    cancelText: { type: String, default: '取消' },
    autoConfirm: { type: Boolean, default: false },
    autoAction: { type: String, default: 'confirm' },
    autoDelay: { type: Number, default: 3000 }
  },
  emits: ['confirm', 'cancel', 'update:modelValue'],
  data() {
    return { remaining: 0 }
  },
  watch: {
    modelValue: {
      handler(value) {
        if (value) this.startCountdown()
        else this.stopCountdown()
      },
      immediate: true
    }
  },
  beforeUnmount() {
    this.stopCountdown()
    window.removeEventListener('keydown', this.onKeydown, true)
  },
  methods: {
    startCountdown() {
      this.stopCountdown()
      if (!this.autoConfirm) return
      this.remaining = Math.max(1, Math.round(this.autoDelay / 1000))
      this.countdownTimer = setInterval(() => {
        this.remaining = Math.max(0, this.remaining - 1)
        if (this.remaining <= 0) this.stopCountdown()
      }, 1000)
    },
    stopCountdown() {
      if (this.countdownTimer) {
        clearInterval(this.countdownTimer)
        this.countdownTimer = null
      }
    },
    confirm() {
      this.$emit('update:modelValue', false)
      this.$emit('confirm')
    },
    cancel() {
      this.$emit('update:modelValue', false)
      this.$emit('cancel')
    },
    onKeydown(event) {
      if (!this.modelValue) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        this.cancel()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        this.confirm()
      }
    }
  },
  mounted() {
    window.addEventListener('keydown', this.onKeydown, true)
  }
}
</script>

<template>
  <transition name="dialog">
    <div v-if="modelValue" class="modal-mask">
      <div class="dialog">
        <div class="dialog-title">{{ title }}</div>
        <div class="dialog-message">{{ message }}</div>
        <div v-if="autoConfirm" class="dialog-tip muted">
          将在 {{ remaining }} 秒后自动{{ autoAction === 'cancel' ? '取消' : '确定' }}
        </div>
        <div class="dialog-actions">
          <button class="btn" type="button" @click="cancel">{{ cancelText }}</button>
          <button class="btn primary" type="button" autofocus @click="confirm">{{ confirmText }}</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.dialog {
  width: min(420px, 100%);
  padding: 20px;
  background: var(--panel);
  border-radius: 14px;
  box-shadow: var(--shadow-lg);
  animation: modal-in 200ms cubic-bezier(0.2, 0.9, 0.3, 1.15) both;
}

.dialog-title {
  font-size: 15px;
  font-weight: 600;
}

.dialog-message {
  margin-top: 10px;
  line-height: 1.65;
  color: var(--text-2);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.dialog-tip {
  margin-top: 8px;
  font-size: 12px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 160ms ease;
}

.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}
</style>
