import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import { LabelCreationModalComponent } from './label-creation-modal.component'
import { LabelCreationModalService } from './label-creation-modal.service'

describe('LabelCreationModalComponent auto-tag block (plan 839)', () => {
  const categories_ = signal<string[]>([])
  const allergens_ = signal<string[]>([])
  const labels_ = signal<string[]>([])
  let fixture: ComponentFixture<LabelCreationModalComponent>
  let modal: LabelCreationModalService
  const host = () => fixture.nativeElement as HTMLElement

  beforeEach(async () => {
    categories_.set([])
    allergens_.set([])
    labels_.set([])
    await TestBed.configureTestingModule({
      imports: [LabelCreationModalComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        {
          provide: MetadataRegistryService,
          useValue: { allCategories_: categories_, allAllergens_: allergens_, allLabels_: labels_ }
        },
        {
          provide: TranslationService,
          useValue: {
            translate: (k: string) => k,
            validateKeyForHebrew: () => ({ valid: true })
          }
        }
      ]
    }).compileComponents()
    modal = TestBed.inject(LabelCreationModalService)
    fixture = TestBed.createComponent(LabelCreationModalComponent)
    document.body.appendChild(host())
  })

  afterEach(() => {
    fixture.destroy()
    document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove())
  })

  const openPopup = (): Promise<unknown> => {
    const result = modal.open('חלבי')
    fixture.detectChanges()
    return result
  }

  it('the heading carries the hint as a tooltip and can be focused', () => {
    void openPopup()
    const heading = host().querySelector<HTMLElement>('[data-testid="auto-trigger-heading"]')
    expect(heading).not.toBeNull()
    expect(heading?.getAttribute('tabindex')).toBe('0')
    heading?.focus()
    expect(document.body.querySelector('.c-tooltip')?.textContent?.trim()).toBe('auto_trigger_hint')
  })

  it('with no categories and no allergens the empty line shows and no checkbox does', () => {
    void openPopup()
    expect(host().querySelector('.trigger-empty')?.textContent?.trim()).toBe('auto_trigger_none')
    expect(host().querySelectorAll('.trigger-checklist input[type="checkbox"]').length).toBe(0)
  })

  it('with one category and one allergen two chips show; ticking one selects it and save returns it', async () => {
    categories_.set(['dairy_cat'])
    allergens_.set(['gluten'])
    const result = openPopup()
    expect(host().querySelector('.trigger-empty')).toBeNull()
    const boxes = host().querySelectorAll<HTMLInputElement>('.trigger-checklist input[type="checkbox"]')
    expect(boxes.length).toBe(2)
    boxes[0].click()
    fixture.detectChanges()
    expect(modal.selectedTriggers_()).toEqual(['dairy_cat'])
    modal.save('dairy', 'חלבי', modal.selectedColor_(), modal.selectedTriggers_())
    expect(await result).toEqual(jasmine.objectContaining({ key: 'dairy', autoTriggers: ['dairy_cat'] }))
  })
})
