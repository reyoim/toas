<script setup>
import { ref } from 'vue'

defineProps({
  active: { type: Boolean, default: false }
})

const activeIndex = ref(-1)

const features = [
  {
    key: 'hardware',
    t: '硬件信息库',
    d: 'CPU / GPU / 主板 / 内存 / 硬盘 / 电源 / 散热，规格字段完整，支持按品牌、平台、插槽筛选。',
    points: ['按品牌 / 平台 / 插槽筛选', '7 大类硬件规格完整', '数据本地离线可查']
  },
  {
    key: 'build',
    t: '电脑组装',
    d: '自由添加配件栏位，数量 × 参考价格自动汇总；自动校验兼容性并估算功耗。',
    points: ['自由增删配件栏位', '数量 × 参考价自动汇总', '兼容性校验与功耗估算']
  },
  {
    key: 'cpu',
    t: 'CPU 测试',
    d: '独立工作线程压测，界面全程流畅，完成后给出单核与多核性能得分。',
    points: ['独立线程压测', '单核 / 多核跑分', '完成后给出得分']
  }
]

const hardwareItems = [
  { model: 'i5-12400F', spec: '6 核 12 线程', price: '¥899' },
  { model: 'R5 5600', spec: '6 核 12 线程', price: '¥699' },
  { model: 'i7-13700K', spec: '16 核 24 线程', price: '¥2599' },
  { model: 'U7 270K', spec: '24 核 24 线程', price: '¥2299' }
]

const buildItems = [
  { slot: 'CPU', name: 'U7 270K', price: 2299 },
  { slot: '散热', name: 'LG600', price: 689 },
  { slot: '主板', name: 'Z890 PLUS', price: 1999 },
  { slot: '内存', name: 'DDR5 32G', price: 1899 },
  { slot: '硬盘', name: '2TB NVMe', price: 1499 },
  { slot: '电源', name: '1050W', price: 699 }
]
const buildTotal = buildItems.reduce((s, r) => s + r.price, 0)
</script>

<template>
  <section class="fp-section more" :class="{ active }">
    <div class="fp-inner">
      <div class="fp-head">
        <span class="eyebrow reveal">更多功能</span>
        <h2 class="section-title reveal"><span class="hl-bg">装机与评测</span>，都在这里</h2>
        <p class="section-lead reveal">可查询硬件资料、整理装机清单、测试 CPU 性能等。</p>
      </div>

      <div class="more-grid" @mouseleave="activeIndex = -1">
        <div
          v-for="(f, i) in features"
          :key="f.key"
          class="more-card card reveal"
          :class="{ expanded: activeIndex === i, hidden: activeIndex !== -1 && activeIndex !== i }"
          :style="{ '--d': i * 70 + 'ms' }"
          @mouseenter="activeIndex = i"
        >
          <!-- 收起态 -->
          <div class="card-brief">
            <span class="more-index">0{{ i + 1 }}</span>
            <h3>{{ f.t }}</h3>
            <p>{{ f.d }}</p>
            <span class="brief-hint">鼠标悬停查看详情</span>
          </div>

          <!-- 展开态 -->
          <div class="card-full">
            <div class="full-left">
              <span class="more-index">0{{ i + 1 }}</span>
              <h3>{{ f.t }}</h3>
              <p>{{ f.d }}</p>
              <ul class="full-points">
                <li v-for="pt in f.points" :key="pt">{{ pt }}</li>
              </ul>
            </div>

            <div class="full-right">
              <!-- 硬件信息库 -->
              <div v-if="f.key === 'hardware'" class="mock mock-hardware">
                <div class="mock-bar">
                  <span class="mock-title">硬件信息库</span>
                  <div class="mock-tabs"><span class="on">CPU</span><span>GPU</span><span>主板</span><span>内存</span></div>
                </div>
                <div class="mock-table">
                  <div class="mock-thead"><span>型号</span><span>规格</span><span>参考价</span></div>
                  <div v-for="(it, idx) in hardwareItems" :key="idx" class="mock-row">
                    <span class="mc-model">{{ it.model }}</span>
                    <span class="mc-spec">{{ it.spec }}</span>
                    <span class="mc-price mono">{{ it.price }}</span>
                  </div>
                </div>
              </div>

              <!-- 电脑组装 -->
              <div v-else-if="f.key === 'build'" class="mock mock-build">
                <div class="mock-bar">
                  <span class="mock-title">电脑组装</span>
                  <span class="mock-add">+ 添加配件</span>
                </div>
                <div class="mock-table">
                  <div v-for="(it, idx) in buildItems" :key="idx" class="mock-row">
                    <span class="mc-slot">{{ it.slot }}</span>
                    <span class="mc-model">{{ it.name }}</span>
                    <span class="mc-price mono">¥{{ it.price }}</span>
                  </div>
                  <div class="mock-total"><span class="compat-power">预估功耗 <b class="mono">420W</b> · 建议电源 600W+</span>合计 <b class="mono">¥{{ buildTotal }}</b></div>
                </div>
              </div>

              <!-- CPU 测试 -->
              <div v-else class="mock mock-cpu">
                <div class="mock-bar">
                  <span class="mock-title">CPU 性能测试</span>
                  <span class="mock-add">开始测试</span>
                </div>
                <div class="cpu-cores">
                  <i v-for="n in 14" :key="n"></i>
                </div>
                <div class="cpu-bar"><i></i></div>
                <div class="cpu-score">性能得分 <b class="mono">22840</b></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.more {
  background: var(--bg-soft);
}

