import { z } from 'zod'
import { menuDesignDraftSchema } from './entities/menu-design.schema'

/** Plans 766, 773 and 775 — requests and answers of the AI routes of the menu designer. No picture sent is stored. */
export const MENU_DESIGN_IMAGE_MAX_BASE64 = 1_800_000
export const MENU_DESIGN_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MENU_DESIGN_WORDS_MAX = 300
export const MENU_DESIGN_REQUEST_MAX = 300
/** Plan 775: how many pictures a description gives, at most. */
export const MENU_DESIGN_WORDS_CHOICES = 2

export const menuDesignRefineRequestSchema = z.object({
  design: menuDesignDraftSchema,
  request: z.string().trim().min(1).max(MENU_DESIGN_REQUEST_MAX),
  model: z.string().optional()
})

/** Plan 773 — a picture of the chef's own styled menu. */
export const menuDesignFromImageRequestSchema = z.object({
  imageBase64: z.string().min(1).max(MENU_DESIGN_IMAGE_MAX_BASE64),
  mimeType: z.enum(MENU_DESIGN_IMAGE_MIME_TYPES),
  model: z.string().optional()
})

/**
 * Stands where the background picture's address goes in a draft the server answers with a picture: the server stores
 * nothing, so there is no address yet. The browser uploads the picture and puts its address here before the draft is
 * used.
 */
export const MENU_DESIGN_PENDING_IMAGE_URL = 'https://res.cloudinary.com/pending-upload/menu-background'

/** A picture the image model answered, and the design that goes on it. */
export const menuDesignFromImageResponseSchema = z.object({
  image: z.object({ mimeType: z.enum(['image/png', 'image/jpeg']), base64: z.string().min(1) }),
  draft: menuDesignDraftSchema
})

/** Plan 775 — a few words about the look the chef wants. */
export const menuDesignFromWordsRequestSchema = z.object({
  words: z.string().trim().min(1).max(MENU_DESIGN_WORDS_MAX),
  model: z.string().optional()
})

/** The empty menu pictures drawn from the words, each with its design. */
export const menuDesignFromWordsResponseSchema = z.object({
  choices: z.array(menuDesignFromImageResponseSchema).min(1).max(MENU_DESIGN_WORDS_CHOICES)
})

export type MenuDesignFromImageRequest = z.infer<typeof menuDesignFromImageRequestSchema>
export type MenuDesignFromImageResponse = z.infer<typeof menuDesignFromImageResponseSchema>
export type MenuDesignFromWordsRequest = z.infer<typeof menuDesignFromWordsRequestSchema>
export type MenuDesignFromWordsResponse = z.infer<typeof menuDesignFromWordsResponseSchema>
export type MenuDesignRefineRequest = z.infer<typeof menuDesignRefineRequestSchema>

/** The design the AI changed; `fallback` means it gave nothing usable and `design` is the one that was sent. */
export interface MenuDesignAiResult {
  design: z.infer<typeof menuDesignDraftSchema>
  fallback: boolean
}
