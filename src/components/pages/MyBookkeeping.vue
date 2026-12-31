<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useChosenYear } from '../../composables/useChosenYear'
import { downloadFile, useCopyOut } from '../../composables/useCopyOut'
import { useToast } from '../../composables/useToast'
import { useAuth } from '../../data/auth'
import { useLibrary } from '../../data/library'
import type { FilterKind } from '../../logic/shelfFilter'
import { ACCOUNT, HOME } from '../../logic/signInPath'
import { formatDate, toDateText } from '../../logic/dates'
import { countryBars, goalOf, statsOf, statYears } from '../../logic/stats'
import { shownYear } from '../../logic/years'
import { account as accountTexts } from '../../texts/account'
import { bookkeeping as texts } from '../../texts/bookkeeping'
import { genreNames } from '../../texts/bookForm'
import { errorText } from '../../texts/errorText'
import { rating as ratingTexts } from '../../texts/rating'
import ColumnChart from '../molecules/ColumnChart.vue'
import EmptyState from '../molecules/EmptyState.vue'
import GoalCard from '../molecules/GoalCard.vue'
import RingChart from '../molecules/RingChart.vue'
import SaveCopy from '../molecules/SaveCopy.vue'
import YearPicker from '../molecules/YearPicker.vue'
import PageLayout from '../templates/PageLayout.vue'

const { books, goals, saveGoal, loaded } = useLibrary()
const toast = useToast()
const router = useRouter()
// App.vue makes a new page for each user, so this one belongs to one user from beginning to end.
const uid = useAuth().user.value?.uid ?? ''
// A constant: a fixed address in the template would have to exist when the app is built.
const DONKEY = '/aeslet-boeger.svg'
const copy = useCopyOut({ uid, download: downloadFile, today: () => toDateText(new Date()) })
const { savedOn, outcome } = copy
const failed = ref(0)
const chosen = useChosenYear()
const today = new Date().toLocaleDateString('sv-SE')

const years = computed(() => statYears(books.value, today))
/** It opens on the newest year with a read book. */
const year = computed({
  get: () => (chosen.value !== null && years.value.includes(Number(chosen.value)) ? chosen.value : null) ?? fallback(),
  set: (one) => (chosen.value = one),
})
const fallback = () => (chosen.value === 'all' ? 'all' : shownYear(books.value, null, today))

const stats = computed(() => statsOf(books.value, year.value, genreNames))
const best = computed(() => {
  const all = statsOf(books.value, 'all', genreNames)
  return Math.max(0, ...all.periods.map(({ count }) => count))
})

const figures = computed(() => {
  const { pages, rating, allRead, reading } = stats.value
  const stars =
    rating === null
      ? texts.figures.noRating
      : rating.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const isAll = year.value === 'all'
  return [
    {
      value: pages.toLocaleString('da-DK'),
      about: year.value === 'all' ? texts.figures.pagesAll : texts.figures.pagesIn(year.value),
    },
    { value: stars, about: texts.figures.rating },
    isAll
      ? { value: best.value.toLocaleString('da-DK'), about: texts.figures.best }
      : { value: allRead.toLocaleString('da-DK'), about: texts.figures.allRead },
    { value: reading.toLocaleString('da-DK'), about: texts.figures.reading(reading) },
  ]
})

const periods = computed(() =>
  stats.value.periods.map(({ name, count }) => ({
    name: year.value === 'all' ? name : (texts.months.short[Number(name) - 1] ?? name),
    count,
    ...(year.value !== 'all' && { key: name }),
  })),
)
const genders = computed(() =>
  stats.value.genders.map(({ name, count }) => ({ name: texts.genders.names[name] ?? name, count, key: name })),
)
const countries = computed(() => {
  const { bars, rest } = countryBars(stats.value.countries)
  return { bars: bars.map((country) => ({ ...country, key: country.name })), rest }
})
/** To the shelf with the books behind a number, for the year she looks at. */
const booksOf = (by: FilterKind, value: string) => ({
  path: HOME,
  query: { by, value, year: String(year.value) },
})
const showBooks = (by: FilterKind, value: string) => void router.push(booksOf(by, value))
const mostOfAGenre = computed(() => Math.max(1, ...stats.value.genres.map(({ count }) => count)))

async function setGoal(goal: number) {
  if (year.value === 'all') return
  try {
    await saveGoal(year.value, goal)
  } catch (problem) {
    // A new card, so the field does not keep a number that was not saved.
    failed.value += 1
    toast.show(errorText(problem))
  }
}
</script>

