<script setup>
import { siteRelease } from '../data/site'

defineProps({
  active: { type: Boolean, default: false }
})

const tools = [
  { key: 'json', t: 'JSON 格式化', d: '格式化、压缩与语法校验，快速整理接口返回数据。' },
  { key: 'codec', t: '编码转换', d: 'UTF-8 / Unicode 与汉字互转，Base64 编解码。' },
  { key: 'radix', t: '进制转换', d: '二 / 八 / 十 / 十六进制互转，支持大整数与负数。' },
  { key: 'unit', t: '单位转换', d: '长度、重量、体积、温度常用单位一键换算。' }
]

const extraToolsText = '文本 / JSON 对比、正则测试、哈希计算、剪贴板历史、便签、取色器、批量重命名、重复文件查找、空目录清理'
</script>

<template>
  <section class="fp-section tools" :class="{ active }">
    <div class="fp-inner">
      <div class="tools-layout">
        <div class="tools-copy">
          <span class="eyebrow reveal">实用工具</span>
          <h2 class="section-title reveal">开发与文件<br /><span class="hl-bg">常用小工具</span></h2>
          <p class="section-lead reveal">包含格式化、编码转换、对比、正则、哈希等 13 项工具，打开就能用。</p>
          <p class="extra-tools reveal" style="--d: 120ms">另外还有{{ extraToolsText }}，全部在本机运行。</p>
        </div>

        <div class="tools-grid">
        <!-- JSON 格式化 -->
        <div class="card tool-card reveal" style="--d: 0ms">
          <div class="tool-head">
            <span class="tool-index">01</span>
            <h3>{{ tools[0].t }}</h3>
            <p>{{ tools[0].d }}</p>
          </div>
          <div class="mock json-mock">
            <div class="mock-bar">
              <span class="mock-title">JSON</span>
              <span class="chip">格式化</span>
            </div>
            <div class="json-code mono">
              <span class="ln"><b>1</b><em>{</em></span>
              <span class="ln"><b>2</b>  <i class="k">"name"</i><em>:</em> <i class="s">"ToAS"</i><em>,</em></span>
              <span class="ln"><b>3</b>  <i class="k">"version"</i><em>:</em> <i class="s">"{{ siteRelease.version.replace(/^v/i, '') }}"</i><em>,</em></span>
              <span class="ln"><b>4</b>  <i class="k">"local"</i><em>:</em> <i class="b">true</i></span>
              <span class="ln"><b>5</b><em>}</em></span>
            </div>
          </div>
        </div>

        <!-- 编码转换 -->
        <div class="card tool-card reveal" style="--d: 70ms">
          <div class="tool-head">
            <span class="tool-index">02</span>
            <h3>{{ tools[1].t }}</h3>
            <p>{{ tools[1].d }}</p>
          </div>
          <div class="mock codec-mock">
            <div class="mock-bar">
              <span class="mock-title">编码转换</span>
              <span class="chip">UTF-8 ⇄ 汉字</span>
            </div>
            <div class="codec-body">
              <div class="codec-row">
                <span>汉字</span>
                <strong>你好</strong>
              </div>
              <div class="codec-arrow">↓</div>
              <div class="codec-row">
                <span>编码</span>
                <div class="flip-box mono">
                  <div class="flip-list codec-list">
                    <span>UTF-8 E4 BD A0 E5 A5 BD</span>
                    <span>\u4F60\u597D</span>
                    <span>BASE64 5L2g5aW9</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 进制转换 -->
        <div class="card tool-card reveal" style="--d: 140ms">
          <div class="tool-head">
            <span class="tool-index">03</span>
            <h3>{{ tools[2].t }}</h3>
            <p>{{ tools[2].d }}</p>
          </div>
          <div class="mock radix-mock">
            <div class="mock-bar">
              <span class="mock-title">进制转换</span>
              <span class="chip">255</span>
            </div>
            <div class="radix-rows mono">
              <div class="radix-row"><span>DEC</span><b>255</b></div>
              <div class="radix-row"><span>HEX</span><b>FF</b></div>
              <div class="radix-row"><span>BIN</span><b>11111111</b></div>
              <div class="radix-row"><span>OCT</span><b>377</b></div>
            </div>
          </div>
        </div>

        <!-- 单位转换 -->
        <div class="card tool-card reveal" style="--d: 210ms">
          <div class="tool-head">
            <span class="tool-index">04</span>
            <h3>{{ tools[3].t }}</h3>
            <p>{{ tools[3].d }}</p>
          </div>
          <div class="mock unit-mock">
            <div class="mock-bar">
              <span class="mock-title">单位转换</span>
              <span class="chip">长度 / 重量 / 温度</span>
            </div>
            <div class="unit-body">
              <div class="flip-box unit-box">
                <div class="flip-list unit-list mono">
                  <span><b>100</b> cm <i>=</i> <b>1</b> m</span>
                  <span><b>1</b> kg <i>=</i> <b>1000</b> g</span>
                  <span><b>25</b> ℃ <i>=</i> <b>77</b> ℉</span>
                  <span><b>1</b> L <i>=</i> <b>1000</b> mL</span>
                </div>
              </div>
              <div class="unit-tags">
                <span>长度</span>
                <span>重量</span>
                <span>体积</span>
                <span>温度</span>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tools {
  background: var(--bg);
}

