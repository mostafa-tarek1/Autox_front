import { api, apiEnvelope, ApiError, type ApiEnvelope } from '@/services/api/client'
import type {
  AvailabilityReplyItem,
  AvailabilityRequest,
} from '@/services/api/supplier/availability'
import type { SupplierOfferLine, SupplierRfq } from '@/services/api/supplier/rfqs'

/**
 * The supplier's WhatsApp links (spec 022 §5, 018 §1; 008 §3 and 014 §3): an availability request
 * to answer (`availability/{token}`) or a quotation request to price (`rfq-links/{token}`). They
 * open without the supplier's session: its PIN (or, before it has one, an SMS code and the PIN it
 * picks) buys an access token that opens that one request only, sent back in a header.
 *
 * Every call here goes without any session token.
 */

export type SupplierLinkKind = 'availability' | 'rfq'

export interface SupplierLink {
  kind: SupplierLinkKind
  /** The token of the WhatsApp link (64 letters and digits for an availability link). */
  token: string
}

const BASE: Readonly<Record<SupplierLinkKind, string>> = {
  availability: 'availability',
  rfq: 'rfq-links',
}

/** The header the link's own calls carry its access token in. */
export const LINK_ACCESS_HEADER: Readonly<Record<SupplierLinkKind, string>> = {
  availability: 'X-Availability-Token',
  rfq: 'X-Rfq-Token',
}

function linkPath(link: SupplierLink, action?: 'pin' | 'verify'): string {
  const path = `${BASE[link.kind]}/${encodeURIComponent(link.token)}`
  return action ? `${path}/${action}` : path
}

/**
 * What the link needs before it opens: the PIN (`pinSet`), or the SMS code and a new PIN (`open`:
 * nothing); or why it
 * will not open: every link of the supplier `locked` by wrong tries (`423`), the request `closed`
 * (`410`), or an unknown link (`404`). `message` is the server's, in the UI language.
 * `pinSet` is `null` when the server does not say (a server older than spec 022 C-281): the SMS
 * code step then finds out (`409 pin_already_set` means the supplier has a PIN).
 */
export type LinkGate =
  | { state: 'pin'; pinSet: boolean | null; pinLength: number }
  | { state: 'open' }
  | { state: 'locked' | 'closed' | 'invalid'; message: string }

/** Reads the link without an access token: its `401 pin_required` says what to ask for. */
export async function fetchLinkGate(link: SupplierLink): Promise<LinkGate> {
  try {
    await api<unknown>(linkPath(link), { token: null })
  } catch (caught) {
    const gate = refusal(caught)
    if (gate) {
      return gate
    }
    if (caught instanceof ApiError && caught.status === 401 && caught.code === 'pin_required') {
      return {
        state: 'pin',
        pinSet: caught.field<boolean>('pin_set') ?? null,
        pinLength: caught.field<number>('pin_length') ?? 4,
      }
    }
    throw caught
  }
  // Nothing asked for an access token.
  return { state: 'open' }
}

/** A refusal that closes the link for good (`423`, `410`, `404`), or `null`. */
export function refusal(caught: unknown): Extract<LinkGate, { message: string }> | null {
  if (!(caught instanceof ApiError)) {
    return null
  }
  if (caught.status === 423) {
    return { state: 'locked', message: caught.message }
  }
  if (caught.status === 410) {
    return { state: 'closed', message: caught.message }
  }
  if (caught.status === 404) {
    return { state: 'invalid', message: caught.message }
  }
  return null
}

export interface LinkCode {
  masked_identifier: string
  code_length: number
  expires_in_minutes: number
  pin_set?: boolean
}

/**
 * Sends the SMS code a supplier without a PIN opens the link with (5 a minute): `409
 * pin_already_set` when it has one, `429` cooldown, `503` not sent, and the refusals above.
 */
export function sendLinkCode(link: SupplierLink): Promise<LinkCode> {
  return api<LinkCode>(linkPath(link, 'pin'), { method: 'POST', token: null })
}

export interface LinkAccess {
  access_token: string
  /** The end of the reply window (availability) or `valid_until` (quotation). */
  expires_at: string
}

/**
 * Opens the link: `{pin}` when the supplier has a PIN, `{code, new_pin}` before (it saves the PIN
 * for every link after). `400` a wrong PIN or code, `409 pin_already_set` when another link picked
 * the PIN meanwhile, `422` on a missing field, and the refusals above (the 10th wrong try answers
 * `423` itself).
 */
