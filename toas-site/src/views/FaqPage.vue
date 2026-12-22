<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import SiteFooter from '../components/SiteFooter.vue'
import BeianBar from '../components/BeianBar.vue'
import { FAQ_CATEGORIES, FAQ_ITEMS } from '../data/faq'
import { GITEE_ISSUES_URL } from '../data/site'
import { filterSearchItems, tokenizeSearchQuery } from '../utils/search'

const activeCategory = ref('all')
const keyword = ref('')
const openId = ref('')
const collapsedIds = ref(new Set())

const categoryLabelMap = Object.fromEntries(FAQ_CATEGORIES.map((item) => [item.id, item.label]))

const categoryTabs = computed(() => [
  { id: 'all', label: '全部', count: FAQ_ITEMS.length },
  ...FAQ_CATEGORIES.map((category) => ({
    ...category,
    count: FAQ_ITEMS.filter((item) => item.category === category.id).length
  }))
])

const visibleItems = computed(() => {
  const scoped = activeCategory.value === 'all'
    ? FAQ_ITEMS
    : FAQ_ITEMS.filter((item) => item.category === activeCategory.value)
  if (!tokenizeSearchQuery(keyword.value).length) return scoped
  return filterSearchItems(scoped, keyword.value, (item) => [
    { text: item.q, weight: 3 },
    { text: item.tags, weight: 2.2 },
    { text: item.a, weight: 1.4 },
    { text: categoryLabelMap[item.category] || '', weight: 1 }
  ])
})

const hasActiveFilter = computed(() => activeCategory.value !== 'all' || Boolean(keyword.value.trim()))

function selectCategory(id) {
  activeCategory.value = id
  openId.value = ''
}

function isOpen(item) {
  if (keyword.value.trim()) return !collapsedIds.value.has(item.id)
  return openId.value === item.id
}

function toggleItem(item) {
  if (keyword.value.trim()) {
    const next = new Set(collapsedIds.value)
    if (next.has(item.id)) next.delete(item.id)
    else next.add(item.id)
    collapsedIds.value = next
    return
  }
  openId.value = openId.value === item.id ? '' : item.id
}

function resetFilters() {
  activeCategory.value = 'all'
  keyword.value = ''
  openId.value = ''
}

watch(keyword, () => {
  collapsedIds.value = new Set()
})

let structureScript = null

function injectStructuredData() {
  if (typeof document === 'undefined') return
  const existing = document.getElementById('faq-structured-data')
  if (existing) existing.remove()
  structureScript = document.createElement('script')
  structureScript.type = 'application/ld+json'
  structureScript.id = 'faq-structured-data'
  structureScript.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    name: 'ToAS工具箱 常见问题',
    url: 'http://8.148.5.18/faq',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a
      }
    }))
  })
  document.head.appendChild(structureScript)
}

onMounted(injectStructuredData)
onBeforeUnmount(() => {
  if (structureScript && structureScript.parentNode) structureScript.parentNode.removeChild(structureScript)
  const existing = document.getElementById('faq-structured-data')
  if (existing) existing.remove()
})
</script>

<template>
  <div class="faq-page">
    <header class="faq-head">
      <span class="faq-eyebrow">帮助中心</span>
      <h1 class="faq-title">常见问题</h1>
      <p class="faq-desc">安装报错、杀毒软件误报、系统要求、下载校验、自动更新与数据隐私等常见疑问，都可以在这里找到答案。</p>

      <div class="faq-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          v-model="keyword"
          type="search"
          placeholder="搜索问题关键词，例如：安装失败、杀毒、SHA256、数据目录…"
          aria-label="搜索常见问题"
        />
        <button v-if="keyword" type="button" aria-label="清空搜索" @click="keyword = ''">×</button>
      </div>
    </header>

    <section class="faq-toolbar" aria-label="问题分类">
      <div class="faq-tabs" role="tablist">
        <button
          v-for="tab in categoryTabs"
          :key="tab.id"
          class="faq-tab"
          :class="{ active: activeCategory === tab.id }"
          type="button"
          role="tab"
          :aria-selected="activeCategory === tab.id"
          @click="selectCategory(tab.id)"
        >
          {{ tab.label }}
          <span class="faq-tab-count">{{ tab.count }}</span>
        </button>
      </div>
      <span class="faq-result-count">{{ visibleItems.length }} 个问题</span>
    </section>

    <section v-if="visibleItems.length" class="faq-list" aria-live="polite">
      <article
        v-for="item in visibleItems"
        :key="item.id"
        class="faq-item card"
        :class="{ open: isOpen(item) }"
      >
        <button
          class="faq-q"
          type="button"
          :aria-expanded="isOpen(item)"
          :aria-controls="`faq-answer-${item.id}`"
          @click="toggleItem(item)"
        >
          <span class="faq-q-main">
            <span class="faq-q-cat">{{ categoryLabelMap[item.category] }}</span>
            <span class="faq-q-text">{{ item.q }}</span>
          </span>
          <svg class="faq-q-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <div v-show="isOpen(item)" :id="`faq-answer-${item.id}`" class="faq-a">
          <p>{{ item.a }}</p>
        </div>
      </article>
    </section>

    <div v-else class="faq-empty card">
      <h2>没有找到匹配的问题</h2>
      <p>试试更换关键词或切换到其他分类，也可以直接前往 Gitee Issues 反馈。</p>
      <div class="faq-empty-actions">
        <button class="btn" type="button" @click="resetFilters">重置筛选</button>
        <a class="btn primary" :href="GITEE_ISSUES_URL" target="_blank" rel="noopener noreferrer">问题反馈</a>
      </div>
    </div>

    <section class="faq-feedback card">
      <div class="faq-feedback-text">
        <h2>没有找到需要的答案？</h2>
        <p>安装或使用中遇到问题，欢迎在 Gitee Issues 提交问题反馈或改进建议，并附上系统版本、软件版本与复现步骤。</p>
      </div>
      <div class="faq-feedback-actions">
        <a class="btn primary" :href="GITEE_ISSUES_URL" target="_blank" rel="noopener noreferrer">前往 Gitee Issues 反馈</a>
        <router-link to="/download" class="btn">下载最新版本</router-link>
        <router-link to="/changelog" class="btn">查看更新日志</router-link>
      </div>
    </section>

    <SiteFooter />
    <BeianBar class="faq-beian" />
  </div>
