<script setup>
import { siteRelease, GITEE_ISSUES_URL, RSS_URL } from '../data/site'
</script>

<template>
  <footer class="site-footer">
    <div class="footer-main">
      <span>Powered By 若雨 © ToAS工具箱 · 保留所有权利</span>
      <span class="footer-version mono">{{ siteRelease.version }}</span>
    </div>
    <div class="footer-bottom">
      <span class="muted">面向 Windows 的硬件监测、服务器管理与效率工具集</span>
      <nav class="footer-links" aria-label="页脚导航">
        <router-link to="/">首页</router-link>
        <router-link to="/download">下载</router-link>
        <router-link to="/tech">技术实现</router-link>
        <router-link to="/changelog">版本日志</router-link>
        <router-link to="/faq">常见问题</router-link>
        <router-link to="/about">关于</router-link>
        <a :href="GITEE_ISSUES_URL" target="_blank" rel="noopener noreferrer">问题反馈</a>
        <a :href="RSS_URL" target="_blank" rel="noopener noreferrer">RSS</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 48px;
  padding: 22px 0 18px;
  border-top: 1px solid var(--border);
  color: var(--text-2);
  font-size: 12.5px;
}

.footer-main,
.footer-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.footer-version {
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
}

.footer-links {
  display: flex;
  align-items: center;
  gap: 10px 14px;
  flex-wrap: wrap;
}

.footer-links a {
  color: var(--text-3);
  transition: color var(--transition);
}

.footer-links a:hover {
  color: var(--primary);
}
</style>
