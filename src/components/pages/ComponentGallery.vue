<script setup lang="ts">
import { ref } from 'vue'
import { ICONS, type IconName } from '../../design/icons'
import { gallery as texts } from '../../texts/gallery'
import AppButton from '../atoms/AppButton.vue'
import AppChip from '../atoms/AppChip.vue'
import AppIcon from '../atoms/AppIcon.vue'
import CornerRibbon from '../atoms/CornerRibbon.vue'
import IconButton from '../atoms/IconButton.vue'
import OptionToggle from '../atoms/OptionToggle.vue'
import PageTitle from '../atoms/PageTitle.vue'
import RoundButton from '../atoms/RoundButton.vue'
import SelectField from '../atoms/SelectField.vue'
import StarRating from '../atoms/StarRating.vue'
import TextField from '../atoms/TextField.vue'

const THEMES = ['light', 'dark'] as const
const iconNames = Object.keys(ICONS) as IconName[]

// Shared by the two themes, so a change can be seen in both at once.
const favorite = ref(true)
const filter = ref('read')
const title = ref<string>(texts.textField.titleValue)
const review = ref('')
const pages = ref('320')
const password = ref('')
const started = ref('2026-03-14')
const finished = ref('2026-03-01')
const status = ref('reading')
const noStatus = ref('')
const audiobook = ref(false)
const bookClub = ref(false)
const pill = ref(true)
const stars = ref(3)
const longText = ref<string>(texts.long.word)
const longChoice = ref('long')
</script>

