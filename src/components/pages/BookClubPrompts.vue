<script setup lang="ts">
import { sidespring as texts } from '../../texts/sidespring'
import ConversationPrompts from '../organisms/ConversationPrompts.vue'
import PageLayout from '../templates/PageLayout.vue'
</script>

<template>
  <PageLayout :title="texts.title" has-shelf is-title-hidden>
    <ConversationPrompts />
  </PageLayout>
</template>