.hl-bg {
  color: var(--primary);
  background: var(--primary-soft);
  padding: 0 10px;
  border-radius: 8px;
}

.more-grid {
  display: flex;
  gap: 14px;
  align-items: stretch;
}

.mock-compat {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
  padding: 7px 10px;
  border: 1px solid rgba(22, 163, 74, 0.25);
  border-radius: 7px;
  background: rgba(22, 163, 74, 0.06);
  font-size: 11.5px;
  color: var(--text-2);
}

.compat-ok {
  color: var(--accent);
  font-weight: 600;
}

.compat-power b {
  color: var(--text);
}

.more-card {
  position: relative;
  flex: 0 0 calc(33.3333% - 9.3333px);
  min-width: 0;
  height: 220px;
  overflow: hidden;
  cursor: pointer;
  transition: flex-basis 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.1s, height 0.6s cubic-bezier(0.4, 0, 0.2, 1) 0.6s, opacity 0.5s ease, border-color 0.5s ease, box-shadow 0.6s ease;
}

/* 隐藏卡片：先淡出，再收缩让位 */
.more-grid .more-card.hidden {
  flex-basis: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.5s ease, flex-basis 0.5s cubic-bezier(0.4, 0, 0.2, 1) 0.5s;
}

/* 展开卡片：先增高，再增宽 */
.more-card.expanded {
  flex-basis: calc(100% - 28px);
  height: 360px;
  border-color: var(--primary);
  box-shadow: var(--shadow-lg);
  transition: height 0.5s cubic-bezier(0.4, 0, 0.2, 1), flex-basis 0.5s cubic-bezier(0.4, 0, 0.2, 1) 0.5s, border-color 0.4s ease, box-shadow 0.6s ease;
}

.more-index {
  color: var(--primary);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 13px;
  font-weight: 600;
}

.more-card h3 {
  font-size: 16px;
  font-weight: 600;
}

.more-card p {
  color: var(--text-3);
  font-size: 13px;
  line-height: 1.7;
}

.card-brief,
.card-full {
  position: absolute;
  inset: 0;
  padding: 24px;
}

.card-brief {
  display: flex;
  flex-direction: column;
  gap: 10px;
  opacity: 1;
  transition: opacity 0.4s ease;
}

.brief-hint {
  margin-top: auto;
  width: 100%;
  text-align: center;
  color: var(--primary);
  font-size: 11.5px;
  opacity: 0.85;
}

.card-full {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.6fr);
  gap: 28px;
  align-items: center;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.5s ease;
}

.more-card.expanded .card-brief {
  opacity: 0;
}

/* 宽度开始增大时显示真实卡片，随后淡入内容 */
.more-card.expanded .card-full {
  opacity: 1;
  pointer-events: auto;
  transition-delay: 0.5s;
  transition-duration: 0.25s;
}

