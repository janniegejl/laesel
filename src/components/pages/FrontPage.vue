<script setup lang="ts">
// What Læsel is, for someone who is not signed in yet.
import { useRouter } from 'vue-router'
import { isFeatureOn } from '../../data/environment'
import { SIGN_IN } from '../../logic/signInPath'
import { welcome as texts } from '../../texts/welcome'
import AppButton from '../atoms/AppButton.vue'
import WavingDonkey from '../molecules/WavingDonkey.vue'
import PageLayout from '../templates/PageLayout.vue'

const router = useRouter()

/** Only what the app has is promised. */
const points = [
  texts.points.shelf,
  ...(isFeatureOn('dogEars') ? [texts.points.dogEars] : []),
  ...(isFeatureOn('bookkeeping') ? [texts.points.bookkeeping] : []),
]

function goOn(query: { mode?: 'sign-up' }) {
  void router.push({ path: SIGN_IN, query })
}
</script>

<template>
  <PageLayout :title="texts.title" is-title-hidden is-plain>
    <div class="front-page">
      <WavingDonkey />
      <h1 class="name">{{ texts.name }}</h1>
      <p class="lead">{{ texts.lead }}</p>
      <ul role="list">
        <li v-for="point in points" :key="point.title">
          <strong>{{ point.title }}</strong>
          <span>{{ point.text }}</span>
        </li>
      </ul>
      <AppButton variant="primary" @click="goOn({ mode: 'sign-up' })">{{ texts.join }}</AppButton>
      <button type="button" class="enter" @click="goOn({})">{{ texts.enter }}</button>
    </div>
  </PageLayout>
</template>

<style scoped>
.front-page {
  display: grid;
  justify-items: center;
  gap: var(--space-14);
  width: 100%;
  max-width: 340px;
  margin-inline: auto;
  text-align: center;
}

p {
  margin: 0;
}

.name {
  font: 600 48px var(--font-title);
}

.lead,
li span {
  color: var(--muted);
}

ul {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  text-align: left;
}

li {
  display: grid;
  grid-template-columns: 7.5em 1fr;
  gap: var(--space-10);
  padding: var(--space-10) 0;
  border-top: 1px solid var(--line);
}

strong {
  font-family: var(--font-title);
}

.enter {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.enter:hover {
  color: var(--hover);
}
</style>
