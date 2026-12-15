<script setup>
import { ref, computed } from 'vue'

const TYPE_LABEL = {
  feat: '功能迭代',
  fix: 'BUG修复'
}

const TYPE_ORDER = {
  feat: 0,
  fix: 1
}

const releases = [
  {
    version: 'v1.0.3',
    date: '2026-12-16',
    status: '正式版',
    current: true,
    items: [
      { type: 'feat', text: '快捷动作支持分步执行，每个按钮可配置多个步骤，并支持使用 {{result}} 引用上一步结果' },
      { type: 'feat', text: '事件动作与快捷动作统一为公共配置与执行组件，涵盖执行命令、打开程序、关闭程序、等待与结束保持运行' },
      { type: 'feat', text: '快捷动作配置改为逐个按钮独立弹窗，可设置按钮名称、添加与删除步骤，添加步骤按钮移至弹窗右上角' },
      { type: 'feat', text: '快捷动作数据独立保存至 quick_command.ryiod，不再写入 .iolyt 布局文件，首次升级自动迁移旧数据' },
      { type: 'feat', text: '快捷动作配置未保存时取消或返回新增二次确认，删除步骤同样需要确认' },
      { type: 'feat', text: '全屏 IOnly 系统信息卡片新增屏幕分辨率与内存总量信息' },
      { type: 'fix', text: '修复弹窗层级异常的问题，确认弹窗始终显示在配置弹窗与页面弹窗之上' },
      { type: 'fix', text: '修复快捷动作中「保持运行」开关缩小后滑块错位、排版错乱的问题' },
      { type: 'fix', text: '修复 IOnly 布局保存时因响应式对象无法结构化克隆导致保存失败的问题' },
      { type: 'fix', text: '修复首次安装启动时默认布局全为空白卡片的问题' },
      { type: 'fix', text: '修复覆盖安装后程序仍为旧版本的问题，安装时仅备份并还原用户数据，不再覆盖新程序文件' },
      { type: 'fix', text: '修复实用工具详情页「返回列表」按钮被拉伸变形的问题，并清理搜索框中的失效关键词' },
      { type: 'fix', text: '修复硬件与系统信息弹窗长文本在单词中间断行的问题' }
    ]
  },
  {
    version: 'v1.0.2',
    date: '2026-12-16',
    status: '正式版',
    current: false,
    items: [
      { type: 'feat', text: '新增「实用工具」页面，包含 JSON 格式化、编码转换、进制转换、单位转换' },
      { type: 'feat', text: '事件动作新增「结束保持运行」步骤，可直接选择之前保持运行的命令步骤进行终止' },
      { type: 'feat', text: '事件动作新增「关闭程序」步骤，选择或填写 exe 名称即可结束对应进程树' },
      { type: 'feat', text: '「打开程序」步骤支持文件选择与手动填写路径' },
      { type: 'feat', text: '事件「保持运行」命令改为可见的 cmd 前台窗口运行，方便查看日志与交互' },
      { type: 'feat', text: '设置新增「全屏时自动隐藏鼠标」，全屏 8 秒无操作自动隐藏光标' },
      { type: 'feat', text: '首页新增「编辑 / 取消」按钮，用于显示或隐藏布局编辑栏' },
      { type: 'feat', text: '事件详情页新增编辑按钮，支持在详情页直接编辑事件' },
      { type: 'feat', text: '菜单调整：「实用工具」并入「工具」菜单，并调整菜单顺序' },
      { type: 'feat', text: '新增自定义「关于」弹窗，展示应用信息与版本，开发者工具入口移至关于内' },
      { type: 'feat', text: '所有危险操作（删除事件、删除步骤、删除栏位、恢复默认目录）新增二次确认' },
      { type: 'feat', text: '移除调试日志与 HTTP 磁盘缓存，减少运行期间的存储占用' },
      { type: 'feat', text: '统一全局页面切换与弹窗进出场动画，交互过渡更加平滑' },
      { type: 'fix', text: '修复事件保存按钮偶发点击无效的问题（等待时间输入为数字导致校验异常）' },
      { type: 'fix', text: '修复保持运行命令窗口闪退、无法访问服务的问题' },
      { type: 'fix', text: '修复命令中混入不可见字符导致 python 无法打开脚本的问题' },
      { type: 'fix', text: '修复菜单「开发者工具」点击无效的问题' },
      { type: 'fix', text: '修复 IOnly 按钮在首页未显示的问题' },
      { type: 'fix', text: '修复未保存布局时返回首页或切换页面缺少提示、布局不刷新的问题' }
    ]
  },
  {
    version: 'v1.0.1b',
    date: '2026-12-16',
    status: 'BETA测试版',
    current: false,
    items: [
      { type: 'feat', text: '安装前检测运行中的客户端，提示「请先关闭 ToAS工具箱 再继续」' },
      { type: 'feat', text: '事件「执行命令」新增保持运行开关，长期服务进程不再被超时终止' },
      { type: 'feat', text: '新增主机信息、显卡状态、下一事件、版本信息等多张小卡片' },
      { type: 'fix', text: '修复覆盖安装时误删 .ryiod / .iolyt 用户数据的问题，升级不再丢数据' },
      { type: 'fix', text: '事件保存失败自动重试，并新增数据保存调试日志' }
    ]
  },
  {
    version: 'v1.0.0',
    date: '2026-12-14',
    status: '正式版',
    current: false,
    items: [
      { type: 'feat', text: '品牌升级为 ToAS工具箱，应用标识、安装包与数据目录统一为 toas' },
      { type: 'feat', text: 'IOnly 全屏监控支持自定义布局，布局文件独立保存与导入导出' },
      { type: 'feat', text: '服务器页面与 IOnly 服务器卡片共享配置，支持多服务器 SSH 会话' },
      { type: 'feat', text: '事件提醒支持多步骤动作、SMTP 邮件通知与独立触发日志' },
      { type: 'feat', text: '新增硬件信息库与电脑组装清单，配件数据支持首次启动自动生成' },
      { type: 'feat', text: 'CPU 性能测试改为独立工作线程，压测过程界面保持流畅' },
      { type: 'feat', text: '设置页整合帮助与关于，新增数据目录、布局目录与开机自启配置' }
    ]
  },
  {
    version: 'v0.9.0b',
    date: '2026-11-02',
    status: 'BETA测试版',
    current: false,
    items: [
      { type: 'feat', text: '新增命令历史记录，最多保留 50 条并支持上下键切换' },
      { type: 'feat', text: 'IOnly 日历卡片支持事件标记与当日事件弹窗' },
      { type: 'fix', text: '终端输出清洗 ANSI 控制码，修复中文乱码问题' },
      { type: 'fix', text: '修复 .ryiod 文件在包含数组字段时被截断的问题' }
    ]
  },
  {
    version: 'v0.8.0b',
    date: '2026-09-18',
    status: 'BETA测试版',
    current: false,
    items: [
      { type: 'feat', text: '首个公开测试版本，包含 IOnly 监控、事件提醒与服务器模块' },
      { type: 'feat', text: '支持无边框窗口与自定义标题栏，适配低配 Windows 设备' }
    ]
  }
]

