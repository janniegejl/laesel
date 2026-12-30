<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { formatDate } from '../../logic/dates'
import type { ImportPlan, RecordName } from '../../logic/importPlan'
import { hasNews, leftOutCount } from '../../logic/importView'
import { account } from '../../texts/account'
import { copy } from '../../texts/copy'
import AppButton from '../atoms/AppButton.vue'
import RecordList from '../molecules/RecordList.vue'

// What is in a copy, before she says yes, and what became of it afterwards.
const props = defineProps<{
  plan: ImportPlan
  /** When it is done. */
  result?: { saved: number; refused: readonly RecordName[]; alreadyThere: readonly RecordName[] }
}>()
const emit = defineEmits<{ confirm: []; close: [] }>()

const texts = account.copy
const leftOut = computed(() => leftOutCount(props.plan))
const canSave = computed(() => !props.result && hasNews(props.plan))

const before = computed(() => {
  const { savedOn, newBooks, newDogEars, skipped, importsGoals, unknownParts } = props.plan
  const records = newBooks.length + newDogEars.length
  const nothing = leftOut.value > 0 ? texts.nothingNew : texts.allThere
  return {
    title: canSave.value ? texts.askTitle : texts.nothingTitle,
    lines: [
      savedOn && texts.from(formatDate(savedOn)),
      !canSave.value && nothing,
      records > 0 && texts.missing(copy.records(newBooks.length, newDogEars.length)),
      importsGoals && copy.importsGoals,
      unknownParts !== null && copy.importsUnknownParts,
      canSave.value && (skipped > 0 ? copy.skipped(skipped) : texts.untouched),
      leftOut.value > 0 && texts.notAlong(leftOut.value),
    ].filter((line): line is string => Boolean(line)),
  }
})
const after = computed(() => {
  const { saved = 0, refused = [], alreadyThere = [] } = props.result ?? {}
  const missed = refused.length + alreadyThere.length
  const isPartly = missed + leftOut.value > 0
  return {
    title: isPartly ? texts.partlyTitle : texts.doneTitle,
    lines: [
      texts.savedCount(saved),
      props.plan.skipped > 0 && texts.wasThere(props.plan.skipped),
      isPartly && texts.keepFile,
    ].filter((line): line is string => Boolean(line)),
  }
})
const summary = computed(() => (props.result ? after.value : before.value))

/** What stays only in the file comes first. */
const lists = computed(() => {
  const { refused = [], alreadyThere = [] } = props.result ?? {}
  const { rejected, differing, setAside } = props.plan
  return [
    { title: copy.refusedTitle, help: copy.refusedHelp, rows: copy.recordRows(refused), total: refused.length },
    {
      title: copy.alreadyThereTitle,
      help: copy.alreadyThereHelp,
      rows: copy.recordRows(alreadyThere),
      total: alreadyThere.length,
    },
    { title: copy.rejectedTitle, help: copy.rejectedHelp, rows: copy.rejectedRows(rejected), total: rejected.length },
    { title: copy.differingTitle, help: copy.differingHelp, rows: copy.recordRows(differing), total: differing.length },
    // These come along, so they are no news afterwards.
    {
      title: copy.setAsideTitle,
      help: copy.setAsideHelp,
      rows: props.result ? [] : copy.setAsideRows(setAside),
      total: setAside.length,
    },
  ].filter(({ rows }) => rows.length > 0)
})

const heading = useTemplateRef('heading')
defineExpose({ focus: () => heading.value?.focus() })
</script>

<template>
  <div class="copy-report">
    <h3 ref="heading" tabindex="-1">{{ summary.title }}</h3>
    <p v-for="line in summary.lines" :key="line">{{ line }}</p>
    <p v-for="part in plan.leftOut" :key="part">{{ copy.leftOut[part] }}</p>
    <!-- Before the lists, which can be long. -->
    <div class="choices">
      <template v-if="canSave">
        <AppButton variant="ghost" @click="emit('close')">{{ texts.cancel }}</AppButton>
        <AppButton variant="primary" @click="emit('confirm')">{{ texts.confirm }}</AppButton>
      </template>
      <AppButton v-else variant="ghost" @click="emit('close')">{{ texts.close }}</AppButton>
    </div>
    <RecordList v-for="list in lists" :key="list.title" v-bind="list" />
  </div>
</template>

<style scoped>
.copy-report {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-12);
  padding: var(--space-20);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--card);
}

h3 {
  font: var(--text-dialog-title);
}

/* It gets the keyboard when it comes, to read on from there. */
h3:focus {
  outline: none;
}

p {
  margin: 0;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-10);
  margin-block: var(--space-8);
}
</style>
