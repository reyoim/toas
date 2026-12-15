<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

defineProps({
  active: { type: Boolean, default: false }
})

const slides = [
  { key: 'monitor', label: 'IOnly 监测' },
  { key: 'server', label: '服务器' },
  { key: 'event', label: '事件' },
  { key: 'local', label: '纯本地' }
]

const current = ref(0)
let timer = null

function goTo(i) {
  current.value = i
}

onMounted(() => {
  timer = setInterval(() => {
    current.value = (current.value + 1) % slides.length
  }, 3600)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <section class="fp-section hero" :class="{ active }">
    <div class="hero-inner">
      <div class="hero-copy">
        <h1 class="hero-title reveal">
          硬件监测、服务器管理与事件提醒，<br />
          <span class="accent">一个工具全搞定</span>
        </h1>
        <p class="hero-lead reveal">
          ToAS工具箱 面向 Windows，为低配设备优化。本地数据存储，打开即用，不打断工作节奏。
        </p>
        <div class="btn-group reveal">
          <router-link to="/download" class="btn primary">下载 Windows 版</router-link>
          <router-link to="/changelog" class="btn">版本日志</router-link>
        </div>
        <div class="hero-meta reveal muted">
          <span>v1.0.1 正式版</span>
          <span class="sep">·</span>
          <span>支持 Windows 7 / 10 / 11</span>
        </div>
      </div>

      <div class="hero-visual reveal">
        <div class="carousel">
          <transition name="slide" mode="out-in">
            <!-- IOnly 监测 -->
            <div v-if="current === 0" key="monitor" class="carousel-panel">
              <div class="panel-grid">
                <div class="panel-cell">
                  <span class="cell-label">CPU 使用率</span>
                  <span class="cell-value">34%</span>
                  <div class="cell-meter"><i style="width: 34%"></i></div>
                </div>
                <div class="panel-cell">
                  <span class="cell-label">内存</span>
                  <span class="cell-value">62%</span>
                  <div class="cell-meter"><i style="width: 62%"></i></div>
                </div>
                <div class="panel-cell">
                  <span class="cell-label">磁盘</span>
                  <span class="cell-value">41%</span>
                  <div class="cell-meter"><i style="width: 41%"></i></div>
                </div>
                <div class="panel-cell">
                  <span class="cell-label">CPU 温度</span>
                  <span class="cell-value">52°C</span>
                  <div class="cell-meter warm"><i style="width: 52%"></i></div>
                </div>
              </div>
            </div>

            <!-- 服务器 -->
            <div v-else-if="current === 1" key="server" class="carousel-panel terminal">
              <div class="term-body mono">
                <p class="term-line muted">$ ssh root@127.0.0.1</p>
                <p class="term-line">Last login: Tue Dec 16 09:12</p>
                <p class="term-line">root@toas:~# <span class="cmd">status</span></p>
                <p class="term-line">● 服务运行中 <span class="green">active</span></p>
                <p class="term-line">root@toas:~# <span class="cursor"></span></p>
              </div>
            </div>

            <!-- 事件 -->
            <div v-else-if="current === 2" key="event" class="carousel-panel">
              <div class="event-list">
                <div class="event-row"><span class="step-num">1</span><span class="step-tag">打开网址</span><span class="step-val mono">http://…</span></div>
                <div class="event-row"><span class="step-num">2</span><span class="step-tag">等待</span><span class="step-val mono">5 秒</span></div>
                <div class="event-row"><span class="step-num">3</span><span class="step-tag">执行命令</span><span class="step-val mono">taskkill /F /IM…</span></div>
                <div class="event-row done"><span class="step-num">✓</span><span class="step-tag">执行完成</span><span class="step-val">09:00 已触发</span></div>
              </div>
            </div>

            <!-- 纯本地 -->
            <div v-else key="local" class="carousel-panel">
              <div class="local-mini">
                <svg class="lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <div class="local-mini-title">本机存储 · 无云端</div>
                <div class="local-mini-files">
                  <span class="mini-file mono">events.ryiod</span>
                  <span class="mini-file mono">settings.ryiod</span>
                  <span class="mini-file mono">serverconfig.ryiod</span>
                </div>
                <div class="local-mini-badge">☁ 不连接云端</div>
              </div>
            </div>
          </transition>

          <div class="carousel-tabs">
            <button
              v-for="(s, i) in slides"
              :key="s.key"
              class="carousel-tab"
              :class="{ active: current === i }"
              type="button"
              @click="goTo(i)"
            >
              {{ s.label }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="scroll-hint" aria-hidden="true">
      <span class="hint-wheel"><i></i></span>
    </div>
  </section>
</template>

<style scoped>
.hero {
  padding: calc(var(--nav-height) + 24px) 0 40px;
}

.hero-inner {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 56px;
  align-items: center;
  width: min(var(--max-width), calc(100% - 48px));
}

.hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}

.hero-title {
  font-size: clamp(30px, 4vw, 46px);
  font-weight: 700;
  letter-spacing: -0.8px;
  line-height: 1.28;
}

.hero-title .accent {
  color: var(--primary);
}

.hero-lead {
  max-width: 460px;
  color: var(--text-2);
  font-size: 15.5px;
}

.hero-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.sep {
  color: var(--text-3);
}

/* 轮播 */
.hero-visual {
  min-width: 0;
}

.carousel {
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.carousel-panel {
  height: 320px;
  padding: 20px;
}

.panel-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.panel-cell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.cell-label {
  color: var(--text-3);
  font-size: 12px;
}

.cell-value {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.cell-meter {
  height: 5px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.cell-meter i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transform-origin: left;
  animation: grow 1.1s ease;
}

.cell-meter.warm i {
  background: #f59e0b;
}

@keyframes grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

/* 服务器终端 */
.terminal {
  background: #111827;
}

.term-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  line-height: 1.7;
}

.term-line {
  color: #d1d5db;
}

.term-line.muted {
  color: #9ca3af;
}

.term-line .green {
  color: #86efac;
}

.term-line .cmd {
  color: #93c5fd;
}

.cursor {
  display: inline-block;
  width: 8px;
  height: 15px;
  vertical-align: text-bottom;
  background: #93c5fd;
  animation: blink 1s steps(1) infinite;
}

@keyframes blink {
  50% { opacity: 0; }
}

/* 事件 */
.event-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.event-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.event-row.done {
  border-color: rgba(22, 163, 74, 0.4);
  background: #f0fdf4;
}

.step-num {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: var(--primary);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.event-row.done .step-num {
  background: var(--accent);
}

.step-tag {
  flex: none;
  min-width: 64px;
  color: var(--text-2);
  font-size: 12.5px;
}

.step-val {
  flex: 1;
  min-width: 0;
  color: var(--text-3);
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 纯本地 */
.local-mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  height: 100%;
}

.local-mini .lock {
  width: 40px;
  height: 40px;
  color: var(--accent);
}

.local-mini-title {
  font-size: 16px;
  font-weight: 600;
}

.local-mini-files {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  max-width: 260px;
}

.mini-file {
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  font-size: 13px;
  color: var(--text-2);
}

.local-mini-badge {
  color: var(--text-3);
  font-size: 12px;
}

/* 轮播标签 */
.carousel-tabs {
  display: flex;
  border-top: 1px solid var(--border);
  background: var(--bg-soft);
}

.carousel-tab {
  flex: 1;
  height: 40px;
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
  transition: color var(--transition), background var(--transition);
}

.carousel-tab + .carousel-tab {
  border-left: 1px solid var(--border);
}

.carousel-tab.active {
  color: var(--primary);
  background: #fff;
  font-weight: 600;
}

/* 切换动画 */
.slide-enter-active,
.slide-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}

.slide-enter-from {
  opacity: 0;
  transform: translateX(14px);
}

.slide-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}

/* 滚动提示 */
.scroll-hint {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
}

.hint-wheel {
  width: 20px;
  height: 32px;
  border: 1px solid var(--border-strong);
  border-radius: 11px;
  display: flex;
  justify-content: center;
  padding-top: 6px;
}

.hint-wheel i {
  width: 3px;
  height: 7px;
  border-radius: 999px;
  background: var(--text-3);
  animation: wheel 1.6s ease-in-out infinite;
}

@keyframes wheel {
  0% { opacity: 0; transform: translateY(0); }
  40% { opacity: 1; }
  100% { opacity: 0; transform: translateY(9px); }
}

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 480ms ease, transform 480ms ease;
}

.active .reveal {
  opacity: 1;
  transform: none;
}

.active .reveal:nth-child(2) { transition-delay: 60ms; }
.active .reveal:nth-child(3) { transition-delay: 120ms; }
.active .reveal:nth-child(4) { transition-delay: 180ms; }

@media (max-width: 860px) {
  .hero-inner {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .hero-visual {
    display: none;
  }
}
</style>
