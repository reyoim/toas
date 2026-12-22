<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  {
    t: '区域截图',
    d: '按快捷键后在鼠标所在屏幕拖拽框选，选区可移动和调整大小，实时显示像素尺寸。'
  },
  {
    t: '一键贴图',
    d: '框选后直接贴到桌面并保持置顶，可拖动、滚轮缩放，双击即可关闭。'
  },
  {
    t: '截图并复制',
    d: '松开鼠标自动复制到剪贴板，不用再点一次工具栏，适合快速分享内容。'
  },
  {
    t: '文字提取',
    d: '基于 Windows 系统 OCR 识别选区或贴图中的中英文，结果可一键复制。'
  }
]

const toolbar = [
  { t: '贴图', key: 'pin' },
  { t: '复制', key: 'copy' },
  { t: '保存', key: 'save' },
  { t: '文字', key: 'ocr' }
]
</script>

<template>
  <section class="fp-section screenshot" :class="{ active }">
    <div class="fp-inner shot-grid">
      <div class="shot-copy">
        <span class="eyebrow reveal">一键截图</span>
        <h2 class="section-title reveal">截图、贴图、识文字，<span class="hl">一个快捷键搞定</span></h2>
        <p class="section-lead reveal">框选屏幕区域后，可以直接贴到桌面、复制到剪贴板、保存图片或提取文字；全局快捷键都能在设置里按键录制。</p>

        <div class="shot-points">
          <div
            v-for="(p, i) in points"
            :key="p.t"
            class="shot-point reveal"
            :style="{ '--d': i * 70 + 'ms' }"
          >
            <span class="point-index mono">0{{ i + 1 }}</span>
            <div>
              <h3>{{ p.t }}</h3>
              <p>{{ p.d }}</p>
            </div>
          </div>
        </div>
      </div>

      <div class="shot-visual reveal" style="--d: 120ms">
        <div class="scene card">
          <div class="scene-bar">
            <span class="scene-dots"><i></i><i></i><i></i></span>
            <span class="scene-title">区域截图</span>
            <span class="scene-shortcut mono">Ctrl + Alt + A</span>
          </div>

          <div class="scene-canvas">
            <div class="mock-window">
              <div class="mock-side">
                <i class="on"></i><i></i><i></i><i></i>
              </div>
              <div class="mock-main">
                <div class="mock-line w40"></div>
                <div class="mock-cards">
                  <div class="mock-tile"><span></span><b></b></div>
                  <div class="mock-tile"><span></span><b></b></div>
                  <div class="mock-tile"><span></span><b></b></div>
                </div>
                <div class="mock-line w70"></div>
                <div class="mock-line w55"></div>
                <div class="mock-line w80"></div>
              </div>
            </div>

            <div class="shot-selection">
              <span class="selection-size mono">960 × 540</span>
              <i class="handle tl"></i>
              <i class="handle tr"></i>
              <i class="handle bl"></i>
              <i class="handle br"></i>
            </div>

            <div class="shot-toolbar">
              <button v-for="item in toolbar" :key="item.key" class="tool-btn" :class="{ primary: item.key === 'pin' }" type="button" tabindex="-1">
                {{ item.t }}
              </button>
              <span class="toolbar-cancel">Esc</span>
            </div>

            <div class="pin-float">
              <div class="pin-head">
                <span class="pin-title">贴图</span>
                <span class="pin-close">×</span>
              </div>
              <div class="pin-body">
                <span class="pin-bar w60"></span>
                <span class="pin-bar w80"></span>
                <span class="pin-bar w45"></span>
              </div>
            </div>

            <div class="ocr-card">
              <div class="ocr-title">提取文字</div>
              <div class="ocr-line mono">ToAS工具箱</div>
              <div class="ocr-line mono">一键截图 · 自动识别</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.screenshot {
  background: var(--bg);
}

.hl {
  color: var(--primary);
}

.shot-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  gap: 48px;
  align-items: center;
}

.shot-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.shot-copy .section-lead {
  max-width: 460px;
  font-size: 14px;
  line-height: 1.8;
}

.shot-points {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}

.shot-point {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
}

.point-index {
  flex: none;
  padding-top: 2px;
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
}

.shot-point h3 {
  font-size: 13.5px;
  font-weight: 600;
  margin-bottom: 3px;
}

.shot-point p {
  color: var(--text-3);
  font-size: 12px;
  line-height: 1.65;
}

.scene {
  overflow: hidden;
  padding: 0;
  box-shadow: var(--shadow-lg);
}

.scene-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-soft);
}

.scene-dots {
  display: inline-flex;
  gap: 5px;
}

.scene-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #e2e8f0;
}

.scene-title {
  color: var(--text-2);
  font-size: 12px;
}

.scene-shortcut {
  margin-left: auto;
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: #fff;
  color: var(--text-3);
  font-size: 11px;
}

.scene-canvas {
  position: relative;
  height: 364px;
  overflow: hidden;
  background:
    radial-gradient(circle at 18% 20%, rgba(47, 111, 237, 0.08), transparent 42%),
    linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%);
}

.mock-window {
  position: absolute;
  inset: 28px 26px 42px;
  display: flex;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.85);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.06);
  overflow: hidden;
}

