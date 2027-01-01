<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../../components/atoms/AppIcon.vue'
import { iconParts } from '../../design/icons'

const status = ref('Læser nu')
const stars = ref(0)
const heart = ref(false)
const from = ref('')
const format = ref('Papir')
// The ones the app has are taken from it. Papir, E-bog, Egen reol and Lånt are new drawings.
const formats = [
  { name: 'Papir', icon: 'M12 6.5C10 5 7 4.5 3.5 5v13c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500v13' },
  { name: 'E-bog', icon: 'M7 3h10a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3zM9 7.5h6M9 11h6M11 17.5h2' },
  { name: 'Lydbog', icon: iconParts('audiobook').map((part) => part.d).join('') },
]
const sources = [
  { name: 'Egen reol', icon: 'M3 20h18M5 20V6h3v14M8 20V8h3v12M13.500 20l-2-12.500 3-.5 2 13' },
  { name: 'Bibliotek', icon: iconParts('library').map((part) => part.d).join('') },
  { name: 'Lånt', icon: 'M4 8h14M14.500 4.500 18 8l-3.500 3.500M20 16H6M9.500 12.500 6 16l3.500 3.500' },
]
const club = ref(false)
const again = ref(false)
const open = ref('')

const percent = ref({ pages: '', page: '' })
const done = computed(() => {
  const all = Number(percent.value.pages)
  return all > 0 ? Math.min(100, Math.round((Number(percent.value.page) / all) * 100)) : 0
})

const toggle = (name: string) => (open.value = open.value === name ? '' : name)
</script>

<template>
  <div class="form">
    <header>
      <span class="back">←</span>
      <h2>Tilføj bog</h2>
      <button type="button" class="save">Gem</button>
    </header>

    <label>Titel<input /></label>
    <label>Forfatter<input /></label>

    <fieldset>
      <legend>Hvor er du med bogen?</legend>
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
    </fieldset>

    <div class="two">
      <label>Antal sider<input v-model="percent.pages" inputmode="numeric" /></label>
      <label v-if="status === 'Læser nu'">Jeg er på side<input v-model="percent.page" inputmode="numeric" /></label>
    </div>
    <p v-if="status === 'Læser nu' && done" class="quiet">{{ done }} % læst</p>

    <div v-if="status !== 'Vil læse'" class="two">
      <label>Startet<input type="date" /></label>
      <label>Færdig<input type="date" /></label>
    </div>

    <section>
      <button type="button" class="fold" :aria-expanded="open === 'cover'" @click="toggle('cover')">
        Forside <span>{{ open === 'cover' ? '–' : '+' }}</span>
      </button>
      <p v-if="open === 'cover'" class="quiet">Billede, farve og motiv, som nu.</p>
    </section>

    <section>
      <button type="button" class="fold" :aria-expanded="open === 'about'" @click="toggle('about')">
        Mere om bogen <span>{{ open === 'about' ? '–' : '+' }}</span>
      </button>
      <div v-if="open === 'about'" class="inside">
        <div class="two">
          <label>Land<input /></label>
          <label>Forfatterens køn<select><option>Vælg</option><option>Kvinde</option><option>Mand</option></select></label>
        </div>

        <label>Genre<select><option>Vælg genre</option><option>Roman</option><option>Krimi</option></select></label>

        <fieldset>
          <legend>Hvordan læser du den?</legend>
          <div class="three">
            <button
              v-for="one in formats"
              :key="one.name"
              type="button"
              class="tile"
              :class="{ on: format === one.name }"
              :aria-pressed="format === one.name"
              @click="format = one.name"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="one.icon" /></svg>
              {{ one.name }}
            </button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Hvor har du den fra?</legend>
          <div class="three">
            <button
              v-for="one in sources"
              :key="one.name"
              type="button"
              class="tile"
              :class="{ on: from === one.name }"
              :aria-pressed="from === one.name"
              @click="from = from === one.name ? '' : one.name"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="one.icon" /></svg>
              {{ one.name }}
            </button>
          </div>
        </fieldset>

        <div>
          <label class="switch">
            <AppIcon name="bookClub" :size="22" />
            <span>Vi læser den i bogklubben</span>
            <input v-model="club" type="checkbox" role="switch" />
          </label>
          <label class="switch">
            <AppIcon name="restart" :size="22" />
            <span>Jeg har læst den før</span>
            <input v-model="again" type="checkbox" role="switch" />
          </label>
        </div>
      </div>
    </section>

    <section>
      <button type="button" class="fold" :aria-expanded="open === 'words'" @click="toggle('words')">
        Resume <span>{{ open === 'words' ? '–' : '+' }}</span>
      </button>
      <div v-if="open === 'words'" class="inside">
        <textarea rows="5" aria-label="Resume" placeholder="Hvad handler den om?" />
      </div>
    </section>

    <section>
      <button type="button" class="fold" :aria-expanded="open === 'rating'" @click="toggle('rating')">
        Din anmeldelse <span>{{ open === 'rating' ? '–' : '+' }}</span>
      </button>
      <div v-if="open === 'rating'" class="inside">
        <template v-if="status !== 'Vil læse'">
          <div>
            <p class="label">Vurdering</p>
            <div class="rating">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                :class="{ gold: n <= stars }"
                :aria-label="`${n} stjerner`"
                @click="stars = stars === n ? 0 : n"
              >
                <AppIcon name="star" :filled="n <= stars" />
              </button>
              <button
                type="button"
                class="heart"
                :class="{ red: heart }"
                aria-label="Favorit"
                :aria-pressed="heart"
                @click="heart = !heart"
              >
                <AppIcon name="heart" :filled="heart" />
              </button>
            </div>
          </div>
          <label>Min anmeldelse<textarea rows="5" placeholder="Hvad tænker du om den?" /></label>
        </template>
        <label>Bogfæller<input placeholder="Hvilke bøger minder den dig om?" /></label>
      </div>
    </section>
  </div>
