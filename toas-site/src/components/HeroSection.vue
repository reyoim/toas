<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { siteRelease } from '../data/site'

defineProps({
  active: { type: Boolean, default: false }
})

const slides = [
  { key: 'monitor', label: '监测' },
  { key: 'remote', label: '远程' },
  { key: 'server', label: '服务器' },
  { key: 'event', label: '事件' },
  { key: 'ai', label: 'AI' },
  { key: 'screenshot', label: '截图' },
  { key: 'tools', label: '实用工具' },
  { key: 'efficiency', label: '桌面效率' },
  { key: 'local', label: '纯本地' }
]

const miniTools = [
  { b: '{}', n: 'JSON' },
  { b: 'AB', n: '编码' },
  { b: '10', n: '进制' },
  { b: 'm', n: '单位' },
  { b: '≠', n: '对比' },
  { b: '.*', n: '正则' },
  { b: '#', n: '哈希' },
  { b: 'CP', n: '剪贴板' },
  { b: '签', n: '便签' },
  { b: 'RGB', n: '取色' },
  { b: 'RN', n: '重命名' },
  { b: 'DUP', n: '查重' },
  { b: 'DIR', n: '空目录' }
]

const current = ref(0)
let timer = null

function goTo(i) {
  current.value = i
  restart()
}

function restart() {
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    current.value = (current.value + 1) % slides.length
  }, 3800)
}