<template>
  <main class="gallery">
    <h1>{{ texts.title }}</h1>
    <p>{{ texts.intro }}</p>

    <div class="themes">
      <div v-for="theme in THEMES" :key="theme" class="theme" :class="theme">
        <h2>{{ texts.themes[theme] }}</h2>

        <section>
          <h3>{{ texts.button.name }}</h3>
          <p>{{ texts.button.about }}</p>
          <div class="row">
            <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            <AppButton variant="ghost">{{ texts.button.ghost }}</AppButton>
            <AppButton variant="ghost"><AppIcon name="download" />{{ texts.button.withIcon }}</AppButton>
            <AppButton variant="primary" disabled>{{ texts.button.disabled }}</AppButton>
            <AppButton variant="ghost" disabled>{{ texts.button.disabled }}</AppButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.roundButton.name }}</h3>
          <p>{{ texts.roundButton.about }}</p>
          <div class="row">
            <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            <RoundButton :label="texts.roundButton.close"><AppIcon name="close" /></RoundButton>
            <RoundButton :label="texts.roundButton.previous"><AppIcon name="previous" /></RoundButton>
            <RoundButton :label="texts.roundButton.next"><AppIcon name="next" /></RoundButton>
            <RoundButton :label="texts.roundButton.disabled" disabled><AppIcon name="next" /></RoundButton>
            <RoundButton :label="texts.roundButton.shuffle" variant="plum"><AppIcon name="shuffle" /></RoundButton>
            <RoundButton :label="texts.roundButton.disabled" variant="plum" disabled>
              <AppIcon name="shuffle" />
            </RoundButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.iconButton.name }}</h3>
          <p>{{ texts.iconButton.about }}</p>
          <div class="row">
            <IconButton :label="texts.iconButton.edit"><AppIcon name="edit" /></IconButton>
            <IconButton :label="texts.iconButton.delete"><AppIcon name="delete" /></IconButton>
            <IconButton :label="texts.iconButton.download"><AppIcon name="download" /></IconButton>
            <IconButton :label="texts.iconButton.download" disabled><AppIcon name="download" /></IconButton>
            <IconButton
              :label="texts.iconButton.favorite"
              :tooltip="favorite ? texts.iconButton.removeHeart : texts.iconButton.giveHeart"
              :pressed="favorite"
              @click="favorite = !favorite"
            >
              <AppIcon name="heart" :filled="favorite" :size="24" />
            </IconButton>
          </div>
        </section>

        <section>
          <h3>{{ texts.chip.name }}</h3>
          <p>{{ texts.chip.about }}</p>
          <div class="row">
            <AppChip :label="texts.chip.all" :selected="filter === 'all'" @click="filter = 'all'" />
            <AppChip :label="texts.chip.read" :count="1832" :selected="filter === 'read'" @click="filter = 'read'" />
            <AppChip
              :label="texts.chip.reading"
              :count="0"
              :selected="filter === 'reading'"
              @click="filter = 'reading'"
            />
            <AppChip :label="texts.chip.action">
              <template #icon><AppIcon name="download" /></template>
            </AppChip>
            <AppChip :label="texts.chip.disabled" disabled />
          </div>
        </section>

        <section>
          <h3>{{ texts.textField.name }}</h3>
          <p>{{ texts.textField.about }}</p>
          <div class="fields">
            <TextField v-model="title" :label="texts.textField.title" autocomplete="off" />
            <TextField v-model="pages" :label="texts.textField.pages" type="number" min="0" inputmode="numeric" />
            <TextField v-model="started" :label="texts.textField.started" type="date" />
            <TextField
              v-model="finished"
              :label="texts.textField.finished"
              type="date"
              :error="texts.textField.error"
            />
            <TextField v-model="password" :label="texts.textField.hidden" type="password" autocomplete="off" />
            <TextField v-model="title" :label="texts.textField.disabled" disabled />
            <TextField
              v-model="review"
              class="wide"
              :label="texts.textField.review"
              multiline
              rows="4"
              :placeholder="texts.textField.reviewPlaceholder"
            />
            <TextField
              v-model="review"
              class="wide"
              :label="texts.textField.review"
              multiline
              rows="2"
              :error="texts.textField.reviewError"
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.selectField.name }}</h3>
          <p>{{ texts.selectField.about }}</p>
          <div class="fields">
            <SelectField v-model="status" :label="texts.selectField.status" :options="texts.selectField.options" />
            <SelectField
              v-model="noStatus"
              :label="texts.selectField.status"
              :options="texts.selectField.options"
              :error="texts.selectField.error"
            />
            <SelectField
              v-model="status"
              :label="texts.selectField.disabled"
              :options="texts.selectField.options"
              disabled
            />
          </div>
        </section>

        <section>
          <h3>{{ texts.optionToggle.name }}</h3>
          <p>{{ texts.optionToggle.about }}</p>
          <div class="row">
            <OptionToggle v-model="favorite" :label="texts.optionToggle.favorite">
              <template #icon="{ checked }"><AppIcon name="heart" :filled="checked" /></template>
            </OptionToggle>
            <OptionToggle v-model="audiobook" :label="texts.optionToggle.audiobook">
              <template #icon><AppIcon name="audiobook" /></template>
            </OptionToggle>
            <OptionToggle v-model="bookClub" :label="texts.optionToggle.bookClub">
              <template #icon><AppIcon name="bookClub" /></template>
            </OptionToggle>
            <OptionToggle v-model="audiobook" :label="texts.optionToggle.disabled" disabled>
              <template #icon><AppIcon name="restart" /></template>
            </OptionToggle>
            <OptionToggle v-model="pill" :label="texts.optionToggle.pill" variant="pill">
              <template #icon><AppIcon name="check" /></template>
            </OptionToggle>
          </div>
        </section>

        <section>
          <h3>{{ texts.starRating.name }}</h3>
          <p>{{ texts.starRating.about }}</p>
          <StarRating v-model="stars" :label="texts.starRating.label" />
          <StarRating v-model="stars" :label="texts.starRating.label" readonly />
        </section>

        <section>
          <h3>{{ texts.cornerRibbon.name }}</h3>
          <p>{{ texts.cornerRibbon.about }}</p>
          <div class="row">
            <div class="cover"><CornerRibbon kind="reading" :label="texts.cornerRibbon.reading" /></div>
            <div class="cover"><CornerRibbon kind="club" :label="texts.cornerRibbon.club" /></div>
            <div class="cover"><CornerRibbon kind="both" :label="texts.cornerRibbon.both" /></div>
            <div class="cover">
              <CornerRibbon kind="club" :label="texts.cornerRibbon.club" :action-label="texts.cornerRibbon.showClub" />
            </div>
            <div class="cover">
              <CornerRibbon kind="both" :label="texts.cornerRibbon.both" :action-label="texts.cornerRibbon.showClub" />
            </div>
          </div>
        </section>

        <section>
          <h3>{{ texts.pageTitle.name }}</h3>
          <p>{{ texts.pageTitle.about }}</p>
          <PageTitle :title="texts.pageTitle.plain" :level="2">
            <template #actions>
              <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            </template>
          </PageTitle>
          <PageTitle :title="texts.pageTitle.withBack" :level="2">
            <template #back>
              <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            </template>
          </PageTitle>
        </section>

        <section>
          <h3>{{ texts.icon.name }}</h3>
          <p>{{ texts.icon.about }}</p>
          <ul class="icons">
            <li v-for="name in iconNames" :key="name"><AppIcon :name="name" />{{ name }}</li>
            <li><AppIcon name="heart" filled />{{ texts.icon.filled }}</li>
          </ul>
        </section>

        <section class="long">
          <h3>{{ texts.long.heading }}</h3>
          <p>{{ texts.long.about }}</p>
          <div class="row">
            <AppButton variant="ghost">{{ texts.long.word }}</AppButton>
            <AppChip :label="texts.long.word" selected />
            <OptionToggle v-model="audiobook" :label="texts.long.word">
              <template #icon><AppIcon name="audiobook" /></template>
            </OptionToggle>
          </div>
          <TextField v-model="longText" :label="texts.long.word" :error="texts.long.word" />
          <SelectField
            v-model="longChoice"
            :label="texts.long.word"
            :options="texts.long.options"
            :error="texts.long.word"
          />
          <StarRating v-model="stars" :label="texts.long.word" />
          <div class="cover"><CornerRibbon kind="reading" :label="texts.long.word" /></div>
          <PageTitle :title="texts.long.word" :level="2">
            <template #back>
              <RoundButton :label="texts.roundButton.back"><AppIcon name="back" /></RoundButton>
            </template>
            <template #actions>
              <AppButton variant="primary">{{ texts.button.primary }}</AppButton>
            </template>
          </PageTitle>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
