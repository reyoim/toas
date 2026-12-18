<template>
  <div class="update-page">
    <div class="update-glow glow-a"></div>
    <div class="update-glow glow-b"></div>

    <header class="update-window-bar">
      <div class="update-window-drag">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
            <path d="M5 7.5 12 4l7 3.5v9L12 20l-7-3.5v-9Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
            <path d="M5 7.5 12 11l7-3.5M12 11v9" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="brand-name">ToAS工具箱</span>
        <span class="brand-divider"></span>
        <span class="brand-sub">软件更新</span>
      </div>
      <div class="update-window-actions">
        <button class="window-btn" type="button" title="最小化" @click="minimize">
          <svg viewBox="0 0 12 12" width="11" height="11"><path d="M2 6h8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
        </button>
        <button class="window-btn close" type="button" title="关闭" @click="closeWindow">
          <svg viewBox="0 0 12 12" width="11" height="11"><path d="m2.5 2.5 7 7m0-7-7 7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg>
        </button>
      </div>
    </header>

    <main class="update-main">
      <section class="update-card" :class="`phase-${phase}`">
        <div class="update-hero">
          <div class="hero-icon" :class="phase">
            <svg v-if="phase === 'error'" viewBox="0 0 24 24" width="30" height="30" fill="none">
              <path d="M12 7v6m0 4h.01M10.3 4.9 3.5 16.6A2 2 0 0 0 5.2 19.6h13.6a2 2 0 0 0 1.7-3L13.7 4.9a2 2 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <svg v-else-if="phase === 'latest'" viewBox="0 0 24 24" width="30" height="30" fill="none">
              <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <svg v-else viewBox="0 0 24 24" width="30" height="30" fill="none">
              <path d="M12 4v10m0 0 4-4m-4 4-4-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M5 16.5v1.2A2.3 2.3 0 0 0 7.3 20h9.4a2.3 2.3 0 0 0 2.3-2.3v-1.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" />
            </svg>
            <span v-if="isBusy" class="hero-ring"></span>
          </div>
          <div class="hero-copy">
            <span class="eyebrow">{{ phaseLabel }}</span>
            <h1>{{ headline }}</h1>
            <p>{{ description }}</p>
          </div>
        </div>

        <div v-if="showVersions" class="version-strip">
          <div class="version-side">
            <span>当前版本</span>
            <b>{{ displayCurrent }}</b>
          </div>
          <span class="version-line"></span>
          <div class="version-side target">
            <span>目标版本</span>
            <b>{{ displayTarget }}</b>
          </div>
        </div>

        <div v-if="phase !== 'latest'" class="progress-block">
          <div class="progress-head">
            <span>{{ progressTitle }}</span>
            <b>{{ displayPercent }}%</b>
          </div>
          <div class="progress-track" role="progressbar" :aria-valuenow="displayPercent" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill" :style="{ width: displayPercent + '%' }"></div>
            <span class="progress-shine"></span>
          </div>
          <div class="progress-meta">
            <span>{{ phaseHint }}</span>
            <span v-if="phase === 'downloading' && downloadInfo.total" class="mono">
              {{ formatBytes(downloadInfo.received) }} / {{ formatBytes(downloadInfo.total) }}
            </span>
          </div>
        </div>

        <ol v-if="phase !== 'latest'" class="update-steps">
          <li v-for="step in steps" :key="step.key" :class="step.status">
            <span class="step-mark">
              <svg v-if="step.status === 'done'" viewBox="0 0 14 14" width="11" height="11" fill="none">
                <path d="m2.5 7.2 2.8 2.8 6.2-6.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span v-else-if="step.status === 'active'" class="step-pulse"></span>
            </span>
            <div class="step-copy">
              <b>{{ step.title }}</b>
              <span>{{ step.desc }}</span>
            </div>
          </li>
        </ol>

        <div v-if="error" class="error-panel" role="alert">
          <div class="error-title">更新未能完成</div>
          <p>{{ error }}</p>
          <code v-if="errorDetail">{{ errorDetail }}</code>
        </div>

        <div v-if="phase === 'installing'" class="permission-tip">
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none">
            <path d="M10 2.8 4 5.2v4.3c0 3.4 2.4 6.4 6 7.7 3.6-1.3 6-4.3 6-7.7V5.2L10 2.8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
            <path d="M10 7.2v3.2m0 2.2h.01" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
          <span>如果系统弹出权限确认窗口，请选择“是”，安装完成后会自动启动新版本。</span>
        </div>

        <div v-if="showNotes" class="release-block">
          <div class="release-head">
            <b>{{ versionTitle || `v${displayTarget}` }}</b>
            <span>{{ summary || '本次更新包含以下改进' }}</span>
          </div>
          <ul class="release-notes">
            <li v-for="(item, index) in releaseItems.slice(0, 6)" :key="index">
              <span class="note-type" :class="item.type">{{ typeLabel(item.type) }}</span>
              <span>{{ item.text }}</span>
            </li>
          </ul>
        </div>

        <div class="update-actions">
          <template v-if="phase === 'error'">
            <button class="action-btn primary" type="button" @click="retry">重试更新</button>
            <button class="action-btn" type="button" @click="openInstaller">手动打开安装包</button>
            <button class="action-btn ghost" type="button" @click="goHome">返回主界面</button>
          </template>
          <template v-else-if="phase === 'latest'">
            <button class="action-btn primary" type="button" @click="goHome">进入工具箱</button>
          </template>
          <template v-else-if="phase === 'loading' || phase === 'downloading' || (phase === 'ready' && !starting)">
            <button class="action-btn ghost" type="button" @click="goHome">稍后更新</button>
            <button v-if="phase === 'ready' && !autoQueued" class="action-btn primary" type="button" @click="startInstall">立即安装</button>
          </template>
          <span v-else-if="phase === 'installing'" class="action-note">正在安装更新，请保持程序关闭直到自动重启…</span>
        </div>
      </section>
      <p class="update-foot">ToAS工具箱 · 自动更新</p>
    </main>
  </div>
