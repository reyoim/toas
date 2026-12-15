<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const features = [
  { t: '硬件信息库', d: 'CPU / GPU / 主板 / 内存 / 硬盘 / 电源 / 散热，规格字段完整，支持按品牌、平台、插槽筛选。' },
  { t: '电脑组装', d: '自由添加配件栏位，数量 × 参考价格自动汇总，防抖自动保存装机清单。' },
  { t: 'CPU 测试', d: '独立工作线程压测，界面全程流畅，完成后给出性能得分。' }
]
</script>

<template>
  <section class="fp-section more" :class="{ active }">
    <div class="fp-inner">
      <div class="fp-head">
        <span class="eyebrow reveal">更多功能</span>
        <h2 class="section-title reveal"><span class="hl-bg">装机与评测</span>，一并打包</h2>
        <p class="section-lead reveal">硬件资料查询、装机清单、CPU 性能测试，一站式解决。</p>
      </div>

      <div class="more-grid">
        <div v-for="(f, i) in features" :key="f.t" class="more-card card reveal" :style="{ '--d': i * 70 + 'ms' }">
          <span class="more-index">0{{ i + 1 }}</span>
          <h3>{{ f.t }}</h3>
          <p>{{ f.d }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.more {
  background: var(--bg);
}

.hl-bg {
  color: var(--primary);
  background: var(--primary-soft);
  padding: 0 10px;
  border-radius: 8px;
}

.more-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.more-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 24px;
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

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 480ms ease, transform 480ms ease;
  transition-delay: var(--d, 0ms);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

@media (max-width: 860px) {
  .more-grid {
    grid-template-columns: 1fr;
  }
}
</style>