.card-full .full-left,
.card-full .full-right {
  opacity: 0;
  transition: opacity 0.5s ease;
}

.more-card.expanded .full-left,
.more-card.expanded .full-right {
  opacity: 1;
  transition-delay: 0.6s;
  transition-duration: 0.5s;
}

.full-left {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.full-points {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.full-points li {
  position: relative;
  padding-left: 14px;
  color: var(--text-2);
  font-size: 13px;
}

.full-points li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 7px;
  width: 6px;
  height: 6px;
  border-radius: 2px;
  background: var(--primary);
}

/* 模拟页面 */
.mock {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  overflow: hidden;
}

.mock-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: #fff;
}

.mock-title {
  font-size: 13px;
  font-weight: 600;
}

.mock-tabs {
  display: flex;
  gap: 4px;
}

.mock-tabs span {
  padding: 2px 9px;
  border-radius: 6px;
  color: var(--text-3);
  font-size: 11.5px;
}

.mock-tabs span.on {
  color: var(--primary);
  background: var(--primary-soft);
  font-weight: 600;
}

.mock-add {
  padding: 3px 10px;
  border-radius: 6px;
  color: #fff;
  background: var(--primary);
  font-size: 11.5px;
}

.mock-table {
  padding: 6px 14px 12px;
}

.mock-thead,
.mock-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 0.7fr);
  gap: 10px;
  align-items: center;
}

.mock-thead {
  padding: 8px 0;
  color: var(--text-3);
  font-size: 11px;
}

.mock-row {
  padding: 6px 0;
  border-top: 1px dashed var(--border);
  font-size: 12.5px;
}

.mc-slot {
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 600;
}

.mc-model {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mc-spec {
  color: var(--text-3);
  font-size: 12px;
}

.mc-price {
  text-align: right;
  font-size: 12.5px;
}

.mock-total {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--text-2);
}

.mock-total b {
  color: var(--primary);
  font-size: 14px;
}

/* CPU 测试动画（内容显示后播放） */
.cpu-cores {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 64px;
  padding: 14px 14px 8px;
}

.cpu-cores i {
  flex: 1;
  height: 40%;
  border-radius: 3px;
  background: var(--primary);
  transition: height 0.3s ease;
}

.more-card.expanded .cpu-cores i {
  animation: cpu-jitter 0.8s ease-in-out infinite alternate;
  animation-delay: 0.6s;
}

.more-card.expanded .cpu-cores i:nth-child(2n) {
  animation-duration: 1.1s;
}

.more-card.expanded .cpu-cores i:nth-child(3n) {
  animation-duration: 0.7s;
}

@keyframes cpu-jitter {
  from { height: 18%; }
  to { height: 92%; }
}

.cpu-bar {
  height: 7px;
  margin: 4px 14px 12px;
  border-radius: 999px;
  background: #eef1f5;
  overflow: hidden;
}

.cpu-bar i {
  display: block;
  width: 0;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--primary), #5b8def);
  transition: width 0.4s ease;
}

.more-card.expanded .cpu-bar i {
  width: 100%;
  transition-duration: 1.6s;
  transition-delay: 0.6s;
}

.cpu-score {
  padding: 0 14px 14px;
  font-size: 12.5px;
  color: var(--text-2);
}

.cpu-score b {
  color: var(--primary);
  font-size: 14px;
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

@media (max-width: 860px) {
  .more-grid {
    flex-direction: column;
    gap: 10px;
  }

  .more-card,
  .more-card.expanded,
  .more-grid .more-card.hidden {
    flex: none;
    width: 100%;
    height: auto;
    min-height: 0;
    opacity: 1;
    pointer-events: auto;
  }

  .card-brief {
    position: static;
    opacity: 1;
    padding: 14px 16px;
    gap: 4px;
  }

  .brief-hint {
    display: none;
  }

  .card-full {
    display: none;
  }

  .more-card h3 {
    font-size: 15px;
  }

  .more-card p {
    font-size: 12.5px;
    line-height: 1.6;
  }
}

@media (max-width: 480px) {
  .more-grid {
    gap: 8px;
  }

  .card-brief {
    padding: 11px 13px;
  }
}
</style>