<template>
  <PageLayout :title="texts.title" has-shelf>
    <template v-if="loaded">
      <EmptyState v-if="books.length === 0" :title="texts.empty.title" :message="texts.empty.message" />
      <template v-else>
        <YearPicker v-model="year" :years="years" />
        <div class="figures" :class="{ 'with-goal': year !== 'all' }">
          <GoalCard
            v-if="year !== 'all'"
            :key="failed"
            class="goal"
            :year="year"
            :read="stats.read"
            :goal="goalOf(goals, year)"
            @change="setGoal"
          />
          <p v-for="figure in figures" :key="figure.about" class="panel figure">
            <strong>{{ figure.value }}</strong> <span>{{ figure.about }}</span>
          </p>
        </div>

        <div class="charts">
          <section class="panel">
            <h3>{{ year === 'all' ? texts.months.allTitle : texts.months.title(year) }}</h3>
            <ColumnChart :columns="periods" @choose="showBooks('month', $event)" />
            <p v-if="stats.withoutMonth > 0" class="quiet">{{ texts.months.without(stats.withoutMonth) }}</p>
          </section>
          <section class="panel">
            <h3>{{ texts.genders.title }}</h3>
            <RingChart v-if="genders.length > 0" :parts="genders" @choose="showBooks('gender', $event)" />
            <p v-else class="quiet">{{ texts.nothing }}</p>
          </section>
          <section class="panel">
            <h3>{{ texts.genres }}</h3>
            <ul v-if="stats.genres.length > 0" class="genres">
              <li v-for="genre in stats.genres" :key="genre.name">
                <RouterLink :to="booksOf('genre', genre.name)">{{ genre.name }}</RouterLink>
                <i aria-hidden="true" :style="{ width: `${(genre.count / mostOfAGenre) * 100}%` }"></i>
                <strong>{{ genre.count }}</strong>
              </li>
            </ul>
            <p v-else class="quiet">{{ texts.nothing }}</p>
          </section>
        </div>

        <div class="last">
          <section class="panel">
            <h3>{{ texts.countries }}</h3>
            <ColumnChart
              v-if="countries.bars.length > 0"
              class="countries"
              :columns="countries.bars"
              @choose="showBooks('country', $event)"
            />
            <p v-else class="quiet">{{ texts.nothing }}</p>
            <p v-if="countries.rest.length > 0" class="quiet">
              {{ texts.otherCountries }}
              <RouterLink v-for="{ name, count } in countries.rest" :key="name" :to="booksOf('country', name)">
                {{ texts.columnValue(name, count) }}
              </RouterLink>
            </p>
          </section>
          <section class="panel">
            <h3>{{ texts.top }}</h3>
            <ol v-if="stats.top.length > 0" class="top">
              <li v-for="book in stats.top" :key="book.id">
                <span
                  >{{ book.title }} <small v-if="book.author">· {{ book.author }}</small></span
                >
                <span class="stars" role="img" :aria-label="ratingTexts.outOfFive(book.rating ?? 0)">
                  {{ '★'.repeat(book.rating ?? 0) }}
                </span>
              </li>
            </ol>
            <p v-else class="quiet">{{ texts.nothing }}</p>
          </section>
        </div>

        <section class="panel backup">
          <img :src="DONKEY" alt="" />
          <div>
            <h3>{{ texts.backup.title }}</h3>
            <p>{{ accountTexts.copy.help }}</p>
            <p class="quiet">
              {{ savedOn ? accountTexts.copy.savedOn(formatDate(savedOn)) : accountTexts.copy.notSavedYet }}
            </p>
          </div>
          <div class="choices">
            <SaveCopy :outcome="outcome" @save="copy.save()" />
            <!-- Putting a copy in is done on the page of the account, which asks first. -->
            <RouterLink :to="ACCOUNT">{{ texts.backup.load }}</RouterLink>
          </div>
        </section>
      </template>
    </template>
  </PageLayout>
</template>

<style scoped>
.panel.backup {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-16) var(--space-24);
  border-radius: var(--radius-surface);
  background: var(--surface-pink);
}

.backup img {
  flex: none;
  width: 72px;
}

.backup > div:first-of-type {
  flex: 1 1 260px;
}

.backup p {
  max-width: 60ch;
  margin-block: var(--space-6) 0;
}

.backup h3 {
  margin: 0;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--space-16);
}

.choices > a {
  color: inherit;
  display: flex;
  align-items: center;
  min-height: 44px;
}

.genres a,
.quiet a {
  color: inherit;
}

.quiet a {
  display: inline-block;
  margin-right: var(--space-10);
}

.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: var(--space-12);
  margin-bottom: var(--space-16);
}

.goal {
  grid-column: 1 / -1;
}

.panel {
  min-width: 0;
  margin: 0;
  padding: var(--space-18) var(--space-20);
  border-radius: var(--radius-card);
  background: var(--card);
}

.figure {
  container-type: inline-size;
}

.figure strong {
  display: block;
  font: var(--text-number-large);
  /* A long number gets smaller rather than broken in two. */
  font-size: min(clamp(34px, 3.8vw, 48px), 28cqi);
  white-space: nowrap;
}

.figure span,
.quiet {
  color: var(--muted);
  font: var(--text-small);
}

.charts,
.last {
  display: grid;
  gap: var(--space-16);
  margin-bottom: var(--space-16);
}

h3 {
  margin: 0 0 var(--space-16);
  font: var(--text-panel-title);
}

ul,
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

.genres li {
  display: grid;
  grid-template-columns: minmax(0, 9em) 1fr 2em;
  align-items: center;
  gap: var(--space-10);
  min-height: 36px;
}

.genres i {
  display: block;
  height: 12px;
  border-radius: var(--radius-pill);
  background: var(--plum-line);
}

.genres strong {
  text-align: right;
}

.countries {
  --column-color: var(--plum-line);
}

.top li {
  display: flex;
  justify-content: space-between;
  gap: var(--space-12);
  padding: var(--space-10) 0;
  border-bottom: 1px solid var(--line);
}

.top li:last-child {
  border-bottom: 0;
}

small {
  color: var(--muted);
}

.stars {
  flex: none;
  color: var(--selected);
}

/* Three rows: the figures, then months, gender and genres, then countries and the best. */
@media (min-width: 1100px) {
  .figures {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-16);
  }

  .figures.with-goal {
    grid-template-columns: 2fr repeat(4, minmax(0, 1fr));
  }

  .with-goal .goal {
    grid-column: auto;
  }

  .charts {
    grid-template-columns: 1.7fr 1fr 1.35fr;
  }

  .last {
    grid-template-columns: 1.1fr 1fr;
  }
}
</style>
