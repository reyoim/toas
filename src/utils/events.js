import { pad } from './format'

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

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
  const frequency = event.frequency || 'daily'
  if (frequency === 'daily') return true
  if (frequency === 'once' || frequency === 'date') return event.date === dateKey

  if (frequency === 'weekly') {
    const [year, month, day] = dateKey.split('-').map(Number)
    if (!year || !month || !day) return false
    const weekday = new Date(year, month - 1, day).getDay() || 7
    return Number(event.weekday) === weekday
  }

  return false
}

export function formatEventFrequency(event) {
  if (!event) return '—'
  if (event.frequency === 'once') return '一次'
  if (event.frequency === 'daily') return '每日'
  if (event.frequency === 'date') return event.date || '指定日期'
  if (event.frequency === 'weekly') {
    const index = (Number(event.weekday) || 1) - 1
    return `每周${WEEKDAY_LABELS[index] || '一'}`
  }
  return '每日'
}

export function formatTriggerMode(mode) {
  if (mode === 'click') return '点击触发'
  if (mode === 'both') return '定时 + 点击'
  return '定时触发'
}

export function formatActionLabel(action) {
  if (!action || !action.type || action.type === 'none') return '无动作'
  if (action.type === 'url') return '打开网址'
  if (action.type === 'command') return action.keepRunning ? '执行命令（保持运行）' : '执行命令'
  if (action.type === 'app') return '打开程序'
  if (action.type === 'killApp') return '关闭程序'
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
