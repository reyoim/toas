<script setup>
import { computed } from 'vue'
import SiteFooter from '../components/SiteFooter.vue'
import BeianBar from '../components/BeianBar.vue'
import { siteRelease, GITEE_ISSUES_URL } from '../data/site'

const info = computed(() => [
  { k: '当前版本', v: `${siteRelease.version} ${siteRelease.status}`.trim(), mono: true },
  { k: '运行平台', v: 'Windows 7 / 10 / 11' },
  { k: '桌面框架', v: 'Electron · Vue 3 · Vite' },
  { k: '数据存储', v: '本地 .ryiod / .iolyt 文件' },
  { k: '开源协议', v: 'GPL-3.0' }
])

const notes = [
  {
    t: '数据存放在哪',
    d: '默认在安装目录的 data 文件夹，IOnly 布局在 layouts 文件夹，都可以在设置中查看或修改路径。'
  },
  {
    t: '为什么需要管理员权限',
    d: '结束高权限进程、启动或停止系统服务时需要用到管理员权限，不需要这些功能的话可以不用管理员权限启动。'
  },
  {
    t: '如何升级',
    d: '下载新的安装包覆盖安装即可，安装程序会保留原有的配置、事件与布局数据。'
  }
]

const modules = [
  {
    title: '硬件监测',
    desc: 'IOnly 提供 CPU、GPU、内存、磁盘、网速、进程、电池与温度等卡片，布局可以自由调整，支持全屏显示和最近 7 天的历史曲线。',
    link: { path: '/', query: { page: '1' }, label: '查看 IOnly 监测' }
  },
  {
    title: 'P2P 远程协助',
    desc: '局域网自动发现或跨网段直连，经授权后查看远程桌面、控制鼠标键盘并访问文件，支持多画质档位与多显示器切换。',
    link: { path: '/', query: { page: '2' }, label: '查看远程功能' }
  },
  {
    title: '服务器与 SSH',
    desc: '支持多标签 SSH 终端、SFTP 文件管理、密钥登录、端口转发、命令片段、多服务器批量执行与连接保活。',
    link: { path: '/', query: { page: '3' }, label: '查看服务器功能' }
  },
  {
    title: '事件与工具',
    desc: '事件可按时间或条件触发，执行通知、命令、HTTP 请求、写文件等动作；另有 13 项常用小工具和命令面板、悬浮窗等桌面功能。',
    link: { path: '/', query: { page: '8' }, label: '查看实用工具' }
  }
]
</script>

<template>
  <div class="about-page">
    <header class="about-head">
      <img class="about-logo" src="/icon.svg" alt="ToAS工具箱" />
      <div class="about-head-text">
        <span class="about-eyebrow">关于</span>
        <h1 class="about-title">ToAS工具箱</h1>
        <p class="about-desc">
          一个面向 Windows 的桌面工具合集，把硬件监测、SSH 终端、事件提醒和常用小工具放在同一个窗口里。程序在本地运行，配置与数据保存在本机。
        </p>
        <p class="about-version mono">当前版本 {{ siteRelease.version }} · 安装包 {{ siteRelease.downloadFileName }}</p>
      </div>
    </header>

    <div class="about-grid">
      <section class="about-card card">
        <h2 class="about-card-title">基本信息</h2>
        <dl class="about-info">
          <div v-for="item in info" :key="item.k" class="info-row">
            <dt>{{ item.k }}</dt>
            <dd :class="{ mono: item.mono }">{{ item.v }}</dd>
          </div>
        </dl>
        <p class="about-note">
          本项目基于 GPL-3.0 协议发布。使用 SSH、端口转发或脚本动作时产生的连接和系统变更，请自行确认目标环境与数据安全。
        </p>
      </section>

      <section class="about-card card">
        <h2 class="about-card-title">使用说明</h2>
        <ul class="about-notes">
          <li v-for="item in notes" :key="item.t">
            <span class="note-dot"></span>
            <div>
              <h3>{{ item.t }}</h3>
              <p>{{ item.d }}</p>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <section class="about-modules">
      <h2 class="about-section-title">主要功能</h2>
      <div class="module-grid">
        <article v-for="item in modules" :key="item.title" class="module-card card">
          <h3>{{ item.title }}</h3>
          <p>{{ item.desc }}</p>
          <router-link class="module-link" :to="item.link">{{ item.link.label }}</router-link>
        </article>
      </div>
    </section>

    <div class="about-links">
      <router-link to="/download" class="btn primary">下载 Windows 版</router-link>
      <router-link to="/tech" class="btn">查看技术实现</router-link>
      <router-link to="/changelog" class="btn">查看更新日志</router-link>
      <router-link to="/faq" class="btn">常见问题</router-link>
      <a class="btn" :href="GITEE_ISSUES_URL" target="_blank" rel="noopener noreferrer">问题反馈</a>
    </div>

    <SiteFooter />

    <BeianBar class="about-beian" />
  </div>