onMounted(restart)

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <section class="fp-section hero" :class="{ active }">
    <div class="hero-inner">
      <div class="hero-copy">
        <span class="hero-eyebrow reveal">ToAS工具箱 · Windows 桌面工具</span>

        <h1 class="hero-title reveal">
          <span class="accent">All-in-one</span>
          <br />
          <span>功能需求，一<span class="accent">件</span>解决</span>
        </h1>

        <p class="hero-lead reveal">
          面向 Windows 7 / 10 / 11，功能需求，一个软件即可解决。
        </p>

        <div class="btn-group reveal">
          <router-link to="/download" class="btn primary">下载 Windows 版</router-link>
          <router-link :to="{ path: '/changelog', query: { version: siteRelease.version } }" class="btn">
            更新日志
          </router-link>
        </div>

        <div class="hero-meta reveal muted">
          <span class="hero-version mono">{{ siteRelease.version }}</span>
          <span class="sep">·</span>
          <span>支持 Windows 7 / 10 / 11</span>
          <span class="sep">·</span>
          <span>免登录 · 纯本地存储</span>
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
              <div class="panel-grid triple">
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
                  <span class="cell-label">CPU 温度</span>
                  <span class="cell-value">52°C</span>
                  <div class="cell-meter warm"><i style="width: 52%"></i></div>
                </div>
                <div class="panel-cell compact">
                  <span class="cell-label">实时网速</span>
                  <span class="cell-value small mono">↓ 12.4 MB/s</span>
                </div>
                <div class="panel-cell compact">
                  <span class="cell-label">电池电量</span>
                  <span class="cell-value small mono">86%</span>
                </div>
                <div class="panel-cell compact">
                  <span class="cell-label">风扇转速</span>
                  <span class="cell-value small mono">1420 RPM</span>
                </div>
              </div>
            </div>

            <!-- P2P 远程 -->
            <div v-else-if="current === 1" key="remote" class="carousel-panel remote-panel">
              <div class="remote-panel-top">
                <span class="rp-device"><i></i>DESKTOP-REMOTE · 已授权</span>
                <span class="rp-fps mono">VP8 · 60 FPS</span>
              </div>
              <div class="rp-screen">
                <div class="rp-side">
                  <span class="rp-line active"></span>
                  <span class="rp-line"></span>
                  <span class="rp-line"></span>
                  <span class="rp-line short"></span>
                </div>
                <div class="rp-main">
                  <div class="rp-tile-row">
                    <span class="rp-tile blue"></span>
                    <span class="rp-tile green"></span>
                    <span class="rp-tile amber"></span>
                  </div>
                  <div class="rp-tile-row">
                    <span class="rp-tile purple"></span>
                    <span class="rp-tile slate"></span>
                    <span class="rp-tile blue"></span>
                  </div>
                  <svg class="rp-cursor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 3l14 9-6.2 1.3L10.5 19z" fill="#111827" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round" />
                  </svg>
                </div>
              </div>
              <div class="remote-panel-tags">
                <span>自动发现</span>
                <span>授权确认</span>
                <span>键鼠控制</span>
                <span>远程文件</span>
              </div>
            </div>

            <!-- 服务器 -->
            <div v-else-if="current === 2" key="server" class="carousel-panel terminal">
              <div class="term-subtabs">
                <span class="on">prod-01</span>
                <span>backup</span>
                <span>test-env</span>
                <span class="term-badge">SFTP</span>
              </div>
              <div class="term-body mono">
                <p class="term-line muted">$ ssh root@127.0.0.1</p>
                <p class="term-line">Last login: Tue Dec 16 09:12:04</p>
                <p class="term-line">root@toas:~# <span class="cmd">systemctl status app</span></p>
                <p class="term-line">● app.service <span class="green">active (running)</span></p>
                <p class="term-line">root@toas:~# <span class="cmd">sftp> put deploy.tar.gz</span></p>
                <p class="term-line"><span class="green">Upload 100% · 24.6 MB</span></p>
                <p class="term-line">root@toas:~# <span class="cursor"></span></p>
              </div>
            </div>

            <!-- 事件 -->
            <div v-else-if="current === 3" key="event" class="carousel-panel">
              <div class="event-top">
                <span class="event-name">事件提醒 · 学校签到</span>
                <span class="event-state">已启用</span>
              </div>
              <div class="event-list">
                <div class="event-row running"><span class="step-num">1</span><span class="step-tag">打开网址</span><span class="step-val mono">http://…</span></div>
                <div class="event-row"><span class="step-num">2</span><span class="step-tag">PowerShell</span><span class="step-val mono">Write-Output "ok"</span></div>
                <div class="event-row"><span class="step-num">3</span><span class="step-tag">HTTP 请求</span><span class="step-val mono">POST /webhook</span></div>
                <div class="event-row done"><span class="step-num">✓</span><span class="step-tag">执行完成</span><span class="step-val">09:00 已触发 · 工作日规则</span></div>
              </div>
            </div>

            <!-- AI 助手 -->
            <div v-else-if="current === 4" key="ai" class="carousel-panel ai-panel">
              <div class="ai-car-top">
                <span class="ai-car-model mono">deepseek-chat</span>
                <span class="ai-car-state"><i></i>已连接</span>
              </div>
              <div class="ai-car-messages">
                <div class="ai-car-user">
                  <span class="ai-car-attach">PDF · PPTX</span>
                  根据附件生成一份年度注册审批表
                </div>
                <div class="ai-car-bot">
                  <div class="ai-car-typing"><i></i><i></i><i></i></div>
                  <div class="ai-car-file">
                    <span class="docx">W</span>
                    <div>
                      <strong>年度注册审批表.docx</strong>
                      <small>已保存到 下载/aigen</small>
                    </div>
                    <b>打开</b>
                  </div>
                </div>
              </div>
              <div class="ai-car-input">
                <span class="plus">＋</span>
                <span class="placeholder">继续提问，让 AI 修改并重新生成…</span>
                <b>发送</b>
              </div>
            </div>

            <!-- 一键截图 -->
            <div v-else-if="current === 5" key="screenshot" class="carousel-panel shot-panel">
              <div class="shot-canvas">
                <div class="shot-window-bar">
                  <span class="shot-dots"><i></i><i></i><i></i></span>
                  <span>年度注册审批表</span>
                </div>
                <div class="shot-doc">
                  <span class="shot-title-line"></span>
                  <span class="shot-line w80"></span>
                  <span class="shot-line w92"></span>
                  <span class="shot-line w64"></span>
                  <div class="shot-mini-grid">
                    <span></span><span></span><span></span><span></span>
                  </div>
                  <span class="shot-line w74"></span>
                  <span class="shot-line w56"></span>
                </div>
                <div class="shot-selection">
                  <span class="shot-size mono">820 × 460</span>
                  <i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>
                </div>
              </div>
              <div class="shot-side">
                <div class="shot-toolbar">
                  <span class="active">▭</span>
                  <span>↗</span>
                  <span>T</span>
                  <span>▦</span>
                </div>
                <div class="shot-ocr">
                  <span class="shot-ocr-badge">OCR</span>
                  <div>
                    <strong>识别到文字</strong>
                    <small>年度注册审批表</small>
                  </div>
                </div>
                <div class="shot-pin">
                  <span class="pin-dot"></span>
                  <div>
                    <strong>贴图置顶</strong>
                    <small>截图可直接贴在桌面</small>
                  </div>
                </div>
                <div class="shot-shortcut">
                  <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>A</kbd>
                  <span>区域截图</span>
                </div>
              </div>
            </div>

            <!-- 实用工具 -->
            <div v-else-if="current === 6" key="tools" class="carousel-panel">
              <div class="mini-tool-head">
                <span class="mini-tool-title">内置工具箱</span>
                <span class="mini-tool-count">13 项工具</span>
              </div>
              <div class="mini-tool-grid">
                <div v-for="tool in miniTools" :key="tool.n" class="mini-tool">
                  <span class="mini-tool-badge mono">{{ tool.b }}</span>
                  <span class="mini-tool-name">{{ tool.n }}</span>
                </div>
              </div>
            </div>

            <!-- 桌面效率 -->
            <div v-else-if="current === 7" key="efficiency" class="carousel-panel">
              <div class="eff-layout">
                <div class="eff-palette">
                  <div class="eff-search mono">
                    <span>⌕</span>
                    <span class="eff-placeholder">搜索页面、工具、事件…</span>
                    <kbd>Ctrl K</kbd>
                  </div>
                  <div class="eff-result active"><span>工具</span>哈希计算</div>
                  <div class="eff-result"><span>页面</span>服务器</div>
                  <div class="eff-result"><span>事件</span>每日签到提醒</div>
                </div>
                <div class="eff-widget">
                  <div class="eff-widget-top">
                    <span>ToAS</span>
                    <span class="mono">09:41</span>
                  </div>
                  <div class="eff-widget-grid">
                    <div><em>CPU</em><b>34%</b></div>
                    <div><em>内存</em><b>62%</b></div>
                    <div><em>温度</em><b>52°C</b></div>
                  </div>
                </div>
              </div>
              <div class="eff-tags">
                全局快捷键 · 桌面悬浮窗 · 托盘常驻 · 配置备份恢复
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
                <div class="local-mini-badge">不连接云端 · 支持一键备份与恢复</div>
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
  padding: calc(var(--nav-height) + 20px) 0 36px;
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
  gap: 48px;
  align-items: center;
  width: min(var(--max-width), calc(100% - 48px));
}

.hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.hero-eyebrow {
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.4px;
}

.hero-title {
  font-size: clamp(28px, 3.6vw, 42px);
  font-weight: 700;
  letter-spacing: -0.8px;
  line-height: 1.28;
}

.hero-title .accent {
  color: var(--primary);
}

.hero-lead {
  max-width: 490px;
  color: var(--text-2);
  font-size: 15px;
  line-height: 1.75;
}

.release-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.14);
}

.hero-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
  max-width: 490px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.stat-value {
  color: var(--text);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.stat-value i {
  margin-left: 2px;
  color: var(--text-3);
  font-size: 11px;
  font-style: normal;
  font-weight: 500;
}

.stat-label {
  color: var(--text-3);
  font-size: 11.5px;
  white-space: nowrap;
}

.hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
}

.hero-version {
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 600;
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
  height: 292px;
  padding: 18px;
  overflow: hidden;
}

/* IOnly 监测 */
.monitor-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 12px;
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

.panel-grid.triple {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.panel-cell {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 260ms ease, box-shadow 260ms ease;
}

.panel-cell.compact {
  gap: 5px;
  padding: 10px;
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
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.cell-value.small {
  font-size: 12.5px;
  line-height: 1.5;
  white-space: nowrap;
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
  animation: grow 1.1s cubic-bezier(0.22, 1, 0.36, 1);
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
  flex-direction: column;
  padding: 0;
  background: #0f172a;
}

.term-subtabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: #141e33;
}

.term-subtabs span {
  padding: 5px 10px;
  border-radius: 6px 6px 0 0;
  color: #8b95a5;
  font-size: 11px;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.term-subtabs .on {
  background: #0f172a;
  color: #93c5fd;
}

.term-badge {
  margin-left: auto;
  border-radius: 5px !important;
  background: rgba(134, 239, 172, 0.12);
  color: #86efac !important;
  font-size: 10px !important;
}

.term-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
  line-height: 1.55;
  width: 100%;
  padding: 14px 16px;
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

/* AI 助手预览 */
.ai-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ai-car-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ai-car-model {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 10.5px;
  font-weight: 600;
}

.ai-car-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-3);
  font-size: 11px;
}

.ai-car-state i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: live-pulse 1.8s ease-in-out infinite;
}

.ai-car-messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: linear-gradient(180deg, var(--bg-soft), #fff);
  overflow: hidden;
}

