const { parentPort, workerData } = require('node:worker_threads')

// CPU 性能测试工作线程：在固定时长内执行整数运算，统计完成次数
const durationMs = Math.max(100, Number(workerData?.durationMs) || 2000)
let seed = (Number(workerData?.seed) || 0x9e3779b9) >>> 0

function nextRandom() {
  // xorshift32，避免优化器把循环折叠掉
  seed ^= seed << 13
  seed >>>= 0
  seed ^= seed >>> 17
  seed ^= seed << 5
  seed >>>= 0
  return seed
}

let accumulator = 0
let ops = 0
const startedAt = Date.now()
let now = startedAt

while (now - startedAt < durationMs) {
  for (let i = 0; i < 20000; i += 1) {
    accumulator = (accumulator + nextRandom()) | 0
    accumulator ^= (accumulator << 3) | 0
    accumulator = (accumulator + (accumulator >>> 5)) | 0
  }
  ops += 20000
  now = Date.now()
}

parentPort.postMessage({
  ops,
  durationMs: now - startedAt,
  checksum: accumulator >>> 0,
  seed
})
