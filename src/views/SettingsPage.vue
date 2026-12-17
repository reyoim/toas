<script>
export default {
  name: 'SettingsPage',
  props: {
    settings: { type: Object, required: true },
    message: { type: String, default: '' },
    moveFiles: { type: Boolean, default: true },
    info: { type: Object, default: null }
  },
  emits: [
    'update-setting',
    'update:move-files',
    'pick-data-dir',
    'reset-data-dir',
    'relaunch-admin',
    'pick-layout-dir',
    'reset-layout-dir',
    'backup-config',
    'restore-config',
    'show-about'
  ],
  data() {
    return {
      alerts: {
        enabled: false,
        cpuUsage: 90,
        cpuTemperature: 85,
        memoryUsage: 90,
        diskFreeGb: 5,
        duration: 10
      }
    }
  },
  watch: {
    'settings.monitorAlerts': {
      handler(value) {
        if (value && typeof value === 'object') this.alerts = { ...this.alerts, ...value }
      },
      deep: true,
      immediate: true
    }
  },
  methods: {
    toggle(key, value) {
      this.$emit('update-setting', key, !value)
    },
    emitAlerts(next) {
      this.alerts = next
      this.$emit('update-setting', 'monitorAlerts', next)
    },
    toggleAlerts() {
      this.emitAlerts({ ...this.alerts, enabled: !this.alerts.enabled })
    },
    updateAlertNumber(key, event) {
      const value = Number(event.target.value)
      if (!Number.isFinite(value)) {
        event.target.value = String(this.alerts[key] ?? '')
        return
      }
      const min = key === 'duration' ? 1 : 0
      this.emitAlerts({ ...this.alerts, [key]: Math.max(min, value) })
    },
    updateHotkey(event) {
      const value = String(event.target.value || '').trim()
      if (!value) {
        event.target.value = this.settings.commandPanelHotkey || 'CommandOrControl+Shift+Space'
        return
      }
      this.$emit('update-setting', 'commandPanelHotkey', value)
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>设置</h2>
        <div class="desc">配置启动行为、连接策略与数据存放位置</div>
      </div>
    </div>

    <div v-if="message" class="notice setting-message">{{ message }}</div>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">基本设置</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">开机自动启动</div>
            <div class="setting-desc">登录 Windows 后自动在后台启动 ToAS工具箱</div>
          </div>
          <button class="switch" :class="{ on: settings.autoStart }" type="button" @click="toggle('autoStart', settings.autoStart)"></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">开机自动进入全屏 Information Only 模式</div>
            <div class="setting-desc">启动后直接进入首页 IOnly 全屏预览，按 Esc 退出全屏</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.autoFullscreenIOnly }"
            type="button"
            @click="toggle('autoFullscreenIOnly', settings.autoFullscreenIOnly)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">全屏时自动隐藏鼠标</div>
            <div class="setting-desc">全屏预览时 8 秒无鼠标操作将隐藏光标，移动鼠标后恢复显示</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.hideCursorFullscreen }"
            type="button"
            @click="toggle('hideCursorFullscreen', settings.hideCursorFullscreen)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">请求管理员权限</div>
            <div class="setting-desc">
              开启后双击程序或快捷方式会自动弹出 UAC 请求管理员权限
              <span v-if="settings.isAdmin" class="badge success">当前已是管理员</span>
            </div>
          </div>
          <div class="row">
            <button class="switch" :class="{ on: settings.requireAdmin }" type="button" @click="toggle('requireAdmin', settings.requireAdmin)"></button>
            <button
              class="btn sm"
              type="button"
              :disabled="settings.isAdmin"
              @click="$emit('relaunch-admin')"
            >
              {{ settings.isAdmin ? '已获得权限' : '以管理员重启' }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">连接配置</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">自动连接服务器</div>
            <div class="setting-desc">进入服务器页面时自动连接已保存的默认服务器</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.autoConnectServer }"
            type="button"
            @click="toggle('autoConnectServer', settings.autoConnectServer)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">SSH 连接保活</div>
            <div class="setting-desc">开启后服务器连接每 15 秒发送保活探测，减少闲置断开（单台服务器可在编辑中单独关闭）</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.sshKeepAlive }"
            type="button"
            @click="toggle('sshKeepAlive', settings.sshKeepAlive)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">离开页面时确认</div>
            <div class="setting-desc">服务器处于连接状态时，离开服务器或 IOnly 页面需要二次确认</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.confirmLeaveServer }"
            type="button"
            @click="toggle('confirmLeaveServer', settings.confirmLeaveServer)"
          ></button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">桌面效率</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">全局命令面板快捷键</div>
            <div class="setting-desc">
              在任何窗口按下快捷键即可呼出命令面板，搜索页面、工具、事件与快捷动作
              <span v-if="settings.commandPanelEnabled && settings.hotkeyRegistered" class="badge success">已生效</span>
              <span v-else-if="settings.commandPanelEnabled && settings.hotkeyError" class="badge danger">{{ settings.hotkeyError }}</span>
            </div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.commandPanelEnabled }"
            type="button"
            @click="toggle('commandPanelEnabled', settings.commandPanelEnabled)"
          ></button>
        </div>

        <div v-if="settings.commandPanelEnabled" class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">快捷键组合</div>
            <div class="setting-desc">使用 Electron Accelerator 写法，例如 CommandOrControl+Shift+Space</div>
          </div>
          <div class="path-row">
            <input
              class="input mono"
              :value="settings.commandPanelHotkey"
              placeholder="CommandOrControl+Shift+Space"
              @change="updateHotkey"
            />
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">关闭窗口时最小化到托盘</div>
            <div class="setting-desc">关闭主窗口后程序继续在系统托盘运行，可从托盘菜单重新打开或退出</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.closeToTray }"
            type="button"
            @click="toggle('closeToTray', settings.closeToTray)"
          ></button>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">桌面迷你悬浮窗</div>
            <div class="setting-desc">在桌面显示置顶的小悬浮窗，实时展示 CPU、内存、温度与网速，并提供快捷按钮</div>
          </div>
          <button
            class="switch"
            :class="{ on: settings.miniWidgetOpen }"
            type="button"
            @click="toggle('miniWidgetOpen', settings.miniWidgetOpen)"
          ></button>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">阈值告警</span></div>
      <div class="card-body setting-body">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">监控阈值告警</div>
            <div class="setting-desc">开启后，指标持续超过阈值指定秒数会发送系统通知并在页面显示提示</div>
          </div>
          <button class="switch" :class="{ on: alerts.enabled }" type="button" @click="toggleAlerts"></button>
        </div>

        <div class="alert-grid">
          <label class="alert-field">
            <span class="label">CPU 使用率超过（%）</span>
            <input class="input" type="number" min="0" max="100" step="1" :value="alerts.cpuUsage" @change="updateAlertNumber('cpuUsage', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">内存使用率超过（%）</span>
            <input class="input" type="number" min="0" max="100" step="1" :value="alerts.memoryUsage" @change="updateAlertNumber('memoryUsage', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">CPU 温度超过（℃）</span>
            <input class="input" type="number" min="0" max="120" step="1" :value="alerts.cpuTemperature" @change="updateAlertNumber('cpuTemperature', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">磁盘剩余低于（GB）</span>
            <input class="input" type="number" min="0" step="0.5" :value="alerts.diskFreeGb" @change="updateAlertNumber('diskFreeGb', $event)" />
          </label>
          <label class="alert-field">
            <span class="label">持续超过（秒）</span>
            <input class="input" type="number" min="1" max="3600" step="1" :value="alerts.duration" @change="updateAlertNumber('duration', $event)" />
          </label>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">数据与布局</span></div>
      <div class="card-body setting-body">
        <div class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">数据目录</div>
            <div class="setting-desc">事件、日志与监控数据的 .ryiod 文件保存位置</div>
          </div>
          <div class="path-row">
            <input class="input mono" :value="settings.dataDir || settings.defaultDataDir" readonly />
            <button class="btn" type="button" @click="$emit('pick-data-dir')">选择目录</button>
            <button class="btn" type="button" @click="$emit('reset-data-dir')">恢复默认</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">切换时移动旧文件</div>
            <div class="setting-desc">关闭时仅复制，保留原目录中的历史数据</div>
          </div>
          <button
            class="switch"
            :class="{ on: moveFiles }"
            type="button"
            @click="$emit('update:move-files', !moveFiles)"
          ></button>
        </div>

        <div class="setting-row column">
          <div class="setting-info">
            <div class="setting-name">IOnly 布局目录</div>
            <div class="setting-desc">布局以 .iolyt 文件保存，可在不同设备间共享</div>
          </div>
          <div class="path-row">
            <input class="input mono" :value="settings.layoutDir || settings.defaultLayoutDir" readonly />
            <button class="btn" type="button" @click="$emit('pick-layout-dir')">选择目录</button>
            <button class="btn" type="button" @click="$emit('reset-layout-dir')">恢复默认</button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-name">配置一键备份与恢复</div>
            <div class="setting-desc">将数据目录中的 .ryiod 配置与 .iolyt 布局打包为单个备份文件，恢复时覆盖当前配置</div>
          </div>
          <div class="row">
            <button class="btn" type="button" @click="$emit('backup-config')">备份配置</button>
            <button class="btn" type="button" @click="$emit('restore-config')">恢复配置</button>
          </div>
        </div>
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">帮助与关于</span></div>
      <div class="card-body help-body">
        <ul class="help-list">
          <li>标题栏「编辑 / 取消」用于显示或隐藏 IOnly 布局编辑栏，F11 切换全屏，Esc 仅退出全屏。</li>
          <li>IOnly 卡片右上角可切换内容，编辑状态下修改布局后点击「保存」写入 .iolyt 文件。</li>
          <li>事件支持多步骤动作，触发日志按事件分开保存，可在事件详情页查看。</li>
          <li>服务器命令支持 ↑↓ 切换历史，Ctrl+C 可中断远端命令；可开启多标签、密钥登录与端口转发。</li>
          <li>按 Ctrl+K 或全局快捷键呼出命令面板，快速跳转到页面、工具、事件或快捷动作。</li>
          <li>全局设置保存在数据目录的 settings.ryiod 中，覆盖安装不会丢失。</li>
        </ul>

        <div class="about-row">
          <div class="muted small">
            ToAS工具箱 v{{ info?.appVersion || '1.0.7b' }} · Electron {{ info?.electron || '—' }} · Chromium {{ info?.chrome || '—' }}
          </div>
          <button class="btn" type="button" @click="$emit('show-about')">关于</button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.setting-message {
  margin-bottom: 16px;
}

.setting-card {
  margin-bottom: 16px;
}

.setting-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 13px 10px;
  margin: 0 -10px;
  border-radius: 10px;
  border-bottom: 1px dashed var(--border);
  transition: background 220ms ease;
}

.setting-row:hover {
  background: var(--panel-soft);
}

.setting-row:last-child {
  border-bottom: none;
}

.setting-row.column {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.setting-info {
  min-width: 0;
}

.setting-name {
  font-size: 13px;
  font-weight: 500;
}

.setting-desc {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.path-row {
  display: flex;
  gap: 8px;
}

.alert-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  padding: 12px 10px 4px;
  margin: 0 -10px;
}

.alert-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.alert-field .label {
  font-size: 12px;
  color: var(--text-2);
}

.path-row .input {
  flex: 1;
  font-size: 12px;
  color: var(--text-2);
  background: var(--panel-soft);
}

.help-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.65;
}

.help-list li::marker {
  color: var(--primary);
}

.about-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.small {
  font-size: 12px;
}
</style>
