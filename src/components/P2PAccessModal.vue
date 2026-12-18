<script>
export default {
  name: 'P2PAccessModal',
  data() {
    return {
      queue: [],
      unsubscribeRequest: null,
      unsubscribeCancel: null
    }
  },
  computed: {
    current() {
      return this.queue[0] || null
    }
  },
  mounted() {
    const api = window.electronAPI
    this.unsubscribeRequest = api?.onP2PAccessRequest?.((payload) => {
      if (!payload || !payload.requestId) return
      if (this.queue.some((item) => item.requestId === payload.requestId)) return
      this.queue.push(payload)
    })
    this.unsubscribeCancel = api?.onP2PAccessCancel?.((payload) => {
      const requestId = payload?.requestId
      if (!requestId) return
      this.queue = this.queue.filter((item) => item.requestId !== requestId)
    })
    window.addEventListener('keydown', this.onKeydown, true)
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKeydown, true)
    if (this.unsubscribeRequest) {
      try {
        this.unsubscribeRequest()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeRequest = null
    }
    if (this.unsubscribeCancel) {
      try {
        this.unsubscribeCancel()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeCancel = null
    }
    for (const item of this.queue) {
      window.electronAPI?.p2pRespondAccess?.(item.requestId, false)
    }
    this.queue = []
  },
  methods: {
    respond(allow) {
      const item = this.current
      if (!item) return
      this.queue = this.queue.slice(1)
      window.electronAPI?.p2pRespondAccess?.(item.requestId, Boolean(allow))
    },
    onKeydown(event) {
      if (!this.current || event.isComposing) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        this.respond(false)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        this.respond(true)
      }
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="current" class="modal-mask dialog-mask">
        <div class="dialog p2p-access-dialog">
          <div class="dialog-title">P2P 远程访问请求</div>
          <div class="dialog-message">
            <div class="access-peer">
              <strong class="access-name">{{ current.peerName }}</strong>
              <span v-if="current.ip" class="muted access-ip">{{ current.ip }}</span>
            </div>
            <div class="access-desc">请求访问本机。允许后对方可以浏览本机文件、查看并控制远程桌面。</div>
            <div v-if="queue.length > 1" class="muted access-queue">另有 {{ queue.length - 1 }} 个待处理请求</div>
          </div>
          <div class="dialog-actions">
            <button class="btn" type="button" @click="respond(false)">拒绝</button>
            <button class="btn primary" type="button" @click="respond(true)">允许访问</button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.dialog-mask {
  z-index: 1000;
}

.dialog {
  width: min(420px, 100%);
  padding: 20px;
  background: var(--panel);
  border-radius: 14px;
  box-shadow: var(--shadow-lg);
}

.dialog-title {
  font-size: 15px;
  font-weight: 600;
}

.dialog-message {
  margin-top: 10px;
  line-height: 1.65;
  color: var(--text-2);
}

.access-peer {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 6px;
}

.access-name {
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
}

.access-ip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.access-desc {
  font-size: 12.5px;
}

.access-queue {
  margin-top: 8px;
  font-size: 12px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
</style>
