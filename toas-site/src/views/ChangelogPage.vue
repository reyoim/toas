<script setup>
import { ref, computed } from 'vue'

const releases = [
  {
    version: 'v1.0.2',
    date: '2026-12-16',
    tag: '正式版',
    current: true,
    labels: ['功能迭代', 'BUG修复', '稳定更新'],
    items: [
      '新增「实用工具」页面，包含 JSON 格式化、编码转换、进制转换、单位转换',
      '事件动作新增「结束保持运行」步骤，可直接选择之前保持运行的命令步骤进行终止',
      '事件动作新增「关闭程序」步骤，选择或填写 exe 名称即可结束对应进程树',
      '「打开程序」步骤支持文件选择与手动填写路径',
      '事件「保持运行」命令改为可见的 cmd 前台窗口运行，方便查看日志与交互',
      '设置新增「全屏时自动隐藏鼠标」，全屏 8 秒无操作自动隐藏光标',
      '首页新增「编辑 / 取消」按钮，用于显示或隐藏布局编辑栏',
      '事件详情页新增编辑按钮，支持在详情页直接编辑事件',
      '菜单调整：「实用工具」并入「工具」菜单，并调整菜单顺序',
      '新增自定义「关于」弹窗，展示应用信息与版本，开发者工具入口移至关于内',
      '修复事件保存按钮偶发点击无效的问题（等待时间输入为数字导致校验异常）',
      '修复保持运行命令窗口闪退、无法访问服务的问题',
      '修复命令中混入不可见字符导致 python 无法打开脚本的问题',
      '修复菜单「开发者工具」点击无效的问题',
      '修复 IOnly 按钮在首页未显示的问题',
      '修复未保存布局时返回首页或切换页面缺少提示、布局不刷新的问题',
      '删除所有危险操作（删除事件、删除步骤、删除栏位、恢复默认目录）新增二次确认',
      '移除调试日志与 HTTP 磁盘缓存，减少运行期间的存储占用',
      '统一全局页面切换与弹窗进出场动画，交互过渡更加平滑'
    ]
  },
  {
    version: 'v1.0.1',
    date: '2026-12-16',
    tag: '正式版',
    current: false,
    labels: ['功能迭代', 'BUG修复', '稳定更新'],
    items: [
      '修复覆盖安装时误删 .ryiod / .iolyt 用户数据的问题，升级不再丢数据',
      '安装前检测运行中的客户端，提示「请先关闭 ToAS工具箱 再继续」',
      '事件「执行命令」新增保持运行开关，长期服务进程不再被超时终止',
      '新增主机信息、显卡状态、下一事件、版本信息等多张小卡片',
      '事件保存失败自动重试，并新增数据保存调试日志'
    ]
  },
  {
    version: 'v1.0.0',
    date: '2026-12-14',
    tag: '正式版',
    current: false,
    labels: ['重大更新', '功能迭代'],
    items: [
      '品牌升级为 ToAS工具箱，应用标识、安装包与数据目录统一为 toas',
      'IOnly 全屏监控支持自定义布局，布局文件独立保存与导入导出',
      '服务器页面与 IOnly 服务器卡片共享配置，支持多服务器 SSH 会话',
      '事件提醒支持多步骤动作、SMTP 邮件通知与独立触发日志',
      '新增硬件信息库与电脑组装清单，配件数据支持首次启动自动生成',
      'CPU 性能测试改为独立工作线程，压测过程界面保持流畅',
      '设置页整合帮助与关于，新增数据目录、布局目录与开机自启配置'
    ]
  },
  {
    version: 'v0.9.0',
    date: '2026-11-02',
    tag: '测试版',
    current: false,
    labels: ['功能迭代', 'BUG修复'],
    items: [
      '新增命令历史记录，最多保留 50 条并支持上下键切换',
      '终端输出清洗 ANSI 控制码，修复中文乱码问题',
      'IOnly 日历卡片支持事件标记与当日事件弹窗',
      '修复 .ryiod 文件在包含数组字段时被截断的问题'
    ]
  },
  {
    version: 'v0.8.0',
    date: '2026-09-18',
    tag: '测试版',
    current: false,
    labels: ['重大更新', '功能迭代'],
    items: [
      '首个公开测试版本，包含 IOnly 监控、事件提醒与服务器模块',
      '支持无边框窗口与自定义标题栏，适配低配 Windows 设备'
    ]
  }
]

