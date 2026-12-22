// 页面导航注册表：顶部菜单、全局搜索和快捷动作都从这里派生，
// 新增页面时只需在此登记一次即可同时出现在菜单与搜索结果中。
export const NAV_PAGES = [
  {
    id: 'ionly',
    menu: { label: '首页' },
    route: '/ionly',
    routeNames: ['ionly', 'home'],
    aliases: ['/', '/ionly', '/home'],
    title: '首页 / IOnly',
    sub: '信息面板、布局卡片与快捷动作',
    action: 'openHome',
    badge: '首页',
    keywords: 'ionly 首页 面板 布局 卡片 卡组 监测 全屏 悬浮窗 快捷命令'
  },
  

  {
    id: 'p2p',
    menu: { label: '远程' },
    route: '/p2p',
    routeNames: ['p2p'],
    aliases: ['/p2p'],
    title: '远程',
    sub: '局域网发现设备、访问文件与远程桌面控制',
    action: 'openP2P',
    badge: 'P2P',
    keywords: 'p2p 远程 局域网 发现 授权 桌面 控制 文件 传输 键盘 鼠标'
  },
    {
    id: 'server',
    menu: { label: '服务器' },
    route: '/server',
    routeNames: ['server'],
    aliases: ['/server'],
    title: '服务器',
    sub: 'SSH 终端、SFTP 文件、批量执行与连接监控',
    action: 'openServer',
    badge: 'SSH',
    keywords: 'ssh 终端 sftp 文件 上传 下载 批量 命令 片段 tab 补全 监控 密钥 服务器'
  },
  {
    id: 'events',
    menu: { label: '事件' },
    route: '/events',
    routeNames: ['events', 'eventDetail'],
    aliases: ['/events'],
    title: '事件',
    sub: '定时、条件触发与多步动作',
    action: 'openEvents',
    badge: '事件',
    keywords: '定时 提醒 条件 自动 触发 日历 日志 邮件 动作 流程'
  },
  {
    id: 'hardware',
    menu: { label: '工具', itemLabel: '硬件与性能' },
    route: '/hardware',
    routeNames: ['hardware', 'cpu', 'build'],
    aliases: ['/hardware', '/cpu', '/build'],
    title: '硬件与性能',
    sub: '硬件信息、电脑组装与 CPU 性能测试',
    action: 'openHardware',
    badge: '硬件',
    keywords: '硬件 处理器 cpu 跑分 性能 基准 测试 单核 多核 装机 电脑 配置 配件 兼容 功耗 主板 显卡 电源 内存 存储 显示器 网络 系统'
  },
  {
    id: 'tools',
    menu: { label: '工具', itemLabel: '实用工具' },
    route: '/tools',
    routeNames: ['tools'],
    aliases: ['/tools'],
    title: '实用工具',
    sub: 'JSON、编码、对比、哈希、文件等工具集',
    action: 'openTools',
    badge: '工具',
    keywords: '工具 json 编码 解码 对比 哈希 文件 文本 正则 base64 转义'
  },
  {
    id: 'network',
    menu: { label: '工具', itemLabel: '网络工具' },
    route: '/network',
    routeNames: ['network'],
    aliases: ['/network'],
    title: '网络工具',
    sub: 'Ping、端口占用与连通性检测、hosts 编辑、本机 IP 信息',
    action: 'openNetwork',
    badge: '网络',
    keywords: '网络 ping 延迟 丢包 端口 占用 连通性 tcp hosts 本机 ip dns 网关 网卡'
  },
  {
    id: 'process',
    menu: { label: '工具', itemLabel: '进程管理' },
    route: '/process',
    routeNames: ['process'],
    aliases: ['/process'],
    title: '进程管理',
    sub: '查看进程列表与资源占用排行，结束指定进程',
    action: 'openProcess',
    badge: '进程',
    keywords: '进程 任务管理器 资源 占用 cpu 内存 排行 pid 结束进程'
  },
  {
    id: 'disk',
    menu: { label: '工具', itemLabel: '磁盘清理' },
    route: '/disk',
    routeNames: ['disk'],
    aliases: ['/disk'],
    title: '磁盘清理与空间分析',
    sub: '临时文件清理、大文件扫描与目录占用分析',
    action: 'openDisk',
    badge: '磁盘',
    keywords: '磁盘 清理 空间 临时文件 大文件 目录 占用 分析 释放 存储'
  },
  
  {
    id: 'startup',
    menu: { label: '工具', itemLabel: '启动与服务' },
    route: '/startup',
    routeNames: ['startup'],
    aliases: ['/startup'],
    title: '启动与服务',
    sub: '管理开机启动项与系统服务',
    action: 'openStartup',
    badge: '启动',
    keywords: '启动 开机 自启 服务 进程 windows 注册表 计划任务'
  },
    {
    id: 'ai',
    menu: { label: 'AI' },
    route: '/ai',
    routeNames: ['ai'],
    aliases: ['/ai'],
    title: 'AI',
    sub: 'AI 对话助手，支持自定义 API、模型与上下文',
    action: 'openAI',
    badge: 'AI',
    keywords: 'ai 人工智能 对话 聊天 模型 api key url 上下文 助手 gpt deepseek'
  },
  {
    id: 'settings',
    route: '/settings',
    routeNames: ['settings'],
    aliases: ['/settings'],
    title: '设置',
    sub: '启动、连接、告警、更新与备份恢复',
    action: 'openSettings',
    badge: '设置',
    keywords: '设置 检查更新 版本 快捷键 托盘 告警 备份 恢复 数据目录 权限'
  }
]

