<script setup>
import SiteFooter from '../components/SiteFooter.vue'
import BeianBar from '../components/BeianBar.vue'

const features = [
  'IOnly 全屏硬件监测',
  '多服务器 SSH 管理',
  '事件提醒与多步骤动作',
  '硬件信息库与筛选',
  '电脑组装清单',
  'CPU 性能测试'
]

const meta = [
  { k: '版本', v: 'v1.0.3 正式版' },
  { k: '更新日期', v: '2026-12-16' },
  { k: '文件大小', v: '约 95 MB' },
  { k: '系统要求', v: 'Windows 7 / 10 / 11' }
]

const steps = [
  { t: '下载安装', d: '运行安装包，按提示完成安装' },
  { t: '启动即用', d: '打开 ToAS工具箱，无需注册登录' },
  { t: '本地保存', d: '数据保存在本机，不连接云端' }
]
</script>

<template>
  <div class="download-page">
    <div class="download-card card">
      <div class="dl-head">
        <img class="dl-logo" src="/icon.svg" alt="ToAS工具箱" />
        <div class="dl-title-wrap">
          <h1 class="dl-title">ToAS工具箱</h1>
          <p class="dl-desc">面向 Windows 的硬件监测、服务器管理与效率工具集</p>
        </div>
      </div>

      <button class="btn primary dl-btn">下载 Windows 版</button>

      <div class="dl-meta">
        <div v-for="m in meta" :key="m.k" class="dl-meta-item">
          <span class="meta-k">{{ m.k }}</span>
          <span class="meta-v">{{ m.v }}</span>
        </div>
      </div>

      <div class="dl-features">
        <h2 class="feat-title">包含功能</h2>
        <ul class="feat-grid">
          <li v-for="f in features" :key="f" class="feat-item">
            <svg class="feat-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2.5 8.5l3.5 3.5 7.5-8" />
            </svg>
            {{ f }}
          </li>
        </ul>
      </div>
    </div>

    <section class="quick-start">
      <h2 class="qs-title">快速开始</h2>
      <div class="qs-grid">
        <div v-for="(s, i) in steps" :key="s.t" class="qs-step">
          <span class="qs-num">{{ i + 1 }}</span>
          <h3>{{ s.t }}</h3>
          <p>{{ s.d }}</p>
        </div>
      </div>
    </section>

    <SiteFooter />

    <BeianBar class="download-beian" />
  </div>
</template>

<style scoped>
.download-page {
  padding-top: calc(var(--nav-height) + 40px);
  width: min(720px, calc(100% - 48px));
  margin: 0 auto;
}

.download-beian {
  padding: 0 0 28px;
}

.download-card {
  padding: 36px;
  display: flex;
  flex-direction: column;
  gap: 26px;
}

.dl-head {
  display: flex;
  align-items: center;
  gap: 18px;
}

.dl-logo {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 16px;
  box-shadow: var(--shadow);
}

.dl-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dl-title {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.4px;
}

.dl-desc {
  color: var(--text-2);
  font-size: 14px;
}

.dl-btn {
  align-self: center;
  height: 48px;
  padding: 0 44px;
  font-size: 15px;
}

.dl-meta {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 18px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.dl-meta-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: center;
}

.meta-k {
  color: var(--text-3);
  font-size: 12px;
}

.meta-v {
  font-size: 13px;
  font-weight: 500;
}

.dl-features {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.feat-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-2);
}

.feat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.feat-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  font-size: 13.5px;
}

.feat-check {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--accent);
}

.quick-start {
  margin-top: 28px;
}

.qs-title {
  text-align: center;
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
}

.qs-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.qs-step {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
}

.qs-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 4px;
}

.qs-step h3 {
  font-size: 14px;
  font-weight: 600;
}

.qs-step p {
  color: var(--text-3);
  font-size: 12.5px;
}

@media (max-width: 640px) {
  .download-page {
    width: calc(100% - 32px);
  }

  .download-card {
    padding: 24px 20px;
  }

  .dl-meta {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .feat-grid {
    grid-template-columns: 1fr;
  }

  .qs-grid {
    grid-template-columns: 1fr;
  }
}
</style>