const LABEL_CLASS = {
  BUG修复: 'fix',
  功能迭代: 'feat',
  稳定更新: 'stable',
  重大更新: 'major'
}

const selectedIndex = ref(0)
const selected = computed(() => releases[selectedIndex.value])
</script>

<template>
  <div class="log-page">
    <div class="log-shell">
      <aside class="log-side">
        <button
          v-for="(release, index) in releases"
          :key="release.version"
          class="log-version"
          :class="{ active: index === selectedIndex }"
          type="button"
          @click="selectedIndex = index"
        >
          <span class="version-row">
            <span class="version mono">{{ release.version }}</span>
            <span v-if="release.current" class="badge current">最新</span>
            <span v-else class="badge">{{ release.tag }}</span>
          </span>
          <span class="version-date mono">{{ release.date }}</span>
        </button>
      </aside>

      <div class="log-detail">
        <transition name="detail" mode="out-in">
          <div :key="selected.version" class="detail-inner">
            <div v-if="selected.labels?.length" class="detail-labels">
              <span
                v-for="label in selected.labels"
                :key="label"
                class="label"
                :class="LABEL_CLASS[label] || ''"
              >{{ label }}</span>
            </div>

            <div class="detail-head">
              <span class="detail-version mono">{{ selected.version }}</span>
              <span v-if="selected.current" class="badge current">最新</span>
              <span class="badge" :class="selected.tag === '正式版' ? 'blue' : ''">{{ selected.tag }}</span>
              <span class="detail-date mono">{{ selected.date }}</span>
            </div>

            <ul class="detail-list">
              <li v-for="item in selected.items" :key="item">
                <span class="bullet"></span>
                {{ item }}
              </li>
            </ul>
          </div>
        </transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.log-page {
  padding: calc(var(--nav-height) + 20px) 24px 20px;
  height: 100vh;
}

.log-shell {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  width: 100%;
  height: 100%;
  margin: 0 auto;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--panel);
  box-shadow: var(--shadow);
  overflow: hidden;
}

/* 左侧版本列表（固定高度，内部滚动） */
.log-side {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-right: 1px solid var(--border);
  background: var(--bg-soft);
  overflow-y: auto;
}

.log-version {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition);
}

.version-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.log-version:hover {
  border-color: var(--border-strong);
}

.log-version.active {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.version {
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--text);
}

.log-version.active .version {
  color: var(--primary);
}

.version-date {
  color: var(--text-3);
  font-size: 12px;
}

.badge.current {
  background: var(--primary);
  color: #fff;
}

/* 右侧详情（固定高度，内部滚动） */
.log-detail {
  overflow-y: auto;
  padding: 24px 26px;
}

.detail-labels {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.label {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--text-2);
  background: var(--bg-soft);
}

.label.fix {
  color: #e05252;
  border-color: rgba(224, 82, 82, 0.35);
  background: rgba(224, 82, 82, 0.1);
}

.label.feat {
  color: var(--primary);
  border-color: rgba(64, 158, 255, 0.35);
  background: rgba(64, 158, 255, 0.1);
}

.label.stable {
  color: #2e9e5b;
  border-color: rgba(46, 158, 91, 0.35);
  background: rgba(46, 158, 91, 0.1);
}

.label.major {
  color: #b8791a;
  border-color: rgba(184, 121, 26, 0.35);
  background: rgba(184, 121, 26, 0.1);
}

.detail-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

.detail-version {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--primary);
}

.detail-date {
  color: var(--text-3);
  font-size: 13px;
}

.detail-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.detail-list li {
  position: relative;
  padding-left: 20px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.75;
}

.bullet {
  position: absolute;
  left: 0;
  top: 10px;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--primary);
}

/* 切换动画 */
.detail-enter-active,
.detail-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}

.detail-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.detail-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 720px) {
  .log-page {
    padding: calc(var(--nav-height) + 12px) 12px 12px;
  }

  .log-shell {
    grid-template-columns: 1fr;
    height: 100%;
  }

  .log-side {
    flex-direction: row;
    border-right: none;
    border-bottom: 1px solid var(--border);
    overflow-x: auto;
    overflow-y: hidden;
    padding: 10px;
  }

  .log-version {
    flex: 0 0 auto;
    flex-direction: column;
    gap: 2px;
    align-items: flex-start;
  }
}
</style>
