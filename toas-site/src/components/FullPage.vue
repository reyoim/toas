<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  count: { type: Number, required: true }
})

const emit = defineEmits(['change'])

const active = ref(0)
const isAnimating = ref(false)
let wheelLock = null
let touchStartY = 0

const transform = computed(() => `translateY(-${active.value * 100}vh)`)

function goTo(index) {
  const i = Math.max(0, Math.min(props.count - 1, index))
  if (i === active.value || isAnimating.value) return
  active.value = i
  isAnimating.value = true
  setTimeout(() => { isAnimating.value = false }, 760)
  emit('change', i)
}

function next() { goTo(active.value + 1) }
function prev() { goTo(active.value - 1) }

function onWheel(e) {
  if (wheelLock) return
  if (Math.abs(e.deltaY) < 24) return
  wheelLock = setTimeout(() => { wheelLock = null }, 800)
  if (e.deltaY > 0) next()
  else prev()
}

function onTouchStart(e) { touchStartY = e.touches[0].clientY }
function onTouchEnd(e) {
  const dy = touchStartY - e.changedTouches[0].clientY
  if (Math.abs(dy) > 50) {
    if (dy > 0) next()
    else prev()
  }
}

function onKey(e) {
  if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); next() }
  else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); prev() }
  else if (e.key === 'Home') { e.preventDefault(); goTo(0) }
  else if (e.key === 'End') { e.preventDefault(); goTo(props.count - 1) }
}

onMounted(() => {
  window.addEventListener('wheel', onWheel, { passive: true })
  window.addEventListener('touchstart', onTouchStart, { passive: true })
  window.addEventListener('touchend', onTouchEnd, { passive: true })
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('wheel', onWheel)
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchend', onTouchEnd)
  window.removeEventListener('keydown', onKey)
})

defineExpose({ goTo, next, prev, active })
</script>

<template>
  <div class="fp">
    <div class="fp-track" :style="{ transform }">
      <slot />
    </div>

    <div class="fp-dots" aria-label="分页导航">
      <button
        v-for="i in count"
        :key="i"
        class="fp-dot"
        :class="{ active: active === i - 1 }"
        :aria-label="`第 ${i} 页`"
        @click="goTo(i - 1)"
      >
        <span class="fp-dot-label">{{ i }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.fp {
  position: relative;
  height: 100vh;
  overflow: hidden;
}

.fp-track {
  height: 100%;
  transition: transform 720ms cubic-bezier(0.22, 0.61, 0.36, 1);
  will-change: transform;
}

.fp-dots {
  position: fixed;
  right: 22px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  z-index: 20;
}

.fp-dot {
  position: relative;
  width: 12px;
  height: 12px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(47, 111, 237, 0.22);
  cursor: pointer;
  transition: background var(--transition), transform var(--transition);
}

.fp-dot:hover {
  background: rgba(47, 111, 237, 0.5);
  transform: scale(1.15);
}

.fp-dot.active {
  background: var(--primary);
  box-shadow: 0 0 0 4px rgba(47, 111, 237, 0.16);
}

.fp-dot-label {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--text);
  color: #fff;
  font-size: 11px;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--transition);
}

.fp-dot:hover .fp-dot-label {
  opacity: 1;
}

@media (max-width: 720px) {
  .fp-dots {
    display: none;
  }
}
</style>
