<script setup>
defineProps({
  active: { type: Boolean, default: false }
})
</script>

<template>
  <section class="fp-section cta" :class="{ active }">
    <div class="cta-inner">
      <h2 class="cta-title reveal">准备好让设备更高效了吗？</h2>
      <p class="cta-lead reveal">免费下载 ToAS工具箱，即刻体验硬件监测、服务器管理与事件提醒。</p>
      <div class="btn-group reveal">
        <router-link to="/download" class="btn primary cta-btn">下载 Windows 版</router-link>
        <router-link to="/changelog" class="btn cta-ghost">查看更新内容</router-link>
      </div>
      <div class="cta-note reveal">支持 Windows 7 / 10 / 11 · 免登录 · 本地数据存储</div>
    </div>
  </section>
</template>

<style scoped>
.cta {
  background: var(--bg-soft);
  text-align: center;
  border-top: 1px solid var(--border);
}

.cta-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 0 24px;
}

.cta-title {
  font-size: clamp(28px, 3.6vw, 40px);
  font-weight: 700;
  letter-spacing: -0.5px;
}

.cta-lead {
  max-width: 520px;
  color: var(--text-2);
  font-size: 15.5px;
}

.cta-btn {
  height: 46px;
  padding: 0 32px;
  font-size: 15px;
}

.cta-ghost {
  color: var(--text-2);
}

.cta-note {
  color: var(--text-3);
  font-size: 13px;
}

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 480ms ease, transform 480ms ease;
}

.active .reveal {
  opacity: 1;
  transform: none;
}

.active .reveal:nth-child(2) { transition-delay: 60ms; }
.active .reveal:nth-child(3) { transition-delay: 120ms; }
.active .reveal:nth-child(4) { transition-delay: 180ms; }
</style>
