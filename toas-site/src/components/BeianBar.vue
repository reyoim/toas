<template>
  <div class="beian-bar">
    <a href="https://beian.mps.gov.cn/" target="_blank" rel="noopener">公安网备 XXXXXXXXXXXXXX号</a>
    <span class="beian-sep">|</span>
    <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">ICP备 XXXXXXXXXX号</a>
  </div>
</template>

<style scoped>
.beian-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  color: var(--text-3);
  font-size: 12px;
}

.beian-bar a {
  transition: color var(--transition);
}

.beian-bar a:hover {
  color: var(--primary);
}

.beian-sep {
  opacity: 0.5;
}
</style>
