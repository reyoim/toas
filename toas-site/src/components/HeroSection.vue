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
        <span class="hero-eyebrow reveal">ToAS工具箱 · Toolkit of All-in-one Service</span>

        <h1 class="hero-title reveal">
          硬件监测、服务器管理、定时事件，<br />
          <span class="accent">一个工具全搞定</span>
        </h1>

        <p class="hero-lead reveal">
          面向 Windows 与低配设备优化，数据全部保存在本机。打开即用，不打扰工作节奏。
        </p>

        <div class="btn-group reveal">
          <router-link to="/download" class="btn primary">下载 Windows 版</router-link>
          <router-link to="/changelog" class="btn">查看更新日志</router-link>
        </div>

        <div class="hero-meta reveal muted">
          <span>当前版本 v1.0.3</span>
          <span class="sep">·</span>
          <span>支持 Windows 7 / 10 / 11</span>
        </div>
      </div>

      <div class="hero-visual reveal">
        <div class="carousel">
          <div class="carousel-head">
            <span class="ch-dots"><i></i><i></i><i></i></span>
            <span class="ch-title">{{ slides[current].label }}预览</span>
            <span class="ch-live"><i></i>运行中</span>
          </div>

          <transition name="slide" mode="out-in">
            <!-- IOnly 监测 -->
            <div v-if="current === 0" key="monitor" class="carousel-panel">
              <div class="monitor-top">
                <div class="monitor-host">
                  <span class="mt-label">当前主机</span>
                  <strong class="mono">TOAS-PC</strong>
                </div>
                <span class="mt-time mono">09:41:26</span>
              </div>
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
                <p class="term-line">Last login: Tue Dec 16 09:12:04</p>
                <p class="term-line">root@toas:~# <span class="cmd">status</span></p>
                <p class="term-line">● 服务运行中 <span class="green">active</span></p>
                <p class="term-line">root@toas:~# <span class="cmd">uptime</span></p>
                <p class="term-line">up 12 days, 4:26 · load 0.12 0.08 0.05</p>
                <p class="term-line">root@toas:~# <span class="cursor"></span></p>
              </div>
            </div>

            <!-- 事件 -->
            <div v-else-if="current === 2" key="event" class="carousel-panel">
              <div class="event-top">
                <span class="event-name">事件提醒 · 学校签到</span>
                <span class="event-state">已启用</span>
              </div>
              <div class="event-list">
                <div class="event-row running"><span class="step-num">1</span><span class="step-tag">打开网址</span><span class="step-val mono">http://…</span></div>
                <div class="event-row"><span class="step-num">2</span><span class="step-tag">等待</span><span class="step-val mono">2000 毫秒</span></div>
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
              <span v-if="current === i" class="tab-progress"></span>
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
  position: relative;
  overflow: hidden;
  background: var(--bg);
  padding: calc(var(--nav-height) + 24px) 0 40px;
}

.hero::before,
.hero::after {
  content: "";
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(20px);
}

.hero::before {
  width: 520px;
  height: 520px;
  right: -140px;
  top: -160px;
  background: radial-gradient(circle, rgba(47, 111, 237, 0.14), transparent 68%);
}

.hero::after {
  width: 420px;
  height: 420px;
  left: -160px;
  bottom: -180px;
  background: radial-gradient(circle, rgba(47, 111, 237, 0.08), transparent 68%);
}

.hero-inner {
  position: relative;
  z-index: 1;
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

.hero-eyebrow {
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.4px;
}

.hero-title {
  font-size: clamp(30px, 4vw, 46px);
  font-weight: 700;
  letter-spacing: -0.8px;
  line-height: 1.3;
}

.hero-title .accent {
  color: var(--primary);
}

.hero-lead {
  max-width: 470px;
  color: var(--text-2);
  font-size: 15.5px;
  line-height: 1.8;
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
  border-radius: 14px;
  background: #fff;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.carousel-head {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 14px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft);
}

.ch-dots {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ch-dots i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d8dee8;
}

.ch-dots i:first-child {
  background: #f3b6b6;
}

.ch-dots i:nth-child(2) {
  background: #f5d9a8;
}

.ch-title {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ch-live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-3);
  font-size: 11.5px;
}

