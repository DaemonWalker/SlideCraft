<script setup lang="ts">
import { computed } from 'vue'
import { FileSearch, GitBranch, ShieldCheck } from '@lucide/vue'
import Slide from '../../../../core/Slide.vue'
import Grid from '../../../../components/layout/Grid.vue'
import Card from '../../../../components/content/Card.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

interface TaskItem {
  badge: string
  title: string
  description: string
  goal: string
}

const { t, tm } = useSlideI18n()
const tasks = computed(() => tm<TaskItem[]>('tasks'))
const icons = [FileSearch, GitBranch, ShieldCheck]
</script>

<template>
  <Slide
    density="low"
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    :footer="t('footer')"
    footer-right="Engineering Blueprint"
  >
    <Grid :columns="3" :gap="24">
      <Card v-for="(task, index) in tasks" :key="task.title" :title="task.title">
        <div class="task-head">
          <span class="bp-icon bp-icon--accent" aria-hidden="true">
            <component :is="icons[index % icons.length]" />
          </span>
          <span class="bp-number">{{ task.badge }}</span>
        </div>
        <p>{{ task.description }}</p>
        <p class="task-goal">{{ task.goal }}</p>
      </Card>
    </Grid>
    <Callout :title="t('conclusionLabel')" tone="warning">{{ t('conclusion') }}</Callout>
  </Slide>
</template>

<style scoped>
.task-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.task-goal {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
  color: var(--ink);
  font-weight: 600;
}
</style>
