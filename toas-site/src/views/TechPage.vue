<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import SiteFooter from '../components/SiteFooter.vue'
import BeianBar from '../components/BeianBar.vue'
import { fetchTechFeatures } from '../api/site'
import { FALLBACK_TECH_FEATURES } from '../data/fallbackTech'
import { filterSearchItems } from '../utils/search'

const FALLBACK_COUNT = FALLBACK_TECH_FEATURES.length
const FALLBACK_STEP_COUNT = FALLBACK_TECH_FEATURES.reduce((sum, item) => sum + (item.flowSteps?.length || 0), 0)

const route = useRoute()
const features = ref([])
const loading = ref(true)
const usedFallback = ref(false)
const activeKey = ref('all')
const keyword = ref('')

function normalizeFeature(raw, index) {
  const rawStack = raw?.techStack ?? raw?.tech_stack ?? []
  const rawSteps = raw?.flowSteps ?? raw?.flow_steps ?? []
  const techStack = Array.isArray(rawStack)
    ? rawStack.map((item) => String(item || '').trim()).filter(Boolean)
    : String(rawStack || '').split(/[\r\n|]+/).map((item) => item.trim()).filter(Boolean)
  const flowSteps = (Array.isArray(rawSteps) ? rawSteps : [])
    .map((step) => ({
      title: String(step?.title || '').trim(),
      description: String(step?.description ?? step?.desc ?? '').trim()
    }))
    .filter((step) => step.title || step.description)
  return {
    id: raw?.id ?? index,
    featureKey: String(raw?.featureKey || raw?.feature_key || `feature-${index}`),
    featureName: String(raw?.featureName || raw?.feature_name || '未命名功能'),
    tagline: String(raw?.tagline || '').trim(),
    description: String(raw?.description || '').trim(),
    techStack,
    flowSteps,
    implementationDetails: String(raw?.implementationDetails || raw?.implementation_details || '').trim(),
    sortOrder: Number(raw?.sortOrder ?? raw?.sort_order ?? index)
  }
}

const featureTabs = computed(() => features.value.map((item) => ({
  key: item.featureKey,
  label: item.featureName
})))

const visibleFeatures = computed(() => {
  const list = features.value.filter((item) => activeKey.value === 'all' || item.featureKey === activeKey.value)
  return filterSearchItems(list, keyword.value, (item) => [
    { text: item.featureName, weight: 3 },
    { text: item.tagline, weight: 1.6 },
    { text: item.description, weight: 1.4 },
    { text: item.techStack.join(' '), weight: 2.2 },
    { text: item.flowSteps.flatMap((step) => [step.title, step.description]).join(' '), weight: 1.2 }
  ])
})

const totalSteps = computed(() => features.value.reduce((sum, item) => sum + item.flowSteps.length, 0))

function applyRouteQuery() {
  const feature = String(route.query.feature || '').trim()
  if (feature && features.value.some((item) => item.featureKey === feature)) {
    activeKey.value = feature
  }
}

async function loadTechFeatures() {
  loading.value = true
  try {
    const list = await fetchTechFeatures()
    if (Array.isArray(list) && list.length) {
      features.value = list.map(normalizeFeature).sort((a, b) => a.sortOrder - b.sortOrder)
      usedFallback.value = false
    } else {
      features.value = FALLBACK_TECH_FEATURES.map(normalizeFeature).sort((a, b) => a.sortOrder - b.sortOrder)
      usedFallback.value = true
    }
  } catch {
    features.value = FALLBACK_TECH_FEATURES.map(normalizeFeature).sort((a, b) => a.sortOrder - b.sortOrder)
    usedFallback.value = true
  } finally {
    loading.value = false
    applyRouteQuery()
  }
}

function selectTab(key) {
  activeKey.value = key
}

function resetFilters() {
  activeKey.value = 'all'
  keyword.value = ''
}

watch(() => route.query.feature, applyRouteQuery)
onMounted(loadTechFeatures)
</script>

