import { inject, Injectable, signal } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { Observable, map, firstValueFrom } from 'rxjs'
import type { AiRecipeDraft } from './ai-recipe-draft.service'
import {
  cacheServerGeminiUsage,
  getGeminiUsage,
  incrementGeminiUsage,
  type GeminiModelStatus,
  type GeminiUsage
} from '../utils/gemini-usage.util'
import { downscaleImage } from '../utils/downscale-image.util'
import {
  OPERATOR_IMAGE_MAX_BASE64,
  OPERATOR_IMAGE_MIME_TYPES,
  type OperatorImage,
  type OperatorPage
} from '@schemas/ai-operator.schema'
import type { ParsedResult } from '@models/parsed-result.model'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'
import type { AiMenuDraft, AiMenuPatch } from '@models/ai-menu-draft.model'
import type { AiProductDraft, AiProductPatch } from '@models/ai-product-draft.model'
import { MetadataRegistryService } from './metadata-registry.service'
import { TranslationService } from './translation.service'
import type { ImportRow, InvoiceReadResult } from './product-import.service'
import type { ProductNameMatchRequest, ProductNameMatchResponse } from '@schemas/ai-product-match.schema'
import type { StockExtractResponse } from '@schemas/ai-stock-extract.schema'
import type { MenuImportResponse } from '@schemas/ai-menu-import.schema'
import {
  VOICE_AUDIO_MAX_BASE64,
  type VoiceTranscribeRequest,
  type VoiceTranscribeResponse
} from '@schemas/ai-voice.schema'
import type {
  LogisticsConfirmRequest,
  LogisticsExtractRequest,
  LogisticsExtractResponse
} from '@schemas/logistics/extract.schema'
import { INVOICE_FILE_MAX_BASE64, INVOICE_FILE_MIME_TYPES } from '@schemas/ai-invoice-read.schema'
import type {
  OperatorConfirmResponse,
  OperatorPlan,
  OperatorProposal,
  OperatorTurnResponse,
  OperatorRecentResponse,
  OperatorUndoResponse
} from '@schemas/ai-operator.schema'

export type MenuImportMime = 'image/jpeg' | 'image/png' | 'image/webp'
export type VoicePurpose = VoiceTranscribeRequest['purpose']
export type LogisticsConfirmLine = LogisticsConfirmRequest['saved'][number]

/** One model in the admin's AI model chain (plan 395): today's status plus on/off. */
export interface GeminiChainModel extends GeminiModelStatus {
  enabled: boolean
  vision: boolean
  /** Retired by Google; a saved chain still names it, the server never calls it (plan 412). */
  removed?: boolean
}

/** Offered after a request hit the daily quota of `from` (server error 'model_exhausted'). */
export interface GeminiModelSwitch {
  from: string
  to: string
}

export interface AiRecipePatch {
  nameHebrew?: string
  yield_amount?: number
  yield_unit?: string
  ingredients?: { name: string; amount: number; unit: string }[]
  steps?: string[]
  equipment?: { name: string; quantity: number }[]
}

const MAX_RETRIES = 5
const RETRY_DELAY_MS = 800

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err
      // Don't retry on HTTP errors — the server gave a definitive answer (4xx/5xx).
      // Only retry on network-level failures (no response at all).
      if (err instanceof HttpErrorResponse) throw err
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
      }
    }
  }
  throw lastError
}

@Injectable({ providedIn: 'root' })
export class GeminiService {
  private readonly http_ = inject(HttpClient)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly translation_ = inject(TranslationService)
  private readonly authBase_ = environment.authApiUrl

  /** The model the user switched to (plan 395); null = the admin's chain first. */
  private readonly model_ = signal<string | null>(null)
  /** A switch the server suggested and the user hasn't accepted yet. */
  private readonly modelSwitch_ = signal<GeminiModelSwitch | null>(null)
  readonly modelSwitch = this.modelSwitch_.asReadonly()