.mock-side {
  width: 52px;
  padding: 14px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  border-right: 1px solid var(--border);
  background: rgba(248, 250, 252, 0.9);
}

.mock-side i {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: #e2e8f0;
}

.mock-side i.on {
  background: rgba(47, 111, 237, 0.45);
}

.mock-main {
  flex: 1;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mock-line {
  height: 8px;
  border-radius: 999px;
  background: #e5eaf1;
}

.mock-line.w40 { width: 40%; }
.mock-line.w70 { width: 70%; }
.mock-line.w55 { width: 55%; }
.mock-line.w80 { width: 80%; }

.mock-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 4px;
}

.mock-tile {
  height: 72px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.mock-tile span {
  width: 42%;
  height: 7px;
  border-radius: 999px;
  background: #e2e8f0;
}

.mock-tile b {
  width: 66%;
  height: 14px;
  border-radius: 5px;
  background: rgba(47, 111, 237, 0.16);
}

.shot-selection {
  position: absolute;
  left: 12%;
  top: 11%;
  width: 60%;
  height: 54%;
  border: 2px solid var(--primary);
  border-radius: 3px;
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.12);
  opacity: 0;
}

.active .shot-selection {
  animation: shot-select 1.35s var(--ease-out) both;
}

@keyframes shot-select {
  0% { width: 0; height: 0; opacity: 0; }
  12% { opacity: 1; }
  65%, 100% { width: 60%; height: 54%; opacity: 1; }
}

.selection-size {
  position: absolute;
  left: 6px;
  top: -25px;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--primary);
  color: #fff;
  font-size: 10.5px;
  white-space: nowrap;
  opacity: 0;
}

.active .selection-size {
  animation: shot-fade 0.4s var(--ease-out) 0.85s both;
}

.handle {
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1px solid var(--primary);
  border-radius: 1px;
  background: #fff;
}

.handle.tl { left: -4px; top: -4px; }
.handle.tr { right: -4px; top: -4px; }
.handle.bl { left: -4px; bottom: -4px; }
.handle.br { right: -4px; bottom: -4px; }

.shot-toolbar {
  position: absolute;
  left: 12%;
  top: calc(11% + 54% + 12px);
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
  opacity: 0;
}

.active .shot-toolbar {
  animation: shot-fade 0.5s var(--ease-out) 0.9s both;
}

.tool-btn {
  padding: 5px 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-2);
  font-size: 11px;
  cursor: default;
}

.tool-btn.primary {
  background: var(--primary);
  color: #fff;
}

.toolbar-cancel {
  padding: 0 5px;
  color: var(--text-3);
  font-size: 10px;
}

.pin-float {
  position: absolute;
  right: 5%;
  bottom: 8%;
  width: 34%;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
  overflow: hidden;
  opacity: 0;
}

.active .pin-float {
  animation: shot-pop 0.55s var(--ease-out) 1.5s both;
}

.pin-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  background: var(--primary);
  color: #fff;
  font-size: 10.5px;
}

.pin-close {
  opacity: 0.7;
  font-size: 12px;
  line-height: 1;
}

.pin-body {
  padding: 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  background: #f8fafc;
}

.pin-bar {
  height: 7px;
  border-radius: 999px;
  background: #dbe4f0;
}

.pin-bar.w60 { width: 60%; }
.pin-bar.w80 { width: 80%; }
.pin-bar.w45 { width: 45%; }

.ocr-card {
  position: absolute;
  right: 5%;
  top: 10%;
  width: 30%;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.1);
  opacity: 0;
}

.active .ocr-card {
  animation: shot-pop 0.5s var(--ease-out) 1.9s both;
}

.ocr-title {
  margin-bottom: 5px;
  color: var(--text-3);
  font-size: 10px;
}

.ocr-line {
  padding: 3px 5px;
  border-radius: 4px;
  background: rgba(22, 163, 74, 0.08);
  color: #15803d;
  font-size: 10px;
  line-height: 1.5;
  white-space: nowrap;
}

.ocr-line + .ocr-line {
  margin-top: 4px;
}

@keyframes shot-fade {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
}

@keyframes shot-pop {
  from { opacity: 0; transform: translateY(8px) scale(0.96); }
  to { opacity: 1; transform: none; }
}

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 560ms cubic-bezier(0.22, 1, 0.36, 1), transform 560ms cubic-bezier(0.22, 1, 0.36, 1);
  transition-delay: var(--d, 0ms);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

@media (max-width: 900px) {
  .shot-grid {
    grid-template-columns: 1fr;
    gap: 24px;
  }

  .scene-canvas {
    height: 320px;
  }
}

@media (max-width: 620px) {
  .shot-points {
    grid-template-columns: 1fr;
  }

  .shot-visual {
    display: none;
  }
}

@media (max-width: 480px) {
  .shot-copy {
    gap: 8px;
  }

  .shot-copy .section-lead {
    font-size: 13px;
  }

  .shot-points {
    gap: 8px;
  }

  .shot-point {
    padding: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shot-selection,
  .selection-size,
  .shot-toolbar,
  .pin-float,
  .ocr-card {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
</style>
