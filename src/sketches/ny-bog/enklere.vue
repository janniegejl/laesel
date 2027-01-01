<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../../components/atoms/AppIcon.vue'

const status = ref('Læser nu')
const stars = ref(0)
const heart = ref(false)
const from = ref('')
const friend = ref('')
const flags = ref<string[]>([])
const open = ref('')

const percent = ref({ pages: '', page: '' })
const done = computed(() => {
  const all = Number(percent.value.pages)
  return all > 0 ? Math.min(100, Math.round((Number(percent.value.page) / all) * 100)) : 0
})

const toggle = (name: string) => (open.value = open.value === name ? '' : name)
const flip = (flag: string) =>
  (flags.value = flags.value.includes(flag) ? flags.value.filter((one) => one !== flag) : [...flags.value, flag])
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
        <label>Genre<select><option>Vælg genre</option><option>Roman</option><option>Krimi</option></select></label>

        <label>
          Hvor har du den fra?
          <select v-model="from">
            <option value="">Vælg</option>
            <option>Min egen reol</option>
            <option>Biblioteket</option>
            <option>Lånt af en ven</option>
          </select>
        </label>
        <label v-if="from === 'Lånt af en ven'">Hvem har du lånt den af?<input v-model="friend" /></label>

        <div class="chips">
          <button
            v-for="flag in ['Lydbog', 'Bogklub', 'Genlæst']"
            :key="flag"
            type="button"
            :class="{ on: flags.includes(flag) }"
            @click="flip(flag)"
          >
            {{ flag }}
          </button>
        </div>

        <div class="two">
          <label>Land<input /></label>
          <label>Forfatterens køn<select><option>Vælg</option><option>Kvinde</option><option>Mand</option></select></label>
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
        <label>Bogfæller<input placeholder="Søg på din reol" /></label>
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

.three,
.chips {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

button.on {
  border-color: var(--accent);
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