</template>

<style scoped>
.form {
  display: grid;
  gap: 14px;
  max-width: 420px;
  margin: 0 auto;
  padding: 16px;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-text);
}

header {
  display: flex;
  align-items: center;
  gap: 12px;
}

h2 {
  flex: 1;
  margin: 0;
  font-family: var(--font-title);
}

.back {
  font-size: 22px;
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

.save {
  padding: 0 22px;
  border: 0;
  border-radius: 999px;
  background: var(--accent);
  color: #1a1016;
  font-weight: 700;
}

label,
legend,
.label {
  display: grid;
  gap: 5px;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 10px 12px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: inherit;
  font: 16px var(--font-text);
}

input,
select {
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

fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 5px;
  padding: 0;
}

.two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.switch {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  font-weight: 400;
}

.switch span {
  flex: 1;
}

.switch input {
  position: relative;
  width: 44px;
  height: 26px;
  padding: 0;
  border: 0;
  appearance: none;
  border-radius: 999px;
  background: var(--line);
  cursor: pointer;
}

.switch input::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--ink);
}

.switch input:checked {
  background: var(--accent);
}

.switch input:checked::after {
  left: 21px;
}

.three {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

button.on {
  border-color: var(--accent);
}

.tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 60px;
  font-size: 12px;
}

.tile svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

section {
  border-top: 1px solid var(--line);
}

.fold {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-height: 52px;
  border: 0;
  background: none;
  font-family: var(--font-title);
  font-size: 20px;
}

.inside {
  display: grid;
  gap: 14px;
}

/* No boxes. The heart stands twice as far from the stars as they stand from each other. */
.rating {
  display: flex;
  margin-left: -10px;
}

.rating button {
  display: grid;
  place-items: center;
  width: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
}

/* Between two stars are 20px of air (the buttons' own), so the heart gets 20px more. */
.rating .heart {
  margin-left: 20px;
}

.rating .gold {
  color: var(--star);
}

.rating .red {
  color: var(--accent);
}

.quiet {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}
</style>