.ai-car-user {
  align-self: flex-end;
  max-width: 82%;
  padding: 7px 9px;
  border-radius: 10px 10px 3px 10px;
  background: linear-gradient(135deg, #2f6fed, #4d86f7);
  color: #fff;
  font-size: 11px;
  line-height: 1.5;
  animation: ai-car-rise 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.ai-car-attach {
  display: inline-block;
  margin-right: 5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.22);
  font-size: 9px;
  vertical-align: 1px;
}

.ai-car-bot {
  align-self: flex-start;
  width: 78%;
  padding: 8px 9px;
  border: 1px solid var(--border);
  border-radius: 10px 10px 10px 3px;
  background: #fff;
  box-shadow: 0 4px 12px rgba(16, 24, 40, 0.05);
  animation: ai-car-rise 420ms cubic-bezier(0.22, 1, 0.36, 1) 160ms both;
}

.ai-car-typing {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 10px;
  margin-bottom: 6px;
}

.ai-car-typing i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #9db8f5;
  animation: ai-dot 1.2s ease-in-out infinite;
}

.ai-car-typing i:nth-child(2) { animation-delay: 140ms; }
.ai-car-typing i:nth-child(3) { animation-delay: 280ms; }

.ai-car-file {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 7px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  animation: ai-car-file-in 460ms cubic-bezier(0.22, 1, 0.36, 1) 320ms both;
}

.ai-car-file .docx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 23px;
  height: 23px;
  flex: none;
  border-radius: 6px;
  background: #2b579a;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.ai-car-file div {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.ai-car-file strong {
  overflow: hidden;
  font-size: 10.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-car-file small {
  color: var(--text-3);
  font-size: 9px;
}

.ai-car-file b {
  flex: none;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9px;
  font-weight: 600;
}

.ai-car-input {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
  font-size: 11px;
}

.ai-car-input .plus {
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
}

.ai-car-input .placeholder {
  flex: 1;
  min-width: 0;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-car-input b {
  flex: none;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--primary);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
}

@keyframes ai-car-rise {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}

@keyframes ai-car-file-in {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: none; }
}

@keyframes ai-dot {
  0%, 60%, 100% { opacity: 0.35; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-2px); }
}

/* 一键截图预览 */
.shot-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.78fr);
  gap: 12px;
}

.shot-canvas {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #fff;
}

.shot-window-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 9px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft);
  color: var(--text-3);
  font-size: 9.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.shot-dots {
  display: inline-flex;
  gap: 3px;
  flex: none;
}

.shot-dots i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d8dee8;
}

.shot-doc {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 16px 14px;
}

.shot-title-line,
.shot-line {
  display: block;
  height: 6px;
  border-radius: 4px;
  background: #e8edf5;
}

.shot-title-line {
  width: 58%;
  height: 9px;
  margin-bottom: 3px;
  background: #cfd9e8;
}

.shot-line.w80 { width: 80%; }
.shot-line.w92 { width: 92%; }
.shot-line.w64 { width: 64%; }
.shot-line.w74 { width: 74%; }
.shot-line.w56 { width: 56%; }

.shot-mini-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  margin: 2px 0;
}

.shot-mini-grid span {
  height: 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--panel-soft);
}

.shot-selection {
  position: absolute;
  top: 46px;
  left: 22px;
  right: 20px;
  bottom: 26px;
  border: 1.5px solid var(--primary);
  border-radius: 3px;
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 0 0 999px rgba(15, 23, 42, 0.04);
  animation: shot-select-pulse 2.6s ease-in-out infinite;
}

.shot-size {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--primary);
  color: #fff;
  font-size: 8.5px;
  line-height: 1.4;
}

.shot-selection i {
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1.5px solid var(--primary);
  border-radius: 1px;
  background: #fff;
}

.shot-selection .tl { top: -3px; left: -3px; }
.shot-selection .tr { top: -3px; right: -3px; }
.shot-selection .bl { bottom: -3px; left: -3px; }
.shot-selection .br { bottom: -3px; right: -3px; }

@keyframes shot-select-pulse {
  0%, 100% { background: rgba(47, 111, 237, 0.05); }
  50% { background: rgba(47, 111, 237, 0.11); }
}

.shot-side {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.shot-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
}

.shot-toolbar span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 22px;
  border-radius: 5px;
  color: var(--text-2);
  font-size: 11px;
}

.shot-toolbar .active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.shot-ocr,
.shot-pin {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  animation: shot-side-in 460ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.shot-pin {
  animation-delay: 120ms;
}

.shot-ocr-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 22px;
  flex: none;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 8.5px;
  font-weight: 700;
}