const LABEL_CLASS = {
  功能迭代: 'feat',
  BUG修复: 'fix'
}

const selectedIndex = ref(0)
const activeFilter = ref('')
const selected = computed(() => releases[selectedIndex.value])

// 版本内存在的分类标签
const labels = computed(() => {
  const present = new Set(selected.value.items.map((item) => TYPE_LABEL[item.type]))
  return Object.values(TYPE_LABEL).filter((label) => present.has(label))
})

// 按分类筛选，并优先显示功能迭代
const visibleItems = computed(() => {
  const items = selected.value.items.filter(
    (item) => !activeFilter.value || TYPE_LABEL[item.type] === activeFilter.value
  )
  return [...items].sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type])
})

function selectRelease(index) {
  selectedIndex.value = index
  activeFilter.value = ''
}

function toggleFilter(label) {
  activeFilter.value = activeFilter.value === label ? '' : label
}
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
          @click="selectRelease(index)"
        >
          <span class="version-row">
            <span class="version mono">{{ release.version }}</span>
            <span v-if="release.current" class="badge current">最新</span>
            <span class="badge">{{ release.status }}</span>
          </span>
          <span class="version-date mono">{{ release.date }}</span>
        </button>
      </aside>

      <div class="log-detail">
        <transition name="detail" mode="out-in">
          <div :key="selected.version" class="detail-inner">
            <div class="detail-labels">
              <span class="status-title" :class="{ beta: selected.status === 'BETA测试版' }">{{ selected.status }}</span>
              <span class="status-divider"></span>
              <button
                v-for="label in labels"
                :key="label"
                class="label"
                :class="[LABEL_CLASS[label], { active: activeFilter === label }]"
                type="button"
                @click="toggleFilter(label)"
              >{{ label }}</button>
            </div>

            <div class="detail-head">
              <span class="detail-version mono">{{ selected.version }}</span>
              <span v-if="selected.current" class="badge current">最新</span>
              <span class="detail-date mono">{{ selected.date }}</span>
            </div>

            <ul class="detail-list">
              <li v-for="item in visibleItems" :key="item.text">
                <span class="bullet" :class="item.type"></span>
                <span class="item-text">{{ item.text }}</span>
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

.status-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--primary);
  letter-spacing: 0.2px;
}

.status-title.beta {
  color: #b8791a;
}

.status-divider {
  width: 1px;
  height: 14px;
  background: var(--border-strong);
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
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), color var(--transition), opacity var(--transition);
}

.label:hover {
  border-color: var(--border-strong);
}

.label.active {
  box-shadow: 0 0 0 2px currentColor inset;
  opacity: 0.9;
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
  display: flex;
  align-items: flex-start;
  gap: 12px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.75;
}

.bullet {
  flex: 0 0 auto;
  margin-top: 9px;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--primary);
}

.bullet.fix {
  background: #e05252;
}

.item-text {
  flex: 1 1 auto;
  min-width: 0;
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
