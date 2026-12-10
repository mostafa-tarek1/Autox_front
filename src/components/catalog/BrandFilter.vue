<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import ArrowDownIcon from '@/assets/icons/arrow-down-01--stroke-standard.svg'
import SearchIcon from '@/assets/icons/search-01--stroke-standard.svg'
import { useLocale } from '@/composables/useLocale'
import { useLocalizedText } from '@/composables/useLocalizedText'
import { findOriginCountry } from '@/mocks/catalog'
import type { CarBrand, CatalogFilter, PartType } from '@/types/catalog'

/**
 * Sidebar filter of the search results: a car brand, then within it a type ("أصلي / تجاري") and a
 * country of origin, each optional and combined (`car_brand_id`, `part_type`, `origin_country_id`).
 * Picking a brand filters by it alone and opens its options; picking it again clears the filter.
 * Picking an option again clears it.
 */
const props = defineProps<{ brands: CarBrand[] }>()
const selection = defineModel<CatalogFilter | null>({ default: null })
const { t } = useI18n()
const { direction } = useLocale()
const localized = useLocalizedText()

const query = ref('')
const expandedId = ref<string | null>(null)

const filteredBrands = computed(() => {
  const term = query.value.trim()
  return term
    ? props.brands.filter((brand) =>
        localized(brand.name).toLowerCase().includes(term.toLowerCase()),
      )
    : props.brands
})

function pickBrand(brandId: string): void {
  if (isBrandActive(brandId)) {
    selection.value = null
    expandedId.value = null
    return
  }
  selection.value = { brandId, partType: null, countryId: null }
  expandedId.value = brandId
}

function isBrandActive(brandId: string): boolean {
  return selection.value?.brandId === brandId
}

/** A picked brand takes the options' active look: a thin accent border. */
function brandClasses(brandId: string): string {
  if (isBrandActive(brandId)) {
    return 'rounded-xl border-[0.5px] border-accent bg-surface'
  }
  return expandedId.value === brandId
    ? 'border-b-[0.6px] border-transparent bg-surface'
    : 'border-b-[0.6px] border-line hover:border-transparent'
}

function current(brandId: string): CatalogFilter {
  return selection.value?.brandId === brandId
    ? selection.value
    : { brandId, partType: null, countryId: null }
}

function pickType(brandId: string, partType: PartType): void {
  const filter = current(brandId)
  selection.value = { ...filter, partType: filter.partType === partType ? null : partType }
}

function pickCountry(brandId: string, countryId: string): void {
  const filter = current(brandId)
  selection.value = { ...filter, countryId: filter.countryId === countryId ? null : countryId }
}

function isTypeActive(brandId: string, partType: PartType): boolean {
  return selection.value?.brandId === brandId && selection.value.partType === partType
}

function isCountryActive(brandId: string, countryId: string): boolean {
  return selection.value?.brandId === brandId && selection.value.countryId === countryId
}

function countryName(entry: CarBrand['countries'][number]): string {
  if (entry.name) {
    return localized(entry.name)
  }
  const country = findOriginCountry(entry.countryId)
  return country ? localized(country.name) : entry.countryId
}

const option =
  'flex h-11 w-full items-center justify-between rounded-xl border-[0.5px] bg-white p-2 transition-colors'
</script>