.ch-live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: live-pulse 1.8s ease-in-out infinite;
}

@keyframes live-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.35); }
  50% { box-shadow: 0 0 0 4px rgba(22, 163, 74, 0); }
}

.carousel-panel {
  height: 288px;
  padding: 18px;
  overflow: hidden;
}

/* IOnly 监测 */
.monitor-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 14px;
}

.monitor-host {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mt-label {
  color: var(--text-3);
  font-size: 11px;
}

.monitor-host strong {
  font-size: 13px;
  font-weight: 600;
}

.mt-time {
  color: var(--primary);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.5px;
  font-variant-numeric: tabular-nums;
}

.panel-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.panel-cell {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 13px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 260ms ease, box-shadow 260ms ease;
}

.panel-cell:hover {
  border-color: rgba(47, 111, 237, 0.35);
  box-shadow: 0 4px 14px rgba(47, 111, 237, 0.08);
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
  background: #e9edf3;
  overflow: hidden;
}

.cell-meter i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--primary), #5b8def);
  transform-origin: left;
  animation: grow 1.1s var(--ease, cubic-bezier(0.22, 1, 0.36, 1));
}

.cell-meter.warm i {
  background: linear-gradient(90deg, #f59e0b, #fbbf24);
}

@keyframes grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

/* 服务器终端 */
.terminal {
  display: flex;
  background: #0f172a;
}

.term-body {
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 12.5px;
  line-height: 1.6;
  width: 100%;
}

.term-line {
  color: #d1d5db;
  margin: 0;
}

.term-line.muted {
  color: #8b95a5;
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
  height: 14px;
  vertical-align: -2px;
  background: #93c5fd;
  animation: blink 1s steps(1) infinite;
}

@keyframes blink {
  50% { opacity: 0; }
}

/* 事件 */
.event-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.event-name {
  font-size: 13px;
  font-weight: 600;
}

.event-state {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.event-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.event-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  transition: border-color 300ms ease, background 300ms ease;
}

.event-row.running {
  border-color: rgba(47, 111, 237, 0.35);
  background: rgba(47, 111, 237, 0.04);
}

.event-row.done {
  border-color: rgba(22, 163, 74, 0.35);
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

.event-row.running .step-num {
  animation: step-pulse 1.6s ease-in-out infinite;
}

@keyframes step-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(47, 111, 237, 0.3); }
  50% { box-shadow: 0 0 0 4px rgba(47, 111, 237, 0); }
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
  position: relative;
  flex: 1;
  height: 42px;
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
  transition: color 260ms ease, background 260ms ease;
}

.carousel-tab + .carousel-tab {
  border-left: 1px solid var(--border);
}

.carousel-tab:hover {
  color: var(--text);
  background: rgba(255, 255, 255, 0.6);
}

.carousel-tab.active {
  color: var(--primary);
  background: #fff;
  font-weight: 600;
}

.tab-progress {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 2px;
  background: var(--primary);
  transform-origin: left;
  animation: tab-progress 3.6s linear;
}

@keyframes tab-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

/* 切换动画 */
.slide-enter-active,
.slide-leave-active {
  transition: opacity 280ms ease, transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.slide-enter-from {
  opacity: 0;
  transform: translateX(16px);
}

.slide-leave-to {
  opacity: 0;
  transform: translateX(-12px);
}

/* 滚动提示 */
.scroll-hint {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  z-index: 1;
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
  transition: opacity 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

.active .reveal:nth-child(1) { transition-delay: 40ms; }
.active .reveal:nth-child(2) { transition-delay: 100ms; }
.active .reveal:nth-child(3) { transition-delay: 160ms; }
.active .reveal:nth-child(4) { transition-delay: 220ms; }
.active .reveal:nth-child(5) { transition-delay: 280ms; }
.active .reveal:nth-child(6) { transition-delay: 340ms; }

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
