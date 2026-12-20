<script>
export default {
  name: 'TitleBar',
  props: {
    menus: { type: Array, default: () => [] },
    activeMenu: { type: String, default: '' },
    currentMenu: { type: String, default: '' },
    showIOnly: { type: Boolean, default: false },
    iOnlyEditing: { type: Boolean, default: false },
    iOnlyDirty: { type: Boolean, default: false },
    settingsActive: { type: Boolean, default: false },
    isMaximized: { type: Boolean, default: false }
  },
  emits: ['toggle-menu', 'run-action', 'enter-ionly', 'open-palette', 'open-settings', 'minimize', 'toggle-maximize', 'close'],
  methods: {
    onMenuClick(menu) {
      if (menu.items && menu.items.length) {
        this.$emit('toggle-menu', menu.name)
      } else {
        this.$emit('run-action', menu.action)
      }
    },
    onItemClick(item) {
      this.$emit('run-action', item.action)
    }
  }
}
</script>

<template>
  <header class="titlebar">
    <div class="brand">
      <img src="../../build/icon.png" alt="ToAS" class="brand-icon" />
      <span class="brand-name">ToAS工具箱</span>
    </div>

    <nav class="menus">
      <div v-for="menu in menus" :key="menu.name" class="menu-wrap">
        <button
          class="menu-button"
          :class="{ active: activeMenu === menu.name, current: currentMenu === menu.name }"
          type="button"
          @click.stop="onMenuClick(menu)"
        >
          {{ menu.name }}
        </button>
        <transition name="menu-pop">
          <div v-if="menu.items && activeMenu === menu.name" class="menu-pop" @click.stop>
            <button
              v-for="item in menu.items"
              :key="item.action"
              class="menu-item"
              type="button"
              @click="onItemClick(item)"
            >
              {{ item.label }}
            </button>
          </div>
        </transition>
      </div>
    </nav>

    <div class="spacer"></div>

    <button
      class="palette-trigger"
      type="button"
      title="命令面板 (Ctrl+K)"
      @click="$emit('open-palette')"
    >
      <span class="palette-trigger-icon">⌕</span>
      <span class="palette-trigger-text">搜索</span>
      <kbd>Ctrl K</kbd>
    </button>

    <transition name="ionly-btn">
      <button
        v-if="showIOnly"
        class="ionly-btn"
        :class="{ active: iOnlyEditing }"
        type="button"
        :title="
          iOnlyEditing
            ? iOnlyDirty
              ? '取消编辑（将放弃未保存的修改）'
              : '取消编辑'
            : '编辑布局'
        "
        @click="$emit('enter-ionly')"
      >
        {{ iOnlyEditing ? '取消' : '编辑' }}
      </button>
    </transition>

    <div class="window-controls">
      <button
        class="win-btn settings-btn"
        :class="{ active: settingsActive }"
        type="button"
        title="设置"
        aria-label="设置"
        @click="$emit('open-settings')"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <circle cx="8" cy="8" r="2.2" stroke="currentColor" stroke-width="1.25" />
          <path d="M13.2 8c0-.3-.03-.6-.08-.9l1.1-.86-1.2-2.08-1.3.52a5.23 5.23 0 0 0-1.55-.9L9.96 2.4H7.56l-.2 1.38a5.23 5.23 0 0 0-1.56.9l-1.3-.52-1.2 2.08 1.1.86a5.4 5.4 0 0 0 0 1.8l-1.1.86 1.2 2.08 1.3-.52c.47.38 1.01.68 1.56.9l.2 1.38h2.4l.21-1.38a5.23 5.23 0 0 0 1.55-.9l1.3.52 1.2-2.08-1.1-.86c.05-.3.08-.6.08-.9Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" />
        </svg>
      </button>
      <button class="win-btn" type="button" title="最小化" @click="$emit('minimize')">
        <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2 6h8" stroke="currentColor" stroke-width="1.2" /></svg>
      </button>
      <button class="win-btn" type="button" :title="isMaximized ? '还原' : '最大化'" @click="$emit('toggle-maximize')">
        <svg v-if="!isMaximized" viewBox="0 0 12 12" width="12" height="12">
          <rect x="2.5" y="2.5" width="7" height="7" fill="none" stroke="currentColor" stroke-width="1.2" />
        </svg>
        <svg v-else viewBox="0 0 12 12" width="12" height="12">
          <rect x="2.5" y="4" width="5.5" height="5.5" fill="none" stroke="currentColor" stroke-width="1.2" />
          <path d="M4.5 4V2.5h5v5H8" fill="none" stroke="currentColor" stroke-width="1.2" />
        </svg>
      </button>
      <button class="win-btn close" type="button" title="关闭" @click="$emit('close')">
        <svg viewBox="0 0 12 12" width="12" height="12">
          <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" stroke-width="1.2" />
        </svg>
      </button>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  position: relative;
  z-index: 300;
  display: flex;
  align-items: center;
  gap: 4px;
  height: var(--titlebar-height);
  padding: 0 8px 0 12px;
  background: rgba(255, 255, 255, 0.92);
  border-bottom: 1px solid var(--border);
  -webkit-app-region: drag;
  backdrop-filter: blur(8px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: 10px;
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
}

