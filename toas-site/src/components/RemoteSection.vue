<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  { t: '自动发现与授权确认', d: '局域网广播发现设备，跨网段通过云端同公网 IP 探测直连；访问前需被控端确认或校验连接密码。' },
  { t: 'WebCodecs VP8 远程桌面', d: '被控端持续采集桌面并编码为 VP8 视频流，支持流畅、均衡、高清、原画四档画质与多显示器切换。' },
  { t: '远程鼠标键盘控制', d: '鼠标移动、点击、滚轮与键盘输入串行入队，高 DPI 坐标自动换算，远端光标实时叠加显示。' },
  { t: '远程文件与安全退出', d: '授权后可浏览、筛选和下载对方文件；撤销授权或断开连接时立即断流、释放按键并关闭工作区。' }
]
</script>

<template>
  <section class="fp-section remote" :class="{ active }">
    <div class="fp-inner remote-grid">
      <div class="remote-copy">
        <span class="eyebrow reveal">远程</span>
        <h2 class="section-title title-bar reveal">P2P 远程协助与控制</h2>
        <p class="section-lead reveal">
          在已授权设备之间直接建立远程连接，查看远程桌面、控制鼠标键盘并访问文件；端到端授权确认，局域网点对点直连。
        </p>

        <ul class="remote-points">
          <li v-for="(p, i) in points" :key="p.t" class="reveal" :style="{ '--d': i * 60 + 'ms' }">
            <h3>{{ p.t }}</h3>
            <p>{{ p.d }}</p>
          </li>
        </ul>

        <div class="monitor-chips reveal">
          <span class="chip-live"><i></i>DESKTOP-REMOTE 已连接 · 8 ms</span>
          <span class="chip-plain">VP8 · 60 FPS</span>
          <span class="chip-plain">已授权</span>
        </div>
      </div>

      <div class="remote-stage card reveal">
        <div class="remote-bar">
          <span class="remote-device"><i></i>DESKTOP-REMOTE</span>
          <span class="remote-badge">远程桌面</span>
        </div>

        <div class="remote-screen">
          <div class="rs-top">
            <span class="rs-dot red"></span>
            <span class="rs-dot yellow"></span>
            <span class="rs-dot green"></span>
            <span class="rs-title mono">remote-desktop</span>
            <span class="rs-fps mono">60 FPS</span>
          </div>
          <div class="rs-body">
            <div class="rs-side">
              <span class="rs-side-title">远程设备</span>
              <div class="rs-device active"><i></i><span>DESKTOP-REMOTE</span></div>
              <div class="rs-device"><i></i><span>OFFICE-NAS</span></div>
              <span class="rs-side-title">画面</span>
              <div class="rs-quality active">流畅</div>
              <div class="rs-quality">均衡</div>
              <div class="rs-quality">高清</div>
              <div class="rs-quality">原画</div>
            </div>
            <div class="rs-main">
              <div class="rs-window">
                <div class="rs-window-head">
                  <span>ToAS工具栏</span>
                  <span class="rs-live"><i></i>控制中</span>
                </div>
                <div class="rs-window-grid">
                  <span class="rs-tile blue"></span>
                  <span class="rs-tile green"></span>
                  <span class="rs-tile amber"></span>
                  <span class="rs-tile purple"></span>
                </div>
                <div class="rs-file-row">
                  <span class="mono">deploy-notes.txt</span>
                  <span class="rs-download">下载</span>
                </div>
                <div class="rs-file-row">
                  <span class="mono">backup-2026.zip</span>
                  <span class="rs-download">下载</span>
                </div>
              </div>
              <svg class="rs-cursor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 3l14 9-6.2 1.3L10.5 19z" fill="#111827" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round" />
              </svg>
            </div>
          </div>
        </div>

        <div class="remote-stats">
          <div><em>连接方式</em><b>P2P 直连</b></div>
          <div><em>传输编码</em><b>WebCodecs VP8</b></div>
          <div><em>远程输入</em><b>鼠标 + 键盘</b></div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.remote {
  background: linear-gradient(135deg, #f7f9fc 0%, #eef3fd 100%);
}

.remote-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  gap: 56px;
  align-items: center;
}