</template>

<style scoped>
.faq-page {
  padding-top: calc(var(--nav-height) + 48px);
  width: min(920px, calc(100% - 48px));
  margin: 0 auto;
}

.faq-beian {
  padding: 0 0 28px;
}

.faq-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--border);
}

.faq-eyebrow {
  color: var(--primary);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.4px;
}

.faq-title {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.5px;
  line-height: 1.25;
}

.faq-desc {
  max-width: 680px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.8;
}

.faq-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: min(620px, 100%);
  height: 42px;
  margin-top: 8px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
  transition: border-color var(--transition), box-shadow var(--transition);
}

.faq-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.12);
}

.faq-search svg {
  flex: none;
  width: 17px;
  height: 17px;
  color: var(--text-3);
}

.faq-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text);
  font-size: 13.5px;
}

.faq-search button {
  flex: none;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-3);
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
}

.faq-search button:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.faq-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 18px;
}

.faq-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.faq-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg);
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.faq-tab:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.faq-tab.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.faq-tab-count {
  color: var(--text-3);
  font-size: 11px;
  font-weight: 500;
}

.faq-tab.active .faq-tab-count {
  color: var(--primary);
}

.faq-result-count {
  color: var(--text-3);
  font-size: 12px;
}

.faq-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 16px;
}

.faq-item {
  overflow: hidden;
  transition: border-color var(--transition), box-shadow var(--transition);
}

.faq-item.open {
  border-color: rgba(47, 111, 237, 0.35);
  box-shadow: 0 6px 20px rgba(16, 24, 40, 0.06);
}

.faq-q {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  width: 100%;
  padding: 15px 18px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.faq-q-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.faq-q-cat {
  flex: none;
  margin-top: 1px;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.7;
  white-space: nowrap;
}

.faq-q-text {
  flex: 1 1 240px;
  min-width: 0;
  color: var(--text);
  font-size: 14.5px;
  font-weight: 600;
  line-height: 1.55;
  word-break: break-word;
}

.faq-q-arrow {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 3px;
  color: var(--text-3);
  transition: transform var(--transition), color var(--transition);
}

.faq-item.open .faq-q-arrow {
  transform: rotate(180deg);
  color: var(--primary);
}

.faq-a {
  padding: 0 18px 16px;
  color: var(--text-2);
  font-size: 13.5px;
  line-height: 1.85;
  word-break: break-word;
}

.faq-a p {
  white-space: pre-line;
}

.faq-empty {
  margin-top: 16px;
  padding: 36px 24px;
  text-align: center;
}

.faq-empty h2 {
  font-size: 17px;
  font-weight: 600;
}

.faq-empty p {
  margin-top: 6px;
  color: var(--text-3);
  font-size: 13px;
}

.faq-empty-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 16px;
}

.faq-feedback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  margin-top: 28px;
  padding: 22px;
  background: var(--bg-soft);
}

.faq-feedback-text {
  flex: 1 1 320px;
  min-width: 0;
}

.faq-feedback-text h2 {
  font-size: 16px;
  font-weight: 600;
}

.faq-feedback-text p {
  margin-top: 4px;
  color: var(--text-3);
  font-size: 13px;
  line-height: 1.75;
}

.faq-feedback-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 760px) {
  .faq-page {
    width: calc(100% - 32px);
    padding-top: calc(var(--nav-height) + 32px);
  }

  .faq-title {
    font-size: 24px;
  }

  .faq-q {
    padding: 13px 14px;
  }

  .faq-a {
    padding: 0 14px 14px;
    font-size: 13px;
  }

  .faq-feedback {
    padding: 18px;
  }
}

@media (max-width: 480px) {
  .faq-page {
    width: calc(100% - 24px);
  }

  .faq-title {
    font-size: 22px;
  }

  .faq-desc {
    font-size: 13px;
  }

  .faq-search {
    height: 40px;
    padding: 0 10px;
  }

  .faq-search input {
    font-size: 13px;
  }

  .faq-tabs {
    gap: 6px;
  }

  .faq-tab {
    height: 30px;
    padding: 0 10px;
    font-size: 12.5px;
  }

  .faq-result-count {
    display: none;
  }

  .faq-q-text {
    flex-basis: 100%;
    font-size: 13.5px;
  }

  .faq-q-main {
    gap: 6px;
  }

  .faq-feedback-actions {
    width: 100%;
  }

  .faq-feedback-actions .btn {
    flex: 1 1 auto;
  }
}
</style>
