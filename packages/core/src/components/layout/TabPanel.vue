<script setup lang="ts">
import { computed, inject, ref, useId, watch } from 'vue'
import { slideContextKey } from '../../runtime/slideContext'
import {
  buildTabInteractionKey,
  resolveControlledTabId,
  slideInteractionKey,
} from '../../runtime/slideInteraction'

export interface TabPanelItem {
  id: string
  label: string
}

const props = withDefaults(defineProps<{
  items: TabPanelItem[]
  defaultActive?: string
  ariaLabel?: string
  activeId?: string
  tabGroupKey?: string
}>(), {
  defaultActive: '',
  ariaLabel: '',
  activeId: undefined,
  tabGroupKey: '',
})

const emit = defineEmits<{
  'update:activeId': [id: string]
}>()

const uid = useId()
const slideContext = inject(slideContextKey, null)
const interactionStore = inject(slideInteractionKey, null)
const allocatedGroupKey = slideContext?.allocateTabGroupKey ? slideContext.allocateTabGroupKey() : 'default'
const storeKey = computed(() => (
  slideContext?.slideId
    ? buildTabInteractionKey(slideContext.slideId, props.tabGroupKey || allocatedGroupKey)
    : ''
))
const defaultActiveId = () => (props.items.some((item) => item.id === props.defaultActive)
  ? props.defaultActive
  : props.items[0]?.id ?? '')
const initialActive = resolveControlledTabId(props.activeId, props.items) ?? defaultActiveId()
const currentActiveId = ref(initialActive)

const applyTabSelection = (id: string, fromStore = false) => {
  if (!props.items.some((item) => item.id === id)) return
  if (currentActiveId.value !== id) {
    currentActiveId.value = id
    emit('update:activeId', id)
  }
  if (!fromStore && interactionStore && storeKey.value) {
    interactionStore.setActiveTab(storeKey.value, id)
  }
}

watch(() => props.activeId, (value) => {
  const controlled = resolveControlledTabId(value, props.items)
  if (controlled) applyTabSelection(controlled)
})

watch(() => (storeKey.value && interactionStore ? interactionStore.activeTabs[storeKey.value] : undefined), (value) => {
  if (typeof value === 'string') applyTabSelection(value, true)
})

watch(() => props.items.map((item) => item.id), () => {
  if (props.items.some((item) => item.id === currentActiveId.value)) return
  const controlled = resolveControlledTabId(props.activeId, props.items)
  currentActiveId.value = controlled ?? defaultActiveId()
})

const tabId = (id: string) => `tab-panel-${uid}-${id}-tab`
const panelId = (id: string) => `tab-panel-${uid}-${id}-panel`
</script>

<template>
  <div class="tab-panel">
    <div
      class="tab-panel__tabs"
      role="tablist"
      :aria-label="ariaLabel || undefined"
    >
      <button
        v-for="item in items"
        :id="tabId(item.id)"
        :key="item.id"
        class="tab-panel__tab"
        :class="{ 'tab-panel__tab--active': currentActiveId === item.id }"
        type="button"
        role="tab"
        :aria-selected="currentActiveId === item.id"
        :aria-controls="panelId(item.id)"
        @click="applyTabSelection(item.id)"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="tab-panel__content">
      <div
        v-for="item in items"
        v-show="currentActiveId === item.id"
        :id="panelId(item.id)"
        :key="item.id"
        class="tab-panel__panel"
        role="tabpanel"
        :aria-labelledby="tabId(item.id)"
        :tabindex="currentActiveId === item.id ? 0 : -1"
      >
        <slot :name="item.id" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-panel {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 24px;
}

.tab-panel__tabs {
  display: flex;
  flex: none;
  max-width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  border-bottom: 1px solid var(--line);
  gap: 12px;
}

.tab-panel__tab {
  flex: none;
  margin-bottom: -1px;
  padding: 14px 26px;
  border-bottom: 3px solid transparent;
  border-radius: var(--radius-control) var(--radius-control) 0 0;
  color: var(--ink-muted);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}

.tab-panel__tab:hover {
  color: var(--accent);
  background: var(--surface-accent);
}

.tab-panel__tab--active {
  border-bottom-color: var(--accent);
  color: var(--accent);
  background: var(--surface-accent);
}

.tab-panel__content {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
}

.tab-panel__panel {
  width: 100%;
  min-width: 0;
  min-height: 0;
}

.tab-panel__panel:focus-visible {
  border-radius: var(--radius-control);
}
</style>