</template>

<script>
function normalizeVersion(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  return text.startsWith('v') || text.startsWith('V') ? `v${text.slice(1)}` : `v${text}`
}

export default {
  name: 'UpdatePage',
  data() {
    return {
      phase: 'loading',
      progress: 4,
      currentVersion: '',
      targetVersion: '',
      versionTitle: '',
      summary: '',
      releaseItems: [],
      pendingUpdate: null,
      downloadInfo: { received: 0, total: 0 },
      installMessage: '',
      error: '',
      errorDetail: '',
      starting: false,
      autoQueued: false,
      autoStartTimer: null,
      unsubscribeProgress: null
    }
  },
  computed: {
    displayPercent() {
      const value = Number(this.progress) || 0
      return Math.min(100, Math.max(0, Math.round(value)))
    },
    displayCurrent() {
      return normalizeVersion(this.currentVersion) || '当前版本'
    },
    displayTarget() {
      return normalizeVersion(this.targetVersion || this.pendingUpdate?.version) || '最新版本'
    },
    showVersions() {
      return Boolean(this.targetVersion || this.pendingUpdate) && this.phase !== 'latest'
    },
    isBusy() {
      return ['loading', 'downloading', 'ready', 'installing'].includes(this.phase)
    },
    phaseLabel() {
      if (this.phase === 'loading') return '检查更新'
      if (this.phase === 'downloading') return '下载更新'
      if (this.phase === 'ready') return '准备安装'
      if (this.phase === 'installing') return '安装更新'
      if (this.phase === 'error') return '更新异常'
      return '版本状态'
    },
    headline() {
      if (this.phase === 'loading') return '正在检查更新状态'
      if (this.phase === 'downloading') return `正在下载 ${this.displayTarget}`
      if (this.phase === 'ready') return '更新包已就绪'
      if (this.phase === 'installing') return '正在安装新版本'
      if (this.phase === 'error') return '更新未能完成'
      return '当前已是最新版本'
    },
    description() {
      if (this.phase === 'loading') return '正在读取本地更新记录并确认最新版本信息，请稍候。'
      if (this.phase === 'downloading') return '正在从官网下载安装包，下载完成后会自动校验并开始安装。'
      if (this.phase === 'ready') return '更新包已通过完整性校验，即将自动重启并完成安装。'
      if (this.phase === 'installing') return '工具箱即将关闭并启动安装程序，安装完成后会自动打开新版本。'
      if (this.phase === 'error') return '可以重试自动更新，或手动打开安装包按向导完成安装。'
      return `当前版本 ${this.displayCurrent} 已是最新，无需更新。`
    },
    progressTitle() {
      if (this.phase === 'installing') return this.installMessage || '正在安装更新'
      if (this.phase === 'downloading') return '下载安装包'
      if (this.phase === 'ready') return '校验完成，准备安装'
      if (this.phase === 'error') return '更新中断'
      return '检查更新'
    },
    phaseHint() {
      if (this.phase === 'loading') return '正在检查本地更新包与官网版本…'
      if (this.phase === 'downloading') return '保持网络连接，下载完成后自动安装'
      if (this.phase === 'ready') return '即将自动开始安装'
      if (this.phase === 'installing') return '安装过程中如出现权限提示，请点击“是”'
      if (this.phase === 'error') return '查看下方错误信息后重试'
      return ''
    },
    steps() {
      const phase = this.phase
      const hasPending = Boolean(this.pendingUpdate)
      const progress = this.displayPercent
      const step1 = {
        key: 'verify',
        title: '获取并校验更新包',
        desc: '检查版本并验证安装包 SHA256',
        status:
          phase === 'loading' || phase === 'downloading'
            ? 'active'
            : hasPending || phase === 'installing'
              ? 'done'
              : phase === 'error' && !hasPending
                ? 'error'
                : 'pending'
      }
      const step2 = {
        key: 'prepare',
        title: '准备安装程序',
        desc: '关闭旧版本并准备以管理员权限安装',
        status:
          phase === 'ready'
            ? 'active'
            : phase === 'installing'
              ? progress >= 42
                ? 'done'
                : 'active'
              : phase === 'error' && hasPending
                ? 'error'
                : 'pending'
      }
      const step3 = {
        key: 'install',
        title: '重启并安装更新',
        desc: '静默运行安装程序并替换旧版本文件',
        status:
          phase === 'installing'
            ? progress >= 68
              ? 'active'
              : 'pending'
            : 'pending'
      }
      const step4 = {
        key: 'launch',
        title: '启动新版本',
        desc: '安装完成后自动打开新版工具箱',
        status: 'pending'
      }
      return [step1, step2, step3, step4]
    },
    showNotes() {
      return ['loading', 'downloading', 'ready', 'installing', 'error'].includes(this.phase) && this.releaseItems.length > 0
    }
  },
  mounted() {
    const api = window.electronAPI
    this.unsubscribeProgress = api?.onUpdateProgress?.((payload) => this.onUpdateProgress(payload))
    this.init()
  },
  beforeUnmount() {
    if (this.autoStartTimer) {
      clearTimeout(this.autoStartTimer)
      this.autoStartTimer = null
    }
    try {
      this.unsubscribeProgress?.()
    } catch {
      // 忽略取消订阅异常
    }
    this.unsubscribeProgress = null
  },
  methods: {
    normalizeVersion,
    delay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms))
    },
    formatBytes(bytes) {
      const value = Number(bytes) || 0
      if (value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let size = value
      let index = 0
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024
        index += 1
      }
      return `${size >= 100 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`
    },
    typeLabel(type) {
      if (type === 'feat') return '新增'
      if (type === 'fix') return '修复'
      if (type === 'improve') return '优化'
      return '更新'
    },
    onUpdateProgress(payload) {
      if (!payload) return
      const phase = String(payload.phase || '')
      if (payload.version && !this.targetVersion) this.targetVersion = normalizeVersion(payload.version)
      if (phase === 'start' || phase === 'downloading') {
        if (this.phase === 'loading' || this.phase === 'downloading') {
          this.phase = 'downloading'
          this.progress = Math.min(99, Math.max(2, Number(payload.percent) || 0))
          this.downloadInfo = {
            received: Number(payload.received) || 0,
            total: Number(payload.total) || 0
          }
        }
        return
      }
      if (phase === 'done') {
        if (this.phase === 'downloading') {
          this.progress = 100
          this.downloadInfo = {
            received: Number(payload.received) || 0,
            total: Number(payload.total) || Number(payload.received) || 0
          }
        }
        return
      }
      if (phase === 'installing') {
        this.phase = 'installing'
        this.starting = true
        this.error = ''
        this.errorDetail = ''
        this.progress = Math.max(this.progress >= 100 ? 12 : this.progress, Number(payload.percent) || 0)
        if (payload.message) this.installMessage = String(payload.message)
        return
      }
      if (phase === 'error' && (this.phase === 'downloading' || this.phase === 'loading')) {
        this.fail(payload.error || '下载更新失败')
      }
    },
    fail(message, detail = '') {
      this.phase = 'error'
      this.starting = false
      this.error = String(message || '更新失败')
      this.errorDetail = String(detail || '')
    },
    describeInstallError(last) {
      const code = String(last?.code || '')
      if (code === 'ELEVATION_FAILED') {
        return '系统权限确认被取消或失败，请重试更新并在系统提示中点击“是”。'
      }
      if (code.startsWith('INSTALLER_EXIT_')) {
        return `安装程序异常退出（退出码 ${code.replace('INSTALLER_EXIT_', '')}），请确认没有其他程序占用后重试。`
      }
      if (code === 'INSTALLER_MISSING') return '更新安装包已丢失，请返回设置页面重新下载更新。'
      if (last?.status === 'installing' || code === 'STARTED') {
        return '上次更新安装未完成，可能是程序被提前关闭或系统阻止了安装，请重试。'
      }
      return `更新安装未完成：${last?.message || code || '未知错误'}`
    },
    async init() {
      this.phase = 'loading'
      this.progress = 4
      this.error = ''
      this.errorDetail = ''
      this.starting = false
      const api = window.electronAPI
      if (!api?.getUpdateState) {
        this.fail('当前环境不支持自动更新，请使用安装版工具箱。')
        return
      }
      let state = null
      try {
        state = await api.getUpdateState()
      } catch (error) {
        this.fail(error?.message || '无法读取更新状态')
        return
      }
      if (!state?.ok) {
        this.fail(state?.error || '无法读取更新状态')
        return
      }
      this.currentVersion = String(state.currentVersion || '')
      const pending = state.pending
      const last = state.lastInstall
      // 已有下载好的更新包时立即进入安装流程，不等待官网接口，避免网络慢导致白等
      if (pending?.installerPath) {
        this.pendingUpdate = pending
        this.targetVersion = normalizeVersion(pending.version || this.targetVersion)
        this.versionTitle = String(pending.versionTitle || '') || `ToAS工具箱 ${this.displayTarget}`
        const pendingVersion = normalizeVersion(pending.version)
        const lastVersion = normalizeVersion(last?.version)
        const sameVersion = Boolean(pendingVersion && lastVersion && pendingVersion === lastVersion)
        if (sameVersion && (last?.status === 'failed' || last?.status === 'installing')) {
          this.phase = 'error'
          this.progress = 0
          this.error = this.describeInstallError(last)
          this.errorDetail = [last?.code, last?.message].filter(Boolean).join(' · ')
          this.refreshReleaseNotes()
          return
        }
        this.phase = 'ready'
        this.progress = Math.max(this.progress, 18)
        this.installMessage = '更新包校验完成，即将开始安装'
        this.refreshReleaseNotes()
        if (this.$route.query.auto !== '0') {
          this.autoQueued = true
          this.autoStartTimer = setTimeout(() => {
            this.autoStartTimer = null
            this.startInstall()
          }, 650)
        }
        return
      }
      let check = null
      try {
        check = await api.checkUpdate?.()
      } catch {
        check = null
      }
      if (this.phase !== 'loading') return
      if (check?.ok) {
        this.applyCheckInfo(check)
      }
      if (check && check.ok === false) {
        this.fail(check.error || '检查更新失败')
        return
      }
      if (check?.ok && check.hasUpdate) {
        await this.downloadAndInstall()
        return
      }
      this.phase = 'latest'
      this.progress = 100
      if (!this.targetVersion) this.targetVersion = this.currentVersion
    },
    applyCheckInfo(check, onlyMissing = false) {
      if (!check?.ok) return
      if (!onlyMissing || !this.releaseItems.length) {
        this.releaseItems = Array.isArray(check.items) ? check.items.slice(0, 30) : []
      }
      if (!onlyMissing || !this.summary) this.summary = String(check.summary || '')
      if (!onlyMissing || !this.versionTitle || this.versionTitle.startsWith('ToAS工具箱')) {
        if (check.versionTitle) this.versionTitle = String(check.versionTitle)
      }
      if ((!onlyMissing || !this.targetVersion) && (check.latestVersion || check.version)) {
        this.targetVersion = normalizeVersion(check.latestVersion || check.version)
      }
    },
    refreshReleaseNotes() {
      const api = window.electronAPI
      if (!api?.checkUpdate) return
      Promise.resolve(api.checkUpdate())
        .then((check) => {
          if (check?.ok && ['loading', 'ready', 'downloading', 'installing'].includes(this.phase)) {
            this.applyCheckInfo(check, true)
          }
        })
        .catch(() => {})
    },
    async downloadAndInstall() {
      const api = window.electronAPI
      if (!api?.downloadUpdate) {
        this.fail('当前环境不支持下载更新')
        return
      }
      this.phase = 'downloading'
      this.progress = 2
      this.downloadInfo = { received: 0, total: 0 }
      try {
        const result = await api.downloadUpdate()
        if (!result?.ok) throw new Error(result?.error || '下载更新失败')
        this.pendingUpdate = {
          version: result.version,
          fileName: result.fileName,
          installerPath: result.installerPath,
          size: result.size,
          sha256: result.sha256
        }
        if (result.version) this.targetVersion = normalizeVersion(result.version)
        this.progress = 100
        this.phase = 'ready'
        this.installMessage = '更新包校验完成，即将开始安装'
        await this.delay(350)
        await this.startInstall()
      } catch (error) {
        this.fail(error?.message || '下载更新失败')
      }
    },
    async startInstall() {
      if (this.starting || this.phase === 'installing') return
      const api = window.electronAPI
      if (!api?.installUpdate) {
        this.fail('当前环境不支持自动安装更新')
        return
      }
      if (this.autoStartTimer) {
        clearTimeout(this.autoStartTimer)
        this.autoStartTimer = null
      }
      if (!this.pendingUpdate) {
        try {
          const state = await api.getUpdateState?.()
          if (state?.ok && state.pending) this.pendingUpdate = state.pending
        } catch {
          // 忽略
        }
      }
      if (!this.pendingUpdate) {
        this.fail('没有已下载的更新包，请返回设置页面重新下载。')
        return
      }
      this.autoQueued = false
      this.starting = true
      this.phase = 'installing'
      this.error = ''
      this.errorDetail = ''
      this.progress = Math.max(this.progress >= 100 ? 12 : this.progress, 12)
      this.installMessage = '正在准备安装更新…'
      try {
        const result = await api.installUpdate()
        if (!result?.ok) {
          this.starting = false
          this.fail(result?.error || '无法启动更新安装程序')
        }
      } catch (error) {
        this.starting = false
        this.fail(error?.message || '无法启动更新安装程序')
      }
    },
    async retry() {
      this.error = ''
      this.errorDetail = ''
      this.starting = false
      if (this.pendingUpdate) {
        this.phase = 'ready'
        this.progress = Math.max(this.progress, 18)
        await this.startInstall()
      } else {
        await this.init()
      }
    },
    async openInstaller() {
      const api = window.electronAPI
      if (!api?.openUpdateInstaller) {
        this.fail('当前环境无法打开安装包')
        return
      }
      try {
        const result = await api.openUpdateInstaller()
        if (!result?.ok) throw new Error(result?.error || '无法打开安装包')
        this.errorDetail = '已打开安装包，请按安装向导完成安装'
      } catch (error) {
        this.fail(error?.message || '无法打开安装包')
      }
    },
    goHome() {
      if (this.phase === 'installing') return
      if (this.autoStartTimer) {
        clearTimeout(this.autoStartTimer)
        this.autoStartTimer = null
      }
      const target = this.$route.query.from === 'settings' ? '/settings' : '/ionly'
      this.$router.push(target).catch(() => {})
    },
    minimize() {
      window.electronAPI?.minimize?.()
    },
    closeWindow() {
      if (window.electronAPI?.quit) window.electronAPI.quit()
      else window.electronAPI?.close?.()
    }
  }
}
</script>

