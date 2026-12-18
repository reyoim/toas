<script>
export default {
  name: 'CommandField',
  inheritAttrs: false,
  props: {
    modelValue: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
    plain: { type: Boolean, default: false }
  },
  emits: ['update:modelValue', 'input'],
  methods: {
    focus() {
      this.$refs.input?.focus()
    },
    focusAt(position) {
      const input = this.$refs.input
      if (!input) return
      input.focus()
      const pos = Number.isInteger(position) ? Math.max(0, Math.min(input.value.length, position)) : input.value.length
      try {
        input.setSelectionRange(pos, pos)
      } catch {
        // 输入框未挂载或类型不支持选区时忽略
      }
    },
    onInput(event) {
      this.$emit('update:modelValue', event.target.value)
      this.$emit('input', event)
    }
  }
}
</script>

<template>
  <input
    ref="input"
    v-bind="$attrs"
    class="command-field"
    :class="{ input: !plain, plain }"
    :value="modelValue"
    :disabled="disabled"
    spellcheck="false"
    autocomplete="off"
    @input="onInput"
  />
</template>

<style scoped>
.command-field {
  min-width: 0;
}

.command-field.plain {
  flex: 1;
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  color: inherit;
}

.command-field.plain:disabled {
  color: var(--text-3);
}
</style>
