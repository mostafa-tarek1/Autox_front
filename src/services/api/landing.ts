import { api } from '@/services/api/client'

/**
 * The landing page's sections (`GET structures/{key}`, spec 023 §21): public, Arabic or English
 * (an Urdu reader gets the Arabic, C-246), `404` until the admin saves one. The fields marked HTML
 * are the editor's sanitized HTML (read with `parseRichHtml`); the others are plain text.
 */
export interface LandingHero {
  /** The badge. */
  slogan: string
  title_primary: string
  title_highlight: string
  title_accent: string
  /** HTML. Not drawn: the design's hero has no subtitle. */
  subtitle: string
  button_text: string
  button_link: string | null
  hero_image: string | null
}

export interface LandingAbout {
  /** `description` is HTML; `image` is `null` until one is uploaded. */
  about_us: { title: string; description: string; image: string | null }
  /** The figures under the photo, 4 at most, as typed («+50.000»). */
  stats: Array<{ value: string; label: string }>
}

/** «المميزات». `cards[].description` is HTML. */
export interface LandingFeatures {
  subtitle: string
  title: string
  cards: Array<{ title: string; description: string }>
}

export interface LandingTestimonial {
  quote: string
  name: string
  role: string | null
}

/** «التقييمات». */
export interface LandingTestimonials {
  subtitle: string
  title: string
  items: LandingTestimonial[]
}

export interface LandingSections {
  hero: LandingHero
  about: LandingAbout
  why_choose_us: LandingFeatures
  testimonials: LandingTestimonials
}

export function fetchLandingSection<K extends keyof LandingSections>(
  key: K,
): Promise<LandingSections[K]> {
  return api<LandingSections[K]>(`structures/${key}`)
}
