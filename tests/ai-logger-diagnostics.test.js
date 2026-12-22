const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { normalizeConfig } = require('../electron/ai')
const { createErrorLogger } = require('../electron/logger')
const { redactValue } = require('../electron/diagnostics')

test('normalizeConfig 补齐模型参数并限制取值范围', () => {
  const defaults = normalizeConfig({})
  assert.equal(defaults.temperature, 0.7)
  assert.equal(defaults.topP, 1)
  assert.equal(defaults.presencePenalty, 0)
  assert.equal(defaults.frequencyPenalty, 0)

  const custom = normalizeConfig({
    temperature: 9,
    topP: 5,
    presencePenalty: -9,
    frequencyPenalty: '0.35'
  })
  assert.equal(custom.temperature, 2)
  assert.equal(custom.topP, 1)
  assert.equal(custom.presencePenalty, -2)
  assert.equal(custom.frequencyPenalty, 0.35)
})

test('redactValue 递归脱敏敏感字段并保留普通字段', () => {
  const redacted = redactValue({
    apiKey: 'sk-secret',
    title: 'demo',
    smtp: { pass: 'pwd', host: 'smtp.example.com' },
    nested: { token: 'abc', emptyToken: '' },
    list: [{ password: 'x' }, 'plain']
  })
  assert.equal(redacted.apiKey, '***REDACTED***')
  assert.equal(redacted.title, 'demo')
  assert.equal(redacted.smtp.pass, '***REDACTED***')
  assert.equal(redacted.smtp.host, 'smtp.example.com')
  assert.equal(redacted.nested.token, '***REDACTED***')
  assert.equal(redacted.nested.emptyToken, '')
  assert.equal(redacted.list[0].password, '***REDACTED***')
  assert.equal(redacted.list[1], 'plain')
})

test('createErrorLogger 仅写入 ERROR 日志并支持轮转与读取', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toas-logger-'))
  const logFile = path.join(dir, 'logs', 'error.log')
  try {
    const logger = createErrorLogger({ getLogFile: () => logFile, maxBytes: 40 })
    logger.error('test', 'first error', { code: 1 })
    let content = fs.readFileSync(logFile, 'utf8')
    assert.match(content, /\[ERROR\] \[test\] first error \{"code":1\}/)
    assert.equal(logger.readRecent(10), content.trimEnd())

    logger.error('test', 'second error with a much longer message to trigger rotation')
    assert.equal(fs.existsSync(`${logFile}.1`), true)
    const rotated = fs.readFileSync(`${logFile}.1`, 'utf8')
    assert.match(rotated, /first error/)
    content = fs.readFileSync(logFile, 'utf8')
    assert.match(content, /second error/)
    assert.doesNotMatch(content, /first error/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
