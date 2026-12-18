export const FALLBACK_TECH_FEATURES = [
  {
    id: 1,
    featureKey: 'ionly',
    featureName: 'IOnly 硬件监测',
    tagline: '一屏掌握硬件状态与历史趋势',
    description: '主进程定时采集硬件数据并写入本地历史文件，渲染进程只负责展示；重点在于采集进程隔离、历史数据体积控制和低配环境下的 CPU 渲染取舍。',
    techStack: ['Electron', 'Vue 3', 'Node.js', 'Worker Threads', 'PowerShell / WMI', '.ryiod / .iolyt 文件'],
    flowSteps: [
      { title: '采集与渲染分层', description: '主进程负责调用系统接口/PowerShell 并持久化，Vue 渲染进程只接收快照，避免在渲染进程直接执行系统命令导致权限和卡顿问题' },
      { title: '非硬件加速取舍', description: '主进程禁用硬件加速以保证 Windows 7/10 兼容，图表和动画全部由 CPU 绘制；卡片数量增加时要控制 SVG 点数，否则滚动会掉帧' },
      { title: '历史趋势聚合', description: '采样按分钟聚合后写入本地文件，只保留最近 7 天；读取趋势时按小时/天降采样，避免一次通过 IPC 传输数万个原始采样点' },
      { title: '压力测试隔离', description: 'CPU 压力测试放在 Worker Threads 中执行，通过消息汇报进度，防止阻塞主进程的 IPC 和心跳；任务结束或取消时必须销毁 worker' },
      { title: '布局持久化', description: '卡片布局单独保存为 .iolyt 文件，与设置数据解耦；新增卡片时需要同时维护默认布局和旧布局缺失字段的迁移逻辑' },
      { title: '阈值告警去抖', description: '持续比对阈值时做连续采样去抖，避免瞬时峰值反复弹通知；高权限操作才触发 UAC 提权，普通监测不申请管理员权限' }
    ],
    implementationDetails: '扩展监测项时先在采集层补字段，再在渲染层加卡片，不要直接改历史数据结构。历史文件较大时在 Node 侧完成聚合后再 IPC；结束高权限进程等操作必须单独校验权限。',
    sortOrder: 10
  },
  {
    id: 2,
    featureKey: 'remote',
    featureName: 'P2P 远程协助',
    tagline: '局域网自动发现、授权确认与远程桌面控制',
    description: '桌面采集在隐藏渲染页中完成，视频使用 WebCodecs VP8 编码并通过 HTTP 二进制帧流传输；控制端解码绘制 Canvas，输入与文件接口共用一次性授权令牌。',
    techStack: ['Electron', 'Vue 3', 'Node.js HTTP / UDP', 'Chromium desktop capture', 'WebCodecs VideoEncoder / VideoDecoder', 'WebCodecs VP8', '二进制帧协议', 'PowerShell 输入助手'],
    flowSteps: [
      { title: '发现与直连分离', description: '局域网用 UDP 广播发现设备，跨网段通过云端发现同公网 IP 主机再尝试直连；发现接口只收集地址，真正连接前仍需 HTTP 信令和权限校验' },
      { title: '一次性令牌鉴权', description: '访问请求经被控端用户确认或密码校验后签发一次性 token；流、文件、输入接口都校验 x-toas-p2p 与 x-toas-token，撤销授权时同时断开画面流并释放已按下的键鼠' },
      { title: '隐藏页桌面采集', description: '采集放在独立隐藏 BrowserWindow 中，必须设置 backgroundThrottling:false，并用 showInactive + setOpacity(0) 保持渲染回路运行；直接轮询被隐藏的 canvas 会被 Chromium 节流导致帧率骤降' },
      { title: 'VP8 软件编码与丢帧', description: '主进程全局禁用硬件加速，VP8 走软件编码；VideoEncoder 配置 latencyMode:realtime，encodeQueueSize 超过 4 时直接丢帧避免延迟累积；每 120 帧或收到关键帧请求时强制关键帧' },
      { title: '帧协议与背压处理', description: '分片按 4 字节大端 JSON 头长度 + JSON 头 + payload 打包，头携带 seq/codec/key/ts/宽高/光标；发送端 writableLength 超过约 512KB 时跳过 delta 并调用 /api/p2p/screen/keyframe 请求关键帧，控制端按 seq 断档重置解码器' },
      { title: '解码器恢复与降级', description: '控制端 VideoDecoder 异步输出 VideoFrame 后必须 close 释放内存；VP8 不可用时被控端置 screenCaptureForceJpeg 回退 JPEG，旧版控制端未带 codec 参数时也走 JPEG 路径' },
      { title: '输入归一化与释放', description: '鼠标坐标先归一化到 0~1 再发往被控端按物理屏幕还原，避免不同 DPI 缩放错位；输入事件串行入队，弹窗或失焦前要主动释放按键，防止远端按键卡死' }
    ],
    implementationDetails: '二次开发最易踩坑：1) 隐藏采集页直接用 DOM 轮询会被节流，需要 backgroundThrottling:false 并保持窗口可见但透明度为 0；2) 解码器 error 后应调用 p2pRequestScreenKeyframe 而不是等周期关键帧；3) 修改流头要兼容旧端，缺 codec 默认按 JPEG 处理；4) 撤销授权必须同时关闭 screenStreams 和释放 inputHold。',
    sortOrder: 20
  },
  {
    id: 3,
    featureKey: 'server',
    featureName: '服务器与 SSH',
    tagline: '多标签终端、SFTP 与服务器状态监控',
    description: 'ssh2 客户端常驻主进程，渲染层只处理终端数据与文件列表；主要难点是连接生命周期、终端字符缓冲、窗口尺寸同步和 SFTP 流释放。',
    techStack: ['Electron', 'Vue 3', 'Node.js', 'ssh2', 'SFTP 子系统', 'SSH Shell'],
    flowSteps: [
      { title: '连接生命周期管理', description: '每个服务器对应独立 ssh2 Client 与事件监听；ready 后才允许打开 shell/sftp，断线重连前要先清理旧 stream 和监听器，防止重复绑定导致事件翻倍' },
      { title: 'Shell 输出缓冲', description: 'SSH 输出是 Buffer 分片，可能截断 UTF-8 多字节字符，需要流式解码或按行拼接；通过 IPC 增量发送，不要每帧全量刷新终端内容' },
      { title: '终端窗口尺寸同步', description: '页面尺寸或字号变化时调用 stream.setWindow(rows, cols, 0, 0)，否则远端 top/vim 排版错乱；同时按新宽度重算本地换行缓存' },
      { title: 'SFTP 通道复用', description: '复用同一 SSH 连接打开 SFTP，上传下载使用流式管道并限制并发；每个操作结束后必须 end sftp / 文件流，否则连接无法正常回收' },
      { title: '批量执行与权限', description: '凭据只保存在主进程内存；批量执行限制并发并按主机单独超时，一台卡死不能拖垮整批任务，执行输出按主机聚合返回' },
      { title: '监控探测隔离', description: '状态监控使用独立的短连接探测，不复用交互终端；超时和错误只更新监控状态，不影响正在进行的终端会话' }
    ],
    implementationDetails: '注意：shell 首次打开可能先收到空数据，不要立即判定失败；ssh2 回调在错误路径可能重复触发，需要 done 标记防重复 resolve；退出应用必须遍历 close 所有 Client 和 stream，否则后台进程残留。',
    sortOrder: 30
  },
  {
    id: 4,
    featureKey: 'events',
    featureName: '事件提醒与自动化',
    tagline: '按时间或条件触发多步骤动作',
    description: '调度与动作执行都在主进程完成，事件配置和日志落地本地文件；重点是时间跳变处理、触发幂等、动作串行超时和子进程清理。',
    techStack: ['Electron', 'Vue 3', 'Node.js 定时调度', 'HTTP / HTTPS', 'PowerShell / 命令行', 'SMTP 邮件', '本地文件存储'],
    flowSteps: [
      { title: '主进程分钟调度', description: '调度器按分钟 tick 检查规则，不依赖渲染进程存活；系统休眠或修改时间后要按当前时间重算下一次触发，避免补跑大量过期任务' },
      { title: '触发幂等与日期规则', description: '每次触发记录 lastRunKey（日期 + 分钟）确保同一分钟只执行一次；月末、工作日、节假日跳过要先算有效日期再匹配规则' },
      { title: '动作链串行与重试', description: '条件满足后按顺序串行执行动作，每一步独立 try/catch 和超时保护，失败按策略重试并累计错误，避免单个动作失败丢失整个事件' },
      { title: '外部命令防挂起', description: '调用 PowerShell 或系统命令时做参数转义、隐藏窗口、最大输出缓冲和超时限制；应用退出时取消未完成的子进程' },
      { title: 'HTTP 与邮件限制', description: 'HTTP 请求统一超时、状态码检查和响应体大小上限；凭据不写入日志，邮件和网络动作只在用户明确配置后执行' },
      { title: '日志持久化与裁剪', description: '配置与执行日志分开保存，日志超过上限自动裁剪；重试过程和最终失败都写入日志，前端按事件查看详情' }
    ],
    implementationDetails: '调度器不能依赖窗口存在；新增动作类型时保持统一返回结构（ok/detail），并兼容旧 .ryiod 文件缺失字段；所有回调都要检查重复触发，避免定时器叠加。',
    sortOrder: 40
  },
  {
    id: 5,
    featureKey: 'tools',
    featureName: '实用工具集',
    tagline: '13 项内置开发与文件工具',
    description: '工具按权限边界分为纯渲染计算与主进程文件操作两类；主要注意大文本输入防抖、大文件流式处理、剪贴板监听清理和提示不遮挡布局。',
    techStack: ['Electron', 'Vue 3', 'Web Crypto / Node.js Crypto', '原生文件系统', 'Clipboard API', 'Canvas / 桌面采集'],
    flowSteps: [
      { title: '计算与文件权限分离', description: 'JSON、编码、正则、哈希等纯计算工具放渲染进程即算；文件遍历、重命名、清理必须经 IPC 交给主进程，并对目录深度和无权限目录做保护' },
      { title: '大输入防抖', description: '文本对比、正则匹配等输入频繁变更时使用防抖；大文本不要在每次键盘事件同步重算，避免界面卡顿' },
      { title: '流式哈希', description: '大文件哈希用 createHash 流式读取，禁止一次 readFile 进内存；界面明确标注算法用途，不把 MD5 当作安全校验' },
      { title: '多屏取色器', description: '取色器抓取目标显示器的一帧后读取像素，注意 scaleFactor 与物理坐标换算；不要常驻全屏采集' },
      { title: '剪贴板与便签去重', description: '剪贴板监听做内容哈希去重与长度上限，避免重复记录和大文本；便签保存做防抖，页面销毁时清理定时器和 IPC 监听' },
      { title: '统一反馈与键盘可用性', description: '操作结果走顶部悬浮 toast，3 秒自动关闭且不占布局高度；工具卡片支持 Tab/Enter/Space 操作，禁用态统一处理' }
    ],
    implementationDetails: '批量文件操作先预演结果再执行；重命名要处理重名冲突与大小写不敏感文件系统；每个工具有独立定时器时必须在卸载时清理，避免切换页面后继续执行。',
    sortOrder: 50
  },
  {
    id: 6,
    featureKey: 'screenshot',
    featureName: '一键截图与贴图',
    tagline: '区域截图、贴图、文字提取与全局快捷键',
    description: '使用常驻 GDI 助手替代慢速 desktopCapturer，配合预热截图窗口降低延迟；重点是截图时隐藏自身窗口、DPI 换算和复用窗口状态清理。',
    techStack: ['Electron', 'Vue 3', 'PowerShell / GDI 助手', 'desktopCapturer 回退', 'BrowserWindow 预热复用', '原生剪贴板', 'OCR'],
    flowSteps: [
      { title: '常驻 GDI 截图助手', description: 'Windows 下启动常驻 PowerShell 并编译 C#，调用 GDI CopyFromScreen 直接输出 PNG base64；应用启动后预热进程，失败或非 Windows 平台回退 desktopCapturer' },
      { title: '截屏前隐藏自身', description: '快捷键触发后必须先隐藏主窗口再抓屏；实测仅 hide() 在部分 Windows 上会因隐藏动画截到半透明窗口，因此先 setOpacity(0) 再 hide 并等待约 70ms，结束后恢复 setOpacity(1) 与 show()' },
      { title: '预热窗口复用', description: 'capture.html 预加载成隐藏 BrowserWindow，每次通过 capture:session 下发新的 dataUrl 与 displayBounds，避免重复 loadFile；页面图片加载完成后回发 capture:ready 再 show，防止黑屏闪烁' },
      { title: 'DPI 与多屏换算', description: 'BrowserWindow 使用 DIP 坐标，GDI 截屏使用物理像素，必须通过 screen.dipToScreenRect 换算；裁剪时按 session.displayBounds 与图片真实宽高建立比例，避免 125%/150% 缩放下选区错位' },
      { title: '标注与贴图内存', description: '标注在 Canvas 上重绘后导出 PNG；贴图创建独立置顶窗口，主进程保存 dataUrl 并在关闭时清理 pinImages，防止长期运行内存增长' },
      { title: 'OCR 与全局快捷键', description: '快捷键在主进程注册并在启动时避免重复注册；OCR 使用本地脚本临时文件流程，完成后清理临时文件，不上传截图' }
    ],
    implementationDetails: '注意：1) 截图助手是常驻子进程，退出应用必须 kill；2) 预热窗口复用前要发送 capture:reset 清空上次状态；3) 选区坐标统一按 DIP 计算，禁止混用物理像素；4) 修改截图流程时保持截图失败能恢复主窗口可见性。',
    sortOrder: 60
  },
  {
    id: 7,
    featureKey: 'hardware',
    featureName: '装机评测',
    tagline: '硬件信息库、兼容性校验与 CPU 测试',
    description: '硬件检测结果先匹配内置信息库，再用规则引擎校验兼容性与估算功耗；CPU 压力测试放到 Worker 中，避免阻塞主进程。',
    techStack: ['Electron', 'Vue 3', '本机硬件信息库', 'Worker Threads', '兼容性规则引擎', '本地 JSON 数据'],
    flowSteps: [
      { title: '探测与信息库匹配', description: '优先读取系统已有硬件信息，检测不到的参数用内置硬件库按型号匹配；检测耗时操作异步执行，字段缺失时展示原始值而不是直接报错' },
      { title: '规则化兼容检查', description: '插槽、芯片组、内存类型、显卡长度、散热器高度等约束写成数据规则；每项返回具体冲突原因，方便用户定位而不是只给通过/不通过' },
      { title: '功耗估算边界', description: '以 CPU/GPU TDP 加主板、内存、磁盘余量为基线并乘余量系数；结果明确标注为参考值，避免误当成精确功耗' },
      { title: '压力测试隔离', description: 'CPU 基准与稳定性测试放在 Worker Threads，分别统计单核/多核耗时和倍率；设置超时与取消能力，结束时销毁 worker' },
      { title: '数据与引擎解耦', description: '硬件库保存在本地 JSON，新增型号只维护数据不修改规则引擎；规则升级要兼容旧数据缺少的字段' }
    ],
    implementationDetails: '不同 Windows 版本 WMI 字段名可能不同，需要空值保护；压力测试会让风扇高速运转，必须提示用户并允许随时停止；兼容性结论只作为装机参考。',
    sortOrder: 70
  },
  {
    id: 8,
    featureKey: 'local',
    featureName: '纯本地与隐私',
    tagline: '配置与数据保存在本机',
    description: '应用数据按功能拆分为本地文件，通过原子写入、默认值回退和退出清理保证稳定性；除用户主动发起的网络/远程操作外不离开本机。',
    techStack: ['Electron', '本地文件系统', '.ryiod / .iolyt 文件', '原子写入', '系统托盘', '全局快捷键'],
    flowSteps: [
      { title: '数据文件拆分', description: '配置、事件、日志、布局分文件保存，避免单个巨大 JSON 影响读写；IOnly 布局独立为 .iolyt 文件便于单独备份' },
      { title: '原子写入与回退', description: '写入时先写临时文件再替换目标；读取失败或字段缺失时回退默认值并保留备份，不能让损坏文件导致应用无法启动' },
      { title: '数据目录变更', description: '设置中修改数据目录时先校验可写并复制成功后再切换，同时更新主进程定时任务和缓存中的路径' },
      { title: '最小权限原则', description: '普通功能不申请管理员权限，只有结束高权限进程、管理服务等操作单独触发 UAC；提权命令参数必须转义' },
      { title: '托盘与悬浮窗状态共享', description: '关闭主窗口时按配置隐藏到托盘而不是退出；托盘、悬浮窗和主窗口共享同一份设置状态，避免各自缓存不一致' },
      { title: '退出资源清理', description: '退出前停止所有定时器、截图助手、SSH 会话、P2P 服务并保存未落盘数据，防止残留进程和文件损坏' }
    ],
    implementationDetails: '注意：文件统一使用 utf8 读写；路径基于 app.getPath 或用户设置目录，不能硬编码；升级读取旧版文件时要补齐默认字段并做类型校验。',
    sortOrder: 80
  },
  {
    id: 9,
    featureKey: 'site',
    featureName: '官网与版本服务',
    tagline: '动态版本数据与技术实现内容展示',
    description: '官网是静态 Vue SPA，后端 Spring Boot 通过 JdbcTemplate 读取 MariaDB；版本、配置和技术实现内容均在数据库维护，前端提供离线兜底数据。',
    techStack: ['Vue 3', 'Vite', 'Vue Router', 'Spring Boot', 'Spring JDBC', 'MariaDB / MySQL', 'Nginx'],
    flowSteps: [
      { title: '静态站点与接口代理', description: '前端打包为静态资源由 Nginx 托管，/api/site 反向代理到后端；SPA 路由需要 Nginx try_files 回退到 index.html，否则刷新 /tech 会 404' },
      { title: '数据库脚本幂等', description: '后端启动执行 schema.sql 与 data.sql，建表使用 CREATE TABLE IF NOT EXISTS，种子数据使用 REPLACE INTO 或 INSERT IGNORE，保证重复启动不报错且能更新内容' },
      { title: '版本表结构', description: 'site_release 主表与 site_release_item 明细表按版本关联；官网只展示 is_current=1 的版本并单独返回历史列表，发布新版本需切换旧版本 is_current' },
      { title: '技术实现 JSON 解析', description: 'site_feature_tech 用 LONGTEXT 存 tech_stack 与 flow_steps JSON 字符串，后端用 Jackson 解析为 DTO；解析失败时降级为按分隔符解析或跳过该条，避免整个接口 500' },
      { title: '首页索引强耦合', description: 'HomePage 通过 FullPage 管理 section 顺序；新增首页页面必须同步更新 HOME_SECTIONS、pageLabels、About 跳转 page 参数和命令面板索引，否则跳转错位' },
      { title: '前端兜底同步', description: '接口失败时使用 fallbackReleases 与 fallbackTech，保证官网仍可用；更新数据库种子内容时要同步兜底文件，避免离线展示与在线不一致' }
    ],
    implementationDetails: '注意：新增首页 section 会让后续所有 page 索引整体后移，改动前全局搜索 page 参数；数据库字段修改需同时更新 schema.sql、data.sql、DTO 与前端兜底；部署后确认后端重启日志没有 SQL 初始化异常。',
    sortOrder: 90
  }
]
