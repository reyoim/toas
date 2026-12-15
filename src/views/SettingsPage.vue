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
    'show-about'
  ],
  methods: {
    toggle(key, value) {
      this.$emit('update-setting', key, !value)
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
              开启后每次启动自动以管理员身份运行（需 UAC 授权）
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
      </div>
    </section>

    <section class="card setting-card">
      <div class="card-header"><span class="card-title">帮助与关于</span></div>
      <div class="card-body help-body">
        <ul class="help-list">
          <li>标题栏「编辑 / 取消」用于显示或隐藏 IOnly 布局编辑栏，F11 切换全屏，Esc 仅退出全屏。</li>
          <li>IOnly 卡片右上角可切换内容，编辑状态下修改布局后点击「保存」写入 .iolyt 文件。</li>
          <li>事件支持多步骤动作，触发日志按事件分开保存，可在事件详情页查看。</li>
          <li>服务器命令支持 ↑↓ 切换历史，Ctrl+C 可中断远端命令。</li>
          <li>全局设置保存在数据目录的 settings.ryiod 中，覆盖安装不会丢失。</li>
        </ul>

        <div class="about-row">
          <div class="muted small">
            ToAS工具箱 v{{ info?.appVersion || '1.0.3' }} · Electron {{ info?.electron || '—' }} · Chromium {{ info?.chrome || '—' }}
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
