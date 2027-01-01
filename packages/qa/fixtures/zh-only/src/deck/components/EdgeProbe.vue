<script setup lang="ts">
import { onMounted, ref } from 'vue'

const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
const probeCase = params.get('case') ?? ''
const spinEl = ref<HTMLElement>()

onMounted(() => {
  if (probeCase === 'infinite-animation' && spinEl.value) {
    spinEl.value.animate(
      [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
      { duration: 1200, iterations: Infinity },
    )
  }
  if (probeCase === 'runtime-error') {
    setTimeout(() => {
      throw new Error('QA negative test forced pageerror')
    }, 0)
  }
  if (probeCase === 'broken-smoke') {
    window.addEventListener('keydown', (event) => {
      if (event.key === 'o') {
        event.stopImmediatePropagation()
        event.preventDefault()
      }
    }, true)
  }
  if (probeCase === 'broken-language-menu') {
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.target as HTMLElement | null)?.classList?.contains('language-picker__trigger')) {
        event.stopImmediatePropagation()
        event.preventDefault()
      }
    }, true)
  }
  if (probeCase === 'broken-image-preview') {
    window.addEventListener('click', (event) => {
      const target = event.target as Element | null
      if (target?.closest?.('button[aria-haspopup="dialog"]')) {
        event.stopImmediatePropagation()
        event.preventDefault()
      }
    }, true)
  }
  if (probeCase === 'broken-touch-swipe') {
    for (const type of ['touchstart', 'touchend']) {
      window.addEventListener(type, (event) => {
        event.stopImmediatePropagation()
      }, true)
    }
  }
})
</script>

<template>
  <div v-if="probeCase === 'overflow'" class="edge-overflow-box">超大内容块用于制造画布溢出</div>
  <div v-if="probeCase === 'infinite-animation'" ref="spinEl" class="edge-spin-box">∞</div>
  <div v-if="probeCase === 'reduced-motion-hidden'">
    <p class="edge-rm-text">Reduced Motion Must Stay Visible</p>
    <p class="edge-rm-ignored" data-qa-ignore>Intentional Interactive Hint</p>
  </div>
  <button v-if="probeCase === 'fake-overview'" class="overview-fake-button custom-overview-entry" type="button">页面内普通 overview 样式按钮</button>
  <ul v-if="probeCase === 'leftover-language-option'" aria-hidden="true">
    <li class="language-picker__option" data-locale="qa-leftover">DOM 中残留的 option 节点</li>
  </ul>
  <img v-if="probeCase === 'remote-image'" class="edge-remote-img" src="https://example.invalid/qa-remote-image.png" alt="远程测试图" />
  <div v-if="probeCase === 'typography-bad'" class="edge-typo-group">
    <p class="edge-typo-weight">Forbidden Weight Text</p>
    <p class="edge-typo-size">Tiny Body Text</p>
    <div class="edge-typo-dup"><span class="edge-typo-inner">Nested Same Text</span></div>
    <p class="edge-typo-except">Allowed Small Label</p>
    <p class="edge-typo-hidden" style="display: none;">Hidden Tiny Text</p>
  </div>
  <div v-if="probeCase === 'probe-shift' || probeCase === 'probe-baseline'" class="edge-probe-group">
    <div class="edge-probe-anchor">锚点标签</div>
    <div class="edge-probe-box" :class="{ 'edge-probe-box--shifted': probeCase === 'probe-shift' }">被测布局块</div>
  </div>
</template>

<style scoped>
.edge-overflow-box {
  flex: none;
  width: 2600px;
  height: 2400px;
  font-size: 32px;
  background: var(--surface-accent);
}

.edge-spin-box {
  display: grid;
  width: 56px;
  height: 56px;
  place-items: center;
  border-radius: 50%;
  background: var(--accent);
  color: var(--on-dark);
  animation: edge-spin 1.2s linear infinite;
}

@keyframes edge-spin {
  to { transform: rotate(360deg); }
}

.edge-rm-text {
  font-size: 32px;
  font-weight: 700;
}

@media (prefers-reduced-motion: reduce) {
  .edge-rm-text { opacity: 0; }
  .edge-rm-ignored { opacity: 0; }
}

.edge-typo-weight { font-size: 26px; font-weight: 500; }
.edge-typo-size { font-size: 13px; font-weight: 400; }
.edge-typo-dup, .edge-typo-inner { font-size: 12px; font-weight: 400; }
.edge-typo-except { font-size: 12px; font-weight: 600; }
.edge-probe-group { margin-top: 12px; }
.edge-probe-anchor { font-size: 22px; line-height: 30px; }
.edge-probe-box { margin-top: 12px; font-size: 22px; line-height: 30px; }
.edge-probe-box--shifted { margin-top: 37px; }
</style>
