<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { GITEE_ISSUES_URL } from '../data/site'

const emit = defineEmits(['open-search'])
const route = useRoute()
const router = useRouter()

const scrolled = ref(false)
const progress = ref(0)
const menuOpen = ref(false)

const isHome = computed(() => route.name === 'home')
const links = computed(() =>
  router
    .getRoutes()
    .filter((item) => item.meta?.inNav)
    .sort((left, right) => Number(left.meta?.navOrder ?? 99) - Number(right.meta?.navOrder ?? 99))
    .map((item) => ({
      to: item.path,
      label: item.meta?.navLabel || item.meta?.search?.title || item.name,
      name: item.name
    }))
)

function onScroll() {
  scrolled.value = window.scrollY > 24
  const max = document.documentElement.scrollHeight - window.innerHeight
  progress.value = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0
}

function openSearch() {
  menuOpen.value = false
  emit('open-search')
}

function go(path) {
  menuOpen.value = false
  router.push(path)
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  onScroll()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>

<template>
  <header class="nav" :class="{ solid: !isHome || scrolled, open: menuOpen }">
    <div class="nav-progress" aria-hidden="true">
      <i :style="{ width: progress + '%' }"></i>
    </div>
    <div class="nav-inner">
      <router-link to="/" class="brand" @click="menuOpen = false">
        <img class="brand-logo" src="/icon.svg" alt="ToAS工具箱" />
        <span class="brand-name">ToAS工具箱</span>
      </router-link>

      <nav class="nav-links" aria-label="主导航">
        <router-link
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="nav-link"
          :class="{ active: route.name === link.name }"
        >{{ link.label }}</router-link>
        <a
          class="nav-link nav-feedback"
          :href="GITEE_ISSUES_URL"
          target="_blank"
          rel="noopener noreferrer"
        >问题反馈</a>
      </nav>

      <button class="nav-search" type="button" aria-label="站内搜索" @click="openSearch">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span class="nav-search-text">搜索</span>
        <kbd>Ctrl K</kbd>
      </button>

      <router-link to="/download" class="btn primary small nav-cta" @click="menuOpen = false">下载</router-link>

      <button
        class="nav-toggle"
        type="button"
        :aria-expanded="menuOpen"
        aria-label="打开导航菜单"
        @click="menuOpen = !menuOpen"
      >
        <svg v-if="!menuOpen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>

    <transition name="menu">
      <nav v-if="menuOpen" class="nav-mobile" aria-label="移动端导航">
        <button class="nav-mobile-link" type="button" @click="openSearch">
          <span>全站搜索</span>
          <kbd>Ctrl K</kbd>
        </button>
        <router-link
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="nav-mobile-link"
          :class="{ active: route.name === link.name }"
          @click="menuOpen = false"
        >{{ link.label }}</router-link>
        <a
          class="nav-mobile-link"
          :href="GITEE_ISSUES_URL"
          target="_blank"
          rel="noopener noreferrer"
          @click="menuOpen = false"
        >问题反馈</a>
        <router-link to="/download" class="nav-mobile-link primary" @click="menuOpen = false">下载 Windows 版</router-link>
      </nav>
    </transition>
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

.nav.solid,
.nav.open {
  background: rgba(255, 255, 255, 0.92);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(12px);
}

.nav-progress {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  overflow: hidden;
  pointer-events: none;
}

.nav-progress i {
  display: block;
  height: 100%;
  width: 0;
  background: linear-gradient(90deg, var(--primary), #5b8def);
  transition: width 120ms linear;
}

.nav-inner {
  display: flex;
  align-items: center;
  gap: 20px;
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

.nav-feedback {
  white-space: nowrap;
}

.nav-feedback::after {
  display: none;
}

.nav-search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.nav-search:hover {
  border-color: rgba(47, 111, 237, 0.45);
  color: var(--primary);
  background: var(--primary-soft);
}

.nav-search svg {
  width: 15px;
  height: 15px;
}

.nav-search kbd,
.nav-mobile-link kbd {
  padding: 1px 5px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: #fff;
  color: var(--text-3);
  font-family: inherit;
  font-size: 10px;
}

.nav-cta {
  margin-left: 0;
}

.nav-toggle {
  display: none;
  width: 34px;
  height: 34px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
  color: var(--text-2);
  cursor: pointer;
}

.nav-toggle svg {
  width: 18px;
  height: 18px;
}

.nav-mobile {
  display: none;
  flex-direction: column;
  gap: 4px;
  width: min(var(--max-width), calc(100% - 32px));
  margin: 0 auto 12px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-lg);
  max-height: calc(100vh - var(--nav-height) - 16px);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.nav-mobile-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-2);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.nav-mobile-link:hover,
.nav-mobile-link.active {
  background: var(--primary-soft);
  color: var(--primary);
}

.nav-mobile-link.primary {
  justify-content: center;
  margin-top: 4px;
  background: var(--primary);
  color: #fff;
  font-weight: 600;
}

.menu-enter-active,
.menu-leave-active {
  transition: opacity 160ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (max-width: 980px) {
  .nav-inner {
    gap: 14px;
  }

  .nav-links {
    gap: 14px;
  }
}

@media (max-width: 820px) {
  .nav-inner {
    gap: 10px;
    width: calc(100% - 24px);
  }

  .nav-links {
    display: none;
  }

  .nav-search {
    margin-left: auto;
  }

  .nav-search-text,
  .nav-search kbd {
    display: none;
  }

  .nav-toggle {
    display: inline-flex;
  }

  .nav-mobile {
    display: flex;
  }
}

@media (max-width: 480px) {
  .nav-inner {
    width: calc(100% - 20px);
  }

  .nav-mobile {
    width: calc(100% - 20px);
    padding: 8px;
  }

  .nav-mobile-link {
    padding: 9px 10px;
    font-size: 13.5px;
  }
}

@media (max-width: 420px) {
  .brand-name {
    display: none;
  }
}
</style>
