// 事件动作与快捷命令共用：动作类型、执行与结果摘要

export const ACTION_TYPES = [
  { value: 'none', label: '无动作' },
  { value: 'url', label: '打开网址' },
  { value: 'command', label: '执行命令' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'python', label: 'Python' },
  { value: 'app', label: '打开程序' },
  { value: 'killApp', label: '关闭程序' },
  { value: 'notify', label: '系统通知' },
  { value: 'sound', label: '播放提示音' },
  { value: 'http', label: '发送请求' },
  { value: 'writeFile', label: '写文件' },
  { value: 'wait', label: '等待' },
  { value: 'stopKeep', label: '结束保持运行' }
]

export function cleanActionValue(value) {
  return String(value ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .trim()
}

export function actionTypeLabel(type) {
  return ACTION_TYPES.find((item) => item.value === type)?.label || '空白'
}

export function normalizeAction(action) {
  const source = action && typeof action === 'object' ? action : {}
  let type = String(source.type || '').trim()
  // 兼容旧快捷命令数据（只有 command 字段）
  if (!type && source.command) type = 'command'
  const value = source.value !== undefined ? source.value : source.command
  const normalizedType = ACTION_TYPES.some((item) => item.value === type) ? type : 'none'
  const rawUnit = String(source.unit || '').trim()
  // 等待步骤支持秒/毫秒；旧数据没有 unit 字段时按毫秒处理，新建步骤默认秒
  const unit = rawUnit === 's' || rawUnit === 'ms' ? rawUnit : normalizedType === 'wait' ? 'ms' : 's'
  return {
    type: normalizedType,
    value: cleanActionValue(value),
    content: String(source.content ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ''),
    keepRunning: Boolean(source.keepRunning),
    unit
  }
}

export function actionUnitLabel(unit) {
  return unit === 'ms' ? '毫秒' : '秒'
}

export async function runAction(action) {
  const normalized = normalizeAction(action)
  const api = window.electronAPI
  if (normalized.type === 'none' || (!normalized.value && normalized.type !== 'wait')) {
    return { ok: false, error: '动作内容为空', output: '' }
  }
  try {
    if (api?.runAction) {
      const result = await api.runAction(normalized)
      return {
        ok: Boolean(result?.ok),
        output: String(result?.output || ''),
        error: String(result?.error || '')
      }
    }
    // 旧版本主进程只有命令执行接口时兜底
    if (normalized.type === 'command' && api?.runCommand) {
      const result = await api.runCommand(normalized.value)
      return {
        ok: Boolean(result?.ok),
        output: String(result?.output || ''),
        error: String(result?.error || '')
      }
    }
    return { ok: false, error: '当前版本不支持执行该动作', output: '' }
  } catch (error) {
    return { ok: false, error: error?.message || '执行失败', output: '' }
  }
}

export function normalizeActionSteps(steps) {
  const list = Array.isArray(steps) ? steps : []
  return list
    .map((item) => normalizeAction(item))
    .filter((item) => item.type !== 'none' && (item.value || item.type === 'wait'))
}

function applyResultVariables(value, outputs) {
  const output = outputs.length ? outputs[outputs.length - 1] : ''
  return String(value ?? '').replace(/\{\{\s*result(?::(\d+))?\s*\}\}/gi, (_, index) => {
    if (index) return outputs[Number(index) - 1] || ''
    return output
  })
}

// 分步执行快捷动作：全部步骤交给主进程顺序执行，支持 {{result}} 变量引用
export async function runActionSteps(steps) {
  const list = normalizeActionSteps(steps)
  if (!list.length) return { ok: false, error: '未配置动作', output: '', steps: [] }
  const api = window.electronAPI
  if (api?.runActions) {
    try {
      const result = await api.runActions(list)
      return {
        ok: Boolean(result?.ok),
        output: String(result?.output || ''),
        error: String(result?.error || ''),
        steps: Array.isArray(result?.steps) ? result.steps : []
      }
    } catch (error) {
      return { ok: false, error: error?.message || '执行失败', output: '', steps: [] }
    }
  }
  // 旧版本主进程兜底：渲染层按顺序执行
  const outputs = []
  for (let index = 0; index < list.length; index += 1) {
    const step = list[index]
    const result = await runAction({ ...step, value: applyResultVariables(step.value, outputs) })
    if (!result.ok) {
      return { ok: false, error: result.error, output: result.output, steps: [] }
    }
    outputs.push(result.output)
  }
  return { ok: true, output: outputs[outputs.length - 1] || '', error: '', steps: [] }
}

export function summarizeActionResult(result, label = '动作') {
  if (result?.ok) {
    const lines = String(result.output || '')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
    const lastLine = lines[lines.length - 1] || ''
    return {
      ok: true,
      text: lastLine ? `执行完成：${lastLine.slice(0, 60)}` : `「${label}」执行完成`
    }
  }
  return {
    ok: false,
    text: String(result?.error || result?.output || '执行失败').slice(0, 80)
  }
}
