<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  { t: '多标签 SSH 终端', d: '每个标签独立会话，支持复制输出、清屏与命令历史。' },
  { t: 'SFTP 文件管理', d: '浏览远端目录，上传、下载、新建目录与删除文件。' },
  { t: '命令片段与批量执行', d: '收藏常用命令，可在多台服务器上同时执行并汇总输出。' },
  { t: '密钥登录与端口转发', d: '支持私钥认证、本地端口转发与连接保活。' },
  { t: '服务器监控卡片', d: '定时探测在线状态与延迟，连接后还能读取负载与内存。' }
]
</script>

<template>
  <section class="fp-section server" :class="{ active }">
    <div class="fp-inner server-grid">
      <div class="server-copy">
        <span class="eyebrow reveal">服务器</span>
        <h2 class="section-title title-bar reveal">多标签 SSH 与 SFTP</h2>
        <p class="section-lead reveal">
          直接在应用内连接服务器，支持多标签终端、SFTP 文件管理、批量执行与监控；配置、片段和命令历史分别保存在本地。
        </p>

        <ul class="server-points">
          <li v-for="(p, i) in points" :key="p.t" class="reveal" :style="{ '--d': i * 60 + 'ms' }">
            <h3>{{ p.t }}</h3>
            <p>{{ p.d }}</p>
          </li>
        </ul>

        <div class="monitor-chips reveal">
          <span class="chip-live"><i></i>prod-01 在线 · 12 ms</span>
          <span class="chip-plain">内存 42%</span>
        </div>
      </div>

      <div class="terminal card reveal">
        <div class="term-bar">
          <div class="term-tabs">
            <span class="on">prod-01</span>
            <span>backup</span>
            <span>test-env</span>
          </div>
          <span class="term-badge">SFTP</span>
        </div>
        <div class="term-body mono">
          <p class="term-line muted">$ ssh root@127.0.0.1 -p 22</p>
          <p class="term-line">Last login: Tue Dec 16 09:12:03 2026</p>
          <p class="term-line"><span class="prompt">root@toas:~# </span><span class="cmd" style="--chars: 21ch">systemctl status toas</span></p>
          <p class="term-line">● toas.service - ToAS工具箱 服务</p>
          <p class="term-line">   Loaded: loaded (/etc/systemd/system/toas.service)</p>
          <p class="term-line">   Active: <span class="green">active (running)</span> since Tue 09:12:03</p>
          <p class="term-line">  Memory: 24.6M</p>
          <p class="term-line"><span class="prompt">root@toas:~# </span><span class="cmd" style="--chars: 5ch">df -h</span></p>
          <p class="term-line">Filesystem      Size  Used Avail Use% Mounted on</p>
          <p class="term-line">/dev/sda1       100G   32G   68G  32% /</p>
          <p class="term-line">tmpfs           3.9G  1.2M  3.9G   1% /run</p>
          <p class="term-line"><span class="prompt">root@toas:~# </span><span class="cmd" style="--chars: 6ch">free -h</span></p>
          <p class="term-line">              total        used        free      shared  buff/cache   available</p>
          <p class="term-line">Mem:          3.8Gi       1.4Gi       1.1Gi        96Mi       1.3Gi       2.1Gi</p>
          <p class="term-line">Swap:         2.0Gi          0B       2.0Gi</p>
          <p class="term-line"><span class="prompt">root@toas:~# </span><span class="cursor"></span></p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.server {
  background: var(--bg);
}

.server-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 56px;
  align-items: center;
}

.server-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.title-bar {
  padding-left: 18px;
  border-left: 4px solid var(--primary);
}

.server-copy .section-lead {
  max-width: 440px;
}

.server-points {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 6px;
}

.server-points h3 {
  font-size: 15px;
  font-weight: 600;
}

.server-points p {
  color: var(--text-3);
  font-size: 13.5px;
}

/* 终端 */
.terminal {
  overflow: hidden;
  border-radius: 12px;
  background: #111827;
  border-color: #111827;
}

.term-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 12px;
  background: #1f2937;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.term-tabs {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 100%;
  padding-top: 8px;
}

.term-tabs span {
  padding: 5px 10px;
  border-radius: 6px 6px 0 0;
  color: #9ca3af;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
}

.term-tabs .on {
  background: #111827;
  color: #93c5fd;
}

.term-badge {
  padding: 2px 8px;
  border-radius: 5px;
  background: rgba(134, 239, 172, 0.12);
  color: #86efac;
  font-size: 10.5px;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.monitor-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.monitor-chips span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 12px;
}

.chip-live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.chip-plain {
  color: var(--text-3) !important;
}

.term-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-height: 310px;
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

.term-line .prompt {
  color: #d1d5db;
}

.term-line .cmd {
  display: inline-block;
  overflow: hidden;
  vertical-align: bottom;
  white-space: nowrap;
  color: #93c5fd;
}

/* 终端逐行输出 + 命令逐字输入动画，整体约 6.5 秒 */
.active .term-line {
  animation: term-line-in 380ms ease both;
}

.active .term-line:nth-child(1) { animation-delay: 0.1s; }
.active .term-line:nth-child(2) { animation-delay: 0.4s; }
.active .term-line:nth-child(3) { animation-delay: 0.7s; }
.active .term-line:nth-child(4) { animation-delay: 2.2s; }
.active .term-line:nth-child(5) { animation-delay: 2.45s; }
.active .term-line:nth-child(6) { animation-delay: 2.7s; }
.active .term-line:nth-child(7) { animation-delay: 2.95s; }
.active .term-line:nth-child(8) { animation-delay: 3.2s; }
.active .term-line:nth-child(9) { animation-delay: 4s; }
.active .term-line:nth-child(10) { animation-delay: 4.25s; }
.active .term-line:nth-child(11) { animation-delay: 4.5s; }
.active .term-line:nth-child(12) { animation-delay: 4.75s; }
.active .term-line:nth-child(13) { animation-delay: 5.6s; }
.active .term-line:nth-child(14) { animation-delay: 5.75s; }
.active .term-line:nth-child(15) { animation-delay: 5.9s; }
.active .term-line:nth-child(16) { animation-delay: 6.1s; }

.active .term-line .cmd {
  animation: term-type 1.3s steps(21) both;
  animation-delay: 0.8s;
}

.active .term-line:nth-child(8) .cmd {
  animation: term-type 0.6s steps(5) both;
  animation-delay: 3.3s;
}

.active .term-line:nth-child(12) .cmd {
  animation: term-type 0.65s steps(6) both;
  animation-delay: 4.85s;
}

@keyframes term-line-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}

@keyframes term-type {
  from { width: 0; }
  to { width: var(--chars, 21ch); }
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

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 480ms ease, transform 480ms ease;
  transition-delay: var(--d, 0ms);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

@media (max-width: 860px) {
  .server-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .terminal {
    display: none;
  }
}

@media (max-width: 480px) {
  .server-copy {
    gap: 10px;
  }

  .server-copy .section-lead {
    max-width: none;
  }

  .title-bar {
    padding-left: 12px;
  }

  .server-points {
    gap: 9px;
    margin-top: 2px;
  }

  .server-points h3 {
    font-size: 13.5px;
  }

  .server-points p {
    font-size: 12px;
    line-height: 1.6;
  }
}
</style>