export const QUICK_ACTIONS = [
  {
    id: 'act-screenshot',
    title: '区域截图',
    sub: '框选区域后贴图、复制、保存或提取文字',
    action: 'paletteScreenshot',
    badge: '截图',
    keywords: '截图 截屏 区域 框选 贴图 ocr 文字'
  },
  {
    id: 'act-screenshot-copy',
    title: '一键截图并复制',
    sub: '框选区域并直接复制到剪贴板',
    action: 'paletteScreenshotCopy',
    badge: '截图',
    keywords: '截图 复制 剪贴板 截屏'
  },
  {
    id: 'act-screenshot-pin',
    title: '一键贴图',
    sub: '框选区域并直接贴图到桌面',
    action: 'paletteScreenshotPin',
    badge: '截图',
    keywords: '贴图 截图 截屏 桌面'
  },
  {
    id: 'act-mini',
    title: '显示 / 隐藏桌面悬浮窗',
    sub: '关键指标迷你悬浮窗',
    action: 'paletteToggleMini',
    badge: '悬浮',
    keywords: '悬浮窗 迷你 小组件 显示 隐藏'
  },
  {
    id: 'act-fullscreen',
    title: '切换全屏 IOnly',
    sub: '进入首页并全屏展示信息面板',
    action: 'paletteFullscreen',
    badge: '全屏',
    keywords: '全屏 ionly 展示 面板 首页'
  },
  {
    id: 'act-new-event',
    title: '新建事件',
    sub: '定时、点击或条件触发',
    action: 'paletteNewEvent',
    badge: '新建',
    keywords: '新建 事件 提醒 定时 条件'
  },
  {
    id: 'act-hardware',
    title: '打开完整硬件信息',
    sub: '查看系统与硬件详情',
    action: 'paletteHardware',
    badge: '硬件',
    keywords: '硬件 详情 系统 信息'
  },
  {
    id: 'act-smtp',
    title: '配置事件邮件提醒',
    sub: 'SMTP 服务器设置',
    action: 'paletteSmtp',
    badge: '邮件',
    keywords: '邮件 smtp 提醒 通知 配置'
  }
]

function buildMenus(pages) {
  const menus = []
  for (const page of pages) {
    const menu = page.menu || {}
    if (menu.itemLabel) {
      let group = menus.find((item) => item.name === menu.label)
      if (!group) {
        group = { name: menu.label, items: [] }
        menus.push(group)
      }
      group.items.push({ label: menu.itemLabel, action: page.action })
    } else if (menu.label) {
      menus.push({ name: menu.label, action: page.action })
    }
  }
  return menus
}

export const APP_MENUS = buildMenus(NAV_PAGES)

export const PAGE_BY_ACTION = Object.fromEntries(NAV_PAGES.map((page) => [page.action, page]))

export const PAGE_BY_ROUTE = (() => {
  const map = {}
  for (const page of NAV_PAGES) {
    map[page.route] = page
    for (const alias of page.aliases || []) map[alias] = page
    for (const name of page.routeNames || []) map[name] = page
  }
  return map
})()
