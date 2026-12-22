const { execFile } = require('node:child_process')

function decodeBuffer(buffer) {
  if (!buffer) return ''
  return Buffer.from(buffer).toString('utf8').replace(/^\uFEFF/, '')
}

function runFile(file, args = [], options = {}) {
  const { timeout = 15000, maxBuffer = 4 * 1024 * 1024, encoding = 'utf8' } = options
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer, encoding }, (error, stdout, stderr) => {
      const out = encoding === 'buffer' ? decodeBuffer(stdout) : String(stdout || '')
      const err = encoding === 'buffer' ? decodeBuffer(stderr) : String(stderr || '')
      resolve({
        code: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
        stdout: out.replace(/^\uFEFF/, ''),
        stderr: err.replace(/^\uFEFF/, ''),
        error: error || null
      })
    })
  })
}

function runPowerShell(script, timeout = 15000) {
  const fullScript = `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; ${script}`
  const encoded = Buffer.from(fullScript, 'utf16le').toString('base64')
  return runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
    timeout,
    encoding: 'buffer'
  })
}

async function runElevatedPowerShell(script, timeout = 60000) {
  const fullScript = `$ErrorActionPreference='Stop'; ${script}`
  const encoded = Buffer.from(fullScript, 'utf16le').toString('base64')
  const elevate = `$ErrorActionPreference='Stop'; $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList @('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand','${encoded}'); exit $p.ExitCode`
  const result = await runPowerShell(elevate, timeout)
  if (result.code === 0) return { ok: true, elevated: true, output: result.stdout }
  const detail = `${result.stderr || ''}\n${result.stdout || ''}`.trim()
  if (/cancel|取消|拒绝用户|canceled|cancelled/i.test(detail)) {
    return { ok: false, error: '已取消管理员权限请求' }
  }
  return { ok: false, error: detail || '需要管理员权限' }
}

function psQuote(value) {
  return String(value ?? '').replace(/'/g, "''")
}

module.exports = {
  decodeBuffer,
  runFile,
  runPowerShell,
  runElevatedPowerShell,
  psQuote
}
