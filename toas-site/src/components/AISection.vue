<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  {
    no: '01',
    title: '多对话与独立模型',
    desc: '默认模型配置 + 每个对话独立 API、模型、上下文长度与提示词，支持拖拽排序。'
  },
  {
    no: '02',
    title: '文档与图片提问',
    desc: '直接上传图片、PDF、Word、PPT、Excel、ZIP 与文本文件，自动提取内容交给模型。'
  },
  {
    no: '03',
    title: '直接生成文件',
    desc: '让 AI 生成 Word、Markdown、TXT、HTML 等文件，自动保存到指定目录并一键打开。'
  },
  {
    no: '04',
    title: '本地持久化',
    desc: '模型配置、对话上下文与附件记录写入 ai.ryiod，支持自定义数据目录与本地保存。'
  }
]
</script>

<template>
  <section class="fp-section ai-helper" :class="{ active }">
    <div class="fp-inner ai-layout">
      <div class="ai-copy">
        <span class="eyebrow reveal">AI 助手</span>
        <h2 class="section-title reveal" style="--d: 60ms">
          对话、解析文档，
          <span class="hl">还能直接生成文件</span>
        </h2>
        <p class="section-lead reveal" style="--d: 110ms">
          内置 AI 对话页面，兼容 OpenAI 接口。支持多对话、独立模型配置、图片与 PDF / Office / ZIP 文件提问，也能直接生成并保存文档。
        </p>

        <ul class="ai-points">
          <li
            v-for="(point, index) in points"
            :key="point.no"
            class="ai-point reveal"
            :style="{ '--d': `${160 + index * 55}ms` }"
          >
            <span class="ai-point-no">{{ point.no }}</span>
            <div>
              <h3>{{ point.title }}</h3>
              <p>{{ point.desc }}</p>
            </div>
          </li>
        </ul>
      </div>

      <div class="ai-visual reveal" style="--d: 180ms">
        <div class="ai-window">
          <div class="ai-window-bar">
            <div class="ai-window-dots"><i></i><i></i><i></i></div>
            <span class="ai-window-title">AI 助手</span>
            <span class="ai-model-pill">deepseek-chat</span>
          </div>

          <div class="ai-window-body">
            <aside class="ai-mini-side">
              <div class="ai-side-head">
                <span>对话</span>
                <b>+ 新建</b>
              </div>
              <div class="ai-mini-conv active">
                <i class="grip"></i>
                <div>
                  <strong>年度注册审批表</strong>
                  <small>deepseek-chat</small>
                </div>
              </div>
              <div class="ai-mini-conv">
                <i class="grip"></i>
                <div>
                  <strong>论文资料整理</strong>
                  <small>默认模型</small>
                </div>
              </div>
              <div class="ai-mini-conv">
                <i class="grip"></i>
                <div>
                  <strong>周报生成</strong>
                  <small>默认模型</small>
                </div>
              </div>
            </aside>

            <div class="ai-mini-chat">
              <div class="ai-mini-head">
                <div>
                  <strong>年度注册审批表</strong>
                  <span>独立配置 · 128K 上下文</span>
                </div>
                <em>配置独立对话模型</em>
              </div>

              <div class="ai-mini-messages">
                <div class="ai-bubble user">
                  <div class="ai-files">
                    <span class="ai-file-chip">PPTX 材料.pptx</span>
                    <span class="ai-file-chip">PDF 审批表.pdf</span>
                  </div>
                  <p>根据附件整理内容，生成一份年度注册审批表并导出 Word。</p>
                </div>

                <div class="ai-bubble bot">
                  <p class="ai-bot-title">已根据材料生成 Word 文档</p>
                  <table class="ai-mini-table">
                    <thead>
                      <tr><th>项目</th><th>内容</th></tr>
                    </thead>
                    <tbody>
                      <tr><td>名称</td><td>协会</td></tr>
                      <tr><td>单位</td><td>某单位</td></tr>
                    </tbody>
                  </table>
                  <div class="ai-generated-file">
                    <span class="docx">W</span>
                    <div>
                      <strong>年度注册审批表.docx</strong>
                      <small>已保存到 下载/aigen</small>
                    </div>
                    <b>打开</b>
                  </div>
                </div>
              </div>

              <div class="ai-mini-composer">
                <div class="ai-mini-tools">
                  <span class="ai-mini-attach">附件</span>
                  <span class="ai-mini-chip">PDF 审批表.pdf</span>
                  <span class="ai-mini-chip">PPTX 材料.pptx</span>
                </div>
                <div class="ai-mini-input">
                  <span>继续提问，或让 AI 修改并重新生成…</span>
                  <b>发送</b>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="ai-float-badge">
          <span class="dot"></span>
          ai.ryiod · 配置与上下文本地保存
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ai-helper {
  background:
    radial-gradient(720px 420px at 82% 46%, rgba(47, 111, 237, 0.09), transparent 68%),
    var(--bg);
}