.menus {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 2px;
  -webkit-app-region: no-drag;
}

.menu-wrap {
  position: relative;
}

.menu-button {
  position: relative;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: 7px;
  background: transparent;
  font-size: 13px;
  color: var(--text-2);
  cursor: pointer;
  transition: background var(--transition), color var(--transition);
}

.menu-button::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 2px;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
  opacity: 0;
  transform: scaleX(0);
  transition: transform 280ms var(--ease-spring), opacity 180ms ease;
}

.menu-button:hover,
.menu-button.active {
  background: var(--bg-soft);
  color: var(--text);
}

.menu-button.current::after {
  opacity: 1;
  transform: scaleX(1);
}

.menu-pop-enter-active,
.menu-pop-leave-active {
  transition: opacity 160ms ease, transform 200ms var(--ease-spring);
}

.menu-pop-enter-from,
.menu-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.96);
}

.ionly-btn-enter-active,
.ionly-btn-leave-active {
  transition: opacity 180ms ease, transform 220ms var(--ease-spring);
}

.ionly-btn-enter-from,
.ionly-btn-leave-to {
  opacity: 0;
  transform: scale(0.85);
}

.palette-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 9px;
  margin-right: 6px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  -webkit-app-region: no-drag;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.palette-trigger:hover {
  border-color: rgba(47, 111, 237, 0.4);
  color: var(--primary);
  background: var(--primary-soft);
}

.palette-trigger-icon {
  font-size: 14px;
  line-height: 1;
}

.palette-trigger kbd {
  font-family: inherit;
  font-size: 10px;
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid var(--border);
  color: var(--text-3);
}

@media (max-width: 900px) {
  .palette-trigger-text,
  .palette-trigger kbd {
    display: none;
  }
}

.ionly-btn {
  margin-right: 4px;
  height: 26px;
  padding: 0 12px;
  border: 1px solid rgba(47, 111, 237, 0.35);
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  -webkit-app-region: no-drag;
  transition: background var(--transition), color var(--transition), transform var(--transition);
}

.ionly-btn:hover:not(:disabled),
.ionly-btn.active:not(:disabled) {
  background: var(--primary);
  color: #fff;
}

.ionly-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.ionly-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  background: var(--primary-soft);
  color: var(--primary);
}

.window-controls {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 6px;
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

.win-btn.settings-btn {
  width: 32px;
  margin-right: 4px;
}

.win-btn.settings-btn.active {
  background: var(--primary-soft);
  color: var(--primary);
}

.win-btn.close:hover {
  background: #e81123;
  color: #fff;
}
</style>
