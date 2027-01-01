<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../../components/atoms/AppIcon.vue'

const club = ref(true)
const again = ref(false)
</script>

<template>
  <div class="part">
    <p class="what">Nederst i "Mere om bogen", som to linjer man slår til og fra.</p>
    <h3>Mere om bogen</h3>
    <p class="gap">… genre, "Hvordan læser du den?", "Hvor har du den fra?", land og køn …</p>
    <label>
      <AppIcon name="bookClub" :size="22" />
      <span>Vi læser den i bogklubben</span>
      <input v-model="club" type="checkbox" role="switch" />
    </label>
    <label>
      <AppIcon name="restart" :size="22" />
      <span>Jeg har læst den før</span>
      <input v-model="again" type="checkbox" role="switch" />
    </label>
  </div>
</template>

<style scoped>
.part {
  max-width: 420px;
  margin: 0 auto;
  padding: 16px;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-text);
}

h3 {
  font-family: var(--font-title);
}

.what,
.gap {
  color: var(--muted);
  font-size: 14px;
}

label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  border-top: 1px solid var(--line);
}

span {
  flex: 1;
}

input {
  position: relative;
  width: 44px;
  height: 26px;
  margin: 0;
  appearance: none;
  border-radius: 999px;
  background: var(--line);
  cursor: pointer;
}

input::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--ink);
}

input:checked {
  background: var(--accent);
}

input:checked::after {
  left: 21px;
}
</style>
