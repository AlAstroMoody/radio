// Обложка для радио: ищет арт по названию станции в открытом iTunes Search API.
// Аналог useMusicCover, но источник картинки — сеть, а не теги файла.

import type { MaybeRefOrGetter, Ref } from 'vue'

import { fetchItunesArtwork } from 'shared/utils/itunes-artwork'
import { computed, ref, toValue, watch } from 'vue'

export function useRadioArtwork(
  query: MaybeRefOrGetter<string | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
): {
  artworkTitle: Ref<string>
  artworkUrl: Ref<string | undefined>
  hasArtwork: Ref<boolean>
} {
  const artworkUrl = ref<string>()
  let requestId = 0

  const artworkTitle = computed(() => toValue(query)?.trim() || 'Cover art')

  const hasArtwork = computed(() => !!artworkUrl.value)

  watch(
    [() => toValue(query), () => toValue(enabled)],
    async ([current, isEnabled]) => {
      const token = ++requestId
      artworkUrl.value = undefined

      if (!isEnabled || !current)
        return

      const url = await fetchItunesArtwork(current)
      if (token !== requestId)
        return

      artworkUrl.value = url
    },
    { flush: 'post', immediate: true },
  )

  return {
    artworkTitle,
    artworkUrl,
    hasArtwork,
  }
}