.ai-layout {
  display: grid;
  grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.34fr);
  gap: 44px;
  align-items: center;
}

.ai-copy {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ai-copy .eyebrow {
  margin-bottom: 0;
}

.ai-copy .section-title {
  font-size: clamp(24px, 2.8vw, 34px);
}

.ai-copy .section-lead {
  max-width: 430px;
  line-height: 1.75;
}

.hl {
  display: inline-block;
  margin-top: 4px;
  padding: 0 8px;
  border-radius: 8px;
  color: var(--primary);
  background: var(--primary-soft);
}

.ai-points {
  display: grid;
  gap: 10px;
  margin-top: 8px;
}

.ai-point {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.82);
  box-shadow: var(--shadow);
}

.ai-point-no {
  flex: none;
  margin-top: 1px;
  color: var(--primary);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 700;
}

.ai-point h3 {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}

.ai-point p {
  margin-top: 2px;
  color: var(--text-2);
  font-size: 11.5px;
  line-height: 1.62;
}

.ai-visual {
  position: relative;
  min-width: 0;
}

.ai-window {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--panel);
  box-shadow: 0 20px 48px rgba(16, 24, 40, 0.12);
}

.ai-window-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, #fafbfc, #ffffff);
}

.ai-window-dots {
  display: inline-flex;
  gap: 5px;
}

.ai-window-dots i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e5e7eb;
}

