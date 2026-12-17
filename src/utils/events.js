import { pad } from './format'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

// 内置法定节假日（用于跳过节假日规则）
const CN_HOLIDAYS = new Set([
  '2025-01-01', '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31', '2025-02-01', '2025-02-02', '2025-02-03', '2025-02-04',
  '2025-04-04', '2025-04-05', '2025-04-06', '2025-05-01', '2025-05-02', '2025-05-03', '2025-05-04', '2025-05-05',
  '2025-05-31', '2025-06-01', '2025-06-02', '2025-10-01', '2025-10-02', '2025-10-03', '2025-10-04', '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08',
  '2026-01-01', '2026-01-02', '2026-01-03', '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06', '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21', '2026-09-25', '2026-09-26', '2026-09-27', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07'
])

// 兼容旧版单动作字段
export function getEventActions(event) {
  if (!event) return []
  if (Array.isArray(event.actions) && event.actions.length) {
    return event.actions.filter((action) => action && action.type && action.type !== 'none')
  }
  if (event.action && event.action.type && event.action.type !== 'none') return [event.action]
  return []
}

// 事件是否在指定日期（YYYY-MM-DD）发生
export function eventOccursOnDate(event, dateKey) {
  if (!event || !dateKey) return false
  const [year, month, day] = dateKey.split('-').map(Number)
  if (!year || !month || !day) return false
  const date = new Date(year, month - 1, day)
  const weekday = date.getDay() || 7
  const frequency = event.frequency || 'daily'
  const skipApplicable = ['daily', 'weekly', 'workday'].includes(frequency)
  if (event.skipHolidays && skipApplicable && (weekday >= 6 || CN_HOLIDAYS.has(dateKey))) return false
  if (frequency === 'daily') return true
  if (frequency === 'once' || frequency === 'date') return event.date === dateKey
  if (frequency === 'workday') return weekday <= 5
  if (frequency === 'monthEnd') return new Date(year, month, 0).getDate() === day

  if (frequency === 'weekly') return Number(event.weekday) === weekday

  return false
}

export function formatEventFrequency(event) {
  if (!event) return '—'
  if (event.frequency === 'once') return '一次'
  if (event.frequency === 'daily') return event.skipHolidays ? '每日（跳过节假日）' : '每日'
  if (event.frequency === 'workday') return '工作日'
  if (event.frequency === 'monthEnd') return '每月最后一天'
  if (event.frequency === 'date') return event.date || '指定日期'
  if (event.frequency === 'weekly') {
    const index = (Number(event.weekday) || 1) - 1
    const text = `每周${WEEKDAY_LABELS[index] || '一'}`
    return event.skipHolidays ? `${text}（跳过节假日）` : text
  }
  return '每日'
}

export function formatTriggerMode(mode) {
  if (mode === 'click') return '点击触发'
  if (mode === 'both') return '定时 + 点击'
  if (mode === 'condition') return '条件触发'
  return '定时触发'
}

export function formatActionLabel(action) {
  if (!action || !action.type || action.type === 'none') return '无动作'
  if (action.type === 'url') return '打开网址'
  if (action.type === 'command') return action.keepRunning ? '执行命令（保持运行）' : '执行命令'
  if (action.type === 'powershell') return 'PowerShell'
  if (action.type === 'python') return 'Python'
  if (action.type === 'app') return '打开程序'
  if (action.type === 'killApp') return '关闭程序'
  if (action.type === 'notify') return '系统通知'
  if (action.type === 'sound') return '播放提示音'
  if (action.type === 'http') return '发送请求'
  if (action.type === 'writeFile') return '写文件'
  if (action.type === 'wait') return '等待'
  if (action.type === 'stopKeep') return '结束保持运行'
  return '未知动作'
}

// 生成事件 id
export function makeEventId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

// 今日日期键
export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