.gallery {
  max-width: 1240px;
  margin-inline: auto;
  padding: var(--space-30) max(5vw, var(--space-16));
}

h1 {
  font: var(--text-page-title);
}

h2 {
  font: var(--text-section-title);
}

h3 {
  font: var(--text-panel-title);
}

p {
  margin: var(--space-6) 0 var(--space-14);
  color: var(--muted);
}

/* Side by side when there is room for it, and below each other on a phone. */
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr));
  gap: var(--space-24);
}

/* The colours in tokens.css follow color-scheme, so this shows a theme whatever the device uses. */
.theme {
  padding: var(--space-16);
  border: 1.5px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--bg);
  color: var(--ink);
}

.light {
  color-scheme: light;
}

.dark {
  color-scheme: dark;
}

section {
  margin-top: var(--space-36);
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-10);
}

.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
  gap: var(--space-14);
}

.wide {
  grid-column: 1 / -1;
}

.long {
  display: grid;
  gap: var(--space-14);
}

.cover {
  position: relative;
  width: 133px;
  aspect-ratio: 133 / 200;
  border-radius: 3px var(--radius-book) var(--radius-book) 3px;
  background: var(--book-teal);
}

.icons {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: var(--space-12);
  margin: 0;
  padding: 0;
  list-style: none;
}

.icons li {
  display: flex;
  align-items: center;
  gap: var(--space-8);
  font: var(--text-small);
}
</style>