<template>
  <div class="tech-page">

    <section class="tech-toolbar" aria-label="功能筛选">
      <div class="tech-tabs">
        <button
          type="button"
          class="tech-tab"
          :class="{ active: activeKey === 'all' }"
          @click="selectTab('all')"
        >
          全部
        </button>
        <button
          v-for="tab in featureTabs"
          :key="tab.key"
          type="button"
          class="tech-tab"
          :class="{ active: activeKey === tab.key }"
          @click="selectTab(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>
      <input
        v-model="keyword"
        class="tech-search"
        type="search"
        placeholder="搜索功能、技术或流程…"
        aria-label="搜索技术实现"
      />
    </section>

    <p v-if="usedFallback && !loading" class="tech-fallback-tip">
      数据接口暂不可用，当前展示内置技术说明。
    </p>

    <div v-if="loading" class="tech-list">
      <div v-for="i in 3" :key="i" class="tech-card card tech-skeleton" aria-hidden="true">
        <span class="sk-line sk-title"></span>
        <span class="sk-line"></span>
        <span class="sk-line short"></span>
      </div>
    </div>

    <div v-else-if="visibleFeatures.length" class="tech-list">
      <article
        v-for="(item, index) in visibleFeatures"
        :key="item.featureKey"
        class="tech-card card"
      >
        <header class="tech-card-head">
          <span class="tech-index mono">{{ String(index + 1).padStart(2, '0') }}</span>
          <div class="tech-card-title-wrap">
            <h2 class="tech-card-title">{{ item.featureName }}</h2>
            <p v-if="item.tagline" class="tech-card-tagline">{{ item.tagline }}</p>
          </div>
        </header>

        <p v-if="item.description" class="tech-card-desc">{{ item.description }}</p>

        <div class="tech-card-body">
          <div class="tech-stack">
            <h3 class="tech-block-title">使用技术</h3>
            <div class="tech-tags">
              <span v-for="tech in item.techStack" :key="tech" class="tech-tag">{{ tech }}</span>
            </div>
          </div>

          <div class="tech-flow">
            <h3 class="tech-block-title">实现流程与关键难点</h3>
            <ol class="tech-steps">
              <li v-for="(step, stepIndex) in item.flowSteps" :key="`${item.featureKey}-${stepIndex}`" class="tech-step">
                <span class="tech-step-num mono">{{ stepIndex + 1 }}</span>
                <div class="tech-step-content">
                  <h4 v-if="step.title">{{ step.title }}</h4>
                  <p v-if="step.description">{{ step.description }}</p>
                </div>
              </li>
            </ol>
          </div>
        </div>

        <footer v-if="item.implementationDetails" class="tech-details">
          <span class="tech-details-label">注意事项与踩坑</span>
          <p>{{ item.implementationDetails }}</p>
        </footer>
      </article>
    </div>

    <div v-else class="tech-empty card">
      <h2>没有找到匹配的功能</h2>
      <p>试试更换关键词或切换到“全部”查看所有技术实现。</p>
      <button type="button" class="btn" @click="resetFilters">重置筛选</button>
    </div>

    <div class="tech-links">
      <router-link to="/" class="btn primary">返回首页导览</router-link>
      <router-link to="/about" class="btn">关于项目</router-link>
    </div>

    <SiteFooter />
    <BeianBar class="tech-beian" />
  </div>
</template>

<style scoped>
.tech-page {
  padding-top: calc(var(--nav-height) + 48px);
  width: min(1080px, calc(100% - 48px));
  margin: 0 auto;
}

.tech-head {
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
}

.tech-eyebrow {
  color: var(--primary);
  font-size: 12.5px;
  font-weight: 600;
}

.tech-title {
  margin-top: 6px;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.6px;
  line-height: 1.3;
}

.tech-desc {
  max-width: 720px;
  margin-top: 10px;
  color: var(--text-2);
  font-size: 14px;
  line-height: 1.8;
}

.tech-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 22px;
  margin-top: 16px;
  color: var(--text-3);
  font-size: 12.5px;
}

