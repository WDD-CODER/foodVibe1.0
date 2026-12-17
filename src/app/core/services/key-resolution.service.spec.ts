import { TestBed } from '@angular/core/testing'
import { KeyResolutionService } from './key-resolution.service'
import { TranslationService } from './translation.service'
import { TranslationKeyModalService } from './translation-key-modal.service'

describe('KeyResolutionService (plan 930)', () => {
  let dict: Record<string, string>
  let modalOpen: jasmine.Spy
  let service: KeyResolutionService

  beforeEach(() => {
    dict = { kg: 'ק"ג' }
    modalOpen = jasmine.createSpy('open').and.resolveTo(null)
    TestBed.configureTestingModule({
      providers: [
        KeyResolutionService,
        {
          provide: TranslationService,
          useValue: {
            resolveUnit: (v: string) => Object.keys(dict).find((k) => dict[k] === v) ?? null,
            resolveCategory: (v: string) => Object.keys(dict).find((k) => dict[k] === v) ?? null,
            resolveAllergen: () => null,
            resolvePreparationCategory: () => null,
            resolveSectionCategory: () => null,
            resolveCourse: () => null,
            translate: (k: string) => dict[k] ?? k,
            addKeyAndHebrew: (k: string, label: string) => (dict[k] = label)
          }
        },
        { provide: TranslationKeyModalService, useValue: { open: modalOpen } }
      ]
    })
    service = TestBed.inject(KeyResolutionService)
  })

  it('derives a key for a Hebrew unit name, stores the label and never opens the modal', async () => {
    const key = await service.ensureKeyForContext('ארגז', 'unit')
    expect(key).toMatch(/^[a-z][a-z0-9_]*$/)
    expect(dict[key as string]).toBe('ארגז')
    expect(modalOpen).not.toHaveBeenCalled()
  })

  it('resolves a Hebrew unit name already in the dictionary as before', async () => {
    expect(await service.ensureKeyForContext('ק"ג', 'unit')).toBe('kg')
    expect(modalOpen).not.toHaveBeenCalled()
  })

  it('gives a second name that derives the same key the suffix _2', async () => {
    const first = await service.ensureKeyForContext('ארגז', 'unit')
    dict[first as string] = 'אחר' // the key is now used for a different name
    const second = await service.ensureKeyForContext('ארגז', 'unit')
    expect(second).toBe(`${first}_2`)
  })

  for (const context of [
    'category',
    'allergen',
    'supplier',
    'course',
    'preparation_category',
    'section_category'
  ] as const) {
    it(`still opens the modal for ${context}`, async () => {
      await service.ensureKeyForContext('חדש', context)
      expect(modalOpen).toHaveBeenCalledTimes(1)
    })
  }
})
