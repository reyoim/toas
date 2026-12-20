<script>
import CpuTestPage from './CpuTestPage.vue'
import BuildPage from './BuildPage.vue'
import HardwarePage from './HardwarePage.vue'

const TABS = [
  { key: 'build', label: '电脑组装' },
  { key: 'hardware', label: '硬件信息' },
  { key: 'cpu', label: '性能测试' }
]

function resolveTab(value) {
  const key = String(value || '').trim().toLowerCase()
  return TABS.some((tab) => tab.key === key) ? key : 'build'
}

export default {
  name: 'HardwareToolsPage',
  components: { CpuTestPage, BuildPage, HardwarePage },
  props: {
    status: { type: Object, default: null },
    running: { type: Boolean, default: false },
    result: { type: Object, default: null },
    error: { type: String, default: '' },
    scale: { type: String, default: '—' },
    hasApi: { type: Boolean, default: false }
  },
  emits: ['run'],
  data() {
    return {
      tabs: TABS,
      activeTab: 'build'
    }
  },
  created() {
    this.activeTab = resolveTab(this.$route?.query?.tab)
  },
  methods: {
    selectTab(key) {
      if (TABS.some((tab) => tab.key === key)) this.activeTab = key
    },
    addBuildPart() {
      const page = this.$refs.buildPage
      if (page?.addCurrentRow) page.addCurrentRow()
    }
  }
}
</script>

<template>
  <div class="page hardware-tools-page">
    <div class="hardware-tools-topbar">
      <div class="tabs hardware-tools-tabs" role="tablist" aria-label="硬件与性能">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          class="tab"
          :class="{ active: activeTab === tab.key }"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.key"
          @click="selectTab(tab.key)"
        >{{ tab.label }}</button>
      </div>
      <button
        v-if="activeTab === 'build'"
        class="btn primary"
        type="button"
        @click="addBuildPart"
      >添加配件栏位</button>
    </div>

    <div class="hardware-tools-body">
      <KeepAlive>
        <CpuTestPage
          v-if="activeTab === 'cpu'"
          :status="status"
          :running="running"
          :result="result"
          :error="error"
          :scale="scale"
          :has-api="hasApi"
          @run="$emit('run')"
        />
        <BuildPage v-else-if="activeTab === 'build'" ref="buildPage" />
        <HardwarePage v-else />
      </KeepAlive>
    </div>
  </div>
</template>

<style scoped>
.hardware-tools-page {
  padding-top: 16px;
  padding-bottom: 0;
}

.hardware-tools-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 2px;
}

.hardware-tools-tabs {
  display: inline-flex;
  margin: 0;
}

.hardware-tools-body :deep(.page) {
  max-width: none;
  margin: 0;
  padding: 14px 0 28px;
  animation: none;
}

.hardware-tools-body :deep(.page > *) {
  animation: none;
}
</style>
