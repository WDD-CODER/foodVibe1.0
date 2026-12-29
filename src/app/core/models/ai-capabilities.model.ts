/** The answer of GET /api/v1/ai/capabilities (plan 1020): what the server's AI provider can do. */
export interface AiCapabilities {
  provider: string | null
  images: boolean
  pdf: boolean
  tools: boolean
  audio: boolean
  imageOutput: boolean
}

export type AiCapability = Exclude<keyof AiCapabilities, 'provider'>
