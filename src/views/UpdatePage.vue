<template>
  <div class="update-page">
    <header class="update-titlebar">
      <div class="update-brand">
        <img src="../../build/icon.png" alt="ToAS" class="brand-icon" />
        <span class="brand-name">ToAS工具箱</span>
        <span class="brand-divider"></span>
        <span class="brand-sub">软件更新</span>
      </div>
      <div class="window-controls">
        <button class="win-btn" type="button" title="最小化" @click="minimize">
          <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2 6h8" stroke="currentColor" stroke-width="1.2" /></svg>
        </button>
        <button class="win-btn close" type="button" title="关闭" @click="closeWindow">
          <svg viewBox="0 0 12 12" width="12" height="12"><path d="M3 3l6 6M9 3L3 9" stroke="currentColor" stroke-width="1.2" /></svg>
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
          <span>如果系统弹出权限确认窗口，请选择“是”；工具箱关闭后会在后台完成安装并自动启动新版本。</span>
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
            <button class="btn primary" type="button" @click="retry">重试更新</button>
            <button class="btn" type="button" @click="openInstaller">手动打开安装包</button>
            <button class="btn ghost" type="button" @click="goHome">返回主界面</button>
          </template>
          <template v-else-if="phase === 'latest'">
            <button class="btn primary" type="button" @click="goHome">进入工具箱</button>
          </template>
          <template v-else-if="phase === 'loading' || phase === 'downloading' || (phase === 'ready' && !starting)">
            <button class="btn ghost" type="button" @click="goHome">稍后更新</button>
            <button v-if="phase === 'ready' && !autoQueued" class="btn primary" type="button" @click="startInstall">立即安装</button>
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
      if (this.phase === 'installing') return '工具箱将关闭并在后台完成安装，安装完成后会自动打开新版本；如弹出系统权限提示请选择“是”。'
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
      if (this.phase === 'installing') return '安装过程在后台进行，请稍候并留意系统权限提示'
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
        desc: '关闭旧版本并创建后台更新任务',
        status:
          phase === 'ready'
            ? 'active'
            : phase === 'installing'
              ? progress >= 86
                ? 'done'
                : 'active'
              : phase === 'error' && hasPending
                ? 'error'
                : 'pending'
      }
      const step3 = {
        key: 'install',
        title: '重启并安装更新',
        desc: '后台静默安装并替换旧版本文件',
        status:
          phase === 'installing'
            ? progress >= 86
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
          const rawPercent = Math.max(0, Math.min(100, Number(payload.percent) || 0))
          this.progress = Math.max(this.progress, Math.min(68, Math.max(2, rawPercent * 0.68)))
          this.downloadInfo = {
            received: Number(payload.received) || 0,
            total: Number(payload.total) || 0
          }
        }
        return
      }
      if (phase === 'done') {
        if (this.phase === 'downloading') {
          this.progress = Math.max(this.progress, 68)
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
        this.progress = Math.max(this.progress, Number(payload.percent) || 0)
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
      if (code === 'HELPER_START_FAILED') {
        return '无法创建后台更新任务，请重试更新或点击“手动打开安装包”完成安装。'
      }
      if (code === 'INSTALLER_MISSING' || String(last?.message || '').includes('INSTALLER_MISSING')) {
        return '更新安装包已丢失，请返回设置页面重新下载更新。'
      }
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
          this.progress = 100
          this.error = this.describeInstallError(last)
          this.errorDetail = [last?.code, last?.message].filter(Boolean).join(' · ')
          this.refreshReleaseNotes()
          return
        }
        this.phase = 'ready'
        this.progress = Math.max(this.progress, 72)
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
        this.progress = Math.max(this.progress, 72)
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
      this.progress = Math.max(this.progress, 76)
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
        this.progress = Math.max(this.progress, 72)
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
  background: var(--bg);
  color: var(--text);
  font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
}

.update-titlebar {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: var(--titlebar-height);
  padding: 0 8px 0 12px;
  background: rgba(255, 255, 255, 0.92);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(8px);
}

.update-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  height: 100%;
  -webkit-app-region: drag;
  user-select: none;
}

.brand-icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.brand-name {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: var(--text);
}

.brand-divider {
  width: 1px;
  height: 12px;
  background: var(--border-strong);
}

.brand-sub {
  font-size: 12px;
  color: var(--text-3);
}

.window-controls {
  display: flex;
  align-items: center;
  gap: 2px;
  -webkit-app-region: no-drag;
}

.win-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  transition: background var(--transition), color var(--transition);
}

.win-btn:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.win-btn.close:hover {
  background: #e81123;
  color: #fff;
}

.update-main {
  min-height: calc(100vh - var(--titlebar-height));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 24px 28px;
  box-sizing: border-box;
}