.remote-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.title-bar {
  padding-left: 18px;
  border-left: 4px solid var(--primary);
}

.remote-copy .section-lead {
  max-width: 450px;
}

.remote-points {
  display: flex;
  flex-direction: column;
  gap: 13px;
  margin-top: 4px;
}

.remote-points h3 {
  font-size: 15px;
  font-weight: 600;
}

.remote-points p {
  color: var(--text-3);
  font-size: 13.5px;
  line-height: 1.65;
}

.remote-stage {
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--panel);
  box-shadow: var(--shadow-lg);
}

.remote-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft);
}

.remote-device {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
}

.remote-device i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}

.remote-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.remote-screen {
  margin: 14px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #111827;
}

.rs-top {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: #0b1220;
}

.rs-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.rs-dot.red { background: #f87171; }
.rs-dot.yellow { background: #fbbf24; }
.rs-dot.green { background: #34d399; }

.rs-title {
  margin-left: 6px;
  color: #9ca3af;
  font-size: 11px;
}

.rs-fps {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 4px;
  background: rgba(47, 111, 237, 0.24);
  color: #93c5fd;
  font-size: 10.5px;
}

.rs-body {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  min-height: 210px;
}

.rs-side {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px 10px;
  border-right: 1px solid rgba(255, 255, 255, 0.08);
  background: #0f172a;
}

.rs-side-title {
  margin-top: 4px;
  color: #64748b;
  font-size: 10px;
  font-weight: 600;
}

.rs-device {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 5px;
  color: #94a3b8;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-device i {
  flex: none;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #64748b;
}

.rs-device.active {
  background: rgba(47, 111, 237, 0.2);
  color: #dbeafe;
}

.rs-device.active i {
  background: #60a5fa;
}

.rs-quality {
  padding: 3px 8px;
  border-radius: 5px;
  color: #94a3b8;
  font-size: 10.5px;
}

.rs-quality.active {
  background: rgba(255, 255, 255, 0.1);
  color: #f8fafc;
}

.rs-main {
  position: relative;
  padding: 14px;
  background: linear-gradient(160deg, #1e293b 0%, #0f172a 100%);
}

.rs-window {
  padding: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.04);
}

.rs-window-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
}

.rs-live {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #86efac;
  font-size: 10px;
  font-weight: 500;
}

.rs-live i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #34d399;
}

.rs-window-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin: 10px 0;
}

.rs-tile {
  height: 34px;
  border-radius: 5px;
  opacity: 0.82;
}

.rs-tile.blue { background: #3b82f6; }
.rs-tile.green { background: #22c55e; }
.rs-tile.amber { background: #f59e0b; }
.rs-tile.purple { background: #8b5cf6; }

.rs-file-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 7px;
  border-radius: 5px;
  background: rgba(15, 23, 42, 0.55);
  color: #94a3b8;
  font-size: 10px;
}

.rs-file-row + .rs-file-row {
  margin-top: 5px;
}

.rs-download {
  color: #93c5fd;
}

.rs-cursor {
  position: absolute;
  right: 28%;
  bottom: 26%;
  width: 20px;
  height: 20px;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
  animation: remote-cursor-float 3.2s ease-in-out infinite;
}

@keyframes remote-cursor-float {
  0%, 100% { transform: translate(0, 0); }
  50% { transform: translate(-16px, -12px); }
}

.remote-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding: 0 14px 14px;
}

.remote-stats div {
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-soft);
}

.remote-stats em {
  display: block;
  color: var(--text-3);
  font-size: 10.5px;
  font-style: normal;
}

.remote-stats b {
  display: block;
  margin-top: 2px;
  color: var(--text);
  font-size: 11.5px;
  font-weight: 600;
}

@media (max-width: 900px) {
  .remote-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .remote-points {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  }
}

@media (max-width: 640px) {
  .remote-stage {
    display: none;
  }

  .remote-copy {
    gap: 12px;
  }

  .remote-copy .section-lead {
    max-width: none;
  }
}

@media (max-width: 480px) {
  .remote-points {
    gap: 10px;
  }

  .remote-points h3 {
    font-size: 13.5px;
  }

  .remote-points p {
    font-size: 12px;
    line-height: 1.6;
  }
}
</style>
