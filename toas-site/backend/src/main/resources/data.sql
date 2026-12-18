-- ToAS 官网版本初始数据（由现有版本日志迁移，可重复执行）
-- 版本信息、版本详细信息与下载地址均存储在 MySQL 中，可直接修改数据库维护

INSERT IGNORE INTO site_config (config_key, config_value, description) VALUES ('show_version', 'v1.2.2a', '前端首页展示的版本名称，对应 site_release.version_name');

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (16, 'v1.2.2a', 'ToAS工具箱 1.2.2a', '2026-12-19', 'Alpha测试版', '优化远程画面帧率与鼠标交互，修复授权撤销与连接取消问题并统一全局提示体验', '本版本重点优化 P2P 远程画面与交互体验：新增持续桌面视频流采集与 OffscreenCanvas JPEG 编码，流畅/均衡/高清画质目标提升至 60FPS；优化远端鼠标样式，增加投影、描边与高光并支持控制时隐藏本地光标，不再显示十字；顶部提示统一为工具箱同款浅色悬浮样式，3 秒自动关闭且不占用页面高度；修复解除授权后仍自动重连的问题，被控端立即断流并释放输入，控制端清除授权与缓存密码、关闭工作区并退出全屏；修复连接等待期间按钮全部禁用无法退出页面的问题，取消连接可立即中止请求并关闭对端待确认弹窗，全屏模式新增关闭访问入口；修复弹窗点击遮罩误关闭问题；同时优化设置页、启动与服务页、硬件信息页、实用工具页和事件页面的提示、异常处理与键盘可访问性。', '/exe/toas-1.2.2-a-x64.exe', 'toas-1.2.2-a-x64.exe', '约 72 MB', '5da1b7584193f0367426b64893b1f373245d5c1468d6f0c17f413d6344a40147', 1, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (115, 16, 'feat', '新增持续桌面视频流采集与 OffscreenCanvas JPEG 编码，流畅/均衡/高清画质目标提升至 60FPS', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (116, 16, 'feat', '远程鼠标样式优化：新增带投影、描边与高光的远端光标叠加，控制时隐藏本地光标避免重影，不再显示十字', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (117, 16, 'feat', '顶部提示统一为工具箱同款浅色悬浮样式，3 秒自动关闭且不占用页面高度，并覆盖设置、实用工具等页面', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (118, 16, 'feat', '实用工具卡片、事件卡片与触发记录支持键盘 Tab 聚焦及 Enter/Space 打开', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (119, 16, 'fix', '修复解除授权后仍自动重连的问题：被控端立即断流并释放输入，控制端清除授权与缓存密码、关闭工作区并退出全屏', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (120, 16, 'fix', '修复连接等待期间按钮全部禁用无法退出页面的问题：取消连接立即中止请求并关闭对端待确认弹窗，全屏模式提供关闭访问入口', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (121, 16, 'fix', '修复 P2P 连接弹窗与设置页快捷键弹窗点击遮罩误关闭问题，统一仅通过弹窗按钮关闭', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (122, 16, 'fix', '修复启动与服务页错误提示样式错误及操作期间点击无反馈问题，补充硬件信息页异常处理与设置消息自动关闭', 7);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (15, 'v1.2.1a', 'ToAS工具箱 1.2.1a', '2026-12-19', 'Alpha测试版', '优化 P2P 远程画面帧率与清晰度，新增原画档位并完善远程控制与兼容性', '本版本重点优化 P2P 远程体验：新增 GDI 持久截屏与持续帧流传输，大幅提升远程画面帧率与响应速度；新增「原画」画质档位，并提升流畅/均衡/高清档位的分辨率与清晰度；新增远端鼠标指针叠加显示，修复高 DPI 缩放下鼠标坐标偏移问题；新增连接密码免确认访问与远程名称配置，远程访问确认弹窗升级为全局组件；优化 P2P 页面布局，已授权设备移至左栏发现设备下方并固定高度滚动，本机信息仅在未连接时显示于空工作区卡片中；修复远程鼠标键盘无法操作、输入乱序与按键卡键问题，支持窗口级键盘捕获、批量输入队列与退出时释放按键，被控端收到远程输入时自动最小化并在退出后恢复；同时新增能力探测与自动降级机制，兼容旧版本被控端。', '/exe/toas-1.2.1-a-x64.exe', 'toas-1.2.1-a-x64.exe', '约 72 MB', 'a03bda004b9090086f97aab7894fb583f73f6cacf93d5899ff594ba4c3dece53', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (107, 15, 'feat', '新增 GDI 持久截屏与持续二进制帧流传输，P2P 远程画面帧率与响应速度大幅提升', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (108, 15, 'feat', '新增「原画」画质档位，提升流畅/均衡/高清档位分辨率与清晰度，切换画质或显示器自动重启画面流', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (109, 15, 'feat', '新增远端鼠标指针叠加显示，被控端随帧同步光标位置', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (110, 15, 'feat', '新增连接密码免确认访问与远程名称配置，远程访问确认弹窗升级为全局组件并支持 Enter/Esc 快捷处理', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (111, 15, 'feat', '优化 P2P 远程页面布局：已授权设备移至左栏发现设备下方并固定 7:3 高度滚动，本机信息仅在未连接时显示于空工作区卡片', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (112, 15, 'fix', '修复 P2P 远程鼠标键盘无法操作、输入乱序与按键卡键问题，支持窗口级键盘捕获、串行批量输入队列与释放按键重置', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (113, 15, 'fix', '修复高 DPI 缩放下远程鼠标坐标偏移，被控端收到远程输入时自动最小化窗口并在退出后恢复', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (114, 15, 'fix', '新增 P2P 能力探测与旧版本兼容模式自动降级，兼容旧版被控端画面与输入协议', 7);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (14, 'v1.2.0a', 'ToAS工具箱 1.2.0a', '2026-12-19', 'Alpha测试版', '新增 P2P 远程协助功能，支持跨网段发现、远程文件访问与桌面控制', '本版本新增 P2P 远程功能：同一网络内自动发现已安装 ToAS工具箱 的设备，经本机弹窗确认授权后，可访问对方文件、查看远程桌面并控制鼠标键盘；支持流畅/均衡/高清画质调节与多显示器切换，同一路由器 5G 与 2.4G 不同网段时可通过云端发现同公网 IP 设备并尝试直连，也支持手动输入 IP:端口连接；远程文件访问支持目录浏览、筛选、下载进度显示与打开所在文件夹；同时修复退出时定时器与 SSH 会话清理作用域报错，并优化 P2P 远程页面为扁平化风格。', '/exe/toas-1.2.0-a-x64.exe', 'toas-1.2.0-a-x64.exe', '约 72 MB', '4cdea31fa9a99628192ac84441dcf0a025adba26cd507abf174b9723fa3dede4', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (101, 14, 'feat', '新增 P2P 远程功能：同一网络内自动发现已安装 ToAS 的设备，经本机确认授权后访问远程文件', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (102, 14, 'feat', '支持远程桌面查看与远程鼠标键盘控制，可切换流畅/均衡/高清画质并支持多显示器画面切换', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (103, 14, 'feat', '支持同一路由器 5G/2.4G 跨网段云端发现与直连探测，并提供手动输入 IP:端口连接', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (104, 14, 'feat', '远程文件访问支持目录浏览、名称筛选、下载进度显示与打开所在文件夹', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (105, 14, 'fix', '修复关闭工具箱时 serverMonitorTimer、closeAllSshSessions 作用域异常导致的退出报错', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (106, 14, 'fix', '优化 P2P 远程页面扁平化界面，统一工具箱视觉风格', 5);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (13, 'v1.1.0', 'ToAS工具箱 1.1.0', '2026-12-17', '正式版', '安装升级兼容性修复与官网版本数据完善', '本版本重点修复安装与覆盖升级体验：兼容旧版本注册表，自动识别旧版 ToAS工具箱安装目录并沿用原安装路径；优化运行中客户端检测与托盘退出提示，解决关闭旧版后仍无法继续安装的问题；覆盖安装完成后清理旧版残留的安装与卸载注册表项，避免控制面板出现重复条目；同时修复官网版本数据加载状态与下载校验信息问题，提升正式版发布稳定性。', '/exe/toas-1.1.0-x64.exe', 'toas-1.1.0-x64.exe', '约 72 MB', '289fa96a84941c4eefcb5fd5a98d8198d3312e06179e229187c71ebff79a8a3a', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (97, 13, 'fix', '修复覆盖安装时无法识别旧版 ToAS工具箱安装目录的问题，兼容旧版注册表并自动沿用原安装路径', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (98, 13, 'fix', '修复关闭旧版客户端后仍提示正在运行、无法继续覆盖安装的问题，并补充系统托盘退出提示', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (99, 13, 'fix', '修复旧版安装与卸载注册表项残留导致控制面板出现重复条目的问题', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (100, 13, 'fix', '修复官网版本数据加载状态与版本下载信息校验问题，完善正式版发布数据', 3);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (12, 'v1.0.9', 'ToAS工具箱 1.0.9', '2026-12-17', 'BETA测试版', '服务器终端体验优化、安装安全修复与官网动态版本配置', '本版本优化服务器终端体验：选中文本后自动复制并提示，新增执行多行命令并支持设置命令间隔延迟，修复下载进度条不断占用新行的问题；修复全新安装与覆盖安装可能误删其他项目文件的安全问题，新安装仅允许空文件夹，卸载仅清理 ToAS 程序文件；官网接入 MySQL 与 Java 后端，支持通过配置动态切换首页展示版本与下载包，并新增一键截图展示页。', '/exe/toas-1.0.9-x64.exe', 'toas-1.0.9-x64.exe', '约 72 MB', '22754741302d6ae3d201f4003a35078b79a8c041cda4d61c4e5e1c9712f12f1d', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (91, 12, 'feat', '服务器终端选中文本后自动复制，并弹出「已复制到粘贴板」提示', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (92, 12, 'feat', '服务器新增执行多行命令，支持设置命令间隔延迟并逐行发送', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (93, 12, 'fix', '修复终端下载或命令进度刷新时进度条不断占用新行的问题', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (94, 12, 'fix', '修复新安装与覆盖安装可能误删安装目录下其他项目文件的问题，新安装限制为空文件夹且卸载只清理 ToAS 程序文件', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (95, 12, 'feat', '官网版本信息接入 MySQL 与 Java 后端，支持在配置表动态切换首页展示版本与下载包', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (96, 12, 'feat', '官网首页新增一键截图展示页，版本日志支持按版本下载并弹出下载提示', 5);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (1, 'v1.0.8b', 'ToAS工具箱 1.0.8b', '2026-12-17', 'BETA测试版', '桌面截图与贴图、页面快捷键、本地 HTTP 接口与多项体验优化', '本版本新增桌面截图与贴图工具，支持区域框选、贴图、一键截图并复制、一键贴图、保存 PNG 与文字提取；设置中可配置区域截图、一键复制、一键贴图快捷键与贴图双击关闭，并新增每个页面的独立快捷键配置；新增本地 HTTP 接口，可获取时间、设备、服务与屏幕状态；应用标识统一改为 toas.cn.Toolkit，并修复高 DPI 缩放下拖动贴图窗口不断变大的问题。', '/exe/toas-1.0.8-b-x64.exe', 'toas-1.0.8-b-x64.exe', '约 72 MB', '2c8233ff6df6382232a43819fe0dbe03802c37f0e2b3b7a87295c16244658202', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (1, 1, 'feat', '新增桌面截图与贴图工具，支持区域框选、贴图、一键截图并复制、一键贴图、保存 PNG 与文字提取', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (2, 1, 'feat', '设置新增截图设置，可配置区域截图、一键复制、一键贴图快捷键与贴图双击关闭', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (3, 1, 'feat', '设置新增页面快捷键详细配置，可为每个页面单独设置全局快捷键，默认留空', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (4, 1, 'feat', '新增本地 HTTP 接口，可获取时间、设备、服务与屏幕状态，并支持在设置中开关', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (5, 1, 'feat', '应用标识统一改为 toas.cn.Toolkit，改善 Windows 通知与任务栏归属', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (6, 1, 'fix', '修复高 DPI 缩放下拖动贴图窗口不断变大的问题，贴图改用鼠标滚轮缩放', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (7, 1, 'fix', '快捷键设置改为点击后直接按键录制组合键，自动识别并应用', 6);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (2, 'v1.0.7b', 'ToAS工具箱 v1.0.7b', '2026-12-17', 'BETA测试版', '', 'BUG修复：修复实用工具页未初始化桌面接口导致哈希计算、便签保存、剪贴板与文件工具无法使用的问题\nBUG修复：修复服务器命令片段保存、多服务器批量执行与空目录清理因传递响应式对象导致的 IPC 调用失败\nBUG修复：修复服务器新建终端标签后连接状态未即时刷新的问题，并修复保存服务器配置时的克隆异常\nBUG修复：修复 SSH 断开时重复派发关闭事件，以及托盘菜单「进入全屏 IOnly」无响应的问题\nBUG修复：修复装机清单数量输入为 0 或负数时小计异常的问题\n功能迭代：批量重命名支持名称互换与链式重命名，并新增目标已存在、目标重名等预览校验\n功能迭代：恢复配置备份后自动重新注册全局快捷键并同步悬浮窗状态', '/exe/toas-1.0.7-b-x64.exe', 'toas-1.0.7-b-x64.exe', '约 72 MB', 'fb56058688b9b77954ed9b3afdcbb040941556bc640d7eadfada228e341958cf', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (8, 2, 'fix', '修复实用工具页未初始化桌面接口导致哈希计算、便签保存、剪贴板与文件工具无法使用的问题', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (9, 2, 'fix', '修复服务器命令片段保存、多服务器批量执行与空目录清理因传递响应式对象导致的 IPC 调用失败', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (10, 2, 'fix', '修复服务器新建终端标签后连接状态未即时刷新的问题，并修复保存服务器配置时的克隆异常', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (11, 2, 'fix', '修复 SSH 断开时重复派发关闭事件，以及托盘菜单「进入全屏 IOnly」无响应的问题', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (12, 2, 'fix', '修复装机清单数量输入为 0 或负数时小计异常的问题', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (13, 2, 'feat', '批量重命名支持名称互换与链式重命名，并新增目标已存在、目标重名等预览校验', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (14, 2, 'feat', '恢复配置备份后自动重新注册全局快捷键并同步悬浮窗状态', 6);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (3, 'v1.0.6a', 'ToAS工具箱 v1.0.6a', '2026-12-17', 'Alpha测试版', '', '功能迭代：SSH 终端支持多标签会话，每个标签独立连接与输出，可快速新建、切换与关闭\n功能迭代：新增 SFTP 文件管理，支持远端目录浏览、上传下载、新建目录与删除文件\n功能迭代：服务器新增命令片段收藏、多服务器批量执行命令、密钥登录、端口转发与连接保活\n功能迭代：新增服务器监控卡片，定时探测在线状态与延迟，连接会话可读取负载与内存\n功能迭代：实用工具新增文本 / JSON 对比、正则测试与哈希计算（文本与文件）\n功能迭代：实用工具新增剪贴板历史、便签与取色器，支持自动保存与一键复制\n功能迭代：实用工具新增批量重命名、重复文件查找与空目录清理\n功能迭代：新增全局快捷键与命令面板，可搜索页面、事件、工具与快捷动作\n功能迭代：新增托盘菜单、桌面迷你悬浮窗与关闭窗口最小化到托盘\n功能迭代：设置新增配置一键备份与恢复，可打包还原 .ryiod 配置与 .iolyt 布局', '/exe/toas-1.0.6-a-x64.exe', 'toas-1.0.6-a-x64.exe', '约 72 MB', '06e330c08eb8a6d5a71bfb99827f7d82b536b5ef1c502ae570bbff9ddc733866', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (15, 3, 'feat', 'SSH 终端支持多标签会话，每个标签独立连接与输出，可快速新建、切换与关闭', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (16, 3, 'feat', '新增 SFTP 文件管理，支持远端目录浏览、上传下载、新建目录与删除文件', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (17, 3, 'feat', '服务器新增命令片段收藏、多服务器批量执行命令、密钥登录、端口转发与连接保活', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (18, 3, 'feat', '新增服务器监控卡片，定时探测在线状态与延迟，连接会话可读取负载与内存', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (19, 3, 'feat', '实用工具新增文本 / JSON 对比、正则测试与哈希计算（文本与文件）', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (20, 3, 'feat', '实用工具新增剪贴板历史、便签与取色器，支持自动保存与一键复制', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (21, 3, 'feat', '实用工具新增批量重命名、重复文件查找与空目录清理', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (22, 3, 'feat', '新增全局快捷键与命令面板，可搜索页面、事件、工具与快捷动作', 7);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (23, 3, 'feat', '新增托盘菜单、桌面迷你悬浮窗与关闭窗口最小化到托盘', 8);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (24, 3, 'feat', '设置新增配置一键备份与恢复，可打包还原 .ryiod 配置与 .iolyt 布局', 9);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (4, 'v1.0.5a', 'ToAS工具箱 v1.0.5a', '2026-12-16', 'Alpha测试版', '', '功能迭代：IOnly 新增实时网速、进程占用、电池状态与历史趋势卡片，进程卡片支持一键结束进程\n功能迭代：历史趋势按分钟保存最近 7 天的 CPU、内存与温度数据，支持按小时、天回看曲线\n功能迭代：设置新增阈值告警，CPU、内存、温度或磁盘空间持续超阈值时发送系统通知与页面提示\n功能迭代：事件新增条件触发，支持进程退出、端口断开、磁盘剩余不足与网络断开\n功能迭代：事件动作新增系统通知、播放提示音、HTTP 请求、PowerShell、Python 与写文件\n功能迭代：事件支持工作日、每月最后一天与跳过节假日规则，并新增失败重试次数与失败通知\n功能迭代：电脑组装新增兼容性校验与功耗估算，自动检查插槽、内存、散热、硬盘接口与电源功率\n功能迭代：新增「启动与服务」页面，可查看并管理开机启动项与 Windows 系统服务', '/exe/toas-1.0.5-a-x64.exe', 'toas-1.0.5-a-x64.exe', '约 72 MB', '406c917998ff961a791b5fe238d22463439b2d921eab310731764bb344d08370', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (25, 4, 'feat', 'IOnly 新增实时网速、进程占用、电池状态与历史趋势卡片，进程卡片支持一键结束进程', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (26, 4, 'feat', '历史趋势按分钟保存最近 7 天的 CPU、内存与温度数据，支持按小时、天回看曲线', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (27, 4, 'feat', '设置新增阈值告警，CPU、内存、温度或磁盘空间持续超阈值时发送系统通知与页面提示', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (28, 4, 'feat', '事件新增条件触发，支持进程退出、端口断开、磁盘剩余不足与网络断开', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (29, 4, 'feat', '事件动作新增系统通知、播放提示音、HTTP 请求、PowerShell、Python 与写文件', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (30, 4, 'feat', '事件支持工作日、每月最后一天与跳过节假日规则，并新增失败重试次数与失败通知', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (31, 4, 'feat', '电脑组装新增兼容性校验与功耗估算，自动检查插槽、内存、散热、硬盘接口与电源功率', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (32, 4, 'feat', '新增「启动与服务」页面，可查看并管理开机启动项与 Windows 系统服务', 7);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (5, 'v1.0.4b', 'ToAS工具箱 v1.0.4b', '2026-12-16', 'BETA测试版', '', '功能迭代：事件日志支持点击弹出详情弹窗，可查看每条日志对应各步骤的运行状态、输出与错误信息\n功能迭代：事件动作与快捷命令步骤新增拖拽排序功能，拖动左侧手柄即可调整执行顺序\n功能迭代：等待步骤支持秒与毫秒切换，默认单位为秒，切换单位时自动换算数值\n功能迭代：事件详情页新增「清空记录」按钮，删除事件时自动清理对应的触发日志\n功能迭代：实用工具的时间戳转换、进制转换与单位转换结果支持一键复制\n功能迭代：硬件与系统信息弹窗新增「复制全部信息」，可一键复制全部硬件参数\n功能迭代：SSH 终端新增「复制输出」与「清屏」按钮，便于查看长输出内容\nBUG修复：修复开启管理员权限后双击程序无法触发 UAC 提权的问题，现双击即自动请求管理员权限', '/exe/toas-1.0.4-b-x64.exe', 'toas-1.0.4-b-x64.exe', '约 72 MB', '05a4362f8e11d06ee07be18f25bf17808da305d0d4856714dbdc08f43ec4898d', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (33, 5, 'feat', '事件日志支持点击弹出详情弹窗，可查看每条日志对应各步骤的运行状态、输出与错误信息', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (34, 5, 'feat', '事件动作与快捷命令步骤新增拖拽排序功能，拖动左侧手柄即可调整执行顺序', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (35, 5, 'feat', '等待步骤支持秒与毫秒切换，默认单位为秒，切换单位时自动换算数值', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (36, 5, 'feat', '事件详情页新增「清空记录」按钮，删除事件时自动清理对应的触发日志', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (37, 5, 'feat', '实用工具的时间戳转换、进制转换与单位转换结果支持一键复制', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (38, 5, 'feat', '硬件与系统信息弹窗新增「复制全部信息」，可一键复制全部硬件参数', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (39, 5, 'feat', 'SSH 终端新增「复制输出」与「清屏」按钮，便于查看长输出内容', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (40, 5, 'fix', '修复开启管理员权限后双击程序无法触发 UAC 提权的问题，现双击即自动请求管理员权限', 7);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (6, 'v1.0.3a', 'ToAS工具箱 v1.0.3a', '2026-12-16', 'Alpha测试版', '', '功能迭代：快捷动作支持分步执行，每个按钮可配置多个步骤，并支持使用 {{result}} 引用上一步结果\n功能迭代：事件动作与快捷动作统一为公共配置与执行组件，涵盖执行命令、打开程序、关闭程序、等待与结束保持运行\n功能迭代：快捷动作配置改为逐个按钮独立弹窗，可设置按钮名称、添加与删除步骤，添加步骤按钮移至弹窗右上角\n功能迭代：快捷动作数据独立保存至 quick_command.ryiod，不再写入 .iolyt 布局文件，首次升级自动迁移旧数据\n功能迭代：快捷动作配置未保存时取消或返回新增二次确认，删除步骤同样需要确认\n功能迭代：全屏 IOnly 系统信息卡片新增屏幕分辨率与内存总量信息\nBUG修复：修复弹窗层级异常的问题，确认弹窗始终显示在配置弹窗与页面弹窗之上\nBUG修复：修复快捷动作中「保持运行」开关缩小后滑块错位、排版错乱的问题\nBUG修复：修复 IOnly 布局保存时因响应式对象无法结构化克隆导致保存失败的问题\nBUG修复：修复首次安装启动时默认布局全为空白卡片的问题\nBUG修复：修复覆盖安装后程序仍为旧版本的问题，安装时仅备份并还原用户数据，不再覆盖新程序文件\nBUG修复：修复实用工具详情页「返回列表」按钮被拉伸变形的问题，并清理搜索框中的失效关键词\nBUG修复：修复硬件与系统信息弹窗长文本在单词中间断行的问题', '/exe/toas-1.0.3-x64.exe', 'toas-1.0.3-x64.exe', '约 72 MB', '0101bead23d40078ce78f46ffc1d9cdef16c8f044e2d5c4f789b761e8af9b558', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (41, 6, 'feat', '快捷动作支持分步执行，每个按钮可配置多个步骤，并支持使用 {{result}} 引用上一步结果', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (42, 6, 'feat', '事件动作与快捷动作统一为公共配置与执行组件，涵盖执行命令、打开程序、关闭程序、等待与结束保持运行', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (43, 6, 'feat', '快捷动作配置改为逐个按钮独立弹窗，可设置按钮名称、添加与删除步骤，添加步骤按钮移至弹窗右上角', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (44, 6, 'feat', '快捷动作数据独立保存至 quick_command.ryiod，不再写入 .iolyt 布局文件，首次升级自动迁移旧数据', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (45, 6, 'feat', '快捷动作配置未保存时取消或返回新增二次确认，删除步骤同样需要确认', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (46, 6, 'feat', '全屏 IOnly 系统信息卡片新增屏幕分辨率与内存总量信息', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (47, 6, 'fix', '修复弹窗层级异常的问题，确认弹窗始终显示在配置弹窗与页面弹窗之上', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (48, 6, 'fix', '修复快捷动作中「保持运行」开关缩小后滑块错位、排版错乱的问题', 7);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (49, 6, 'fix', '修复 IOnly 布局保存时因响应式对象无法结构化克隆导致保存失败的问题', 8);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (50, 6, 'fix', '修复首次安装启动时默认布局全为空白卡片的问题', 9);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (51, 6, 'fix', '修复覆盖安装后程序仍为旧版本的问题，安装时仅备份并还原用户数据，不再覆盖新程序文件', 10);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (52, 6, 'fix', '修复实用工具详情页「返回列表」按钮被拉伸变形的问题，并清理搜索框中的失效关键词', 11);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (53, 6, 'fix', '修复硬件与系统信息弹窗长文本在单词中间断行的问题', 12);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (7, 'v1.0.2a', 'ToAS工具箱 v1.0.2a', '2026-12-16', 'Alpha测试版', '', '功能迭代：新增「实用工具」页面，包含 JSON 格式化、编码转换、进制转换、单位转换\n功能迭代：事件动作新增「结束保持运行」步骤，可直接选择之前保持运行的命令步骤进行终止\n功能迭代：事件动作新增「关闭程序」步骤，选择或填写 exe 名称即可结束对应进程树\n功能迭代：「打开程序」步骤支持文件选择与手动填写路径\n功能迭代：事件「保持运行」命令改为可见的 cmd 前台窗口运行，方便查看日志与交互\n功能迭代：设置新增「全屏时自动隐藏鼠标」，全屏 8 秒无操作自动隐藏光标\n功能迭代：首页新增「编辑 / 取消」按钮，用于显示或隐藏布局编辑栏\n功能迭代：事件详情页新增编辑按钮，支持在详情页直接编辑事件\n功能迭代：菜单调整：「实用工具」并入「工具」菜单，并调整菜单顺序\n功能迭代：新增自定义「关于」弹窗，展示应用信息与版本，开发者工具入口移至关于内\n功能迭代：所有危险操作（删除事件、删除步骤、删除栏位、恢复默认目录）新增二次确认\n功能迭代：移除调试日志与 HTTP 磁盘缓存，减少运行期间的存储占用\n功能迭代：统一全局页面切换与弹窗进出场动画，交互过渡更加平滑\nBUG修复：修复事件保存按钮偶发点击无效的问题（等待时间输入为数字导致校验异常）\nBUG修复：修复保持运行命令窗口闪退、无法访问服务的问题\nBUG修复：修复命令中混入不可见字符导致 python 无法打开脚本的问题\nBUG修复：修复菜单「开发者工具」点击无效的问题\nBUG修复：修复 IOnly 按钮在首页未显示的问题\nBUG修复：修复未保存布局时返回首页或切换页面缺少提示、布局不刷新的问题', '/exe/toas-1.0.2-x64.exe', 'toas-1.0.2-x64.exe', '约 72 MB', '4ce326f0225dea773e6647ee5841361a82c42d4b42a53697b5e87802ad5a6fce', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (54, 7, 'feat', '新增「实用工具」页面，包含 JSON 格式化、编码转换、进制转换、单位转换', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (55, 7, 'feat', '事件动作新增「结束保持运行」步骤，可直接选择之前保持运行的命令步骤进行终止', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (56, 7, 'feat', '事件动作新增「关闭程序」步骤，选择或填写 exe 名称即可结束对应进程树', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (57, 7, 'feat', '「打开程序」步骤支持文件选择与手动填写路径', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (58, 7, 'feat', '事件「保持运行」命令改为可见的 cmd 前台窗口运行，方便查看日志与交互', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (59, 7, 'feat', '设置新增「全屏时自动隐藏鼠标」，全屏 8 秒无操作自动隐藏光标', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (60, 7, 'feat', '首页新增「编辑 / 取消」按钮，用于显示或隐藏布局编辑栏', 6);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (61, 7, 'feat', '事件详情页新增编辑按钮，支持在详情页直接编辑事件', 7);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (62, 7, 'feat', '菜单调整：「实用工具」并入「工具」菜单，并调整菜单顺序', 8);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (63, 7, 'feat', '新增自定义「关于」弹窗，展示应用信息与版本，开发者工具入口移至关于内', 9);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (64, 7, 'feat', '所有危险操作（删除事件、删除步骤、删除栏位、恢复默认目录）新增二次确认', 10);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (65, 7, 'feat', '移除调试日志与 HTTP 磁盘缓存，减少运行期间的存储占用', 11);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (66, 7, 'feat', '统一全局页面切换与弹窗进出场动画，交互过渡更加平滑', 12);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (67, 7, 'fix', '修复事件保存按钮偶发点击无效的问题（等待时间输入为数字导致校验异常）', 13);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (68, 7, 'fix', '修复保持运行命令窗口闪退、无法访问服务的问题', 14);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (69, 7, 'fix', '修复命令中混入不可见字符导致 python 无法打开脚本的问题', 15);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (70, 7, 'fix', '修复菜单「开发者工具」点击无效的问题', 16);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (71, 7, 'fix', '修复 IOnly 按钮在首页未显示的问题', 17);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (72, 7, 'fix', '修复未保存布局时返回首页或切换页面缺少提示、布局不刷新的问题', 18);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (8, 'v1.0.1a', 'ToAS工具箱 v1.0.1a', '2026-12-16', 'Alpha测试版', '', '功能迭代：安装前检测运行中的客户端，提示「请先关闭 ToAS工具箱 再继续」\n功能迭代：事件「执行命令」新增保持运行开关，长期服务进程不再被超时终止\n功能迭代：新增主机信息、显卡状态、下一事件、版本信息等多张小卡片\nBUG修复：修复覆盖安装时误删 .ryiod / .iolyt 用户数据的问题，升级不再丢数据\nBUG修复：事件保存失败自动重试，并新增数据保存调试日志', '/exe/toas-1.0.1-x64.exe', 'toas-1.0.1-x64.exe', '约 72 MB', 'f90d2903cf65c44b6d9fb2a7aabc7984a14639a3572e191f5d0cbd8a669402a2', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (73, 8, 'feat', '安装前检测运行中的客户端，提示「请先关闭 ToAS工具箱 再继续」', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (74, 8, 'feat', '事件「执行命令」新增保持运行开关，长期服务进程不再被超时终止', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (75, 8, 'feat', '新增主机信息、显卡状态、下一事件、版本信息等多张小卡片', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (76, 8, 'fix', '修复覆盖安装时误删 .ryiod / .iolyt 用户数据的问题，升级不再丢数据', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (77, 8, 'fix', '事件保存失败自动重试，并新增数据保存调试日志', 4);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (9, 'v1.0.0', 'ToAS工具箱 v1.0.0', '2026-12-14', '正式版', '', '功能迭代：品牌升级为 ToAS工具箱，应用标识、安装包与数据目录统一为 toas\n功能迭代：IOnly 全屏监控支持自定义布局，布局文件独立保存与导入导出\n功能迭代：服务器页面与 IOnly 服务器卡片共享配置，支持多服务器 SSH 会话\n功能迭代：事件提醒支持多步骤动作、SMTP 邮件通知与独立触发日志\n功能迭代：新增硬件信息库与电脑组装清单，配件数据支持首次启动自动生成\n功能迭代：CPU 性能测试改为独立工作线程，压测过程界面保持流畅\n功能迭代：设置页整合帮助与关于，新增数据目录、布局目录与开机自启配置', '/exe/toas-1.0.0-x64.exe', 'toas-1.0.0-x64.exe', '约 72 MB', '5f952c4ee8bd428c68fe4c0fc362f6eed9eb0227d91e284fe21ed7fc8fcbad29', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (78, 9, 'feat', '品牌升级为 ToAS工具箱，应用标识、安装包与数据目录统一为 toas', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (79, 9, 'feat', 'IOnly 全屏监控支持自定义布局，布局文件独立保存与导入导出', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (80, 9, 'feat', '服务器页面与 IOnly 服务器卡片共享配置，支持多服务器 SSH 会话', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (81, 9, 'feat', '事件提醒支持多步骤动作、SMTP 邮件通知与独立触发日志', 3);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (82, 9, 'feat', '新增硬件信息库与电脑组装清单，配件数据支持首次启动自动生成', 4);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (83, 9, 'feat', 'CPU 性能测试改为独立工作线程，压测过程界面保持流畅', 5);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (84, 9, 'feat', '设置页整合帮助与关于，新增数据目录、布局目录与开机自启配置', 6);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (10, 'v0.0.9a', 'ToAS工具箱 v0.0.9a', '2026-12-10', 'Alpha测试版', '', '功能迭代：新增命令历史记录，最多保留 50 条并支持上下键切换\n功能迭代：IOnly 日历卡片支持事件标记与当日事件弹窗\nBUG修复：终端输出清洗 ANSI 控制码，修复中文乱码问题\nBUG修复：修复 .ryiod 文件在包含数组字段时被截断的问题', '', '', '', '', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (85, 10, 'feat', '新增命令历史记录，最多保留 50 条并支持上下键切换', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (86, 10, 'feat', 'IOnly 日历卡片支持事件标记与当日事件弹窗', 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (87, 10, 'fix', '终端输出清洗 ANSI 控制码，修复中文乱码问题', 2);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (88, 10, 'fix', '修复 .ryiod 文件在包含数组字段时被截断的问题', 3);

INSERT IGNORE INTO site_release (id, version_name, version_title, release_date, status, summary, version_details, download_url, download_file_name, file_size, sha256, is_current, is_published) VALUES (11, 'v0.9.7a', 'ToAS工具箱 v0.9.7a', '2026-12-08', 'Alpha测试版', '', '功能迭代：首个公开测试版本，包含 IOnly 监控、事件提醒与服务器模块\n功能迭代：支持无边框窗口与自定义标题栏，适配低配 Windows 设备', '', '', '', '', 0, 1);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (89, 11, 'feat', '首个公开测试版本，包含 IOnly 监控、事件提醒与服务器模块', 0);
INSERT IGNORE INTO site_release_item (id, release_id, item_type, content, sort_order) VALUES (90, 11, 'feat', '支持无边框窗口与自定义标题栏，适配低配 Windows 设备', 1);
