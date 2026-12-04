<script setup lang="ts">
import { useSnowShader } from 'composables/useSnowShader'
import { useTheme } from 'composables/useTheme'
import { onBeforeUnmount, useTemplateRef, watch } from 'vue'

const { isDark } = useTheme()
const canvas = useTemplateRef('canvas')
const { fps, isReady } = useSnowShader(canvas, {
  fps: 60,
  isDark,
  resolutionScale: 0.65,
})

watch(isReady, (ready) => {
  document.documentElement.classList.toggle('snow-shader-ready', ready)
}, { immediate: true })

onBeforeUnmount(() => {
  document.documentElement.classList.remove('snow-shader-ready')
})
</script>

<template>
  <div class="snow-scene" aria-hidden="true">
    <canvas ref="canvas" class="block size-full" />
  </div>
  <div
    class="fixed sm:bottom-4 top-2 sm:top-auto bottom-auto right-4 z-[45] rounded-md border border-white/20 bg-black/60 px-2 py-0.5 font-mono text-xs text-white pointer-events-none xl:bottom-52"
    aria-hidden="true"
  >
    {{ fps }} FPS
  </div>
</template>

<style scoped>
.snow-scene {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}
</style>
