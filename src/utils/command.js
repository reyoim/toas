// 命令相关公共处理：统一清理不可见字符、调用主进程执行并生成结果摘要

export function cleanCommandText(command) {
  return String(command || '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .trim()
}

export async function runCommand(command) {
  const value = cleanCommandText(command)
  if (!value) return { ok: false, error: '命令为空', output: '' }
  const api = window.electronAPI
  if (!api?.runCommand) return { ok: false, error: '当前版本不支持执行命令', output: '' }
  try {
    const result = await api.runCommand(value)
    return {
      ok: Boolean(result?.ok),
      code: result?.code ?? 0,
      output: String(result?.output || ''),
      error: String(result?.error || '')
    }
  } catch (error) {
    return { ok: false, error: error?.message || '执行失败', output: '' }
  }
}

export function summarizeCommandResult(result, label = '命令') {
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
