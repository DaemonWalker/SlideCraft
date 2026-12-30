import { computed, ref } from 'vue'
import type { ComputedRef } from 'vue'
import type { ComponentCatalogItem } from '../catalog'

export function useExampleFlowPreview(selected: ComputedRef<ComponentCatalogItem>) {
  const exampleFlowVariants = ['unified', 'panels'] as const
  const exampleFlowDirections = ['horizontal', 'vertical'] as const
  const exampleFlowVariant = ref<(typeof exampleFlowVariants)[number]>('unified')
  const exampleFlowDirection = ref<(typeof exampleFlowDirections)[number]>('horizontal')
  const exampleFlowShowInput = ref(true)
  const exampleFlowShowArrows = ref(true)

  const usageCode = computed(() => {
    if (selected.value.id !== 'example-flow') return selected.value.code
    const direction = exampleFlowDirection.value === 'vertical' ? '\n  direction="vertical"' : ''
    const arrows = exampleFlowVariant.value === 'unified' && !exampleFlowShowArrows.value
      ? '\n  :show-arrows="false"'
      : ''
    const input = exampleFlowShowInput.value
      ? '\n  :input-code="input"\n  input-language="json"\n  input-caption="Input"'
      : ''
    return selected.value.code.replace(
      '<ExampleFlow\n',
      `<ExampleFlow\n  variant="${exampleFlowVariant.value}"${direction}${arrows}${input}\n`,
    )
  })

  return {
    exampleFlowVariants,
    exampleFlowDirections,
    exampleFlowVariant,
    exampleFlowDirection,
    exampleFlowShowInput,
    exampleFlowShowArrows,
    usageCode,
  }
}