.tech-meta-item b {
  color: var(--text);
  font-weight: 600;
}

.tech-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.tech-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tab {
  padding: 6px 13px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg);
  color: var(--text-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.tech-tab:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.tech-tab.active {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.tech-search {
  width: 240px;
  max-width: 100%;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--panel);
  color: var(--text);
  font-size: 13px;
  outline: none;
  transition: border-color var(--transition), box-shadow var(--transition);
}

.tech-search:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.14);
}

.tech-fallback-tip {
  margin-top: 14px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: #fff7ed;
  color: #b45309;
  font-size: 12.5px;
}

.tech-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 22px;
}

.tech-card {
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow);
}

.tech-card-head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.tech-index {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 13px;
  font-weight: 700;
}

.tech-card-title {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: -0.2px;
  line-height: 1.35;
}

.tech-card-tagline {
  margin-top: 2px;
  color: var(--text-3);
  font-size: 13px;
}

.tech-card-desc {
  margin-top: 14px;
  color: var(--text-2);
  font-size: 13.5px;
  line-height: 1.8;
}

.tech-card-body {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.4fr);
  gap: 26px;
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
}

.tech-block-title {
  margin-bottom: 12px;
  color: var(--text-3);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.6px;
}

.tech-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tech-tag {
  padding: 5px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.4;
}

.tech-steps {
  display: flex;
  flex-direction: column;
  gap: 13px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tech-step {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}

.tech-step-num {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-top: 1px;
  border-radius: 50%;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 700;
}

.tech-step-content {
  min-width: 0;
}

.tech-step-content h4 {
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.5;
}

.tech-step-content p {
  margin-top: 2px;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.7;
}

.tech-details {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 20px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--bg-soft);
}

.tech-details-label {
  flex: none;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.8;
}

.tech-details p {
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.8;
}

.tech-empty {
  margin-top: 22px;
  padding: 40px 24px;
  text-align: center;
}

.tech-empty h2 {
  font-size: 17px;
  font-weight: 600;
}

.tech-empty p {
  margin-top: 6px;
  color: var(--text-3);
  font-size: 13px;
}

.tech-empty .btn {
  margin-top: 16px;
}

.tech-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sk-line {
  display: block;
  height: 14px;
  border-radius: 6px;
  background: linear-gradient(90deg, #f1f3f5 25%, #e8ebef 37%, #f1f3f5 63%);
  background-size: 400% 100%;
  animation: sk-shimmer 1.4s ease infinite;
}

.sk-line.sk-title {
  width: 32%;
  height: 20px;
}

.sk-line.short {
  width: 58%;
}

@keyframes sk-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

.tech-links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 26px;
}

.tech-beian {
  padding: 0 0 28px;
}

@media (max-width: 760px) {
  .tech-page {
    width: calc(100% - 32px);
    padding-top: calc(var(--nav-height) + 32px);
  }

  .tech-title {
    font-size: 24px;
  }

  .tech-card {
    padding: 18px;
  }

  .tech-card-body {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .tech-search {
    width: 100%;
  }
}

@media (max-width: 480px) {
  .tech-page {
    width: calc(100% - 24px);
    padding-top: calc(var(--nav-height) + 24px);
  }

  .tech-toolbar {
    gap: 10px;
  }

  .tech-tabs {
    gap: 6px;
  }

  .tech-tab {
    padding: 5px 10px;
    font-size: 12px;
  }

  .tech-card {
    padding: 14px;
  }

  .tech-card-head {
    gap: 10px;
  }

  .tech-index {
    width: 32px;
    height: 32px;
    font-size: 12px;
  }

  .tech-card-title {
    font-size: 16.5px;
  }

  .tech-card-tagline {
    font-size: 12px;
  }

  .tech-card-desc,
  .tech-step-content p {
    font-size: 12.5px;
  }

  .tech-details {
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
  }

  .tech-links .btn {
    flex: 1 1 auto;
  }
}
</style>