<template>
  <aside
    class="flex flex-col gap-3.5 rounded-2xl bg-white p-4"
    :aria-label="t('catalog.carBrands')"
  >
    <h2 class="text-h4 text-ink">{{ t('catalog.carBrands') }}</h2>

    <label
      class="flex h-[41px] items-center gap-2 rounded-lg border-[0.5px] border-line bg-surface p-2"
    >
      <SearchIcon class="size-4 shrink-0 text-secondary" aria-hidden="true" />
      <span class="sr-only">{{ t('catalog.searchBrand') }}</span>
      <input
        v-model="query"
        type="search"
        :placeholder="t('catalog.searchBrand')"
        class="min-w-0 flex-1 bg-transparent text-body-md outline-none placeholder:text-placeholder"
      />
    </label>

    <!-- The list scrolls under the search field; the design puts its thin accent scrollbar on
      the physical right in both directions. -->
    <div dir="ltr" class="scrollbar-accent max-h-[581px] min-h-0 flex-1 overflow-y-auto">
      <ul :dir="direction" class="pr-2">
        <li v-for="brand in filteredBrands" :key="brand.id">
          <button
            type="button"
            class="group flex h-[64.6px] w-full items-center justify-between gap-3.5 px-2 py-3 transition-colors hover:bg-surface"
            :class="brandClasses(brand.id)"
            :aria-expanded="expandedId === brand.id"
            :aria-pressed="isBrandActive(brand.id)"
            @click="pickBrand(brand.id)"
          >
            <span class="flex items-center gap-2">
              <span
                v-if="brand.logo"
                class="grid size-10 shrink-0 place-items-center rounded-[6.67px] bg-white p-1"
              >
                <img
                  :src="brand.logo"
                  :alt="localized(brand.name)"
                  width="32"
                  height="32"
                  class="max-h-8 object-contain"
                />
              </span>
              <span
                class="text-body-md transition-colors group-hover:text-primary"
                :class="
                  expandedId === brand.id || isBrandActive(brand.id)
                    ? 'text-primary'
                    : 'text-secondary'
                "
                >{{ localized(brand.name) }}</span
              >
            </span>
            <span class="flex items-center gap-2">
              <span v-if="brand.partsCount !== undefined" class="text-body-sm text-primary">{{
                brand.partsCount
              }}</span>
              <ArrowDownIcon
                class="size-4 text-secondary transition-transform"
                :class="expandedId === brand.id && 'rotate-180'"
                aria-hidden="true"
              />
            </span>
          </button>

          <div v-if="expandedId === brand.id" class="flex flex-col gap-3 bg-surface p-2">
            <div
              v-for="group in ['partTypes', 'countries'] as const"
              :key="group"
              role="group"
              :aria-label="t(`catalog.filter.${group}`)"
              class="flex flex-col gap-1"
            >
              <p class="px-1 text-body-sm text-secondary" aria-hidden="true">
                {{ t(`catalog.filter.${group}`) }}
              </p>
              <template v-if="group === 'partTypes'">
                <button
                  v-for="entry in brand.partTypes"
                  :key="entry.type"
                  type="button"
                  :class="[
                    option,
                    isTypeActive(brand.id, entry.type)
                      ? 'border-accent'
                      : 'group border-transparent hover:border-accent',
                  ]"
                  :aria-pressed="isTypeActive(brand.id, entry.type)"
                  @click="pickType(brand.id, entry.type)"
                >
                  <span
                    class="text-h4"
                    :class="
                      isTypeActive(brand.id, entry.type)
                        ? 'text-primary'
                        : 'text-muted group-hover:text-primary'
                    "
                  >
                    {{ t(`catalog.partTypes.${entry.type}`) }}
                  </span>
                  <span v-if="entry.count !== undefined" class="text-body-md text-primary">{{
                    entry.count
                  }}</span>
                </button>
              </template>
              <template v-else>
                <button
                  v-for="entry in brand.countries"
                  :key="entry.countryId"
                  type="button"
                  :class="[
                    option,
                    isCountryActive(brand.id, entry.countryId)
                      ? 'border-accent'
                      : 'group border-transparent hover:border-accent',
                  ]"
                  :aria-pressed="isCountryActive(brand.id, entry.countryId)"
                  @click="pickCountry(brand.id, entry.countryId)"
                >
                  <span
                    class="text-h4"
                    :class="
                      isCountryActive(brand.id, entry.countryId)
                        ? 'text-primary'
                        : 'text-muted group-hover:text-primary'
                    "
                  >
                    {{ countryName(entry) }}
                  </span>
                  <span v-if="entry.count !== undefined" class="text-body-md text-primary">{{
                    entry.count
                  }}</span>
                </button>
              </template>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </aside>
</template>
