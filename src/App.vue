<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { TowerGame } from './game.js'

const STORAGE_KEY = 'towerstack:best'

function loadBest() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY))
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

const canvasEl = ref(null)
const score = ref(0)
const best = ref(loadBest())
const gameOver = ref(false)
const isNewBest = ref(false)
const perfectText = ref('')
const perfectTick = ref(0)

let game = null
let perfectTimer = 0

function handleScore(nextScore) {
  score.value = nextScore
}

function handlePerfect(combo) {
  perfectText.value = combo > 1 ? `Perfect ×${combo}` : 'Perfect'
  perfectTick.value++
  clearTimeout(perfectTimer)
  perfectTimer = window.setTimeout(() => {
    perfectText.value = ''
  }, 850)
}

function handleGameOver(finalScore) {
  gameOver.value = true
  if (finalScore > best.value) {
    best.value = finalScore
    isNewBest.value = finalScore > 0
    try {
      localStorage.setItem(STORAGE_KEY, String(finalScore))
    } catch {
      /* storage can be unavailable */
    }
  }
}

function onPointerDown(event) {
  if (gameOver.value) return
  if (event.isPrimary === false) return
  if (event.button !== undefined && event.button !== 0) return
  game?.drop()
}

function onKeyDown(event) {
  if (event.code !== 'Space' && event.code !== 'Enter') return
  if (event.target instanceof HTMLButtonElement) return
  event.preventDefault()
  if (event.repeat) return
  if (gameOver.value) {
    restart()
  } else {
    game?.drop()
  }
}

function restart() {
  gameOver.value = false
  isNewBest.value = false
  perfectText.value = ''
  clearTimeout(perfectTimer)
  game?.restart()
}

onMounted(() => {
  game = new TowerGame(canvasEl.value, {
    onScore: handleScore,
    onGameOver: handleGameOver,
    onPerfect: handlePerfect,
  })
  game.start()
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  game?.destroy()
  game = null
  window.removeEventListener('keydown', onKeyDown)
  clearTimeout(perfectTimer)
})
</script>

<template>
  <main class="game" @pointerdown="onPointerDown">
    <canvas ref="canvasEl" class="game-canvas" aria-label="Tower Stack game" />
    <div class="vignette" aria-hidden="true" />

    <header class="hud">
      <div class="stat">
        <span class="label">Score</span>
        <span class="value" aria-live="polite">{{ score }}</span>
      </div>
      <div class="brand" aria-hidden="true">Tower<span>Stack</span></div>
      <div class="stat stat--right">
        <span class="label">Best</span>
        <span class="value">{{ best }}</span>
      </div>
    </header>

    <div v-if="perfectText" :key="perfectTick" class="perfect">
      {{ perfectText }}
    </div>

    <div v-if="!gameOver" class="hint">
      <span>Tap</span><span class="hint-space"> or press <kbd>Space</kbd></span> to drop
    </div>

    <div v-if="gameOver" class="overlay">
      <section class="card" role="dialog" aria-modal="true" aria-label="Game over">
        <p class="eyebrow">The tower fell</p>
        <h1>Game Over</h1>
        <p class="final">{{ score }}<span>blocks</span></p>
        <p v-if="isNewBest" class="newbest">★ New best!</p>
        <p v-else class="bestline">Best · {{ best }}</p>
        <button type="button" @pointerdown.stop @click="restart">Play Again</button>
        <p class="tip">Press Space or hit Play Again</p>
      </section>
    </div>
  </main>
</template>
