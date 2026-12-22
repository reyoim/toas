const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { parseProcessList } = require('../electron/process-manager')
const { parseTaskList, buildTaskCommand } = require('../electron/scheduled-tasks')
const { summarizeScan, buildDirectoryUsage } = require('../electron/disk-tools')

test('parseProcessList 兼容数组与单对象并转换数值字段', () => {
  const list = parseProcessList(JSON.stringify([
    {
      pid: 100,
      name: 'chrome',
      path: 'C:\\chrome.exe',
      memory: 1024,
      privateMemory: 2048,
      startTime: '2026-01-01T00:00:00.0000000',
      cpuSeconds: 12.5,
      handles: 300,
      threads: 20
    }
  ]))
  assert.equal(list.length, 1)
  assert.equal(list[0].pid, 100)
  assert.equal(list[0].memory, 1024)
  assert.equal(list[0].cpuSeconds, 12.5)
  assert.equal(list[0].threads, 20)

  const single = parseProcessList(JSON.stringify({ pid: '7', name: 'node', cpuSeconds: null }))
  assert.equal(single.length, 1)
  assert.equal(single[0].pid, 7)
  assert.equal(single[0].cpuSeconds, null)
  assert.deepEqual(parseProcessList('not-json'), [])
})

test('parseTaskList 映射字段并按路径与名称排序', () => {
  const tasks = parseTaskList(JSON.stringify([
    { name: 'ZTask', path: '\\Folder\\', state: 'Ready', actions: 'a.exe', triggers: 'Daily' },
    { name: 'ATask', path: '\\Folder\\', state: 1, author: 'Admin' }
  ]))
  assert.equal(tasks.length, 2)
  assert.equal(tasks[0].name, 'ATask')
  assert.equal(tasks[0].state, '1')
  assert.equal(tasks[0].actions, '')
  assert.equal(tasks[1].name, 'ZTask')
  assert.equal(tasks[1].triggers, 'Daily')
})

test('buildTaskCommand 正确转义单引号并覆盖四种操作', () => {
  assert.equal(
    buildTaskCommand('run', '\\', "a'b"),
    "Start-ScheduledTask -TaskPath '\\' -TaskName 'a''b' -ErrorAction Stop"
  )
  assert.match(buildTaskCommand('enable', '\\', 't'), /Enable-ScheduledTask/)
  assert.match(buildTaskCommand('disable', '\\', 't'), /Disable-ScheduledTask/)
  assert.match(buildTaskCommand('delete', '\\', 't'), /Unregister-ScheduledTask/)
  assert.equal(buildTaskCommand('unknown', '\\', 't'), '')
})

test('summarizeScan 与 buildDirectoryUsage 汇总目录占用', () => {
  const root = path.resolve('demo-root')
  const files = [
    { path: path.join(root, 'docs', 'a.txt'), size: 100, mtimeMs: 1 },
    { path: path.join(root, 'docs', 'b.log'), size: 300, mtimeMs: 2 },
    { path: path.join(root, 'video.mp4'), size: 600, mtimeMs: 3 }
  ]
  assert.deepEqual(summarizeScan(files), { totalSize: 1000, count: 3 })

  const usage = buildDirectoryUsage(root, { files, dirs: [path.join(root, 'docs')], truncated: false, elapsedMs: 5 })
  assert.equal(usage.totalSize, 1000)
  assert.equal(usage.fileCount, 3)
  assert.equal(usage.dirCount, 1)
  assert.equal(usage.children[0].name, 'video.mp4')
  assert.equal(usage.children[0].size, 600)
  assert.equal(usage.children[0].isFile, true)
  assert.equal(usage.children[1].name, 'docs')
  assert.equal(usage.children[1].size, 400)
  assert.equal(usage.children[1].count, 2)
  assert.equal(usage.children[1].isFile, false)
  assert.equal(usage.extensions[0].ext, '.mp4')
  assert.equal(usage.extensions[0].size, 600)
  assert.equal(usage.largestFiles[0].relative, 'video.mp4')
  assert.equal(usage.largestFiles[0].size, 600)
})
