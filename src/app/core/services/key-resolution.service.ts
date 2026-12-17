import { Injectable, inject } from '@angular/core'
import { TranslationService } from './translation.service'
import { TranslationKeyModalService, isTranslationKeyResult } from './translation-key-modal.service'
import { sanitizeKey } from '../utils/sanitize-key.util'
import { deriveUnitKey } from '../utils/unit-key.util'

export type KeyResolutionContext =
  'category' | 'allergen' | 'unit' | 'supplier' | 'generic' | 'preparation_category' | 'section_category' | 'course'

const HEBREW_SCRIPT = /[\u0590-\u05FF]/

@Injectable({ providedIn: 'root' })
export class KeyResolutionService {
  private readonly translation = inject(TranslationService)
  private readonly translationKeyModal = inject(TranslationKeyModalService)

  /**
   * Resolve user input to an English key for key-based fields.
   * If input is Hebrew and has no translation, opens the translation modal.
   * Returns the key to use, or null if cancelled or empty.
   */
  async ensureKeyForContext(value: string, context: KeyResolutionContext): Promise<string | null> {
    const trimmed = (value ?? '').trim()
    if (!trimmed) return null

    const existingKey = this.resolveForContext(trimmed, context)
    if (existingKey) return existingKey

    if (!HEBREW_SCRIPT.test(trimmed)) {
      return sanitizeKey(trimmed)
    }

    if (context === 'unit') {
      // Plan 930: a unit's key is derived from its Hebrew name; the English-key modal is not opened for units.
      const taken = new Set<string>()
      let key = deriveUnitKey(trimmed, taken)
      while (key && this.translation.translate(key) !== key) {
        taken.add(key)
        key = deriveUnitKey(trimmed, taken)
      }
      if (!key) return null
      this.translation.addKeyAndHebrew(key, trimmed)
      return key
    }

    const modalContext = this.toModalContext(context)
    const result = await this.translationKeyModal.open(trimmed, modalContext)
    if (!isTranslationKeyResult(result) || !result.englishKey?.trim() || !result.hebrewLabel?.trim()) {
      return null
    }
    this.translation.addKeyAndHebrew(result.englishKey, result.hebrewLabel)
    return sanitizeKey(result.englishKey)
  }

  private resolveForContext(trimmed: string, context: KeyResolutionContext): string | null {
    switch (context) {
      case 'category':
      case 'supplier':
      case 'generic':
        return this.translation.resolveCategory(trimmed)
      case 'allergen':
        return this.translation.resolveAllergen(trimmed)
      case 'unit':
        return this.translation.resolveUnit(trimmed)
      case 'preparation_category':
        return this.translation.resolvePreparationCategory(trimmed)
      case 'section_category':
        return this.translation.resolveSectionCategory(trimmed)
      case 'course':
        return this.translation.resolveCourse(trimmed)
      default:
        return this.translation.resolveCategory(trimmed)
    }
  }

  private toModalContext(context: KeyResolutionContext): 'category' | 'allergen' | 'supplier' | 'unit' | 'generic' {
    if (context === 'preparation_category' || context === 'section_category' || context === 'course') return 'category'
    return context
  }
}