</template>

<style scoped>
.about-page {
  padding-top: calc(var(--nav-height) + 48px);
  width: min(920px, calc(100% - 48px));
  margin: 0 auto;
}

.about-beian {
  padding: 0 0 28px;
}

.about-head {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
}

.about-logo {
  flex: none;
  width: 58px;
  height: 58px;
  border-radius: 14px;
  border: 1px solid var(--border);
}

.about-head-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.about-eyebrow {
  color: var(--primary);
  font-size: 12.5px;
  font-weight: 600;
}

.about-title {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.5px;
  line-height: 1.25;
}

.about-desc {
  max-width: 620px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.8;
}

.about-version {
  color: var(--text-3);
  font-size: 12px;
}

.about-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 24px;
  margin-top: 28px;
}

.about-card {
  padding: 22px;
}

.about-card-title {
  margin-bottom: 14px;
  font-size: 15px;
  font-weight: 600;
}

.about-info {
  display: flex;
  flex-direction: column;
  margin: 0;
}

.info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.info-row dt {
  flex: none;
  color: var(--text-3);
}

.info-row dd {
  margin: 0;
  text-align: right;
  color: var(--text);
}

.about-note {
  margin-top: 14px;
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.8;
}

.about-notes {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.about-notes li {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.note-dot {
  flex: none;
  width: 7px;
  height: 7px;
  margin-top: 7px;
  border-radius: 50%;
  background: var(--primary);
}

.about-notes h3 {
  font-size: 13.5px;
  font-weight: 600;
  margin-bottom: 2px;
}

.about-notes p {
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.75;
}

.about-modules {
  margin-top: 36px;
}

.about-section-title {
  margin-bottom: 14px;
  font-size: 15px;
  font-weight: 600;
}

.module-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.module-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px;
  transition: transform var(--transition), box-shadow var(--transition), border-color var(--transition);
}

.module-card:hover {
  transform: translateY(-2px);
  border-color: rgba(47, 111, 237, 0.35);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.07);
}

.module-card h3 {
  font-size: 14.5px;
  font-weight: 600;
}

.module-card p {
  flex: 1;
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.75;
}

.module-link {
  color: var(--primary);
  /* margin: 0 auto; */
  text-align: center;
  font-size: 12.5px;
  font-weight: 500;
}

.module-link:hover {
  /* text-decoration: underline; */
}

.about-links {
  justify-content: center;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 28px;
}

@media (max-width: 760px) {
  .about-page {
    width: calc(100% - 32px);
    padding-top: calc(var(--nav-height) + 32px);
  }

  .about-grid {
    grid-template-columns: 1fr;
  }

  .module-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 480px) {
  .about-page {
    width: calc(100% - 24px);
  }

  .about-head {
    gap: 12px;
  }

  .about-logo {
    width: 46px;
    height: 46px;
    border-radius: 11px;
  }

  .about-title {
    font-size: 22px;
  }

  .about-desc {
    font-size: 13px;
    line-height: 1.7;
  }

  .about-card {
    padding: 16px;
  }

  .info-row {
    flex-direction: column;
    gap: 2px;
  }

  .info-row dd {
    text-align: left;
    word-break: break-word;
  }

  .about-links {
    gap: 8px;
  }

  .about-links .btn {
    flex: 1 1 auto;
    padding: 0 14px;
  }
}
</style>
