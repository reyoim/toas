<script setup>
import { ref } from 'vue'
import FullPage from '../components/FullPage.vue'
import HeroSection from '../components/HeroSection.vue'
import MonitorSection from '../components/MonitorSection.vue'
import ServerSection from '../components/ServerSection.vue'
import EventSection from '../components/EventSection.vue'
import MoreSection from '../components/MoreSection.vue'
import ToolsSection from '../components/ToolsSection.vue'
import LocalSection from '../components/LocalSection.vue'
import DownloadCtaSection from '../components/DownloadCtaSection.vue'

const active = ref(0)
const count = 8
const pageLabels = ['首页', 'IOnly', '服务器', '事件', '工具', '装机', '本地', '下载']

function onChange(index) {
  active.value = index
}
</script>

<template>
  <FullPage :count="count" :labels="pageLabels" @change="onChange">
    <HeroSection :active="active === 0" />
    <MonitorSection :active="active === 1" />
    <ServerSection :active="active === 2" />
    <EventSection :active="active === 3" />
    <ToolsSection :active="active === 4" />
    <MoreSection :active="active === 5" />
    <LocalSection :active="active === 6" />
    <DownloadCtaSection :active="active === 7" />
  </FullPage>
</template>
