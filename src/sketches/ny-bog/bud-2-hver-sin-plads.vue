<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../../components/atoms/AppIcon.vue'

const again = ref(false)
const club = ref(true)
</script>

<template>
  <div class="part">
    <p class="what">Hver bor dér, hvor den hører til.</p>

    <p class="head">Øverst, under datoerne</p>
    <div class="two">
      <label>Startet<input type="date" /></label>
      <label>Færdig<input type="date" /></label>
    </div>
    <button type="button" :class="{ on: again }" :aria-pressed="again" @click="again = !again">
      <AppIcon name="restart" :size="18" />Genlæst
    </button>

    <p class="head">I "Din anmeldelse", sammen med bogfæller</p>
    <label>Bogfæller<input placeholder="Søg på din reol" /></label>
    <button type="button" :class="{ on: club }" :aria-pressed="club" @click="club = !club">
      <AppIcon name="bookClub" :size="18" />Læst i bogklubben
    </button>
  </div>
</template>

<style scoped>
.part {
  display: grid;
  gap: 10px;
  max-width: 420px;
  margin: 0 auto;
  padding: 16px;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-text);
}

.what {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.head {
  margin: 12px 0 0;
  border-top: 1px solid var(--line);
  padding-top: 12px;
  font-family: var(--font-title);
  font-size: 18px;
}

.two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

label {
  display: grid;
  gap: 5px;
  font-size: 14px;
  font-weight: 600;
}

input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 44px;
  padding: 0 12px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: inherit;
  font: 16px var(--font-text);
}

button {
  display: flex;
  align-items: center;
  justify-self: start;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border: 1.5px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button.on {
  border-color: var(--accent);
}
</style>
