<script setup lang="ts">
import { CodeBlock, CodeDiff, ConfigBlock, Slide, Stack, TerminalBlock, TwoColumn, useSlideI18n } from '@slidecraft/core'
import type { ConfigEntry, DiffLine, TerminalEntry } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const code = `async function loadUser(id: string) {
  const response = await fetch(\`/api/users/\${id}\`)
  const user = await response.json()
  console.log(user)
  return user
}`
const diffLines: DiffLine[] = [
  { content: 'async function loadUser(id: string) {' },
  { content: '  const response = await fetch(`/api/users/${id}`)' },
  { content: '  const user = await response.json()' },
  { type: 'removed', content: '  console.log(user)' },
  { type: 'added', content: "  logger.debug('User loaded', { id })" },
  { content: '  return user' },
  { content: '}' },
]
const terminalEntries: TerminalEntry[] = [
  { command: 'npm test', output: '✓ 24 tests passed', status: 'success', exitCode: 0 },
  { command: 'npm run build:offline', output: '✓ built in 1.2s\n→ dist/index.html', status: 'success', exitCode: 0 },
]
const configEntries = computed(() => tm<ConfigEntry[]>('configEntries'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
    content-align="start"
  >
    <TwoColumn ratio="1.08fr 0.92fr" :gap="32" align="start">
      <template #left>
        <Stack :gap="16">
          <CodeBlock
            :code="code"
            language="typescript"
            caption="src/services/user.ts"
            :show-line-numbers="true"
            :highlight-lines="[2, 3]"
            :error-lines="[4]"
          />
          <CodeDiff :lines="diffLines" language="typescript" caption="user.ts" old-label="Before" new-label="After" />
        </Stack>
      </template>
      <template #right>
        <Stack :gap="16">
          <TerminalBlock :entries="terminalEntries" title="PowerShell" :show-exit-code="true" />
          <ConfigBlock :entries="configEntries" format="env" :caption="t('configCaption')" />
        </Stack>
      </template>
    </TwoColumn>
  </Slide>
</template>
