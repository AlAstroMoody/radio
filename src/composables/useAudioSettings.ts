// Хранит все настройки аудио (громкость, скорость, эквалайзер, визуализация) в localStorage
// Предоставляет готовые пресеты эквалайзера и автоматически применяет настройки к аудио элементу

import type { Ref } from 'vue'

import { useStorage } from '@vueuse/core'
import { computed } from 'vue'

export type BackgroundEffect = 'fire' | 'none' | 'snow'

// Актуальный фон по умолчанию. При выпуске нового тематического фона
// добавь его в BackgroundEffect и список опций, затем поменяй значение здесь:
// пользователи без своего выбора увидят новый фон, а сохранённый выбор
// останется нетронутым.
const DEFAULT_BACKGROUND_EFFECT: BackgroundEffect = 'snow'

interface BackgroundEffectPreference {
  userSelected: boolean
  value: BackgroundEffect
}

type StoredBackgroundEffect = BackgroundEffect | BackgroundEffectPreference

function readBackgroundEffectPreference(
  stored: StoredBackgroundEffect,
): BackgroundEffectPreference {
  // Старый формат — просто строка. Считаем её выбором пользователя,
  // чтобы обновление дефолта не перезаписало настройку.
  return typeof stored === 'string'
    ? { userSelected: true, value: stored }
    : stored
}

export interface EqualizerPreset {
  name: string
  settings: FilterSettings
}

export interface FilterSettings {
  bass: { frequency: number, gain: number }
  mid: { frequency: number, gain: number }
  treble: { frequency: number, gain: number }
}

export interface useAudioSettingsReturn {
  applyPreset: (presetName: string) => void
  autoplay: Ref<boolean>
  backgroundEffect: Ref<BackgroundEffect>
  electricEffects: Ref<boolean>
  equalizerPresets: { name: string, settings: { bass: { frequency: number, gain: number }, mid: { frequency: number, gain: number }, treble: { frequency: number, gain: number } } }[]
  filterSettings: Ref<{ bass: { frequency: number, gain: number }, mid: { frequency: number, gain: number }, treble: { frequency: number, gain: number } }>
  fireAudioReactive: Ref<boolean>
  loop: Ref<boolean>
  playbackRate: Ref<number>
  selectedPreset: Ref<string>
  visualization: Ref<string>
  visualizationFPS: Ref<number>
  visualizationIntensity: Ref<number>
  volume: Ref<number>
}

export function useAudioSettings(): useAudioSettingsReturn {
  const volume = useStorage('audio-volume', 100)
  const playbackRate = useStorage('audio-playback-rate', 1)
  const loop = useStorage('audio-loop', false)
  const autoplay = useStorage('audio-autoplay', false)
  const visualization = useStorage('audio-visualization', 'bars')
  const visualizationIntensity = useStorage('visualization-intensity', 1)
  const visualizationFPS = useStorage('visualization-fps', 60)
  const electricEffects = useStorage('electric-effects', true)
  const fireAudioReactive = useStorage('fire-audio-reactive', true)

  const storedBackgroundEffect = useStorage<StoredBackgroundEffect>(
    'background-effect',
    { userSelected: false, value: DEFAULT_BACKGROUND_EFFECT },
  )
  const initialBackgroundEffect = readBackgroundEffectPreference(storedBackgroundEffect.value)

  if (!initialBackgroundEffect.userSelected && initialBackgroundEffect.value !== DEFAULT_BACKGROUND_EFFECT) {
    storedBackgroundEffect.value = {
      userSelected: false,
      value: DEFAULT_BACKGROUND_EFFECT,
    }
  }
  else if (typeof storedBackgroundEffect.value === 'string') {
    storedBackgroundEffect.value = initialBackgroundEffect
  }

  const backgroundEffect = computed<BackgroundEffect>({
    get: () => readBackgroundEffectPreference(storedBackgroundEffect.value).value,
    set: (value) => {
      storedBackgroundEffect.value = {
        userSelected: true,
        value,
      }
    },
  })

  const selectedPreset = useStorage('audio-equalizer-preset', 'default')
  const filterSettings = useStorage<FilterSettings>('audio-filter-settings', {
    bass: { frequency: 100, gain: 0 },
    mid: { frequency: 1000, gain: 0 },
    treble: { frequency: 4000, gain: 0 },
  })

  const equalizerPresets: EqualizerPreset[] = [
    { name: 'default', settings: { bass: { frequency: 250, gain: 0 }, mid: { frequency: 1000, gain: 0 }, treble: { frequency: 4000, gain: 0 } } },
    { name: 'Pop', settings: { bass: { frequency: 250, gain: 6 }, mid: { frequency: 1000, gain: -2 }, treble: { frequency: 4000, gain: 4 } } },
    { name: 'Rock', settings: { bass: { frequency: 200, gain: 8 }, mid: { frequency: 1200, gain: 4 }, treble: { frequency: 4000, gain: 2 } } },
    { name: 'Jazz', settings: { bass: { frequency: 250, gain: 4 }, mid: { frequency: 800, gain: 3 }, treble: { frequency: 4000, gain: -2 } } },
    { name: 'Electronic', settings: { bass: { frequency: 200, gain: 10 }, mid: { frequency: 1000, gain: 2 }, treble: { frequency: 4500, gain: 6 } } },
    { name: 'Speech', settings: { bass: { frequency: 250, gain: -4 }, mid: { frequency: 2000, gain: 6 }, treble: { frequency: 4000, gain: -2 } } },
  ]

  function applyPreset(presetName: string): void {
    const preset = equalizerPresets.find(p => p.name === presetName)
    if (preset) {
      filterSettings.value = { ...preset.settings }
      selectedPreset.value = presetName
    }
  }

  return {
    applyPreset,
    autoplay,
    backgroundEffect,
    electricEffects,
    equalizerPresets,
    filterSettings,
    fireAudioReactive,
    loop,
    playbackRate,
    selectedPreset,
    visualization,
    visualizationFPS,
    visualizationIntensity,
    volume,
  }
}