  // ─── Model switch (plan 395) ─────────────────────────────────────
  // The server never moves to another model by itself: when the model runs out of its daily
  // quota it answers 'model_exhausted' + the next model, and the user decides.

  /**
   * Records the switch the server offers when `err` is a 'model_exhausted' 429. Returns true if it was one.
   * A 'model_removed' 400 (the switched-to model was retired, plan 412) drops the switch, so the
   * next request goes to the chain first.
   */
  offerModelSwitch(err: unknown): boolean {
    if (err instanceof HttpErrorResponse && err.error?.error === 'model_removed') this.model_.set(null)
    if (!(err instanceof HttpErrorResponse) || err.error?.error !== 'model_exhausted') return false
    const from: unknown = err.error?.model
    const to: unknown = err.error?.nextModel
    if (typeof from !== 'string' || typeof to !== 'string') return false
    this.modelSwitch_.set({ from, to })
    return true
  }

  /** The user's explicit "switch" — later requests go to the offered model. */
  acceptModelSwitch(): void {
    const offer = this.modelSwitch_()
    if (!offer) return
    this.model_.set(offer.to)
    this.modelSwitch_.set(null)
  }

  /** `{ model }` for request bodies once the user switched; empty otherwise. */
  private modelParam_(): { model?: string } {
    const model = this.model_()
    return model ? { model } : {}
  }

