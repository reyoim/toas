const { runPowerShell, runElevatedPowerShell, psQuote } = require('./win-utils')

const TASK_SCRIPT = [
  '$items = Get-ScheduledTask -ErrorAction SilentlyContinue | ForEach-Object {',
  '  $t = $_',
  '  $actions = @($t.Actions | ForEach-Object {',
  "    if ($_.Execute) { (($_.Execute + ' ' + $_.Arguments).Trim()) } elseif ($_.ClassId) { $_.ClassId } else { '' }",
  "  } | Where-Object { $_ }) -join '; '",
  '  $triggers = @($t.Triggers | ForEach-Object {',
  '    $type = $_.CimClass.CimClassName -replace "^MSFT_Task", "" -replace "Trigger$", ""',
  "    if ($_.StartBoundary) { ($type + ' @ ' + $_.StartBoundary) } else { $type }",
  "  } | Where-Object { $_ }) -join '; '",
  '  [pscustomobject]@{',
  '    name = $t.TaskName',
  '    path = $t.TaskPath',
  '    state = $t.State.ToString()',
  '    author = $t.Author',
  '    description = $t.Description',
  '    actions = $actions',
  '    triggers = $triggers',
  '  }',
  '}',
  '$items | ConvertTo-Json -Compress -Depth 3'
].join('\n')

function parseTaskList(output) {
  const text = String(output || '').trim()
  if (!text) return []
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return []
  }
  const list = Array.isArray(parsed) ? parsed : [parsed]
  return list
    .filter((item) => item && item.name)
    .map((item) => ({
      name: String(item.name || ''),
      path: String(item.path || '\\'),
      state: String(item.state || 'Unknown'),
      author: String(item.author || ''),
      description: String(item.description || ''),
      actions: String(item.actions || ''),
      triggers: String(item.triggers || '')
    }))
    .sort((a, b) => `${a.path}${a.name}`.localeCompare(`${b.path}${b.name}`))
}

async function listScheduledTasks() {
  try {
    const result = await runPowerShell(TASK_SCRIPT, 25000)
    if (result.code !== 0 && !result.stdout.trim()) {
      return { error: result.stderr || result.error?.message || '读取计划任务失败' }
    }
    return parseTaskList(result.stdout)
  } catch (error) {
    return { error: error?.message || '读取计划任务失败' }
  }
}

function buildTaskCommand(action, taskPath, taskName) {
  const pathValue = psQuote(taskPath || '\\')
  const nameValue = psQuote(taskName || '')
  if (action === 'run') return `Start-ScheduledTask -TaskPath '${pathValue}' -TaskName '${nameValue}' -ErrorAction Stop`
  if (action === 'enable') return `Enable-ScheduledTask -TaskPath '${pathValue}' -TaskName '${nameValue}' -ErrorAction Stop | Out-Null`
  if (action === 'disable') return `Disable-ScheduledTask -TaskPath '${pathValue}' -TaskName '${nameValue}' -ErrorAction Stop | Out-Null`
  if (action === 'delete') return `Unregister-ScheduledTask -TaskPath '${pathValue}' -TaskName '${nameValue}' -Confirm:$false -ErrorAction Stop`
  return ''
}

async function scheduledTaskAction(payload = {}) {
  const action = String(payload.action || '')
  const taskName = String(payload.name || '').trim()
  const taskPath = String(payload.path || '\\').trim() || '\\'
  if (!taskName) return { ok: false, error: '计划任务名称不能为空' }
  const command = buildTaskCommand(action, taskPath, taskName)
  if (!command) return { ok: false, error: '不支持的计划任务操作' }
  const direct = await runPowerShell(command, 20000)
  if (direct.code === 0) return { ok: true }
  const errorText = `${direct.stderr || ''}\n${direct.stdout || ''}`.trim()
  const elevated = await runElevatedPowerShell(command, 60000)
  if (elevated.ok) return { ok: true, elevated: true }
  if (/cancel|取消|拒绝用户/i.test(elevated.error || '')) return { ok: false, error: '已取消管理员权限请求' }
  return { ok: false, error: elevated.error || errorText || '操作计划任务失败，可能需要管理员权限' }
}

module.exports = {
  parseTaskList,
  listScheduledTasks,
  scheduledTaskAction,
  buildTaskCommand
}
