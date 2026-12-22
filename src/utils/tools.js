// 实用工具清单，供工具页与命令面板共用
export const TOOLS = [
  {
    id: 'screenshot',
    name: '截图',
    badge: '截',
    desc: '区域截图、贴图、一键复制与文字提取',
    keywords: ['截图', '截屏', '贴图', 'pixpin', 'ocr', '文字识别', '提取文字', '屏幕', 'screenshot', 'snip']
  },
  {
    id: 'json',
    name: 'JSON格式化',
    badge: '{}',
    desc: 'JSON 美化、压缩与语法校验',
    keywords: ['json', '格式化', '美化', '压缩', '校验', 'format']
  },
  {
    id: 'encoding',
    name: '编码转换',
    badge: 'AB',
    desc: 'UTF8 / Unicode / 时间戳 / BASE64',
    keywords: ['utf8', 'utf-8', 'unicode', 'time', '时间戳', '时间', 'base64', '编码', '图片转base64']
  },
  {
    id: 'radix',
    name: '进制转换',
    badge: '10',
    desc: '二进制 / 八进制 / 十进制 / 十六进制互转',
    keywords: ['进制', '二进制', '八进制', '十进制', '十六进制', 'radix', 'bin', 'hex']
  },
  {
    id: 'unit',
    name: '单位转换',
    badge: 'm',
    desc: '长度、重量、体积、温度等单位换算',
    keywords: ['单位', '长度', '重量', '体积', '温度', '换算', '米', '千克', '摄氏度']
  },
  {
    id: 'diff',
    name: '文本 / JSON 对比',
    badge: '≠',
    desc: '逐行文本差异与 JSON 结构对比',
    keywords: ['diff', '对比', '比较', '差异', '文本', 'json', 'compare']
  },
  {
    id: 'regex',
    name: '正则测试',
    badge: '.*',
    desc: '正则表达式匹配、分组与替换测试',
    keywords: ['regex', '正则', '匹配', '表达式', '分组', '替换', 'replace']
  },
  {
    id: 'hash',
    name: '哈希计算',
    badge: '#',
    desc: 'MD5 / SHA1 / SHA256 文本与文件哈希',
    keywords: ['hash', 'md5', 'sha1', 'sha256', '哈希', '校验', '摘要']
  },
  {
    id: 'clipboard',
    name: '剪贴板历史',
    badge: 'CP',
    desc: '自动记录最近复制的文本，一键回填',
    keywords: ['剪贴板', 'clipboard', '复制', '历史', '粘贴']
  },
  {
    id: 'notes',
    name: '便签',
    badge: '签',
    desc: '多便签记录，自动保存到本地数据目录',
    keywords: ['便签', '笔记', 'note', 'notes', '记事', '备忘录']
  },
  {
    id: 'color',
    name: '取色器',
    badge: 'RGB',
    desc: '颜色选择与 HEX / RGB / HSL 互转',
    keywords: ['颜色', '取色', 'color', 'rgb', 'hex', 'hsl', '调色']
  },
  {
    id: 'rename',
    name: '批量重命名',
    badge: 'RN',
    desc: '按查找替换、前后缀或序号批量重命名文件',
    keywords: ['重命名', '批量', 'rename', '文件名', '改名']
  },
  {
    id: 'duplicates',
    name: '重复文件查找',
    badge: 'DUP',
    desc: '按内容哈希扫描目录中的重复文件',
    keywords: ['重复', '查找', '去重', 'duplicate', '文件', '占空间']
  },
  {
    id: 'emptydirs',
    name: '空目录清理',
    badge: 'DIR',
    desc: '扫描并清理指定目录下的空文件夹',
    keywords: ['空目录', '清理', '文件夹', 'empty', 'dir', '目录']
  },
  {
    id: 'network',
    name: '网络工具',
    badge: 'NET',
    desc: 'Ping、端口占用与连通性、hosts 编辑、本机 IP',
    keywords: ['网络', 'ping', '端口', '占用', '连不通', 'hosts', 'ip', 'dns', '网关', '网卡', 'network', 'port']
  }
]
