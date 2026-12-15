<script setup>
import NavBar from './components/NavBar.vue'
</script>

<template>
  <div class="site">
    <NavBar />

    <main class="site-main">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
</template>
