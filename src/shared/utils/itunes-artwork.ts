// Обложки из открытого iTunes Search API: у радиостанций своих картинок нет,
// поэтому арт ищется по названию станции (ключи не нужны, CORS отдаётся `*`).
// Части станций (обычно миксы) iTunes ничего не находит — тогда UI рисует заглушку.
// Результаты кешируются в памяти, чтобы не дёргать API на каждое переключение.
// NB: `itunes.apple.com/search` — редиректор, и для iOS/iPadOS-клиентов (например,
// в DevTools с включённой эмуляцией iPad) он отвечает `301 → musics://…` вместо
// JSON, так что арт в такой сессии не придёт — это поведение Apple, не код.

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search'
const ARTWORK_SIZE = 600
const SEARCH_LIMIT = 5

interface ItunesSearchResponse {
  resultCount: number
  results: ItunesTrack[]
}

interface ItunesTrack {
  artistName?: string
  artworkUrl100?: string
  collectionName?: string
  trackName?: string
}

const artworkCache = new Map<string, string | undefined>()
const pendingRequests = new Map<string, Promise<string | undefined>>()

export function clearItunesArtworkCache(): void {
  artworkCache.clear()
}

export function fetchItunesArtwork(query: string): Promise<string | undefined> {
  const key = normalizeTerm(query)
  if (!key)
    return Promise.resolve(undefined)

  if (artworkCache.has(key))
    return Promise.resolve(artworkCache.get(key))

  const pending = pendingRequests.get(key)
  if (pending)
    return pending

  const request = requestArtwork(query, key).finally(() => pendingRequests.delete(key))
  pendingRequests.set(key, request)
  return request
}

/** Апскейл стандартного `artworkUrl100` (`.../100x100bb.jpg`) до нужного размера. */
export function upscaleItunesArtwork(url: string, size = ARTWORK_SIZE): string {
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, `/${size}x${size}bb.$1`)
}

function normalizeTerm(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

function pickBestArtwork(results: ItunesTrack[], term: string): string | undefined {
  const queryTokens = tokenize(term)
  let bestTrack: ItunesTrack | undefined
  let bestScore = -1

  for (const track of results) {
    if (!track.artworkUrl100)
      continue

    const trackTokens = tokenize(`${track.artistName ?? ''} ${track.trackName ?? ''} ${track.collectionName ?? ''}`)
    const score = queryTokens.filter(token => trackTokens.includes(token)).length

    if (score > bestScore) {
      bestTrack = track
      bestScore = score
    }
  }

  return bestTrack?.artworkUrl100
    ? upscaleItunesArtwork(bestTrack.artworkUrl100)
    : undefined
}

async function requestArtwork(query: string, key: string): Promise<string | undefined> {
  try {
    const artwork = await searchArtwork(query)
    artworkCache.set(key, artwork)
    return artwork
  }
  catch {
    // Сеть/API недоступны — ничего не кешируем, повторим при следующем переключении.
    return undefined
  }
}

async function searchArtwork(term: string): Promise<string | undefined> {
  const url = new URL(ITUNES_SEARCH_URL)
  url.searchParams.set('term', term)
  url.searchParams.set('media', 'music')
  url.searchParams.set('limit', String(SEARCH_LIMIT))

  const response = await fetch(url.toString())
  if (!response.ok)
    return undefined

  const data: ItunesSearchResponse = await response.json()
  return pickBestArtwork(data.results ?? [], term)
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(token => token.length >= 2)
}
