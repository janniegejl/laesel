<script setup lang="ts">
import { ref } from 'vue'
const said = ref('')
</script>

<template>
  <div class="page">
    <header>Læsel</header>
    <div class="scene">
      <svg viewBox="0 0 320 200" role="img" aria-label="Et æsel, der sover på hylden">
        <g fill="#4a1f3d">
          <path d="M112 196c-8-62 24-92 78-92 52 0 78 28 80 60 1 20-6 32-18 32z" />
          <path d="M268 168q26 4 34-24" fill="none" stroke="#4a1f3d" stroke-width="6" />
          <path d="M88 118C60 122 30 112 22 86c26-2 58 6 72 24zM150 108c6-24 28-42 52-44-2 26-22 46-46 52z" />
          <ellipse cx="116" cy="146" rx="52" ry="48" />
          <rect x="62" y="180" width="64" height="16" rx="6" />
          <rect x="190" y="180" width="62" height="16" rx="6" />
        </g>
        <path d="M84 112C66 112 44 106 34 94c20 0 40 6 52 16z" fill="#f2c4d0" />
        <path d="M202 64c-2 10-8 20-15 27l-19-14c10-8 21-13 34-13z" fill="#ff7a3d" />
        <path d="M300 138q12-2 10-14-14 0-16 12zM106 100q-6-24 16-26-4 8 6 12 2 12-8 16z" fill="#2b1226" />
        <ellipse cx="116" cy="168" rx="34" ry="24" fill="#fff6ec" />
        <g fill="none" stroke="#fff6ec" stroke-width="4" stroke-linecap="round">
          <path d="M86 136q9 8 18 0M126 132q9 8 18 0" />
        </g>
        <g fill="#4a1f3d">
          <circle cx="105" cy="162" r="3" /><circle cx="127" cy="160" r="3" />
          <path d="M108 176q8 6 16-1" fill="none" stroke="#4a1f3d" stroke-width="3" />
        </g>
        <g class="zs" fill="#ff7a3d" font-family="var(--font-title)" font-weight="700">
          <text x="214" y="88" font-size="20">z</text>
          <text x="232" y="64" font-size="28">z</text>
          <text x="256" y="38" font-size="40">Z</text>
        </g>
      </svg>
      <div class="slot">Din første bog</div>
      <div class="plank" />
    </div>
    <main>
      <h1>Her er helt stille</h1>
      <p>Sæt din første bog på hylden, så vågner æslet.</p>
      <button type="button" class="go" @click="said = 'Her åbner Tilføj bog.'">+ Tilføj din første bog</button>
      <button type="button" class="quiet" @click="said = 'Her kommer introen.'">Vis mig rundt</button>
      <p role="status">{{ said }}</p>
    </main>
  </div>
</template>

<style scoped>
header { background: #4a1f3d; color: #fbeff4; font: 600 36px var(--font-title); padding: 20px; }
.scene { position: relative; display: flex; align-items: flex-end; justify-content: center; gap: 16px; background: var(--surface-pink); padding: 48px 16px 34px; }
svg { width: min(320px, 68%); }
.slot { display: grid; place-items: center; width: 80px; height: 130px; border: 2px dashed var(--muted); border-radius: 6px; text-align: center; color: var(--muted); font-weight: 600; font-size: 14px; }
.plank { position: absolute; left: 0; right: 0; bottom: 18px; height: 18px; background: #c98a6b; border-bottom: 4px solid #a5694b; }
.zs text { animation: nod 2.4s ease-in-out infinite; }
.zs text:nth-child(2) { animation-delay: 0.3s; }
.zs text:nth-child(3) { animation-delay: 0.6s; }
@keyframes nod { 50% { opacity: 0.35; translate: 0 -5px; } }
main { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 36px 20px; text-align: center; }
h1, p { margin: 0; }
h1 { font-family: var(--font-title); }
p { max-width: 320px; color: var(--muted); }
button { min-height: 48px; border: 0; border-radius: 999px; font: 600 17px var(--font-text); cursor: pointer; }
.go { padding: 0 28px; background: var(--accent); color: #1d1520; }
.quiet { background: none; color: var(--muted); text-decoration: underline; }
</style>