.tools-layout {
  display: grid;
  grid-template-columns: minmax(0, 0.72fr) minmax(0, 1.85fr);
  gap: 40px;
  align-items: center;
}

.tools-copy {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tools-copy .section-lead {
  max-width: 340px;
}

.extra-tools {
  max-width: 360px;
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.8;
}

.hl-bg {
  display: inline-block;
  margin-top: 6px;
  color: var(--primary);
  background: var(--primary-soft);
  padding: 0 10px;
  border-radius: 8px;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}

.tool-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  min-width: 0;
  transition: border-color var(--transition), box-shadow var(--transition), transform var(--transition);
}

.tool-card:hover {
  border-color: var(--primary);
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}

.tool-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tool-index {
  color: var(--primary);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
}

.tool-head h3 {
  font-size: 14px;
  font-weight: 600;
}

.tool-head p {
  width: 100%;
  color: var(--text-3);
  font-size: 11.5px;
  line-height: 1.5;
}

.mock {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  overflow: hidden;
  flex: 1 1 auto;
  min-height: 128px;
  display: flex;
  flex-direction: column;
}

.mock-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
  background: #fff;
}

.mock-title {
  font-size: 12px;
  font-weight: 600;
}

.chip {
  padding: 1px 7px;
  border-radius: 5px;
  color: var(--primary);
  background: var(--primary-soft);
  font-size: 10.5px;
  font-weight: 600;
}

/* JSON 格式化：逐行显现 */
.json-code {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--text-2);
}

.json-code .ln {
  display: block;
  white-space: nowrap;
}

.json-code b {
  display: inline-block;
  width: 14px;
  margin-right: 6px;
  color: var(--text-3);
  font-weight: 400;
  text-align: right;
}

.json-code em {
  font-style: normal;
  color: var(--text-3);
}

.json-code .k { color: var(--primary); font-style: normal; }
.json-code .s { color: #2e9e5b; font-style: normal; }
.json-code .n { color: #b8791a; font-style: normal; }
.json-code .b { color: #8a5cd6; font-style: normal; }

.tools.active .json-code .ln {
  animation: line-show 4.5s ease-in-out infinite;
}

.tools.active .json-code .ln:nth-child(2) { animation-delay: 0.18s; }
.tools.active .json-code .ln:nth-child(3) { animation-delay: 0.36s; }
.tools.active .json-code .ln:nth-child(4) { animation-delay: 0.54s; }
.tools.active .json-code .ln:nth-child(5) { animation-delay: 0.72s; }

@keyframes line-show {
  0%, 6% { opacity: 0; transform: translateX(-6px); }
  20%, 88% { opacity: 1; transform: none; }
  100% { opacity: 0; }
}

/* 编码转换：翻转切换 */
.codec-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 10px;
  flex: 1;
  justify-content: center;
}

.codec-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11.5px;
  color: var(--text-3);
}

.codec-row strong {
  padding: 3px 10px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 13px;
}

.codec-row .flip-box {
  flex: 1 1 auto;
  min-width: 0;
  height: 24px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid var(--border);
  overflow: hidden;
}

.codec-row .flip-list {
  height: 24px;
  font-size: 10.5px;
  color: var(--primary);
}

.flip-list {
  display: flex;
  flex-direction: column;
}

.flip-list span {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  line-height: 24px;
  white-space: nowrap;
}

.codec-arrow {
  color: var(--primary);
  font-size: 12px;
  text-align: center;
  line-height: 1;
}

.tools.active .codec-arrow {
  animation: arrow-pulse 1.4s ease-in-out infinite;
}

.tools.active .codec-list {
  animation: codec-cycle 6s steps(1, end) infinite;
}

@keyframes codec-cycle {
  0%, 30% { transform: translateY(0); }
  34%, 64% { transform: translateY(-24px); }
  68%, 98% { transform: translateY(-48px); }
  100% { transform: translateY(0); }
}

@keyframes arrow-pulse {
  0%, 100% { opacity: 0.4; transform: translateY(-1px); }
  50% { opacity: 1; transform: translateY(1px); }
}

/* 进制转换：逐行高亮扫描 */
.radix-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px;
  flex: 1;
  justify-content: center;
}