.shot-ocr div,
.shot-pin div {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.shot-ocr strong,
.shot-pin strong {
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.4;
}

.shot-ocr small,
.shot-pin small {
  overflow: hidden;
  color: var(--text-3);
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shot-pin .pin-dot {
  width: 8px;
  height: 8px;
  flex: none;
  margin: 0 9px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.14);
}

.shot-shortcut {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: auto;
  color: var(--text-3);
  font-size: 9.5px;
}

.shot-shortcut kbd {
  padding: 1px 4px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-family: inherit;
  font-size: 8.5px;
}

@keyframes shot-side-in {
  from { opacity: 0; transform: translateY(7px); }
  to { opacity: 1; transform: none; }
}

/* 实用工具预览 */
.mini-tool-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.mini-tool-title {
  font-size: 13px;
  font-weight: 600;
}

.mini-tool-count {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.mini-tool-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}

.mini-tool {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  transition: border-color 200ms ease, transform 200ms ease;
}

.mini-tool:hover {
  border-color: rgba(47, 111, 237, 0.35);
  transform: translateY(-1px);
}

.mini-tool-badge {
  flex: none;
  min-width: 26px;
  height: 22px;
  padding: 0 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9.5px;
  font-weight: 600;
}

.mini-tool-name {
  font-size: 11px;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 桌面效率 */
.eff-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.85fr);
  gap: 10px;
}

.eff-palette {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.eff-search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  font-size: 11px;
  color: var(--text-3);
}

.eff-placeholder {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.eff-search kbd {
  padding: 1px 4px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font-family: inherit;
  font-size: 9px;
  color: var(--text-3);
}

.eff-result {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: #fff;
  font-size: 11.5px;
  color: var(--text-2);
}

.eff-result.active {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--primary-soft);
  color: var(--primary);
}

.eff-result span {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--bg-soft);
  color: var(--text-3);
  font-size: 9.5px;
}

.eff-widget {
  padding: 10px;
  border-radius: 10px;
  background: #111a24;
  color: #e6edf5;
}

.eff-widget-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  color: #6ba1ff;
  font-size: 10px;
  font-weight: 700;
}

.eff-widget-top .mono {
  color: #9fb2c6;
  font-weight: 400;
}

.eff-widget-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.eff-widget-grid div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 7px 6px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.06);
}

.eff-widget-grid em {
  color: #8ba0b6;
  font-size: 9.5px;
  font-style: normal;
}

.eff-widget-grid b {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.eff-tags {
  margin-top: 12px;
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.6;
}

/* 纯本地 */
.local-mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  height: 100%;
}

.local-mini .lock {
  width: 38px;
  height: 38px;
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
  padding: 9px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  font-size: 12.5px;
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
  padding: 0 2px;
  border: none;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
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
  animation: tab-progress 3.8s linear;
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

/* P2P 远程预览 */
.remote-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.remote-panel-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.rp-device {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}

.rp-device i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.rp-fps {
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 10.5px;
  font-weight: 600;
}

.rp-screen {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 9px;
  background: #111827;
}

.rp-side {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px 10px;
  background: #0f172a;
}

.rp-line {
  display: block;
  height: 7px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.32);
}

.rp-line.active {
  background: rgba(96, 165, 250, 0.85);
}

.rp-line.short {
  width: 62%;
}

.rp-main {
  position: relative;
  padding: 12px;
  background: linear-gradient(160deg, #1e293b 0%, #0f172a 100%);
}

.rp-tile-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.rp-tile-row + .rp-tile-row {
  margin-top: 6px;
}

.rp-tile {
  height: 34px;
  border-radius: 5px;
  opacity: 0.85;
}

.rp-tile.blue { background: #3b82f6; }
.rp-tile.green { background: #22c55e; }
.rp-tile.amber { background: #f59e0b; }
.rp-tile.purple { background: #8b5cf6; }
.rp-tile.slate { background: #64748b; }

.rp-cursor {
  position: absolute;
  right: 26%;
  bottom: 22%;
  width: 20px;
  height: 20px;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
  animation: rp-cursor-float 3.2s ease-in-out infinite;
}

@keyframes rp-cursor-float {
  0%, 100% { transform: translate(0, 0); }
  50% { transform: translate(-12px, -9px); }
}

.remote-panel-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.remote-panel-tags span {
  padding: 3px 8px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 11px;
}

@media (max-width: 960px) {
  .hero-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 860px) {
  .hero-inner {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .hero-visual {
    display: none;
  }
}

@media (max-width: 480px) {
  .hero {
    padding: calc(var(--nav-height) + 10px) 0 48px;
  }

  .hero-inner {
    width: calc(100% - 24px);
  }

  .hero-copy {
    gap: 12px;
  }

  .hero-title {
    font-size: 26px;
  }

  .hero-lead {
    font-size: 13.5px;
    line-height: 1.7;
  }

  .hero-meta {
    gap: 6px;
    font-size: 11.5px;
  }

  .hero::before,
  .hero::after {
    display: none;
  }
}
</style>
