<script setup>
import { ref, onMounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import FullPage from '../components/FullPage.vue'
import HeroSection from '../components/HeroSection.vue'
import MonitorSection from '../components/MonitorSection.vue'
import RemoteSection from '../components/RemoteSection.vue'
import ServerSection from '../components/ServerSection.vue'
import EventSection from '../components/EventSection.vue'
import ToolsSection from '../components/ToolsSection.vue'
import ScreenshotSection from '../components/ScreenshotSection.vue'
import AISection from '../components/AISection.vue'
import MoreSection from '../components/MoreSection.vue'
import LocalSection from '../components/LocalSection.vue'
import DownloadCtaSection from '../components/DownloadCtaSection.vue'
import { HOME_SECTIONS } from '../data/site'

const route = useRoute()
const fpRef = ref(null)
const active = ref(0)
const count = HOME_SECTIONS.length
const pageLabels = HOME_SECTIONS.map((item) => item.shortLabel || item.label)

function onChange(index) {
  active.value = index
}

onMounted(async () => {
  const page = Number(route.query.page)
  if (Number.isInteger(page) && page > 0 && page < count) {
    await nextTick()
    fpRef.value?.goTo(page)
  }
})
</script>

<template>
  <FullPage ref="fpRef" :count="count" :labels="pageLabels" @change="onChange">
    <HeroSection :active="active === 0" />
    <MonitorSection :active="active === 1" />
    <RemoteSection :active="active === 2" />
    <ServerSection :active="active === 3" />
    <EventSection :active="active === 4" />
    <AISection :active="active === 5" />
    <ScreenshotSection :active="active === 6" />
    <MoreSection :active="active === 7" />
    <ToolsSection :active="active === 8" />
    <LocalSection :active="active === 9" />
    <DownloadCtaSection :active="active === 10" />
  </FullPage>
</template>
