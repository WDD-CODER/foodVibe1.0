import { TestBed } from '@angular/core/testing'
import { AiRecipeDraftService, type AiRecipeDraft } from './ai-recipe-draft.service'

const DRAFT: AiRecipeDraft = {
  nameHebrew: 'רוטב',
  recipe_type: 'preparation',
  yield_amount: 1,
  yield_unit: 'kg',
  ingredients: [],
  steps: []
}

describe('AiRecipeDraftService', () => {
  let service: AiRecipeDraftService

  beforeEach(() => {
    service = TestBed.inject(AiRecipeDraftService)
  })

  it('hands the source file id over once (plan 890)', () => {
    service.set(DRAFT, undefined, undefined, 'f1')
    expect(service.consumeSourceFileId()).toBe('f1')
    expect(service.consumeSourceFileId()).toBeNull()
  })

  it('a later draft without a file drops the earlier id', () => {
    service.set(DRAFT, undefined, undefined, 'f1')
    service.set(DRAFT)
    expect(service.consumeSourceFileId()).toBeNull()
  })
})
