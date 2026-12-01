<script setup lang="ts">
import type { Wave } from 'shared/types/audio'

import { useStorage } from '@vueuse/core'
import { useDragDrop } from 'composables/useDragDrop'
import { useRadio } from 'composables/useRadio'
import { useScrollToActive } from 'composables/useScrollToActive'
import { useToast } from 'composables/useToast'
import { storeToRefs } from 'pinia'
import { BaseButton, iStation, ListDragHandle, ListSkeleton } from 'shared'
import { useStationsStore } from 'stores'
import { computed, useTemplateRef, watch } from 'vue'

// Псевдокатегории для фильтра: «все станции» и станции без категории.
// Значения с подчёркиваниями, чтобы не совпасть с id реальной категории из API
const ALL_CATEGORIES_ID = '__all__'
const OTHER_CATEGORY_ID = '__other__'

const chipClasses = {
  active: 'border-purple-400/80 bg-purple-500/40 font-bold text-black shadow-md shadow-purple-500/30 dark:border-purple-400/80 dark:bg-purple-500/50 dark:text-white',
  idle: 'border-glass-purple-border bg-glass/40 text-gray-600 hover:border-purple-400/50 hover:bg-purple-500/10 dark:bg-glass-purple/30 dark:text-blue-100 dark:hover:bg-purple-500/20',
}

interface CategoryFilter {
  count: number
  id: string
  name: string
}

interface StationEntry {
  // Глобальный индекс станции в userRadios — drag&drop работает по общему списку
  index: number
  radio: Wave
}

const { activeRadio, changeActiveRadio, reorderRadios } = useRadio()
const stationsStore = useStationsStore()
const { showToast } = useToast()
const { categories, isStationsLoading, stationsError, userRadios } = storeToRefs(stationsStore)

watch(stationsError, (error) => {
  if (error && !userRadios.value.length)
    showToast(error)
})

const buttonsContainer = useTemplateRef('buttonsContainer')
const scrollContainer = useTemplateRef('scrollContainer')

// Выбранный фильтр переживает перезагрузку страницы
const activeCategory = useStorage<string>('station-category-filter', ALL_CATEGORIES_ID)

