import { inject, Injectable, signal } from '@angular/core'
import { ModuleService } from '@services/module.service'
import { UserService } from '@services/user.service'
import { ModalController } from '@services/modal-controller'
import { AuthModalService } from '@services/auth-modal.service'
import type { AiProductDraft, AiProductPatch } from '@models/ai-product-draft.model'

export type AiProductModalMode = 'create' | 'edit'

@Injectable({ providedIn: 'root' })
export class AiProductModalService {
  private readonly userService_ = inject(UserService)
  private readonly authModal_ = inject(AuthModalService)
  private readonly modules_ = inject(ModuleService)

  private readonly controller_ = new ModalController<void>(undefined)
  private readonly mode_ = signal<AiProductModalMode>('create')
  private currentProduct_: AiProductDraft | null = null
  private onResult_: ((draft: AiProductDraft, photo?: File) => void) | null = null
  private onPatch_: ((patch: AiProductPatch) => void) | null = null

  readonly isOpen = this.controller_.isOpen_
  readonly mode = this.mode_.asReadonly()

  open(
    mode: AiProductModalMode,
    currentProduct?: AiProductDraft,
    onResult?: (draft: AiProductDraft, photo?: File) => void,
    onPatch?: (patch: AiProductPatch) => void
  ): void {
    if (!this.userService_.isLoggedIn()) {
      this.authModal_.open('sign-in')
      return
    }
    // Plan 620: the entry points are hidden without the module; a stray call opens nothing.
    if (!this.modules_.has('ai_create')) return
    this.mode_.set(mode)
    this.currentProduct_ = currentProduct ?? null
    this.onResult_ = onResult ?? null
    this.onPatch_ = onPatch ?? null
    void this.controller_.open()
  }

  getEditContext(): AiProductDraft | null {
    return this.currentProduct_
  }

  /** `photo`: the picture the draft was read from (plan 885), kept by the caller when it saves. */
  deliverResult(draft: AiProductDraft, photo?: File): void {
    this.onResult_?.(draft, photo)
    this.close()
  }

  deliverPatch(patch: AiProductPatch): void {
    this.onPatch_?.(patch)
    this.close()
  }

  close(): void {
    this.controller_.close()
    this.currentProduct_ = null
    this.onResult_ = null
    this.onPatch_ = null
  }
}
