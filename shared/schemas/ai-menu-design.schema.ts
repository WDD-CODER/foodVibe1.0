import { z } from 'zod'
import { menuDesignDraftSchema } from './entities/menu-design.schema'

/** Plans 766 and 773 — requests and answers of the AI routes of the menu designer. No picture sent is stored. */
export const MENU_DESIGN_IMAGE_MAX_BASE64 = 1_800_000
export const MENU_DESIGN_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MENU_DESIGN_NOTE_MAX = 300
export const MENU_DESIGN_URL_MAX = 500
export const MENU_DESIGN_TEXT_MAX = 500
export const MENU_DESIGN_REQUEST_MAX = 300

/** What the chef shows the AI: a picture, a web page or a few words. */
export const menuDesignReferenceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    imageBase64: z.string().min(1).max(MENU_DESIGN_IMAGE_MAX_BASE64),
    mimeType: z.enum(MENU_DESIGN_IMAGE_MIME_TYPES),
    note: z.string().max(MENU_DESIGN_NOTE_MAX).optional()
  }),
  z.object({ kind: z.literal('url'), url: z.string().trim().min(1).max(MENU_DESIGN_URL_MAX) }),
  z.object({ kind: z.literal('text'), text: z.string().trim().min(1).max(MENU_DESIGN_TEXT_MAX) })
])

export const menuDesignVariantsRequestSchema = z.object({
  reference: menuDesignReferenceSchema,
  model: z.string().optional()
})

export const menuDesignRefineRequestSchema = z.object({
  design: menuDesignDraftSchema,
  request: z.string().trim().min(1).max(MENU_DESIGN_REQUEST_MAX),
  model: z.string().optional()
})

/** Plan 773 — a picture of the chef's own styled menu, under the same limits as the picture reference. */
export const menuDesignFromImageRequestSchema = z.object({
  imageBase64: z.string().min(1).max(MENU_DESIGN_IMAGE_MAX_BASE64),
  mimeType: z.enum(MENU_DESIGN_IMAGE_MIME_TYPES),
  model: z.string().optional()
})

/**
 * Stands where the background picture's address goes in the draft of `/from-image`: the server stores nothing, so there
 * is no address yet. The browser uploads the returned picture and puts its address here before the draft is used.
 */
export const MENU_DESIGN_PENDING_IMAGE_URL = 'https://res.cloudinary.com/pending-upload/menu-background'

/** The picture without its text, and the design that goes on it. */
export const menuDesignFromImageResponseSchema = z.object({
  image: z.object({ mimeType: z.enum(['image/png', 'image/jpeg']), base64: z.string().min(1) }),
  draft: menuDesignDraftSchema
})

export type MenuDesignFromImageRequest = z.infer<typeof menuDesignFromImageRequestSchema>
export type MenuDesignFromImageResponse = z.infer<typeof menuDesignFromImageResponseSchema>
export type MenuDesignReference = z.infer<typeof menuDesignReferenceSchema>
export type MenuDesignVariantsRequest = z.infer<typeof menuDesignVariantsRequestSchema>
export type MenuDesignRefineRequest = z.infer<typeof menuDesignRefineRequestSchema>

/** One design the AI offered; `fallback` marks a base design standing in for an answer that was not valid. */
export interface MenuDesignAiResult {
  design: z.infer<typeof menuDesignDraftSchema>
  fallback: boolean
}

export interface MenuDesignVariantsResponse {
  variants: MenuDesignAiResult[]
}
