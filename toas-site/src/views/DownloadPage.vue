<script setup>
import { ref, computed } from 'vue'
import SiteFooter from '../components/SiteFooter.vue'
import BeianBar from '../components/BeianBar.vue'
import { siteRelease } from '../data/site'

const downloadUrl = computed(() => {
  if (siteRelease.downloadUrl) return siteRelease.downloadUrl
  return siteRelease.downloadFileName ? `/${siteRelease.downloadFileName}` : '/'
})
const highlights = computed(() => (siteRelease.items || []).slice(0, 4))
const copied = ref('')
const openFaq = ref(0)
let copyTimer = null

const features = [
  'IOnly 全屏硬件监测与 7 天历史趋势',
  '多标签 SSH、SFTP 文件管理与服务器监控',
  '事件自动化：条件触发、多步骤动作与重试',
  '13 项内置实用工具（对比、正则、哈希、文件清理等）',
  '全局命令面板、托盘常驻与桌面悬浮窗',
  '硬件信息库、装机清单与兼容性校验',
  'CPU 单核 / 多核性能测试',
  '配置一键备份与恢复'
]

const meta = computed(() => [
  { k: '版本', v: `${siteRelease.version} ${siteRelease.status}`.trim(), mono: true },
  { k: '更新日期', v: siteRelease.releaseDate, mono: true },
  { k: '安装包大小', v: siteRelease.fileSize },
  { k: '系统要求', v: 'Windows 7 / 10 / 11' }
])

const steps = [
  { t: '下载安装', d: '运行安装包，按提示完成安装' },
  { t: '启动即用', d: '打开 ToAS工具箱，无需注册登录' },
  { t: '本地保存', d: '数据保存在本机，不连接云端' }
]

const faqs = [
  {
    q: '数据保存在哪里？如何备份？',
    a: '事件、服务器配置、便签、布局等数据都保存在本机数据目录中，可在设置中查看目录位置，并使用“配置一键备份与恢复”打包或还原 .ryiod 与 .iolyt 文件。'
  },
  {
    q: '安装包无法下载怎么办？',
    a: '请确认浏览器未拦截下载，或右键复制下载链接后在新窗口打开；也可以尝试更换浏览器或关闭下载拦截插件。'
  },
  {
    q: '需要管理员权限吗？',
    a: '日常使用无需管理员权限。仅部分功能（例如结束高权限进程、管理系统服务）需要以管理员身份重新启动应用。'
  },
  {
    q: '支持自动更新吗？',
    a: '当前版本为本地离线运行，不包含自动更新组件。新版本发布后可查看版本日志，下载新安装包覆盖安装，配置会保留。'
  }
]

async function copyText(text, key) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
  copied.value = key
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copied.value = ''
  }, 1600)
}

function toggleFaq(index) {
  openFaq.value = openFaq.value === index ? -1 : index
}
</script>

<template>
  <div class="download-page">
    <header class="dl-head">
      <img class="dl-logo" src="/icon.svg" alt="ToAS工具箱" />
      <div class="dl-head-text">
        <div class="dl-title-row">
          <h1 class="dl-title">ToAS工具箱</h1>
          <span class="dl-version mono">{{ siteRelease.version }}</span>
          <span class="dl-tag">{{ siteRelease.status || 'BETA测试版' }}</span>
        </div>
        <p class="dl-desc">面向 Windows 的硬件监测、服务器管理与效率工具集</p>
      </div>
    </header>

    <section class="dl-panel">
      <div class="dl-action">
        <a class="btn primary dl-btn" :href="downloadUrl" :download="siteRelease.downloadFileName">
          <svg class="dl-btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8 2v8M4.5 6.8L8 10.3l3.5-3.5M2.5 13.5h11" />
          </svg>
          下载 Windows 版
        </a>
        <div class="dl-action-row">
          <button class="dl-copy-btn" type="button" @click="copyText(downloadUrl, 'link')">
            {{ copied === 'link' ? '已复制链接' : '复制下载链接' }}
          </button>
          <button class="dl-copy-btn" type="button" @click="copyText(`${siteRelease.version} ${siteRelease.downloadFileName} SHA256:${siteRelease.sha256}`, 'info')">
            {{ copied === 'info' ? '已复制版本信息' : '复制版本信息' }}
          </button>
        </div>
        <p class="dl-action-note">文件：<span class="mono">{{ siteRelease.downloadFileName }}</span> · 运行安装包并按提示完成安装。</p>
        <div class="dl-highlights">
          <span v-for="item in highlights" :key="item.text">{{ item.text }}</span>
        </div>
      </div>

      <dl class="dl-facts">
        <div v-for="m in meta" :key="m.k" class="fact-row">
          <dt>{{ m.k }}</dt>
          <dd :class="{ mono: m.mono }">{{ m.v }}</dd>
        </div>
        <div class="fact-row">
          <dt>SHA256</dt>
          <dd class="hash-line">
            <span class="mono hash-value" :title="siteRelease.sha256">{{ siteRelease.sha256.slice(0, 16) }}…</span>
            <button class="hash-copy" type="button" @click="copyText(siteRelease.sha256, 'hash')">
              {{ copied === 'hash' ? '已复制' : '复制' }}
            </button>
          </dd>
        </div>
        <div v-if="siteRelease.summary || siteRelease.versionDetails" class="fact-row fact-details">
          <dt>版本说明</dt>
          <dd>
            <p v-if="siteRelease.summary">{{ siteRelease.summary }}</p>
            <p v-if="siteRelease.versionDetails">{{ siteRelease.versionDetails }}</p>
          </dd>
        </div>
      </dl>
    </section>

    <div class="dl-body">
      <section class="dl-col">
        <h2 class="dl-col-title">包含功能</h2>
        <ul class="feature-list">
          <li v-for="f in features" :key="f">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12l4 4 10-10" />
            </svg>
            <span>{{ f }}</span>
          </li>
        </ul>
      </section>

      <div class="dl-side">
        <section class="dl-col">
          <h2 class="dl-col-title">安装步骤</h2>
          <ol class="step-list">
            <li v-for="(s, i) in steps" :key="s.t" class="step-item">
              <span class="step-no mono">{{ String(i + 1).padStart(2, '0') }}</span>
              <div class="step-text">
                <h3>{{ s.t }}</h3>
                <p>{{ s.d }}</p>
              </div>
            </li>
          </ol>
        </section>

        <section class="dl-col dl-faq">
          <h2 class="dl-col-title">常见问题</h2>
          <div v-for="(item, i) in faqs" :key="item.q" class="faq-item" :class="{ open: openFaq === i }">
            <button class="faq-q" type="button" :aria-expanded="openFaq === i" @click="toggleFaq(i)">
              <span>{{ item.q }}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <div v-show="openFaq === i" class="faq-a">{{ item.a }}</div>
          </div>
        </section>
      </div>
    </div>

    <SiteFooter />

    <BeianBar class="download-beian" />
  </div>