<style scoped>
.update-page {
  position: fixed;
  inset: 0;
  overflow: auto;
  background: linear-gradient(145deg, #f6f8fc 0%, #eef3fb 48%, #f7f9fc 100%);
  color: #172033;
  font-family: "Microsoft YaHei UI", "Segoe UI", "PingFang SC", sans-serif;
}

.update-glow {
  position: fixed;
  border-radius: 999px;
  filter: blur(12px);
  pointer-events: none;
}

.glow-a {
  width: 460px;
  height: 460px;
  left: -160px;
  top: -180px;
  background: radial-gradient(circle, rgba(47, 111, 237, 0.2), rgba(47, 111, 237, 0));
}

.glow-b {
  width: 520px;
  height: 520px;
  right: -180px;
  bottom: -240px;
  background: radial-gradient(circle, rgba(35, 179, 160, 0.16), rgba(35, 179, 160, 0));
}

.update-window-bar {
  position: relative;
  z-index: 2;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px 0 16px;
}

.update-window-drag {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  -webkit-app-region: drag;
  user-select: none;
}

.brand-mark {
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(135deg, #2f6fed, #4f8df7);
  color: #fff;
  box-shadow: 0 4px 10px rgba(47, 111, 237, 0.28);
}

.brand-name {
  font-size: 13px;
  font-weight: 700;
  color: #1d2a44;
}

.brand-divider {
  width: 1px;
  height: 12px;
  background: rgba(23, 32, 51, 0.14);
}

.brand-sub {
  font-size: 12px;
  color: #7a879e;
}

.update-window-actions {
  display: flex;
  gap: 4px;
  -webkit-app-region: no-drag;
}

.window-btn {
  width: 32px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: #6b778c;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease;
}

.window-btn:hover {
  background: rgba(23, 32, 51, 0.07);
  color: #23304a;
}

.window-btn.close:hover {
  background: #e5484d;
  color: #fff;
}

.update-main {
  position: relative;
  z-index: 1;
  min-height: calc(100vh - 44px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 18px 24px 28px;
  box-sizing: border-box;
}

.update-card {
  width: min(640px, 100%);
  padding: 28px 30px 24px;
  border: 1px solid rgba(47, 111, 237, 0.12);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 22px 60px rgba(31, 51, 92, 0.13), 0 2px 8px rgba(31, 51, 92, 0.05);
  backdrop-filter: blur(14px);
  box-sizing: border-box;
}

.update-hero {
  display: flex;
  align-items: center;
  gap: 18px;
}

.hero-icon {
  position: relative;
  flex: none;
  width: 62px;
  height: 62px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  color: #fff;
  background: linear-gradient(135deg, #2f6fed, #5b95f8);
  box-shadow: 0 12px 24px rgba(47, 111, 237, 0.26);
}

.hero-icon.error {
  background: linear-gradient(135deg, #e05257, #f07c6b);
  box-shadow: 0 12px 24px rgba(224, 82, 87, 0.24);
}

.hero-icon.latest {
  background: linear-gradient(135deg, #18a67d, #3cc7a0);
  box-shadow: 0 12px 24px rgba(24, 166, 125, 0.22);
}

.hero-ring {
  position: absolute;
  inset: -6px;
  border-radius: 22px;
  border: 2px solid rgba(47, 111, 237, 0.22);
  border-top-color: rgba(47, 111, 237, 0.78);
  animation: update-spin 1.5s linear infinite;
}

.phase-installing .hero-ring {
  animation-duration: 1s;
}

.hero-copy {
  min-width: 0;
}

.eyebrow {
  display: inline-block;
  margin-bottom: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(47, 111, 237, 0.09);
  color: #2f6fed;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.hero-copy h1 {
  margin: 0;
  font-size: 24px;
  line-height: 1.28;
  letter-spacing: -0.01em;
  color: #16213a;
}

.hero-copy p {
  margin: 7px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #64718a;
}

.version-strip {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 20px;
  padding: 12px 16px;
  border: 1px solid rgba(47, 111, 237, 0.1);
  border-radius: 12px;
  background: linear-gradient(120deg, rgba(47, 111, 237, 0.055), rgba(47, 111, 237, 0.02));
}

.version-side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.version-side span {
  font-size: 11px;
  color: #7c89a0;
}

.version-side b {
  font-size: 15px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: #3c4962;
}

.version-side.target b {
  color: #2f6fed;
}

.version-line {
  width: 36px;
  height: 1px;
  background: linear-gradient(90deg, rgba(47, 111, 237, 0.1), rgba(47, 111, 237, 0.55));
  position: relative;
}

.version-line::after {
  content: "";
  position: absolute;
  right: -1px;
  top: -3px;
  width: 7px;
  height: 7px;
  border-top: 1.5px solid rgba(47, 111, 237, 0.65);
  border-right: 1.5px solid rgba(47, 111, 237, 0.65);
  transform: rotate(45deg);
}

.progress-block {
  margin-top: 22px;
}

.progress-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 9px;
}

.progress-head span {
  font-size: 13px;
  font-weight: 600;
  color: #2b3852;
}

.progress-head b {
  font-size: 20px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: #2f6fed;
}

.progress-track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  background: #e8eef8;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #2f6fed, #5b95f8 55%, #4cc4b0);
  transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: 0 0 14px rgba(47, 111, 237, 0.35);
}

.phase-error .progress-fill {
  background: linear-gradient(90deg, #e05257, #f08a7a);
  box-shadow: none;
}

.progress-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 20%, rgba(255, 255, 255, 0.28) 45%, transparent 70%);
  transform: translateX(-100%);
  animation: update-shine 2.2s ease-in-out infinite;
  pointer-events: none;
}

.progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 7px;
  font-size: 11.5px;
  color: #7c89a0;
}

.mono {
  font-family: "Cascadia Mono", Consolas, monospace;
}

.update-steps {
  margin: 20px 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.update-steps li {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid #edf1f7;
  border-radius: 11px;
  background: #fafcff;
  transition: border-color 0.25s ease, background 0.25s ease;
}

.update-steps li.active {
  border-color: rgba(47, 111, 237, 0.28);
  background: rgba(47, 111, 237, 0.055);
}

.update-steps li.done {
  border-color: rgba(24, 166, 125, 0.2);
  background: rgba(24, 166, 125, 0.045);
}

.update-steps li.error {
  border-color: rgba(224, 82, 87, 0.24);
  background: rgba(224, 82, 87, 0.045);
}

.step-mark {
  flex: none;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1.5px solid #ccd5e3;
  color: #18a67d;
  background: #fff;
  margin-top: 1px;
}

.done .step-mark {
  border-color: #18a67d;
  background: rgba(24, 166, 125, 0.12);
}

.active .step-mark {
  border-color: #2f6fed;
}

.error .step-mark {
  border-color: #e05257;
  background: rgba(224, 82, 87, 0.12);
}

.step-pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2f6fed;
  animation: update-pulse 1.1s ease-in-out infinite;
}

.step-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.step-copy b {
  font-size: 12px;
  font-weight: 600;
  color: #2b3852;
}

.step-copy span {
  font-size: 10.5px;
  line-height: 1.45;
  color: #8490a6;
}

.permission-tip {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 16px;
  padding: 9px 11px;
  border-radius: 10px;
  background: rgba(233, 168, 34, 0.09);
  color: #8a6114;
  font-size: 11.5px;
  line-height: 1.55;
}

.permission-tip svg {
  flex: none;
  margin-top: 1px;
}

.error-panel {
  margin-top: 16px;
  padding: 12px 14px;
  border: 1px solid rgba(224, 82, 87, 0.2);
  border-radius: 11px;
  background: rgba(224, 82, 87, 0.055);
}

.error-title {
  font-size: 12.5px;
  font-weight: 700;
  color: #c43b41;
}

.error-panel p {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.65;
  color: #7f3b3f;
}

.error-panel code {
  display: inline-block;
  margin-top: 7px;
  padding: 3px 6px;
  border-radius: 5px;
  background: rgba(224, 82, 87, 0.09);
  color: #a54a50;
  font-size: 10.5px;
  word-break: break-all;
}

.release-block {
  margin-top: 18px;
  padding: 13px 14px;
  border: 1px solid #e9eef7;
  border-radius: 12px;
  background: #fbfcfe;
}

.release-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.release-head b {
  font-size: 12.5px;
  color: #2b3852;
}

.release-head span {
  font-size: 11.5px;
  line-height: 1.55;
  color: #7c89a0;
}

.release-notes {
  margin: 9px 0 0;
  padding: 0;
  list-style: none;
  max-height: 132px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.release-notes li {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  font-size: 11.5px;
  line-height: 1.55;
  color: #4d5b74;
}

.note-type {
  flex: none;
  margin-top: 1px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(47, 111, 237, 0.1);
  color: #2f6fed;
  font-size: 10px;
  font-weight: 600;
}

.note-type.fix {
  background: rgba(224, 82, 87, 0.1);
  color: #d04c52;
}

.note-type.improve {
  background: rgba(24, 166, 125, 0.1);
  color: #128a68;
}

.update-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 20px;
  min-height: 36px;
}

.action-btn {
  height: 36px;
  padding: 0 16px;
  border: 1px solid #dbe3ef;
  border-radius: 9px;
  background: #fff;
  color: #3c4962;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}

.action-btn:hover {
  border-color: #c2cfe3;
  background: #f8faff;
}

.action-btn:active {
  transform: translateY(1px);
}

.action-btn.primary {
  border-color: transparent;
  background: linear-gradient(135deg, #2f6fed, #4c89f5);
  color: #fff;
  box-shadow: 0 8px 18px rgba(47, 111, 237, 0.24);
}

.action-btn.primary:hover {
  box-shadow: 0 10px 22px rgba(47, 111, 237, 0.3);
}

.action-btn.ghost {
  border-color: transparent;
  background: transparent;
  color: #7c89a0;
}

.action-btn.ghost:hover {
  background: rgba(23, 32, 51, 0.055);
  color: #3c4962;
}

.action-note {
  font-size: 11.5px;
  color: #7c89a0;
}

.update-foot {
  margin: 14px 0 0;
  font-size: 11px;
  color: #99a4b7;
  letter-spacing: 0.03em;
}

@keyframes update-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes update-shine {
  0% {
    transform: translateX(-100%);
  }
  60%,
  100% {
    transform: translateX(100%);
  }
}

@keyframes update-pulse {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

@media (max-width: 560px) {
  .update-card {
    padding: 22px 18px 20px;
  }
  .update-hero {
    gap: 14px;
  }
  .hero-icon {
    width: 52px;
    height: 52px;
    border-radius: 15px;
  }
  .hero-copy h1 {
    font-size: 20px;
  }
  .update-steps {
    grid-template-columns: 1fr;
  }
}
</style>