.ai-window-dots i:nth-child(1) { background: #fca5a5; }
.ai-window-dots i:nth-child(2) { background: #fcd34d; }
.ai-window-dots i:nth-child(3) { background: #86efac; }

.ai-window-title {
  font-size: 12px;
  font-weight: 600;
}

.ai-model-pill {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
}

.ai-window-body {
  display: grid;
  grid-template-columns: 138px minmax(0, 1fr);
  min-height: 342px;
}

.ai-mini-side {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 8px;
  border-right: 1px solid var(--border);
  background: #fafbfc;
}

.ai-side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 3px 5px;
  color: var(--text-3);
  font-size: 10px;
}

.ai-side-head b {
  color: var(--primary);
  font-weight: 600;
}

.ai-mini-conv {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  padding: 7px 6px;
  border: 1px solid transparent;
  border-radius: 8px;
}

.ai-mini-conv.active {
  border-color: rgba(47, 111, 237, 0.22);
  background: #fff;
  box-shadow: 0 1px 3px rgba(16, 24, 40, 0.05);
}

.ai-mini-conv .grip {
  width: 6px;
  height: 12px;
  margin-top: 2px;
  border-radius: 2px;
  background-image: radial-gradient(#cbd5e1 1px, transparent 1px);
  background-size: 3px 3px;
}

.ai-mini-conv div {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ai-mini-conv strong {
  overflow: hidden;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-mini-conv small {
  overflow: hidden;
  color: var(--text-3);
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-mini-chat {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fff;
}

.ai-mini-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 11px;
  border-bottom: 1px solid var(--border);
}

.ai-mini-head div {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ai-mini-head strong {
  overflow: hidden;
  font-size: 11.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-mini-head span {
  color: var(--text-3);
  font-size: 9px;
}

.ai-mini-head em {
  flex: none;
  padding: 3px 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff;
  color: var(--text-2);
  font-size: 9px;
  font-style: normal;
}

.ai-mini-messages {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  background: linear-gradient(180deg, #fafbfc, #fff);
}

.ai-bubble {
  max-width: 88%;
  padding: 7px 9px;
  border-radius: 10px;
  font-size: 10.5px;
  line-height: 1.55;
}

.ai-bubble.user {
  align-self: flex-end;
  border-top-right-radius: 3px;
  background: linear-gradient(135deg, #2f6fed, #4d86f7);
  color: #fff;
}

.ai-files {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}

.ai-file-chip {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.2);
  font-size: 8.5px;
}

.ai-bubble.bot {
  align-self: flex-start;
  border: 1px solid var(--border);
  border-top-left-radius: 3px;
  background: #fff;
  color: var(--text);
}

.ai-bot-title {
  margin-bottom: 5px;
  font-weight: 600;
}

.ai-mini-table {
  width: 100%;
  margin-bottom: 6px;
  border-collapse: collapse;
  font-size: 8.5px;
  line-height: 1.45;
}

.ai-mini-table th,
.ai-mini-table td {
  padding: 3px 5px;
  border: 1px solid var(--border);
  text-align: left;
}

.ai-mini-table th {
  background: var(--bg-soft);
  font-weight: 600;
}

.ai-generated-file {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
}

.ai-generated-file .docx {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  flex: none;
  border-radius: 5px;
  background: #2b579a;
  color: #fff;
  font-size: 9px;
  font-weight: 700;
}

.ai-generated-file div {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.ai-generated-file strong {
  overflow: hidden;
  font-size: 8.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-generated-file small {
  color: var(--text-3);
  font-size: 8px;
}

.ai-generated-file b {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 8px;
  font-weight: 600;
}

.ai-mini-composer {
  margin: 0 10px 10px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 2px 7px rgba(16, 24, 40, 0.04);
}

.ai-mini-tools {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 5px;
  overflow: hidden;
}

.ai-mini-attach {
  flex: none;
  padding: 1px 5px;
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text-2);
  font-size: 8.5px;
}

.ai-mini-chip {
  overflow: hidden;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--bg-soft);
  color: var(--text-2);
  font-size: 8px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-mini-input {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 5px 4px 6px;
  border-radius: 6px;
  background: var(--bg-soft);
  color: var(--text-3);
  font-size: 9px;
}

.ai-mini-input span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-mini-input b {
  flex: none;
  padding: 3px 7px;
  border-radius: 5px;
  background: var(--primary);
  color: #fff;
  font-size: 8.5px;
  font-weight: 600;
}

.ai-float-badge {
  position: absolute;
  right: 14px;
  bottom: -14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #fff;
  color: var(--text-2);
  font-size: 10px;
  box-shadow: 0 8px 20px rgba(16, 24, 40, 0.1);
}

.ai-float-badge .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.reveal {
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 520ms var(--ease-out) var(--d, 0ms), transform 520ms var(--ease-out) var(--d, 0ms);
}

.ai-helper.active .reveal {
  opacity: 1;
  transform: none;
}

@media (max-width: 1040px) {
  .ai-layout {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 26px;
  }

  .ai-window-body {
    grid-template-columns: 112px minmax(0, 1fr);
  }
}

@media (max-width: 860px) {
  .ai-layout {
    grid-template-columns: 1fr;
  }

  .ai-copy .section-lead {
    max-width: none;
  }

  .ai-points {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ai-window-body {
    min-height: 300px;
  }

  .ai-mini-side {
    display: none;
  }

  .ai-window-body {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .ai-points {
    grid-template-columns: 1fr;
  }

  .ai-visual {
    display: none;
  }
}

@media (max-width: 480px) {
  .ai-copy {
    gap: 8px;
  }

  .ai-points {
    gap: 8px;
  }

  .ai-point {
    padding: 9px 10px;
  }

  .ai-point h3 {
    font-size: 12.5px;
  }

  .ai-point p {
    font-size: 11px;
  }
}
</style>
