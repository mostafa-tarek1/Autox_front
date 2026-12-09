import { apiEnvelope, type ApiEnvelope } from '@/services/api/client'

/** «تواصل معنا» (spec 023 §18): public, 5 a minute. */
export interface ContactMessage {
  name: string
  email: string
  /** Up to 150 characters. */
  subject: string
  /** 10 to 5000 characters. */
  message: string
  /** A jpg, png or webp image of the problem, or a PDF, up to 4 MB; kept for the admins only. */
  attachment: File | null
}

export const CONTACT_ATTACHMENT_TYPES = '.png,.jpg,.jpeg,.webp,.pdf'
export const CONTACT_ATTACHMENT_MAX_MB = 4
export const CONTACT_MESSAGE_MIN = 10

/**
 * `201` with a message and no data; JSON, or multipart with the image. `422` field errors on
 * `name`, `email`, `subject`, `message`, `attachment`.
 */
export function sendContactMessage(contact: ContactMessage): Promise<ApiEnvelope<unknown>> {
  const fields = {
    name: contact.name.trim(),
    email: contact.email.trim(),
    subject: contact.subject.trim(),
    message: contact.message.trim(),
  }
  if (!contact.attachment) {
    return apiEnvelope('contact-messages', { method: 'POST', body: fields })
  }
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    body.append(key, value)
  }
  body.append('attachment', contact.attachment)
  return apiEnvelope('contact-messages', { method: 'POST', body })
}
