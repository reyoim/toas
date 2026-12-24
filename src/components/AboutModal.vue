<script>
import { showDialog } from "../utils/dialog";

export default {
  name: "AboutModal",
  props: {
    open: { type: Boolean, default: false },
    info: { type: Object, default: null },
  },
  emits: ["update:open"],
  methods: {
    close() {
      this.$emit("update:open", false);
    },
    async openDevTools() {
      const confirmed = await showDialog({
        title: "打开开发者工具",
        message:
          "开发者工具仅供调试使用，随意修改可能影响程序运行，确定打开吗？",
        confirmText: "打开",
        cancelText: "取消",
      });
      if (!confirmed) return;
      window.electronAPI?.toggleDevTools?.();
    },
  },
};
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="open" class="modal-mask">
        <div class="modal about-modal">
          <div class="modal-header">
            <span>关于</span>
            <button class="icon-btn" type="button" title="关闭" @click="close">
              ✕
            </button>
          </div>

          <div class="modal-body about-body">
            <div class="about-brand">
              <img src="../../build/icon.png" alt="ToAS" class="about-icon" />
              <div>
                <div class="about-name">ToAS工具箱</div>
                <div class="about-desc">
                  本地硬件监测、服务器管理与事件提醒工具箱
                </div>
              </div>
            </div>

            <div class="about-grid">
              <div class="about-item">
                <span>版本</span>
                <strong>v{{ info?.appVersion || "NoneVersion" }}</strong>
              </div>
              <div class="about-item">
                <span>Electron</span>
                <strong>{{ info?.electron || "NoneVersion" }}</strong>
              </div>
              <div class="about-item">
                <span>Chromium</span>
                <strong>{{ info?.chrome || "NoneVersion" }}</strong>
              </div>
            </div>
            <div class="about-grid">
              <div class="about-item">
                <span>Powered by</span>
                <strong>映月图灵社团</strong>
              </div>
              <div class="about-item">
                <span>开发者</span>
                <strong>若雨</strong>
              </div>
              <div class="about-item">
                <span>GitHub</span>
                <strong><a href="https://github.com/reyoim/toas" target="_blank">https://github.com/reyoim/toas</a></strong>  
              </div>
            </div>
            <div class="about-item">
              <span>License</span>
              <strong>MITNC-1.0 | MIT + NO CLAUDE LICENSE</strong>
            </div>
          </div>

          <div class="modal-footer">
            <button
              class="btn sm danger about-devtools"
              type="button"
              @click="openDevTools"
            >
              打开开发者工具
            </button>
            <button class="btn primary" type="button" @click="close">
              确定
            </button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.about-modal {
  width: min(440px, 100%);
}

.about-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.about-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.about-icon {
  width: 44px;
  height: 44px;
  object-fit: contain;
}

.about-name {
  font-size: 15px;
  font-weight: 600;
}

.about-desc {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-2);
}

.about-devtools {
  margin-right: auto;
}

.about-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.about-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
  min-width: 0;
}

.about-item span {
  font-size: 11px;
  color: var(--text-2);
}

.about-item strong {
  font-size: 13px;
  font-weight: 500;
  user-select: text;
  word-break: break-all;
}
</style>
