<script setup lang="ts">
import { BulletList, Callout, CodeBlock, Slide, Stack, TwoColumn, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const checks = computed(() => tm<string[]>('checks'))

const sampleCode = `export async function syncOrders(batch: Order[]) {
  const validated = await validateBatch(batch)

  for (const order of validated.items) {
    if (!order.idempotencyKey) {
      throw new SyncError('MISSING_IDEMPOTENCY_KEY')
    }
    await orderRepo.upsert(order, { atomic: true })
  }

  logger.info('batch.synced', { count: validated.items.length })
  return { synced: validated.items.length }
}`
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    :footer="t('footer')"
    footer-right="Engineering Blueprint"
  >
    <TwoColumn ratio="7fr 5fr" :gap="32" align="start">
      <template #left>
        <CodeBlock
          :code="sampleCode"
          language="ts"
          :caption="t('caption')"
          :highlight-lines="[5, 8]"
          show-line-numbers
        />
      </template>
      <template #right>
        <Stack :gap="20">
          <BulletList :items="checks" ordered />
        </Stack>
      </template>
    </TwoColumn>
    <Callout :title="t('conclusionLabel')">{{ t('conclusion') }}</Callout>
  </Slide>
</template>