</template>

<style scoped>
.download-page {
  padding-top: calc(var(--nav-height) + 48px);
  width: min(920px, calc(100% - 48px));
  margin: 0 auto;
}

.download-beian {
  padding: 0 0 28px;
}

/* ---------------- 应用信息 ---------------- */
.dl-head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-bottom: 28px;
}

.dl-logo {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 13px;
  border: 1px solid var(--border);
}

.dl-head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.dl-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dl-title {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.4px;
  line-height: 1.3;
}

.dl-version {
  color: var(--primary);
  font-size: 12px;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
}

.dl-tag {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-3);
  font-size: 11px;
}

.dl-desc {
  color: var(--text-2);
  font-size: 14px;
}

/* ---------------- 下载区 ---------------- */
.dl-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 40px;
  padding: 28px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.dl-action {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.dl-btn {
  height: 46px;
  padding: 0 28px;
  font-size: 15px;
}

.dl-btn-icon {
  width: 16px;
  height: 16px;
}

.dl-action-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dl-copy-btn {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: #fff;
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.dl-copy-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
  background: var(--primary-soft);
}

.dl-action-note {
  max-width: 400px;
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.7;
}

.dl-highlights {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dl-highlights span {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--panel-soft);
  border: 1px solid var(--border);
  color: var(--text-2);
  font-size: 11.5px;
}

.dl-facts {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
}

.fact-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  font-size: 13px;
}

.fact-row dt {
  flex: none;
  color: var(--text-3);
}

.fact-row dd {
  margin: 0;
  text-align: right;
  color: var(--text);
}

.fact-hash {
  align-items: center;
}

.fact-details {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
}

.fact-details dd {
  text-align: left;
  color: var(--text-2);
  line-height: 1.7;
  word-break: break-word;
}

.fact-details dd p {
  margin: 0;
}

.fact-details dd p + p {
  margin-top: 4px;
}

.hash-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.hash-value {
  color: var(--text-2);
  font-size: 11.5px;
}

.hash-copy {
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: #fff;
  color: var(--primary);
  font-size: 11px;
  cursor: pointer;
}

.hash-copy:hover {
  background: var(--primary-soft);
}

/* ---------------- 功能与步骤 ---------------- */
.dl-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 52px;
  margin-top: 40px;
}

.dl-side {
  display: flex;
  flex-direction: column;
  gap: 32px;
  min-width: 0;
}

.dl-col-title {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border);
  color: var(--text-3);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.6px;
}

.feature-list li {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
  color: var(--text-2);
  font-size: 13.5px;
}

.feature-list li:last-child {
  border-bottom: none;
}

.feature-list svg {
  flex: none;
  width: 15px;
  height: 15px;
  margin-top: 2px;
  color: var(--accent);
}

.step-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.step-item {
  display: flex;
  gap: 16px;
  padding: 11px 0;
  border-bottom: 1px solid var(--border);
}

.step-item:last-child {
  border-bottom: none;
}

.step-no {
  flex: none;
  padding-top: 2px;
  color: var(--text-3);
  font-size: 12px;
}

.step-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.step-text h3 {
  font-size: 14px;
  font-weight: 600;
}

.step-text p {
  color: var(--text-3);
  font-size: 12.5px;
}

/* FAQ */
.faq-item {
  border-bottom: 1px solid var(--border);
}

.faq-item:last-child {
  border-bottom: none;
}

.faq-q {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 0;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.faq-q svg {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--text-3);
  transition: transform var(--transition), color var(--transition);
}

.faq-item.open .faq-q svg {
  transform: rotate(180deg);
  color: var(--primary);
}

.faq-a {
  padding: 0 0 12px;
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.75;
}

@media (max-width: 760px) {
  .download-page {
    width: calc(100% - 32px);
    padding-top: calc(var(--nav-height) + 32px);
  }

  .dl-panel {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .dl-body {
    grid-template-columns: 1fr;
    gap: 32px;
  }
}
</style>