  async generateRecipe(prompt: string): Promise<AiRecipeDraft> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ recipe: AiRecipeDraft }>(`${this.authBase_}${API.ai('generate')}`, {
          prompt,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.recipe
  }

  parseText(rawText: string): Observable<ParsedResult> {
    return this.http_
      .post<{ result: ParsedResult }>(`${this.authBase_}${API.ai('parse-text')}`, { rawText, ...this.modelParam_() })
      .pipe(
        map((res) => {
          incrementGeminiUsage()
          return res.result
        })
      )
  }

  /** Owner only (plan 432): one AI call turns a pasted supplier price list into cleaned product rows. The caller counts the usage (incrementGeminiUsage) on success. */
  parsePriceList(rawText: string, knownCategories: string[]): Observable<{ rows: ImportRow[]; truncated: boolean }> {
    return this.http_.post<{ rows: ImportRow[]; truncated: boolean }>(
      `${this.authBase_}${API.ai('parse-price-list')}`,
      {
        rawText,
        knownCategories,
        ...this.modelParam_()
      }
    )
  }

  /**
   * Plan 628 (C-INVREAD): one call reads a photo or a PDF of a supplier invoice into a header, cleaned rows and the
   * printed lines. An image is shrunk to fit the server's body limit (a second, smaller attempt when still too big)
   * a PDF is sent as it is. Rejects with `FILE_TYPE_UNSUPPORTED` or `FILE_TOO_LARGE` before any request. The caller
   * counts the usage (incrementGeminiUsage) on success.
   */
  async readInvoice(file: File, knownCategories: string[]): Promise<InvoiceReadResult> {
    if (!(INVOICE_FILE_MIME_TYPES as readonly string[]).includes(file.type)) throw new Error('FILE_TYPE_UNSUPPORTED')
    let fileBase64: string
    let mimeType: string
    if (file.type === 'application/pdf') {
      fileBase64 = await this.blobToBase64_(file)
      mimeType = file.type
    } else {
      let image = await this.encodeImage_(file, 2000, 0.75)
      if (image.imageBase64.length > INVOICE_FILE_MAX_BASE64) image = await this.encodeImage_(file, 1400, 0.6)
      fileBase64 = image.imageBase64
      mimeType = image.mimeType
    }
    if (fileBase64.length > INVOICE_FILE_MAX_BASE64) throw new Error('FILE_TOO_LARGE')
    return firstValueFrom(
      this.http_.post<InvoiceReadResult>(`${this.authBase_}${API.ai('invoices/read')}`, {
        fileBase64,
        mimeType,
        knownCategories,
        ...this.modelParam_()
      })
    )
  }

  /**
   * Plan 463: one AI call links pasted ingredient names to products. Sends names and units only; the answer is
   * positions in the two lists (`i` in names, `product` in products), never ids. Throws on an HTTP error.
   */
  async matchProductNames(
    names: ProductNameMatchRequest['names'],
    products: ProductNameMatchRequest['products']
  ): Promise<ProductNameMatchResponse['matches']> {
    const data = await firstValueFrom(
      this.http_.post<ProductNameMatchResponse>(`${this.authBase_}${API.ai('match-product-names')}`, {
        names,
        products,
        ...this.modelParam_()
      })
    )
    incrementGeminiUsage()
    return data.matches
  }

  /** Plan 623: one voice recording → text. Rejects with `AUDIO_TOO_LARGE` (no request) when the base64 is over the limit. */
  async transcribeVoice(
    recording: { blob: Blob; mimeType: string; durationSec: number },
    purpose: VoicePurpose
  ): Promise<VoiceTranscribeResponse> {
    const audioBase64 = await this.blobToBase64_(recording.blob)
    if (audioBase64.length > VOICE_AUDIO_MAX_BASE64) throw new Error('AUDIO_TOO_LARGE')
    const data = await firstValueFrom(
      this.http_.post<VoiceTranscribeResponse>(`${this.authBase_}${API.ai('voice/transcribe')}`, {
        audioBase64,
        mimeType: recording.mimeType,
        purpose,
        durationSec: recording.durationSec,
        ...this.modelParam_()
      })
    )
    incrementGeminiUsage()
    return data
  }

  /** Plan 623: site-visit notes → a checklist draft (never written to the event by this call). */
  async extractLogistics(
    body: Pick<LogisticsExtractRequest, 'eventId' | 'phase' | 'text' | 'fileId'>
  ): Promise<LogisticsExtractResponse> {
    const data = await firstValueFrom(
      this.http_.post<LogisticsExtractResponse>(`${this.authBase_}${API.ai('logistics/extract')}`, {
        ...body,
        ...this.modelParam_()
      })
    )
    incrementGeminiUsage()
    return data
  }

  /**
   * Plan 637 (C-STOCK): a spoken or typed stock count → suggested count lines (never saved by this call).
   * The answer holds positions already resolved by the server to product ids. Throws on an HTTP error; the caller
   * offers the model switch (`offerModelSwitch`) for 'model_exhausted'.
   */
  async extractStockCount(text: string, fileId?: string): Promise<StockExtractResponse> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<StockExtractResponse>(`${this.authBase_}${API.ai('stock/extract')}`, {
          text,
          ...(fileId && { fileId }),
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data
  }

  /**
   * Plan 841: a menu photo or pasted menu text → the dishes printed on it (nothing is saved). Throws on an HTTP error.
   */
  async readMenuDishes(
    source: { imageBase64: string; mimeType: MenuImportMime } | { text: string }
  ): Promise<MenuImportResponse> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<MenuImportResponse>(`${this.authBase_}${API.ai('menu-import/dishes')}`, {
          ...source,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data
  }

  /** Plan 1007: one turn of the operator assistant. No retry: a person presses it. Throws the HTTP error as it is. */
  async operatorTurn(
    messages: { role: 'user' | 'assistant'; text: string }[],
    image?: OperatorImage,
    lastStepId?: string,
    page?: OperatorPage,
    turnId?: string
  ): Promise<OperatorTurnResponse> {
    const data = await firstValueFrom(
      this.http_.post<OperatorTurnResponse>(`${this.authBase_}${API.ai('operator/turn')}`, {
        messages,
        ...(image && { image }),
        ...(lastStepId && { lastStepId }),
        ...(page && { page }),
        ...(turnId && { turnId }),
        ...this.modelParam_()
      })
    )
    incrementGeminiUsage()
    return data
  }

  /**
   * Plan 1018: a photo ready to ride with an operator turn, shrunk once more when it is still too big.
   * Throws `image_type` for anything but JPEG, PNG or WEBP and `image_too_large` when shrinking was not enough.
   */
  async encodeOperatorImage(file: File): Promise<OperatorImage> {
    if (!OPERATOR_IMAGE_MIME_TYPES.some((type) => type === file.type)) throw new Error('image_type')
    let image = await this.encodeImage_(file)
    if (image.imageBase64.length > OPERATOR_IMAGE_MAX_BASE64) image = await this.encodeImage_(file, 900, 0.6)
    if (image.imageBase64.length > OPERATOR_IMAGE_MAX_BASE64) throw new Error('image_too_large')
    return { mimeType: image.mimeType as OperatorImage['mimeType'], base64: image.imageBase64 }
  }

  /** Plans 1007, 1014: writes the plan the member confirmed (no model call, so no usage count). */
  operatorConfirm(plan: OperatorPlan): Promise<OperatorConfirmResponse> {
    return firstValueFrom(
      this.http_.post<OperatorConfirmResponse>(`${this.authBase_}${API.ai('operator/confirm')}`, { plan })
    )
  }

  /** Plan 1014: takes the assistant's last step back; `stepId` is the id of its confirmed proposal (no model call). */
  operatorUndo(stepId: string): Promise<OperatorUndoResponse> {
    return firstValueFrom(
      this.http_.post<OperatorUndoResponse>(`${this.authBase_}${API.ai('operator/undo')}`, { stepId })
    )
  }

  /** Plan 1058: the member's recent actions, newest first, without values (no model call). */
  operatorActions(): Promise<OperatorRecentResponse> {
    return firstValueFrom(this.http_.get<OperatorRecentResponse>(`${this.authBase_}${API.ai('operator/actions')}`))
  }

  /** Plan 1055: confirms the undo card a typed request prepared (no model call). */
  operatorUndoCard(proposal: OperatorProposal): Promise<OperatorUndoResponse> {
    return firstValueFrom(
      this.http_.post<OperatorUndoResponse>(`${this.authBase_}${API.ai('operator/undo')}`, { proposal })
    )
  }

  /** Plan 623: tells the server which draft lines the owner kept. */
  async confirmLogisticsDraft(draftId: string, saved: LogisticsConfirmLine[]): Promise<void> {
    await firstValueFrom(
      this.http_.post<unknown>(`${this.authBase_}${API.ai(`logistics/extract/${draftId}/confirm`)}`, { saved })
    )
  }

  private async blobToBase64_(blob: Blob): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
    return dataUrl.split(',')[1] ?? ''
  }

  async generateFromImage(file: File): Promise<AiRecipeDraft> {
    const image = await this.encodeImage_(file)
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ recipe: AiRecipeDraft }>(`${this.authBase_}${API.ai('generate-from-image')}`, {
          ...image,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.recipe
  }

  async generateFromUrl(url: string): Promise<AiRecipeDraft> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ recipe: AiRecipeDraft }>(`${this.authBase_}${API.ai('generate-from-url')}`, {
          url,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.recipe
  }

  async patchRecipe(currentRecipe: AiRecipeDraft, instruction: string): Promise<AiRecipePatch> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ changes: AiRecipePatch }>(`${this.authBase_}${API.ai('patch-recipe')}`, {
          currentRecipe,
          instruction,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.changes
  }

  async generateMenu(rawText: string): Promise<AiMenuDraft> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ menu: AiMenuDraft }>(`${this.authBase_}${API.ai('generate-menu')}`, {
          rawText,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.menu
  }

  async saveMenuShot(prompt: string, menu: AiMenuDraft): Promise<void> {
    await firstValueFrom(this.http_.post(`${this.authBase_}${API.ai('save-menu-shot')}`, { prompt, menu }))
  }

  async patchMenu(currentMenu: AiMenuDraft, instruction: string): Promise<AiMenuPatch> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ changes: AiMenuPatch }>(`${this.authBase_}${API.ai('patch-menu')}`, {
          currentMenu,
          instruction,
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.changes
  }

  async generateProduct(rawText: string): Promise<AiProductDraft> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ product: AiProductDraft }>(`${this.authBase_}${API.ai('generate-product')}`, {
          rawText,
          ...this.knownMetadata_(),
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.product
  }

  async generateProductFromImage(file: File, hint?: string): Promise<AiProductDraft> {
    const image = await this.encodeImage_(file)
    const trimmedHint = hint?.trim()
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ product: AiProductDraft }>(`${this.authBase_}${API.ai('generate-product-from-image')}`, {
          ...image,
          ...(trimmedHint ? { hint: trimmedHint } : {}),
          ...this.knownMetadata_(),
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.product
  }

  async patchProduct(currentProduct: AiProductDraft, instruction: string): Promise<AiProductPatch> {
    const data = await withRetry(() =>
      firstValueFrom(
        this.http_.post<{ changes: AiProductPatch }>(`${this.authBase_}${API.ai('patch-product')}`, {
          currentProduct: {
            ...currentProduct,
            categories: this.toHebrew_(currentProduct.categories),
            allergens: this.toHebrew_(currentProduct.allergens)
          },
          instruction,
          ...this.knownMetadata_(),
          ...this.modelParam_()
        })
      )
    )
    incrementGeminiUsage()
    return data.changes
  }

  /**
   * The user's registered categories and allergens as Hebrew labels, so the model reuses them
   * and answers in Hebrew; the client maps the Hebrew back to registry keys on apply.
   */
  private knownMetadata_(): { knownCategories: string[]; knownAllergens: string[] } {
    return {
      knownCategories: this.toHebrew_(this.metadataRegistry_.allCategories_()),
      knownAllergens: this.toHebrew_(this.metadataRegistry_.allAllergens_())
    }
  }

  private toHebrew_(keys: string[] | undefined): string[] {
    return (keys ?? []).map((key) => this.translation_.translate(key))
  }

  // ─── Usage indicator (plan 395) ───────────────────────────────────

  /** Today's shared AI budget from the server; the local cache when the call fails. Plan 456: goes
   *  through HttpClient (not `fetch`) so the auth interceptor runs like on every other call. */
  async fetchUsage(): Promise<GeminiUsage> {
    try {
      const data = await firstValueFrom(this.http_.get<Partial<GeminiUsage>>(`${this.authBase_}${API.ai('usage')}`))
      return cacheServerGeminiUsage(data ?? {})
    } catch {
      return getGeminiUsage() // fall back to local cache on network error
    }
  }

  // ─── Admin: model chain (plan 395) ───────────────────────────────

  getModelChain(): Observable<GeminiChainModel[]> {
    return this.http_
      .get<{ models: GeminiChainModel[] }>(`${this.authBase_}${API.ai('models')}`)
      .pipe(map((res) => res.models))
  }

  saveModelChain(models: Pick<GeminiChainModel, 'name' | 'enabled'>[]): Observable<GeminiChainModel[]> {
    return this.http_
      .put<{ models: GeminiChainModel[] }>(`${this.authBase_}${API.ai('models')}`, { models })
      .pipe(map((res) => res.models))
  }

  resetModelChain(): Observable<GeminiChainModel[]> {
    return this.http_
      .delete<{ models: GeminiChainModel[] }>(`${this.authBase_}${API.ai('models')}`)
      .pipe(map((res) => res.models))
  }

  /** Downscales the photo (server body limit is 2MB) and returns it as raw base64 + MIME type. */
  private async encodeImage_(
    file: File,
    maxEdge?: number,
    quality?: number
  ): Promise<{ imageBase64: string; mimeType: string }> {
    const image = await downscaleImage(file, maxEdge, quality)
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = reject
      reader.readAsDataURL(image)
    })
    // Strip the data-url prefix (e.g. "data:image/jpeg;base64,")
    return { imageBase64: dataUrl.split(',')[1], mimeType: image.type }
  }
}
