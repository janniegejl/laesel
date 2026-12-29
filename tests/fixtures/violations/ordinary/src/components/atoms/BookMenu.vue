<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { shelf } from '../../texts/shelf'
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
function close() {
  dialog.value?.close()
  document.querySelector<HTMLElement>('#add')?.focus()
}
function log(error: unknown) {
  console.error('Could not dig out the gem', error)
}
</script>

<template>
  <dialog ref="dialog" @close="log">
    <button type="button" :title="shelf.retry" @click="close">×</button>
    <span aria-hidden="true">★</span>
    <time>12 – 14</time>
    <p>{{ shelf.heading }} (3/5)</p>
    <slot />
  </dialog>
</template>
