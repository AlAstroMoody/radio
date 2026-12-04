<script setup lang="ts">
import type { BackgroundEffect } from 'composables/useAudioSettings'

import { useAudioSettings } from 'composables/useAudioSettings'
import { storeToRefs } from 'pinia'
import { BaseSelect, CheckboxInput, RangeInput } from 'shared'
import { usePlaybackStore } from 'stores'
import { computed } from 'vue'

const playbackStore = usePlaybackStore()
const { isMusicMode } = storeToRefs(playbackStore)
const {
  applyPreset,
  autoplay,
  backgroundEffect,
  electricEffects,
  equalizerPresets,
  filterSettings,
  fireAudioReactive,
  playbackRate,
  selectedPreset,
  visualization,
  visualizationFPS,
  visualizationIntensity,
  volume,
} = useAudioSettings()

function handlePresetChange(presetName: string) {
  if (presetName) {
    applyPreset(presetName)
  }
}

const backgroundEffectOptions: { label: string, value: BackgroundEffect }[] = [
  { label: 'Fire', value: 'fire' },
  { label: 'Snow', value: 'snow' },
  { label: 'Base', value: 'none' },
]

const playbackRateOptions = [
  { label: '0.5x', value: 0.5 },
  { label: '0.75x', value: 0.75 },
  { label: '1x', value: 1 },
  { label: '1.25x', value: 1.25 },
  { label: '1.5x', value: 1.5 },
  { label: '2x', value: 2 },
]

const visualizationOptions = [
  { label: 'Bars', value: 'bars' },
  { label: 'Cover art', value: 'cover' },
  { label: 'Radial', value: 'radial' },
  { label: 'Waveform', value: 'waveform' },
  { label: 'Particle', value: 'particle' },
  { label: 'Spectrum', value: 'spectrum' },
  { label: 'HexagonGrid', value: 'hexagongrid' },
  { label: 'Nothing', value: '' },
]

const showVisTuning = computed(() => !!visualization.value && visualization.value !== 'cover')
const playbackRateEnabled = computed(() => isMusicMode.value)
const electricEffectsEnabled = computed(() => showVisTuning.value)
const fireEffectEnabled = computed(() => backgroundEffect.value === 'fire')
</script>

<template>
  <div class="flex flex-col gap-3 p-4 w-fit max-h-[90vh] overflow-y-auto">
    <div class="text-center font-blackcraft text-3xl text-black dark:text-white">
      Settings
    </div>
    <RangeInput
      v-model="volume"
      label="Volume"
      :min="0"
      :max="100"
      unit="%"
    />

    <BaseSelect
      v-model="playbackRate"
      :options="playbackRateOptions"
      placeholder="default"
      label="Playback Rate:"
      :disabled="!playbackRateEnabled"
    />
    <BaseSelect v-model="visualization" :options="visualizationOptions" placeholder="default" label="Visualization:" />

    <BaseSelect
      v-model="selectedPreset" :options="equalizerPresets.map((preset) => ({
        label: preset.name,
        value: preset.name,
      }))" placeholder="default" label="Equalizer Preset:" @change="handlePresetChange"
    />

    <div class="flex flex-col gap-2 pl-3 p-2 bg-purple-500/15 border border-purple-500/50 rounded-lg shadow-md dark:bg-purple-500/20 dark:border-purple-500/50 dark:shadow-lg">
      <RangeInput
        v-for="(filter, key) in filterSettings"
        :key="`${key}-${selectedPreset}`"
        v-model="filter.gain"
        :label="key.charAt(0).toUpperCase() + key.slice(1)"
        :min="-12"
        :max="12"
        unit=" dB"
        class="w-full!"
      />
    </div>

    <BaseSelect
      v-model="backgroundEffect"
      :options="backgroundEffectOptions"
      label="Background:"
    />

    <CheckboxInput
      v-if="backgroundEffect === 'fire'"
      v-model="fireAudioReactive"
      label="Fire Audio Reactive"
      :disabled="!fireEffectEnabled"
    />

    <template v-if="showVisTuning">
      <RangeInput
        v-model="visualizationIntensity"
        label="Vis. Intensity"
        :min="0.5"
        :max="2"
        :step="0.1"
        unit="x"
        :format-value="(value) => value.toFixed(1)"
      />

      <RangeInput
        v-model="visualizationFPS"
        label="Vis. FPS"
        :min="30"
        :max="144"
        :step="1"
        unit=" FPS"
      />
    </template>

    <CheckboxInput
      v-model="autoplay"
      label="Autoplay"
    />

    <CheckboxInput
      v-model="electricEffects"
      label="Electric Effects"
      :disabled="!electricEffectsEnabled"
    />

    <a
      href="https://github.com/AlAstroMoody/radio/issues"
      target="_blank"
      rel="noopener noreferrer"
      class="mt-1 text-right text-sm text-purple-600 underline-offset-2 hover:underline dark:text-purple-300"
    >
      Report an issue
    </a>
  </div>
</template>
