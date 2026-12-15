<script>
export default {
  name: 'SmtpModal',
  props: {
    open: { type: Boolean, default: false },
    form: { type: Object, required: true }
  },
  emits: ['update:open', 'save'],
  methods: {
    close() {
      this.$emit('update:open', false)
    },
    toggleSecure() {
      this.form.secure = !this.form.secure
    }
  }
}
</script>

<template>
  <transition name="fade">
    <div v-if="open" class="modal-mask">
      <div class="modal">
        <div class="modal-header">
          <span>邮件提醒配置</span>
          <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
        </div>
        <div class="modal-body">
          <div class="smtp-grid">
            <label class="field">
              <span class="label">SMTP 服务器</span>
              <input v-model="form.host" class="input" placeholder="smtp.qq.com" />
            </label>
            <label class="field">
              <span class="label">端口</span>
              <input v-model.number="form.port" class="input" type="number" placeholder="465" />
            </label>
            <label class="field">
              <span class="label">账号</span>
              <input v-model="form.user" class="input" placeholder="example@qq.com" />
            </label>
            <label class="field">
              <span class="label">授权码 / 密码</span>
              <input v-model="form.pass" class="input" type="password" placeholder="SMTP 授权码" />
            </label>
            <label class="field span-2">
              <span class="label">收件人</span>
              <input v-model="form.to" class="input" placeholder="接收提醒的邮箱" />
            </label>
            <div class="field span-2">
              <span class="label">加密方式</span>
              <div class="row">
                <button
                  class="switch"
                  :class="{ on: form.secure }"
                  type="button"
                  @click="toggleSecure"
                ></button>
                <span class="muted">{{ form.secure ? 'SSL / TLS（推荐 465 端口）' : 'STARTTLS（常用 587 端口）' }}</span>
              </div>
            </div>
          </div>
          <p class="hint muted">配置仅保存在本机，用于事件触发时发送提醒邮件。</p>
        </div>
        <div class="modal-footer">
          <button class="btn" type="button" @click="close">取消</button>
          <button class="btn primary" type="button" @click="$emit('save')">保存</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.smtp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.span-2 {
  grid-column: span 2;
}

.hint {
  margin-top: 14px;
  font-size: 12px;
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
