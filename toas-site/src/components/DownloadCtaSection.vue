<script setup>
import { ref, watch, onUnmounted } from 'vue'
import BeianBar from './BeianBar.vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const fullTitle = '准备好让设备更高效了吗？'
// 每个字之间的固定输入间隔（50ms - 300ms）
const titleDelays = [320, 100, 120, 160, 40, 100, 300, 70, 160, 90, 220]
const committed = ref('')
let typeTimer = null
let startTimer = null

function stopTyping() {
  if (typeTimer) {
    clearTimeout(typeTimer)
    typeTimer = null
  }
  if (startTimer) {
    clearTimeout(startTimer)
    startTimer = null
  }
}

// 逐字输入，每个字的间隔使用固定节奏（50ms - 300ms）
function startTyping() {
  stopTyping()
  committed.value = ''
  let index = 0
  const typeNext = () => {
    committed.value += fullTitle[index]
    index += 1
    if (index >= fullTitle.length) {
      typeTimer = null
      return
    }
    const delay = titleDelays[index - 1] ?? 140
    typeTimer = setTimeout(typeNext, delay)
  }
  startTimer = setTimeout(typeNext, 260)
}

watch(
  () => props.active,
  (v) => {
    if (v) startTyping()
    else {
      stopTyping()
      committed.value = ''
    }
  },
  { immediate: true }
)

onUnmounted(stopTyping)
</script>

<template>
  <section class="fp-section cta" :class="{ active }">
    <div class="cta-inner">
      <span class="cta-line"></span>
      <h2 class="cta-title reveal">
        <span class="title-ghost">{{ fullTitle }}</span>
        <span class="title-typed">
          <span class="typed-text">{{ committed }}</span>
          <i class="type-cursor"></i>
        </span>
      </h2>
      <p class="cta-lead reveal">下载 ToAS工具箱，包含硬件监测、多标签 SSH、事件提醒与常用小工具。</p>
      <div class="btn-group reveal">
        <router-link to="/download" class="btn primary cta-btn">下载 Windows 版</router-link>
        <router-link to="/changelog" class="btn cta-ghost">查看更新内容</router-link>
      </div>
      <div class="cta-note reveal">支持 Windows 7 / 10 / 11 · 免登录 · 本地存储</div>
    </div>

    <BeianBar class="cta-beian" />
  </section>
</template>

<style scoped>
.cta {
  position: relative;
  overflow: hidden;
  background: var(--bg-soft);
  text-align: center;
  border-top: 1px solid var(--border);
}

.cta::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(640px 260px at 50% 38%, rgba(47, 111, 237, 0.09), transparent 72%);
  opacity: 0;
  transition: opacity 700ms ease;
  pointer-events: none;
}

.cta.active::before {
  opacity: 1;
}

.cta-inner {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  padding: 0 24px;
}

.cta-line {
  width: 40px;
  height: 3px;
  border-radius: 999px;
  background: var(--primary);
  transform: scaleX(0);
  transform-origin: center;
  transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1) 100ms;
}

.cta.active .cta-line {
  transform: scaleX(1);
}

.cta-title {
  position: relative;
  display: inline-flex;
  justify-content: center;
  font-size: clamp(28px, 3.6vw, 40px);
  font-weight: 700;
  letter-spacing: -0.6px;
  min-height: 1.3em;
}

.title-ghost {
  visibility: hidden;
  white-space: nowrap;
}

.title-typed {
  position: absolute;
  left: 0;
  top: 0;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.type-cursor {
  display: inline-block;
  width: 3px;
  height: 1em;
  margin-left: 4px;
  border-radius: 2px;
  background: var(--primary);
  animation: type-blink 1s steps(1) infinite;
}

@keyframes type-blink {
  50% { opacity: 0; }
}

.cta-lead {
  max-width: 520px;
  color: var(--text-2);
  font-size: 15.5px;
  line-height: 1.8;
}

.cta-btn {
  height: 46px;
  padding: 0 32px;
  font-size: 15px;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease, background 260ms ease;
}

.cta-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(47, 111, 237, 0.22);
}

.cta-ghost {
  color: var(--text-2);
  transition: color 260ms ease, border-color 260ms ease;
}

.cta-note {
  color: var(--text-3);
  font-size: 13px;
  letter-spacing: 0.2px;
}

.cta-beian {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 26px;
  z-index: 1;
  opacity: 0;
  transition: opacity 600ms ease 500ms;
}

.cta.active .cta-beian {
  opacity: 1;
}

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 620ms cubic-bezier(0.22, 1, 0.36, 1), transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

.active .cta-title { transition-delay: 120ms; }
.active .cta-lead { transition-delay: 200ms; }
.active .btn-group { transition-delay: 280ms; }
.active .cta-note { transition-delay: 360ms; }

@media (max-width: 640px) {
  .cta-inner {
    gap: 14px;
    padding: 0 16px 40px;
  }

  .cta-title {
    font-size: clamp(20px, 6vw, 28px);
  }

  .cta-lead {
    font-size: 13.5px;
    line-height: 1.7;
  }

  .cta-beian {
    bottom: 12px;
  }
}

@media (max-width: 480px) {
  .cta-title {
    font-size: clamp(19px, 5.8vw, 24px);
    letter-spacing: -0.4px;
  }

  .cta-lead {
    font-size: 13px;
  }

  .cta-inner .btn-group {
    width: 100%;
    justify-content: center;
    gap: 8px;
  }

  .cta-inner .btn {
    height: 40px;
    padding: 0 14px;
  }
}
</style>
