<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const scrolled = ref(false)

const isHome = computed(() => route.name === 'home')

function onScroll() {
  scrolled.value = window.scrollY > 24
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <header class="nav" :class="{ solid: !isHome || scrolled }">
    <div class="nav-inner">
      <router-link to="/" class="brand">
        <img class="brand-logo" src="/icon.svg" alt="ToAS工具箱" />
        <span class="brand-name">ToAS工具箱</span>
      </router-link>

      <nav class="nav-links">
        <router-link to="/" class="nav-link" :class="{ active: isHome }">首页</router-link>
        <router-link to="/changelog" class="nav-link" :class="{ active: route.name === 'changelog' }">版本日志</router-link>
        <router-link to="/about" class="nav-link" :class="{ active: route.name === 'about' }">关于</router-link>
      </nav>

      <router-link to="/download" class="btn primary small nav-cta">下载</router-link>
    </div>
  </header>
</template>

<style scoped>
.nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  border-bottom: 1px solid transparent;
  transition: background var(--transition), border-color var(--transition), backdrop-filter var(--transition);
}

.nav.solid {
  background: rgba(255, 255, 255, 0.88);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(10px);
}

.nav-inner {
  display: flex;
  align-items: center;
  gap: 24px;
  height: var(--nav-height);
  width: min(var(--max-width), calc(100% - 48px));
  margin: 0 auto;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.2px;
}

.brand-logo {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  transition: transform var(--transition);
}

.brand:hover .brand-logo {
  transform: scale(1.06);
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-left: auto;
}

.nav-link {
  position: relative;
  color: var(--text-2);
  font-size: 14px;
  transition: color var(--transition);
}

.nav-link::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -6px;
  height: 2px;
  border-radius: 2px;
  background: var(--primary);
  transform: scaleX(0);
  transition: transform var(--transition);
}

.nav-link:hover {
  color: var(--text);
}

.nav-link.active {
  color: var(--primary);
  font-weight: 500;
}

.nav-link.active::after {
  transform: scaleX(1);
}

.nav-cta {
  margin-left: 4px;
}

@media (max-width: 720px) {
  .nav-inner {
    gap: 14px;
    width: calc(100% - 24px);
  }

  .nav-links {
    gap: 14px;
  }
}
</style>