const categoryCounts = computed(() => {
  const counts = new Map<string, number>()
  for (const radio of userRadios.value) {
    const key = getCategoryKey(radio)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
})

// Чипы фильтра: «All» + только те категории, в которых сейчас есть станции
const categoryFilters = computed<CategoryFilter[]>(() => {
  const filters: CategoryFilter[] = [
    { count: userRadios.value.length, id: ALL_CATEGORIES_ID, name: 'All' },
  ]

  const knownIds = new Set<string>()
  for (const category of categories.value) {
    knownIds.add(category.id)
    const count = categoryCounts.value.get(category.id) ?? 0
    if (count > 0)
      filters.push({ count, id: category.id, name: category.name })
  }

  const otherCount = categoryCounts.value.get(OTHER_CATEGORY_ID) ?? 0
  if (otherCount > 0)
    filters.push({ count: otherCount, id: OTHER_CATEGORY_ID, name: 'Other' })

  // Категория есть у станции, но её нет в справочнике — показываем как есть
  for (const [id, count] of categoryCounts.value) {
    if (id !== OTHER_CATEGORY_ID && !knownIds.has(id))
      filters.push({ count, id, name: id })
  }

  return filters
})

// Станции выбранного фильтра в сохранённом порядке; index — глобальный, для drag&drop
const stationEntries = computed<StationEntry[]>(() => {
  const entries: StationEntry[] = []
  userRadios.value.forEach((radio, index) => {
    if (activeCategory.value === ALL_CATEGORIES_ID || getCategoryKey(radio) === activeCategory.value)
      entries.push({ index, radio })
  })
  return entries
})

const stationRadios = computed(() => stationEntries.value.map(entry => entry.radio))

watch(categoryFilters, (filters) => {
  if (!filters.some(filter => filter.id === activeCategory.value))
    activeCategory.value = ALL_CATEGORIES_ID
})

const dragDrop = useDragDrop(
  {
    onReorder: (fromIndex, toIndex) => {
      reorderRadios(fromIndex, toIndex)
    },
  },
  {
    enableMouse: true,
    enableTouch: true,
    touchThreshold: 12,
  },
)

useScrollToActive({
  activeItem: activeRadio,
  buttonsContainer,
  findActiveIndex: (items: Wave[], active: undefined | Wave) =>
    items.findIndex((radio: Wave) => radio.id === active?.id),
  items: stationRadios,
  scrollContainer,
})

function getCategoryKey(radio: Wave): string {
  return radio.category || OTHER_CATEGORY_ID
}

function handleRadioClick(radioId: number): void {
  changeActiveRadio(radioId)
}

function isDropBefore(index: number): boolean {
  return dragDrop.state.dragOverIndex === index
    && dragDrop.state.insertPosition === 'before'
    && dragDrop.state.draggedIndex !== index
}

function selectCategory(categoryId: string): void {
  activeCategory.value = categoryId
}
</script>

<template>
  <div class="font-medium flex h-full min-h-0 max-w-full flex-col overflow-hidden border-gray-200/50 p-4 px-1 dark:border-gray-600/50">
    <div class="mb-4 font-blackcraft text-3xl text-black dark:text-white text-center shrink-0">
      radio stations
    </div>
    <div v-if="isStationsLoading && !userRadios.length" class="text-xs text-center mb-2 shrink-0 dark:text-white">
      Loading stations...
    </div>
    <div v-else-if="stationsError && !userRadios.length" class="mb-2 flex shrink-0 flex-col items-center gap-2 px-2 text-center">
      <p class="text-xs text-purple-500 dark:text-purple-400">
        Failed to load stations
      </p>
      <button
        type="button"
        class="rounded-lg border border-glass-purple-border bg-glass px-3 py-1.5 text-xs text-black dark:bg-glass-purple/40 dark:text-white"
        @click="stationsStore.fetchStations({ force: true })"
      >
        Retry
      </button>
    </div>
    <div
      v-if="userRadios.length"
      class="mb-2 flex shrink-0 flex-wrap gap-2 px-1"
      role="group"
      aria-label="Filter stations by category"
    >
      <button
        v-for="filter in categoryFilters"
        :key="filter.id"
        type="button"
        :aria-pressed="activeCategory === filter.id"
        class="max-w-full truncate rounded-full border px-3.5 py-2 text-sm transition-colors duration-150"
        :class="activeCategory === filter.id ? chipClasses.active : chipClasses.idle"
        @click="selectCategory(filter.id)"
      >
        {{ filter.name }}
        <span class="ml-1 text-xs opacity-70">{{ filter.count }}</span>
      </button>
    </div>
    <div v-if="userRadios.length" class="text-xs text-center mb-2 shrink-0 dark:text-white">
      use ⋮ handle to reorder
    </div>

    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-auto overscroll-y-contain md:max-h-[600px]">
      <ListSkeleton v-if="isStationsLoading && !userRadios.length" />
      <div
        v-else
        ref="buttonsContainer"
        class="pl-2 pr-2 flex flex-col gap-3 py-3 list-optimized"
      >
        <p
          v-if="!stationEntries.length"
          class="px-4 py-8 text-center text-sm opacity-70 dark:text-white"
        >
          No stations yet
        </p>
        <BaseButton
          v-for="entry in stationEntries"
          :key="entry.radio.id"
          :label="entry.radio.name"
          variant="list"
          class="relative flex max-w-full items-center gap-1"
          :class="[
            dragDrop.createHandlers(entry.index, entry.radio).row.class,
            isDropBefore(entry.index) && 'outline-2 outline-purple-500 dark:outline-purple-400 outline-offset-[-6px]',
          ]"
          :style="isDropBefore(entry.index) ? { boxShadow: '0 0 8px rgba(168, 85, 247, 0.8), 0 0 4px rgba(168, 85, 247, 0.6)' } : undefined"
          :active="entry.radio.id === activeRadio?.id"
          v-bind="{
            ...dragDrop.createHandlers(entry.index, entry.radio).row,
            ...dragDrop.createHandlers(entry.index, entry.radio).dropTarget,
          }"
          @click="handleRadioClick(entry.radio.id)"
        >
          <ListDragHandle v-bind="dragDrop.createHandlers(entry.index, entry.radio).dragHandle" />
          <div class="flex min-w-0 flex-1 items-center">
            <iStation v-if="entry.radio.id === activeRadio?.id" class="mr-2 shrink-0" />
            <span class="truncate">{{ entry.radio.name }}</span>
          </div>
        </BaseButton>
      </div>
    </div>
  </div>
</template>