.update-card {
  width: min(720px, 100%);
  padding: 22px 24px 20px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: linear-gradient(180deg, var(--panel), #fbfcfe);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04), 0 10px 28px rgba(16, 24, 40, 0.07);
  box-sizing: border-box;
}

.update-hero {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.hero-icon {
  position: relative;
  flex: none;
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: 1px solid rgba(47, 111, 237, 0.14);
  background: var(--primary-soft);
  color: var(--primary);
}

.hero-icon svg {
  width: 24px;
  height: 24px;
}

.hero-icon.error {
  color: var(--danger);
  background: var(--danger-soft);
  border-color: rgba(220, 38, 38, 0.18);
}

.hero-icon.latest {
  color: var(--success);
  background: rgba(22, 163, 74, 0.1);
  border-color: rgba(22, 163, 74, 0.18);
}

.hero-ring {
  position: absolute;
  inset: -4px;
  border-radius: 15px;
  border: 2px solid rgba(47, 111, 237, 0.14);
  border-top-color: var(--primary);
  animation: update-spin 1.4s linear infinite;
}

.phase-error .hero-ring {
  border-top-color: var(--danger);
}

.phase-latest .hero-ring {
  display: none;
}

.hero-copy {
  min-width: 0;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  margin-bottom: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.phase-error .eyebrow {
  background: var(--danger-soft);
  color: var(--danger);
}

.phase-latest .eyebrow {
  background: rgba(22, 163, 74, 0.1);
  color: var(--success);
}

.hero-copy h1 {
  margin: 0;
  font-size: 20px;
  line-height: 1.35;
  font-weight: 600;
  color: var(--text);
}

.hero-copy p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-2);
}

.version-strip {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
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
  color: var(--text-3);
}

.version-side b {
  font-size: 14px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: var(--text);
}

.version-side.target b {
  color: var(--primary);
}

.version-line {
  position: relative;
  width: 36px;
  height: 1px;
  background: linear-gradient(90deg, rgba(47, 111, 237, 0.12), rgba(47, 111, 237, 0.55));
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
  margin-top: 18px;
}

.progress-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}

.progress-head span {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.progress-head b {
  font-size: 18px;
  font-family: "Cascadia Mono", Consolas, monospace;
  color: var(--primary);
}

.phase-error .progress-head b {
  color: var(--danger);
}

.phase-latest .progress-head b {
  color: var(--success);
}

.progress-track {
  position: relative;
  height: 8px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
  transition: width 0.35s ease;
}

.phase-error .progress-fill {
  background: var(--danger);
}

.phase-latest .progress-fill {
  background: var(--success);
}

.progress-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(110deg, transparent 24%, rgba(255, 255, 255, 0.35) 45%, transparent 66%);
  transform: translateX(-100%);
  animation: update-shine 2.2s ease-in-out infinite;
  pointer-events: none;
}

.phase-error .progress-shine,
.phase-latest .progress-shine {
  display: none;
}

.progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 7px;
  font-size: 11.5px;
  color: var(--text-3);
}

.mono {
  font-family: "Cascadia Mono", Consolas, monospace;
}

.update-steps {
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.update-steps li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.update-steps li.active {
  border-color: rgba(47, 111, 237, 0.32);
  background: rgba(47, 111, 237, 0.045);
}

.update-steps li.done {
  border-color: rgba(22, 163, 74, 0.22);
}

.update-steps li.error {
  border-color: rgba(220, 38, 38, 0.26);
  background: rgba(220, 38, 38, 0.04);
}

.step-mark {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: #fff;
  color: #fff;
  box-sizing: border-box;
}

.update-steps li.done .step-mark {
  border-color: var(--success);
  background: var(--success);
}

.update-steps li.active .step-mark {
  border-color: var(--primary);
}

.update-steps li.error .step-mark {
  border-color: var(--danger);
  background: var(--danger);
}

.step-pulse {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--primary);
  animation: update-pulse 1.1s ease-in-out infinite;
}

.update-steps li.error .step-pulse {
  background: #fff;
  animation: none;
}

.step-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.step-copy b {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
}

.step-copy span {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-3);
}

.update-steps li.active .step-copy span {
  color: var(--text-2);
}

.error-panel {
  margin-top: 16px;
  padding: 12px 14px;
  border: 1px solid rgba(220, 38, 38, 0.24);
  border-radius: 10px;
  background: var(--danger-soft);
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
}

.error-title {
  margin-bottom: 3px;
  font-weight: 600;
  color: var(--danger);
}

.error-panel p {
  margin: 0;
}

.error-panel code {
  display: block;
  margin-top: 7px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.65);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11.5px;
  color: var(--text-2);
  word-break: break-all;
  user-select: text;
}

.permission-tip {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 9px 11px;
  border: 1px solid rgba(47, 111, 237, 0.18);
  border-radius: 10px;
  background: rgba(47, 111, 237, 0.05);
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.55;
}

.permission-tip svg {
  flex: none;
  color: var(--primary);
}

.release-block {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.release-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.release-head b {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.release-head span {
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-2);
}

.release-notes {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.release-notes li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-2);
}

.note-type {
  flex: none;
  margin-top: 1px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.5;
}

.note-type.feat {
  color: var(--primary);
  background: var(--primary-soft);
}

.note-type.fix {
  color: var(--danger);
  background: var(--danger-soft);
}

.note-type.improve {
  color: #0f9d67;
  background: rgba(15, 157, 103, 0.1);
}

.update-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
}

.action-note {
  font-size: 12px;
  color: var(--text-2);
}

.update-foot {
  margin: 14px 0 0;
  font-size: 11.5px;
  color: var(--text-3);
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
  55%,
  100% {
    transform: translateX(100%);
  }
}

@keyframes update-pulse {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (max-width: 640px) {
  .update-main {
    padding: 16px 14px 22px;
  }

  .update-card {
    padding: 18px 16px 16px;
  }

  .update-steps {
    grid-template-columns: 1fr;
  }
}
</style>
