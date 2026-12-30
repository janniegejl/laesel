<script setup lang="ts">
import { computed, ref } from 'vue'
import { books } from '../../dev/books'
import BookCover from '../../components/molecules/BookCover.vue'

type Kind = 'citat' | 'note' | 'person'
type Ear = { id: number; kind: Kind; bookId: string; page: string; name: string; text: string }

const kinds: { key: Kind; label: string; hint: string }[] = [
  { key: 'citat', label: 'Citat', hint: 'Skriv sætningen, du vil huske' },
  { key: 'note', label: 'Note', hint: 'Hvad tænker du?' },
  { key: 'person', label: 'Person', hint: 'Hvem er personen, og hvad lagde du mærke til?' },
]

const shelf = books.slice(0, 8)
const open = ref(true)
const folded = ref(false)
const kind = ref<Kind>('citat')
const bookId = ref(shelf[0]?.id ?? '')
const page = ref('')
const name = ref('')
const text = ref('')

const ears = ref<Ear[]>([
  { id: 1, kind: 'citat', bookId: shelf[0]?.id ?? '', page: '42', name: '', text: 'Man husker ikke dagene, man husker lyset.' },
  { id: 2, kind: 'person', bookId: shelf[1]?.id ?? '', page: '17', name: 'Moster Vera', text: 'Siger altid det, ingen andre tør.' },
])

const book = computed(() => shelf.find((b) => b.id === bookId.value))
const titleOf = (id: string) => shelf.find((b) => b.id === id)?.title ?? ''
const hint = computed(() => kinds.find((k) => k.key === kind.value)?.hint)

function fold() {
  if (!text.value.trim() || folded.value) return
  folded.value = true
  setTimeout(() => {
    ears.value.unshift({
      id: Date.now(),
      kind: kind.value,
      bookId: bookId.value,
      page: page.value,
      name: name.value,
      text: text.value.trim(),
    })
    text.value = ''
    page.value = ''
    name.value = ''
    folded.value = false
    open.value = false
  }, 700)
}
</script>

<template>
  <main class="page">
    <header class="top">
      <h1>Æselører</h1>
      <button v-if="!open" type="button" class="primary" @click="open = true">+ Fold et æseløre</button>
    </header>

    <form v-if="open" class="desk" @submit.prevent="fold">
      <div class="kinds" role="group" aria-label="Hvad vil du gemme?">
        <button
          v-for="k in kinds"
          :key="k.key"
          type="button"
          :aria-pressed="kind === k.key"
          @click="kind = k.key"
        >
          {{ k.label }}
        </button>
      </div>

      <div class="work">
        <div class="side">
          <div v-if="book" class="cover"><BookCover :book="book" /></div>
          <label>
            Bog
            <select v-model="bookId">
              <option v-for="b in shelf" :key="b.id" :value="b.id">{{ b.title }}</option>
            </select>
          </label>
        </div>

        <div class="paper" :class="{ folded }">
          <span class="corner" aria-hidden="true"></span>
          <input v-if="kind === 'person'" v-model="name" class="who" placeholder="Personens navn" />
          <textarea v-model="text" :class="kind" :placeholder="hint" rows="6"></textarea>
          <label class="pageno">Side <input v-model="page" inputmode="numeric" /></label>
        </div>
      </div>

      <div class="actions">
        <button type="button" class="quiet" @click="open = false">Fortryd</button>
        <button type="submit" class="primary" :disabled="!text.trim()">Fold hjørnet</button>
      </div>
    </form>

    <ul class="list">
      <li v-for="ear in ears" :key="ear.id" class="ear">
        <strong>{{ titleOf(ear.bookId) }}<template v-if="ear.page"> · side {{ ear.page }}</template></strong>
        <span v-if="ear.name" class="name">{{ ear.name }}</span>
        <p :class="ear.kind">{{ ear.text }}</p>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.page { max-width: 760px; margin: 0 auto; padding: 24px 16px 64px; font-family: var(--font-text); color: var(--ink); }
.top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
h1 { font-family: var(--font-title); margin: 0; }
button, input, select, textarea { font: inherit; color: inherit; }
button { min-height: 44px; border-radius: 999px; cursor: pointer; padding: 0 20px; }
.primary { background: var(--accent); color: #1d1520; border: 0; font-weight: 600; }
.primary:disabled { opacity: 0.45; cursor: default; }
.quiet { background: none; border: 1.5px solid var(--line); }
.desk { background: var(--plum); color: #fbeff4; border-radius: 22px; padding: 20px; margin-top: 20px; display: grid; gap: 16px; }
.desk .quiet { border-color: rgba(251, 239, 244, 0.45); }
.kinds { display: flex; gap: 8px; }
.kinds button { flex: 1; background: none; border: 1.5px solid rgba(251, 239, 244, 0.45); }
.kinds button[aria-pressed='true'] { background: #fbeff4; color: #4a1f3d; }
.work { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 20px; }
.side { display: grid; gap: 12px; align-content: start; }
.side label { display: grid; gap: 4px; font-size: 14px; }
select { width: 100%; min-height: 44px; background: none; border: 0; border-bottom: 1.5px solid rgba(251, 239, 244, 0.45); text-overflow: ellipsis; }
option { color: #1d1520; }
.paper { position: relative; background: #fffaf5; color: #1d1520; border-radius: 6px; padding: 56px 20px 12px; display: flex; flex-direction: column; gap: 8px; }
.corner { position: absolute; top: 0; right: 0; width: 0; height: 0; border-style: solid; border-width: 0; border-color: var(--plum) var(--plum) var(--accent) var(--accent); box-shadow: -3px 3px 8px rgba(43, 18, 38, 0.3); transition: border-width 0.45s cubic-bezier(0.3, 1.4, 0.6, 1); }
.paper:focus-within .corner { border-width: 14px; }
.paper.folded .corner { border-width: 42px; }
.who, textarea { width: 100%; box-sizing: border-box; border: 0; background: none; }
.who { border-bottom: 1.5px dashed #dccbd2; min-height: 44px; font-weight: 600; }
textarea { resize: vertical; flex: 1; font-size: 17px; line-height: 1.5; }
textarea.citat, p.citat { font-family: var(--font-title); font-size: 21px; }
.pageno { align-self: flex-end; font-size: 15px; color: #6b5a66; }
.pageno input { width: 5ch; min-height: 44px; border: 0; border-bottom: 1.5px dashed #dccbd2; background: none; text-align: center; }
.actions { display: flex; justify-content: space-between; gap: 12px; }
.list { list-style: none; padding: 0; margin: 24px 0 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px; }
.ear { background: linear-gradient(225deg, transparent 17px, var(--card) 17.5px); border-radius: var(--radius-card) 0 var(--radius-card) var(--radius-card); padding: 16px 18px; position: relative; }
.ear::before { content: ''; position: absolute; top: 0; right: 0; border-style: solid; border-width: 12px; border-color: transparent transparent var(--accent) var(--accent); }
.ear strong { display: block; font-size: 13px; font-weight: 600; color: var(--muted); padding-right: 24px; }
.name { display: block; font-weight: 600; margin-top: 8px; }
.ear p { margin: 8px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.4; }
@media (max-width: 560px) {
  .work { grid-template-columns: 1fr; }
  .side { grid-template-columns: 72px minmax(0, 1fr); align-items: center; }
}
</style>
