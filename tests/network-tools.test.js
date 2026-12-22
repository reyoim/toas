const test = require('node:test')
const assert = require('node:assert/strict')
const {
  normalizeHost,
  parsePingOutput,
  parseNetstatOutput,
  parseHostPort,
  parseHosts
} = require('../electron/network-tools')

test('normalizeHost 清理协议、路径与非法输入', () => {
  assert.equal(normalizeHost('https://example.com/path'), 'example.com')
  assert.equal(normalizeHost('  127.0.0.1  '), '127.0.0.1')
  assert.equal(normalizeHost('[::1]'), '[::1]')
  assert.equal(normalizeHost('-bad'), '')
  assert.equal(normalizeHost('bad host'), '')
  assert.equal(normalizeHost(''), '')
})

test('parsePingOutput 解析中文 Windows Ping 输出', () => {
  const output = [
    '正在 Ping 223.5.5.5 具有 32 字节的数据:',
    '来自 223.5.5.5 的回复: 字节=32 时间=20ms TTL=118',
    '来自 223.5.5.5 的回复: 字节=32 时间=21ms TTL=118',
    '来自 223.5.5.5 的回复: 字节=32 时间=19ms TTL=118',
    '来自 223.5.5.5 的回复: 字节=32 时间=20ms TTL=118',
    '',
    '223.5.5.5 的 Ping 统计信息:',
    '    数据包: 已发送 = 4，已接收 = 4，丢失 = 0 (0% 丢失)，',
    '往返行程的估计时间(以毫秒为单位):',
    '    最短 = 19ms，最长 = 21ms，平均 = 20ms'
  ].join('\r\n')
  const summary = parsePingOutput(output)
  assert.equal(summary.received, 4)
  assert.deepEqual(summary.timeMs, [20, 21, 19, 20])
  assert.equal(summary.minMs, 19)
  assert.equal(summary.maxMs, 21)
  assert.equal(summary.avgMs, 20)
  assert.equal(summary.ttl, 118)
  assert.equal(summary.lossPercent, 0)
})

test('parsePingOutput 兼容乱码标签时按 TTL 回复行兜底', () => {
  const output = 'Reply: bytes=32 ???=12ms TTL=57\nReply: bytes=32 ???=13ms TTL=57'
  const summary = parsePingOutput(output)
  assert.equal(summary.received, 2)
  assert.deepEqual(summary.timeMs, [12, 13])
  assert.equal(summary.ttl, 57)
  assert.equal(summary.avgMs, 12.5)
})

test('parseNetstatOutput 解析 TCP/UDP 记录并匹配进程名', () => {
  const output = [
    '',
    '活动连接',
    '',
    '  协议  本地地址          外部地址        状态           PID',
    '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1234',
    '  TCP    127.0.0.1:8080         127.0.0.1:52345        ESTABLISHED     5678',
    '  UDP    0.0.0.0:5353           *:*                                    9999'
  ].join('\r\n')
  const rows = parseNetstatOutput(output, new Map([[1234, 'svchost.exe'], [5678, 'node.exe']]))
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], {
    protocol: 'TCP',
    address: '0.0.0.0',
    port: 135,
    local: '0.0.0.0:135',
    foreign: '0.0.0.0:0',
    state: 'LISTENING',
    pid: 1234,
    process: 'svchost.exe'
  })
  assert.equal(rows[1].port, 8080)
  assert.equal(rows[1].pid, 5678)
  assert.equal(rows[1].state, 'ESTABLISHED')
  assert.equal(rows[2].protocol, 'UDP')
  assert.equal(rows[2].port, 5353)
  assert.equal(rows[2].pid, 9999)
})

test('parseHostPort 支持主机:端口与 IPv6', () => {
  assert.deepEqual(parseHostPort('127.0.0.1:3389'), { host: '127.0.0.1', port: 3389 })
  assert.deepEqual(parseHostPort('[::1]:443'), { host: '::1', port: 443 })
  assert.deepEqual(parseHostPort('example.com', 53), { host: 'example.com', port: 53 })
  assert.equal(parseHostPort(''), null)
})

test('parseHosts 忽略注释并解析多条映射', () => {
  const content = [
    '# comment',
    '',
    '127.0.0.1 localhost',
    '127.0.0.1 a.local b.local # inline',
    '  10.0.0.2   api.local  '
  ].join('\r\n')
  const entries = parseHosts(content)
  assert.equal(entries.length, 3)
  assert.deepEqual(entries[0], { line: 3, ip: '127.0.0.1', hosts: ['localhost'], raw: '127.0.0.1 localhost' })
  assert.deepEqual(entries[1].hosts, ['a.local', 'b.local'])
  assert.equal(entries[2].ip, '10.0.0.2')
  assert.deepEqual(entries[2].hosts, ['api.local'])
})