.radix-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  border-radius: 5px;
  border: 1px solid transparent;
  font-size: 11px;
}

.radix-row span {
  color: var(--text-3);
  font-size: 10px;
  letter-spacing: 0.4px;
}

.radix-row b {
  font-weight: 600;
  color: var(--text);
}

.tools.active .radix-row {
  animation: radix-scan 4s ease-in-out infinite;
}

.tools.active .radix-row:nth-child(2) { animation-delay: 0.5s; }
.tools.active .radix-row:nth-child(3) { animation-delay: 1s; }
.tools.active .radix-row:nth-child(4) { animation-delay: 1.5s; }

@keyframes radix-scan {
  0%, 100% { background: transparent; border-color: transparent; }
  15%, 35% { background: var(--primary-soft); border-color: rgba(64, 158, 255, 0.35); }
}

.tools.active .radix-row b {
  animation: radix-text 4s ease-in-out infinite;
}

.tools.active .radix-row:nth-child(2) b { animation-delay: 0.5s; }
.tools.active .radix-row:nth-child(3) b { animation-delay: 1s; }
.tools.active .radix-row:nth-child(4) b { animation-delay: 1.5s; }

@keyframes radix-text {
  0%, 100% { color: var(--text); }
  15%, 35% { color: var(--primary); }
}

/* 单位转换：配对轮播 */
.unit-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 10px;
  flex: 1;
  justify-content: center;
}

.unit-box {
  height: 36px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--border);
  overflow: hidden;
}

.unit-list {
  height: 36px;
}

.unit-list span {
  height: 36px;
  line-height: 36px;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.unit-list b {
  color: var(--primary);
  font-size: 15px;
  font-weight: 700;
}

.unit-list i {
  font-style: normal;
  color: var(--text-3);
}

.tools.active .unit-list {
  animation: unit-cycle 8s steps(1, end) infinite;
}

@keyframes unit-cycle {
  0%, 22% { transform: translateY(0); }
  25%, 47% { transform: translateY(-36px); }
  50%, 72% { transform: translateY(-72px); }
  75%, 97% { transform: translateY(-108px); }
  100% { transform: translateY(0); }
}

.unit-tags {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-wrap: wrap;
}

.unit-tags span {
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text-3);
  font-size: 10.5px;
}

.tools.active .unit-tags span {
  animation: unit-tag 8s ease-in-out infinite;
}

.tools.active .unit-tags span:nth-child(2) { animation-delay: 2s; }
.tools.active .unit-tags span:nth-child(3) { animation-delay: 4s; }
.tools.active .unit-tags span:nth-child(4) { animation-delay: 6s; }

@keyframes unit-tag {
  0%, 100% { color: var(--text-3); border-color: var(--border); background: #fff; }
  8%, 20% { color: var(--primary); border-color: rgba(64, 158, 255, 0.35); background: var(--primary-soft); }
}

.reveal {
  opacity: 1;
}

.active .reveal {
  animation: reveal-in 0.5s ease both;
  animation-delay: var(--d, 0ms);
}

@keyframes reveal-in {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}

@media (max-width: 1040px) {
  .tools-layout {
    grid-template-columns: 1fr;
    gap: 22px;
  }

  .tools-copy .section-lead {
    max-width: none;
  }
}

@media (max-width: 640px) {
  .tools-grid {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .tool-card {
    padding: 10px 12px;
  }

  .mock {
    display: none;
  }

  .extra-tools {
    max-width: none;
  }
}

@media (max-width: 480px) {
  .tools-layout {
    gap: 14px;
  }

  .tools-copy {
    gap: 8px;
  }

  .tool-head p {
    font-size: 11px;
  }
}
</style>