export function verifyLink(
  link: SupplierLink,
  body: { pin: string } | { code: string; new_pin: string },
): Promise<LinkAccess> {
  return api<LinkAccess>(linkPath(link, 'verify'), {
    method: 'POST',
    body: { ...body },
    token: null,
  })
}

function storageKey(link: SupplierLink): string {
  return `autox.supplierLink.${link.kind}.${link.token}`
}

/** Kept for this tab only, for the link's own page to send in {@link LINK_ACCESS_HEADER}. */
export function saveLinkAccess(link: SupplierLink, access: LinkAccess): void {
  try {
    sessionStorage.setItem(storageKey(link), JSON.stringify(access))
  } catch {
    // Storage refused (private mode): the link asks for the PIN again next time.
  }
}

/** The link's access token while it lasts, or `null`. Browser only. */
export function readLinkAccess(link: SupplierLink, now: Date = new Date()): LinkAccess | null {
  try {
    const stored = sessionStorage.getItem(storageKey(link))
    const access = stored ? (JSON.parse(stored) as LinkAccess) : null
    return access && new Date(access.expires_at) > now ? access : null
  } catch {
    return null
  }
}

/** A locked link drops its access token (018 §1). */
export function forgetLinkAccess(link: SupplierLink): void {
  try {
    sessionStorage.removeItem(storageKey(link))
  } catch {
    // Nothing kept.
  }
}

/**
 * The linked request itself, read and answered with the link's access token in its header (008 §3,
 * 014 §3): the same shapes as the dashboard's. `401 pin_required` once the token is wrong or past
 * `expires_at` (ask for the PIN again), `410` closed, `423` locked, `404` unknown.
 */
function linkHeaders(link: SupplierLink, access: LinkAccess): Record<string, string> {
  return { [LINK_ACCESS_HEADER[link.kind]]: access.access_token }
}

/** `GET availability/{token}`: the request as `GET supplier/availability-requests/{id}`. */
export function fetchLinkedAvailability(
  link: SupplierLink,
  access: LinkAccess,
): Promise<AvailabilityRequest> {
  return api<AvailabilityRequest>(linkPath(link), {
    token: null,
    headers: linkHeaders(link, access),
  })
}

/** `POST availability/{token}/reply`: the same body, rules and refusals as the dashboard's. */
export function replyLinkedAvailability(
  link: SupplierLink,
  access: LinkAccess,
  items: AvailabilityReplyItem[],
): Promise<ApiEnvelope<AvailabilityRequest>> {
  return apiEnvelope<AvailabilityRequest>(`${linkPath(link)}/reply`, {
    method: 'POST',
    body: { items },
    token: null,
    headers: linkHeaders(link, access),
  })
}

/** `GET rfq-links/{token}`: the request as `GET supplier/rfqs/{reference}`. */
export function fetchLinkedRfq(link: SupplierLink, access: LinkAccess): Promise<SupplierRfq> {
  return api<SupplierRfq>(linkPath(link), { token: null, headers: linkHeaders(link, access) })
}

/** `POST rfq-links/{token}/offer`: the same body and refusals as the dashboard's offer. */
export function sendLinkedRfqOffer(
  link: SupplierLink,
  access: LinkAccess,
  lines: SupplierOfferLine[],
): Promise<SupplierRfq> {
  return api<SupplierRfq>(`${linkPath(link)}/offer`, {
    method: 'POST',
    body: { lines },
    token: null,
    headers: linkHeaders(link, access),
  })
}

/** `POST rfq-links/{token}/withdraw`. */
export function withdrawLinkedRfqOffer(
  link: SupplierLink,
  access: LinkAccess,
): Promise<SupplierRfq> {
  return api<SupplierRfq>(`${linkPath(link)}/withdraw`, {
    method: 'POST',
    token: null,
    headers: linkHeaders(link, access),
  })
}

/** «الكمية غير متوفره لدي حاليا» from the link (025 §16), with its token as the offer's calls. */
export function declineLinkedRfq(link: SupplierLink, access: LinkAccess): Promise<SupplierRfq> {
  return api<SupplierRfq>(`${linkPath(link)}/decline`, {
    method: 'POST',
    token: null,
    headers: linkHeaders(link, access),
  })
}
