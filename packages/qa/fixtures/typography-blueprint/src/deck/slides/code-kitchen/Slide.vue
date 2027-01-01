<script setup lang="ts">
import { CodeBlock, CodeDiff, ConfigBlock, Slide, TerminalBlock, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const diffText = `export const scale = 1
- const width = 1280
+ const width = fitViewport()
return width`
const blockCode = `const token = readToken()
if (!token) throw new Error('missing')
return verify(token)`
</script>

<template>
  <Slide :title="t('title')" :eyebrow="t('section')" :duration="t('duration')" content-align="start">
    <div class="fixture-grid">
      <CodeDiff :lines="diffText" language="ts" caption="auth.ts · diff" old-label="Before" new-label="After" :syntax="false" />
      <CodeBlock :code="blockCode" language="ts" caption="token.ts" :show-line-numbers="true" />
      <TerminalBlock
        title="Terminal · build"
        prompt="$"
        :show-exit-code="true"
        :entries="[
          { cwd: '~/app', command: 'npm run build', output: 'built in 1.4s', status: 'success', exitCode: 0 },
        ]"
      />
      <ConfigBlock
        format="yaml"
        caption="服务配置 config.yaml"
        :entries="[
          { key: 'region', value: 'cn-north-1', description: '部署区域与可用区' },
          { key: 'token', value: 'secret-value', sensitive: true, description: '访问令牌' },
        ]"
      />
    </div>
  </Slide>
</template>

<style scoped>
.fixture-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  align-items: start;
}
</style>
