<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from '../../components/atoms/AppIcon.vue'

const status = ref('Læser nu')
const again = ref(false)
const club = ref(true)
</script>

<template>
  <div class="part">
    <p class="what">Øverst, som to små mærker lige under "Hvor er du med bogen?".</p>
    <p class="label">Hvor er du med bogen?</p>
    <div class="three">
      <button
        v-for="one in ['Vil læse', 'Læser nu', 'Læst']"
        :key="one"
        type="button"
        :class="{ on: status === one }"
        @click="status = one"
      >
        {{ one }}
      </button>
    </div>
    <div class="marks">
      <button type="button" class="mark" :class="{ on: club }" :aria-pressed="club" @click="club = !club">
        <AppIcon name="bookClub" :size="18" />Bogklub
      </button>
      <button type="button" class="mark" :class="{ on: again }" :aria-pressed="again" @click="again = !again">
        <AppIcon name="restart" :size="18" />Genlæst
      </button>
    </div>
    <div class="two">
      <label>Antal sider<input inputmode="numeric" /></label>
      <label>Jeg er på side<input inputmode="numeric" /></label>
    </div>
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

.label,
label {
  display: grid;
  gap: 5px;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.three {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

button {
  min-height: 44px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button.on {
  border-color: var(--accent);
}

.marks {
  display: flex;
  gap: 8px;
}

.mark {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 13px;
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
</style>
