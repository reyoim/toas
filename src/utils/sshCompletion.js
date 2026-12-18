export async function requestSshCompletion(api, sessionId, line) {
  if (!api?.sshComplete || !sessionId) return null
  try {
    return await api.sshComplete(sessionId, String(line || ''))
  } catch {
    return null
  }
}

export function prefetchSshCompletion(api, sessionId, line) {
  if (!api?.sshPrefetch || !sessionId) return
  const text = String(line || '')
  if (!text.trim()) return
  try {
    Promise.resolve(api.sshPrefetch(sessionId, text)).catch(() => {})
  } catch {
    // 后台预取失败不影响输入
  }
}

export function applyCompletionLine(baseLine, start, end, candidate) {
  const value = String(candidate?.value || '')
  if (!value) return null
  let insert = value
  if (candidate?.isDir || candidate?.kind === 'dir') {
    if (!insert.endsWith('/')) insert += '/'
  } else if (!/\s$/.test(insert)) {
    insert += ' '
  }
  const line = String(baseLine || '')
  const next = `${line.slice(0, start)}${insert}${line.slice(end)}`
  return { value: next, cursor: start + insert.length }
}

export function completionBadge(item) {
  if (item?.kind === 'command') return '命令'
  if (item?.isDir || item?.kind === 'dir') return '目录'
  return '文件'
}
