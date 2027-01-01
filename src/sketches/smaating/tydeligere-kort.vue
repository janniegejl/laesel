<script setup lang="ts">
const looks = [
  { id: 'lighter', name: 'A. Lysere kort' },
  { id: 'edge', name: 'B. Lysere kort med kant' },
  { id: 'stripe', name: 'C. Blommefarvede kort' },
]
// Forside and Om bogen have changed places.
const parts = [
  ['Forside', 'Farve og motiv'],
  ['Om bogen', 'Læser nu · side 113 af 285'],
  ['Mere om bogen', 'Roman · Papir · Bibliotek'],
  ['Resume', 'Ikke skrevet'],
  ['Din anmeldelse', 'Ikke skrevet'],
]
</script>

<template>
  <div class="all">
    <section v-for="look in looks" :key="look.id">
      <h2>{{ look.name }}</h2>
      <div class="screen" :class="look.id">
        <h3>Havet i maj</h3>
        <details v-for="[name, says] in parts" :key="name" :name="look.id">
          <summary>
            <span><strong>{{ name }}</strong><small>{{ says }}</small></span>
            <span>+</span>
          </summary>
          <p>Her ligger felterne.</p>
        </details>
      </div>
    </section>
  </div>
</template>

<style scoped>
.all {
  display: grid;
  gap: 28px;
  max-width: 375px;
  margin: 0 auto;
  color: var(--ink);
  font-family: var(--font-text);
}

h2 {
  font: 600 18px var(--font-title);
}

h3 {
  margin: 0;
  font: 600 22px var(--font-title);
}

.screen {
  display: grid;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius-card);
  background: var(--bg);
}

details {
  padding: 8px 14px;
  border-radius: var(--radius-card);
}

.lighter details {
  background: color-mix(in srgb, var(--card), var(--ink) 9%);
}

.edge details {
  border: 1.5px solid color-mix(in srgb, var(--line), var(--ink) 20%);
  background: color-mix(in srgb, var(--card), var(--ink) 5%);
}

.stripe details {
  background: var(--plum);
  color: var(--on-plum);
}

summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 48px;
  list-style: none;
  cursor: pointer;
}

summary span:first-child {
  display: grid;
}

strong {
  font: 600 18px var(--font-title);
}

small {
  opacity: 0.75;
  font-size: 13px;
}
</style>
