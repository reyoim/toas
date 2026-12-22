<script>
import { formatBytes } from '../utils/format'
import { showDialog } from '../utils/dialog'

export default {
  name: 'DiskPage',
  data() {
    return {
      activeTab: 'temp',
      // 临时文件清理
      tempScanning: false,
      tempCleaning: false,
      tempResult: null,
      tempMessage: '',
      tempError: '',
      // 大文件扫描
      largeDir: '',
      largeMinSize: 100,
      largeScanning: false,
      largeResult: null,
      largeError: '',
      // 目录占用分析
      usageDir: '',
      usageScanning: false,
      usageResult: null,
      usageError: ''
    }
  },
  methods: {
    formatBytes,
    formatDate(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (!Number.isFinite(date.getTime())) return '—'
      const pad = (v) => String(v).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    percentOf(size, total) {
      if (!total) return 0
      return Math.min(100, Math.round((Number(size || 0) / total) * 100))
    },
    async pickDirectory(targetKey) {
      const result = await window.electronAPI?.pickToolDirectory?.()
      if (!result?.ok) return
      this[targetKey] = result.path
    },
    // ---------- 临时文件 ----------
    async scanTemp(silent = false) {
      if (this.tempScanning) return
      this.tempScanning = true
      if (!silent) {
        this.tempError = ''
        this.tempMessage = ''
      }
      try {
        const result = await window.electronAPI?.scanTempFiles?.()
        if (!result?.ok) {
          this.tempError = result?.error || '扫描临时文件失败'
          return
        }
        this.tempResult = result
        this.tempError = ''
      } catch (error) {
        this.tempError = `扫描临时文件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.tempScanning = false
      }
    },
    async cleanTemp(ids = [], label = '全部临时目录') {
      if (this.tempCleaning) return
      const singleTarget = ids.length === 1
        ? (this.tempResult?.targets || []).find((item) => item.id === ids[0])
        : null
      const cleanableCount = singleTarget ? singleTarget.cleanableCount : this.tempResult?.totalCount || 0
      const cleanableSize = singleTarget ? singleTarget.cleanableSize : this.tempResult?.totalSize || 0
      const summary = cleanableCount
        ? `（约 ${cleanableCount} 个文件，${formatBytes(cleanableSize)}）`
        : ''
      const firstConfirmed = await showDialog({
        title: '清理临时文件（1/3）',
        message: `即将清理${label}中超过 24 小时未修改的临时文件${summary}。正在使用或被占用的文件会自动跳过。`,
        confirmText: '继续',
        cancelText: '取消'
      })
      if (!firstConfirmed) return
      const secondConfirmed = await showDialog({
        title: '二次确认（2/3）',
        message: `清理操作会直接删除文件，不会进入回收站，删除后无法恢复。确定继续清理${label}吗？`,
        confirmText: '仍要继续',
        cancelText: '取消'
      })
      if (!secondConfirmed) return
      const thirdConfirmed = await showDialog({
        title: '最终确认（3/3）',
        message: `这是最后一次确认：清理${label}的操作不可撤销，请确认已了解风险并仍要执行清理。`,
        confirmText: '确认清理',
        cancelText: '取消'
      })
      if (!thirdConfirmed) return
      this.tempCleaning = true
      this.tempError = ''
      try {
        const result = await window.electronAPI?.cleanTempFiles?.({ ids })
        if (!result?.ok) {
          this.tempError = result?.error || '清理临时文件失败'
          return
        }
        this.tempMessage = `已清理 ${result.deletedCount} 个文件，释放 ${formatBytes(result.freedBytes)}${result.skippedCount ? `，跳过 ${result.skippedCount} 个占用中或无权限文件` : ''}`
        await this.scanTemp(true)
      } catch (error) {
        this.tempError = `清理临时文件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.tempCleaning = false
      }
    },
    // ---------- 大文件扫描 ----------
    async scanLargeFiles() {
      if (this.largeScanning) return
      this.largeScanning = true
      this.largeError = ''
      try {
        const result = await window.electronAPI?.findLargeFiles?.({
          dir: this.largeDir.trim(),
          minSizeMb: Number(this.largeMinSize) || 100
        })
        if (!result?.ok) {
          this.largeError = result?.error || '扫描大文件失败'
          this.largeResult = null
          return
        }
        this.largeResult = result
      } catch (error) {
        this.largeError = `扫描大文件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.largeScanning = false
      }
    },
    // ---------- 目录占用分析 ----------
    async analyzeUsage() {
      if (this.usageScanning) return
      if (!this.usageDir.trim()) {
        this.usageError = '请先选择或输入要分析的目录'
        return
      }
      this.usageScanning = true
      this.usageError = ''
      try {
        const result = await window.electronAPI?.analyzeDirectory?.({ dir: this.usageDir.trim() })
        if (!result?.ok) {
          this.usageError = result?.error || '目录分析失败'
          this.usageResult = null
          return
        }
        this.usageResult = result
      } catch (error) {
        this.usageError = `目录分析失败：${error?.message || error || '未知错误'}`
      } finally {
        this.usageScanning = false
      }
    }
  }
}
</script>

<template>
  <div class="page disk-page">

    <div class="disk-tabs">
      <button class="btn sm" :class="{ primary: activeTab === 'temp' }" type="button" @click="activeTab = 'temp'">临时文件清理</button>
      <button class="btn sm" :class="{ primary: activeTab === 'large' }" type="button" @click="activeTab = 'large'">大文件扫描</button>
      <button class="btn sm" :class="{ primary: activeTab === 'usage' }" type="button" @click="activeTab = 'usage'">目录占用分析</button>
    </div>

    <!-- 临时文件清理 -->
    <template v-if="activeTab === 'temp'">
      <div v-if="tempError" class="notice error">{{ tempError }}</div>
      <div v-if="tempMessage" class="notice">{{ tempMessage }}</div>
      <section class="card disk-card">
        <div class="disk-card-head">
          <div>
            <h3>临时文件</h3>
            <p class="muted small">扫描用户临时目录与系统临时目录，仅清理超过 24 小时未修改的文件，正在使用或被占用的文件会自动跳过。</p>
          </div>
          <div class="row wrap">
            <button class="btn" type="button" :disabled="tempScanning || tempCleaning" @click="scanTemp()">
              {{ tempScanning ? '扫描中…' : '扫描临时文件' }}
            </button>
            <button
              class="btn danger"
              type="button"
              :disabled="tempCleaning || tempScanning || !tempResult || !tempResult.totalCount"
              @click="cleanTemp([], '全部临时目录')"
            >
              {{ tempCleaning ? '清理中…' : `清理全部（${tempResult?.totalCount || 0} 个，${formatBytes(tempResult?.totalSize || 0)}）` }}
            </button>
          </div>
        </div>

        <div v-if="!tempResult" class="disk-empty muted">{{ tempScanning ? '正在扫描临时文件，请稍候…' : '点击「扫描临时文件」开始统计' }}</div>
        <template v-else>
          <div class="disk-summary">
            <div class="summary-item">
              <span class="muted small">可清理文件</span>
              <strong class="mono">{{ tempResult.totalCount }} 个</strong>
            </div>
            <div class="summary-item">
              <span class="muted small">可释放空间</span>
              <strong class="mono">{{ formatBytes(tempResult.totalSize) }}</strong>
            </div>
          </div>
          <div class="temp-targets">
            <div v-for="target in tempResult.targets" :key="target.id" class="temp-target">
              <div class="temp-target-main">
                <strong>{{ target.name }}</strong>
                <span class="mono small muted truncate" :title="target.path">{{ target.path }}</span>
                <div class="temp-target-stats">
                  <span>目录内文件：{{ target.totalCount }} 个 / {{ formatBytes(target.totalSize) }}</span>
                  <span>可清理：{{ target.cleanableCount }} 个 / {{ formatBytes(target.cleanableSize) }}</span>
                  <span v-if="target.truncated" class="badge warning">目录过大，仅统计部分文件</span>
                  <span v-if="!target.exists" class="badge">目录不存在</span>
                </div>
              </div>
              <button
                class="btn sm danger"
                type="button"
                :disabled="tempCleaning || tempScanning || !target.cleanableCount"
                @click="cleanTemp([target.id], target.name)"
              >清理此目录</button>
            </div>
          </div>
          <p class="muted small disk-note">{{ tempResult.note }}</p>
        </template>
      </section>
    </template>

    <!-- 大文件扫描 -->
    <template v-else-if="activeTab === 'large'">
      <div v-if="largeError" class="notice error">{{ largeError }}</div>
      <section class="card disk-card">
        <div class="disk-card-head">
          <div>
            <h3>大文件扫描</h3>
            <p class="muted small">递归扫描指定目录，列出超过设定大小的文件，默认扫描下载目录。</p>
          </div>
        </div>
        <div class="tool-row">
          <input v-model="largeDir" class="input mono" placeholder="留空 = 下载目录，或填写绝对路径" />
          <button class="btn" type="button" @click="pickDirectory('largeDir')">选择目录</button>
          <label class="inline-number">
            <span class="muted small">最小</span>
            <input v-model.number="largeMinSize" class="input" type="number" min="1" step="10" />
            <span class="muted small">MB</span>
          </label>
          <button class="btn primary" type="button" :disabled="largeScanning" @click="scanLargeFiles">
            {{ largeScanning ? '扫描中…' : '开始扫描' }}
          </button>
        </div>

        <div v-if="!largeResult" class="disk-empty muted">{{ largeScanning ? '正在扫描大文件，请稍候…' : '选择目录后点击「开始扫描」' }}</div>
        <template v-else>
          <div class="disk-summary">
            <div class="summary-item">
              <span class="muted small">扫描目录</span>
              <strong class="mono small-path truncate" :title="largeResult.dir">{{ largeResult.dir }}</strong>
            </div>
            <div class="summary-item">
              <span class="muted small">匹配文件</span>
              <strong class="mono">{{ largeResult.totalMatched }} 个（显示 {{ largeResult.files.length }} 个）</strong>
            </div>
            <div class="summary-item">
              <span class="muted small">已扫描文件</span>
              <strong class="mono">{{ largeResult.scannedCount }} 个</strong>
            </div>
            <span v-if="largeResult.truncated" class="badge warning">目录过大，结果可能不完整</span>
          </div>
          <div v-if="!largeResult.files.length" class="disk-empty muted">没有找到大于 {{ largeResult.minSizeMb }} MB 的文件</div>
          <div v-else class="file-list scroll-area">
            <div v-for="(file, index) in largeResult.files" :key="file.path" class="file-row">
              <span class="file-rank mono">{{ index + 1 }}</span>
              <div class="file-main">
                <span class="mono truncate" :title="file.path">{{ file.path }}</span>
                <span class="muted small">修改时间 {{ formatDate(file.modifiedAt) }}</span>
              </div>
              <strong class="mono file-size">{{ formatBytes(file.size) }}</strong>
            </div>
          </div>
        </template>
      </section>
    </template>

    <!-- 目录占用分析 -->
    <template v-else>
      <div v-if="usageError" class="notice error">{{ usageError }}</div>
      <section class="card disk-card">
        <div class="disk-card-head">
          <div>
            <h3>目录占用分析</h3>
            <p class="muted small">统计目录总大小、文件数量、子项占用排行、扩展名分布与最大文件。</p>
          </div>
        </div>
        <div class="tool-row">
          <input v-model="usageDir" class="input mono" placeholder="选择或输入要分析的绝对路径" />
          <button class="btn" type="button" @click="pickDirectory('usageDir')">选择目录</button>
          <button class="btn primary" type="button" :disabled="usageScanning" @click="analyzeUsage">
            {{ usageScanning ? '分析中…' : '开始分析' }}
          </button>
        </div>

        <div v-if="!usageResult" class="disk-empty muted">{{ usageScanning ? '正在分析目录占用，请稍候…' : '选择目录后点击「开始分析」' }}</div>
        <template v-else>
          <div class="disk-summary">
            <div class="summary-item">
              <span class="muted small">目录</span>
              <strong class="mono small-path truncate" :title="usageResult.dir">{{ usageResult.dir }}</strong>
            </div>
            <div class="summary-item">
              <span class="muted small">总大小</span>
              <strong class="mono">{{ formatBytes(usageResult.totalSize) }}</strong>
            </div>
            <div class="summary-item">
              <span class="muted small">文件 / 目录</span>
              <strong class="mono">{{ usageResult.fileCount }} / {{ usageResult.dirCount }}</strong>
            </div>
            <span v-if="usageResult.truncated" class="badge warning">目录过大，结果可能不完整</span>
          </div>

          <div class="usage-grid">
            <div class="usage-block">
              <h4>子项占用排行</h4>
              <div v-if="!usageResult.children.length" class="muted small">暂无数据</div>
              <div v-for="item in usageResult.children" :key="item.name" class="usage-row">
                <div class="usage-row-head">
                  <span class="mono truncate" :title="item.name">{{ item.name }}</span>
                  <span class="mono small">{{ formatBytes(item.size) }} · {{ percentOf(item.size, usageResult.totalSize) }}%</span>
                </div>
                <div class="usage-bar"><i :style="{ width: percentOf(item.size, usageResult.totalSize) + '%' }"></i></div>
              </div>
            </div>

            <div class="usage-block">
              <h4>扩展名分布</h4>
              <div v-if="!usageResult.extensions.length" class="muted small">暂无数据</div>
              <div v-for="item in usageResult.extensions" :key="item.ext" class="usage-row">
                <div class="usage-row-head">
                  <span class="mono truncate" :title="item.ext">{{ item.ext }}（{{ item.count }} 个）</span>
                  <span class="mono small">{{ formatBytes(item.size) }} · {{ percentOf(item.size, usageResult.totalSize) }}%</span>
                </div>
                <div class="usage-bar"><i :style="{ width: percentOf(item.size, usageResult.totalSize) + '%' }"></i></div>
              </div>
            </div>
          </div>

          <div class="usage-block">
            <h4>最大文件（前 20 个）</h4>
            <div v-if="!usageResult.largestFiles.length" class="muted small">暂无数据</div>
            <div v-else class="file-list">
              <div v-for="(file, index) in usageResult.largestFiles" :key="file.path" class="file-row">
                <span class="file-rank mono">{{ index + 1 }}</span>
                <div class="file-main">
                  <span class="mono truncate" :title="file.path">{{ file.relative || file.path }}</span>
                  <span class="muted small">修改时间 {{ formatDate(file.mtimeMs) }}</span>
                </div>
                <strong class="mono file-size">{{ formatBytes(file.size) }}</strong>
              </div>
            </div>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>

<style scoped>
.disk-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.disk-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.disk-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
}

.disk-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.disk-card-head h3 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 3px;
}

.disk-empty {
  padding: 28px 12px;
  text-align: center;
  font-size: 12.5px;
}

.disk-summary {
  display: flex;
  align-items: center;
  gap: 26px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  max-width: 100%;
}

.summary-item strong {
  font-size: 13px;
  font-weight: 600;
}

.small-path {
  max-width: 360px;
  font-weight: 500;
  color: var(--text-2);
}

.tool-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tool-row .input {
  flex: 1;
  min-width: 220px;
}

.inline-number {
  display: flex;
  align-items: center;
  gap: 6px;
}

.inline-number .input {
  width: 86px;
  flex: none;
  min-width: 0;
  text-align: center;
}

.temp-targets {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.temp-target {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
}

.temp-target-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.temp-target-main strong {
  font-size: 13px;
  font-weight: 600;
}

.temp-target-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: 11.5px;
  color: var(--text-2);
}

.disk-note {
  margin-top: -2px;
}

.file-list {
  display: flex;
  flex-direction: column;
  max-height: 420px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-bottom: 1px dashed var(--border);
}

.file-row:last-child {
  border-bottom: none;
}

.file-rank {
  width: 24px;
  flex: none;
  font-size: 11px;
  color: var(--text-3);
  text-align: right;
}

.file-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
  font-size: 12px;
}

.file-main .muted {
  font-size: 11px;
  color: var(--text-3);
}

.file-size {
  flex: none;
  font-size: 12px;
  color: var(--text);
}

.usage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.usage-block {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}

.usage-block h4 {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
}

.usage-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.usage-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.usage-row-head .small {
  flex: none;
  color: var(--text-2);
}

.usage-bar {
  height: 5px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.usage-bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
}

@media (max-width: 860px) {
  .usage-grid {
    grid-template-columns: 1fr;
  }

  .temp-target {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
