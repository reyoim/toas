<script setup>
import SiteFooter from '../components/SiteFooter.vue'

const requirements = [
  { k: '操作系统', v: 'Windows 7 及以上' },
  { k: '处理器', v: 'Intel i3-3240 或同级及以上' },
  { k: '内存', v: '2 GB 及以上' },
  { k: '硬盘空间', v: '500 MB 可用空间' },
  { k: '分辨率', v: '1280 × 720 及以上' }
]

const techs = [
  { name: 'Electron 22', desc: '桌面应用框架' },
  { name: 'Vue 3', desc: '前端界面' },
  { name: 'Vite', desc: '构建工具' },
  { name: 'vue-router', desc: '页面路由' },
  { name: 'Node.js', desc: '运行时与系统能力' },
  { name: 'ssh2', desc: 'SSH 终端会话' },
  { name: 'nodemailer', desc: '邮件通知' },
  { name: 'Worker Threads', desc: 'CPU 压测独立线程' }
]
</script>

<template>
  <div class="about-page">
    <header class="about-head">
      <span class="eyebrow">关于</span>
      <h1 class="about-title">ToAS工具箱</h1>
      <p class="about-lead">一款面向 Windows 的本地效率工具集，专注硬件监测、服务器管理与事件提醒。</p>
    </header>

    <section class="about-section">
      <h2 class="section-heading">所需配置</h2>
      <div class="req-grid card">
        <div v-for="r in requirements" :key="r.k" class="req-item">
          <span class="req-k">{{ r.k }}</span>
          <span class="req-v">{{ r.v }}</span>
        </div>
      </div>
    </section>

    <section class="about-section">
      <h2 class="section-heading">项目开源</h2>
      <div class="open-source card">
        <div class="os-left">
          <svg class="os-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a10 10 0 0 1 3.1 19.5c-.5.1-.7-.2-.7-.5v-1.7c2.8.6 3.4-1.2 3.4-1.2.5-1.2 1.1-1.5 1.1-1.5.9-.6-.1-.6-.1-.6-1 0-1.5 1-1.5 1-.9 1.5-2.3 1.1-2.9.8-.1-.6-.3-1.1-.6-1.3 2.1-.2 4.3-1 4.3-4.6 0-1-.4-1.9-1-2.5.1-.2.4-1.2-.1-2.5 0 0-.8-.3-2.6 1a9 9 0 0 0-4.7 0C8.4 4.6 7.6 4.9 7.6 4.9c-.5 1.3-.2 2.3-.1 2.5-.6.6-1 1.5-1 2.5 0 3.6 2.2 4.4 4.3 4.6-.3.3-.5.7-.6 1.3-.5.2-1.3 0-1.7-.8 0 0-.4-.7-1.2-.7 0 0-.8 0-.1.5 0 0 .5.2.9 1 0 0 .5 1.5 2.7 1v1.7c0 .3-.2.6-.7.5A10 10 0 0 1 12 2z" />
          </svg>
          <div>
            <h3>开放源代码</h3>
            <p>项目采用 MIT 许可，源码将托管于 GitHub 开源仓库。</p>
          </div>
        </div>
        <span class="badge blue">MIT License</span>
      </div>
    </section>

    <section class="about-section">
      <h2 class="section-heading">所用技术</h2>
      <div class="tech-grid">
        <div v-for="t in techs" :key="t.name" class="tech-item card">
          <h3 class="tech-name mono">{{ t.name }}</h3>
          <p class="tech-desc">{{ t.desc }}</p>
        </div>
      </div>
    </section>

    <SiteFooter />
  </div>
</template>

<style scoped>
.about-page {
  padding-top: calc(var(--nav-height) + 40px);
  width: min(860px, calc(100% - 48px));
  margin: 0 auto;
}

.about-head {
  text-align: center;
  margin-bottom: 40px;
}

.about-title {
  margin-top: 12px;
  font-size: clamp(30px, 3.6vw, 40px);
  font-weight: 700;
  letter-spacing: -0.6px;
}

.about-lead {
  margin-top: 10px;
  color: var(--text-2);
  font-size: 15px;
}

.about-section {
  margin-bottom: 32px;
}

.section-heading {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 14px;
}

/* 所需配置 */
.req-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  overflow: hidden;
}

.req-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}

.req-item:nth-child(odd) {
  border-right: 1px solid var(--border);
}

.req-item:nth-child(-n + 4) {
  border-bottom: 1px solid var(--border);
}

.req-k {
  color: var(--text-3);
  font-size: 13px;
}

.req-v {
  font-size: 14px;
  font-weight: 500;
}

/* 开源 */
.open-source {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px;
}

.os-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.os-icon {
  flex: none;
  width: 34px;
  height: 34px;
  color: var(--text-2);
}

.os-left h3 {
  font-size: 15px;
  font-weight: 600;
}

.os-left p {
  color: var(--text-3);
  font-size: 13px;
}

/* 技术 */
.tech-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.tech-item {
  padding: 16px;
}

.tech-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--primary);
}

.tech-desc {
  margin-top: 4px;
  color: var(--text-3);
  font-size: 12.5px;
}

@media (max-width: 720px) {
  .about-page {
    width: calc(100% - 32px);
  }

  .req-grid {
    grid-template-columns: 1fr;
  }

  .req-item:nth-child(odd) {
    border-right: none;
  }

  .tech-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
