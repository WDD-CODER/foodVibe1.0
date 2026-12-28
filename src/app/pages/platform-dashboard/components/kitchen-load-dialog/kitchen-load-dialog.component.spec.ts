import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { KITCHEN_PACK } from '@schemas/testing/kitchen-pack-fixture'
import { KITCHEN_PACK_MAX_BYTES } from '@schemas/kitchen-pack.schema'
import { LoggingService } from '@services/logging.service'
import { PlatformAdminService } from '@services/platform-admin.service'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { KitchenLoadDialogComponent } from './kitchen-load-dialog.component'
import { readKitchenPack } from './kitchen-pack-file.util'

const fileOf = (content: unknown): File =>
  new File([typeof content === 'string' ? content : JSON.stringify(content)], 'kitchen.json')

describe('readKitchenPack (ADR 0041)', () => {
  it('reads a good file', async () => {
    const result = await readKitchenPack(fileOf(KITCHEN_PACK))
    expect(result.ok && result.pack.kitchen.name).toBe(KITCHEN_PACK.kitchen.name)
  })

  it('tells a file of another kind from a kitchen file with a problem', async () => {
    const error = async (file: File) => {
      const result = await readKitchenPack(file)
      return result.ok ? null : result.error.key
    }
    expect(await error(fileOf('not json'))).toBe('kitchen_load_err_format')
    expect(await error(fileOf('null'))).toBe('kitchen_load_err_format')
    expect(await error(fileOf({ format: 'other' }))).toBe('kitchen_load_err_format')
    expect(await error(fileOf(' '.repeat(KITCHEN_PACK_MAX_BYTES + 1)))).toBe('kitchen_load_err_size')
    expect(await error(fileOf({ ...KITCHEN_PACK, version: 2 }))).toBe('kitchen_load_err_invalid')
  })

  it('names the dish a problem is in', async () => {
    const pack = structuredClone(KITCHEN_PACK)
    pack.dishes[1].cost.mid += 1
    const result = await readKitchenPack(fileOf(pack))
    expect(result.ok ? [] : result.issues).toEqual([
      { key: 'kitchen_load_issue_cost', params: { name: pack.dishes[1].name } }
    ])
  })
})

describe('KitchenLoadDialogComponent (ADR 0041)', () => {
  let fixture: ComponentFixture<KitchenLoadDialogComponent>
  let loadKitchen: jasmine.Spy

  type Internals = { onFileChosen(e: Event): Promise<void>; load(): Promise<void> }
  const api = (): Internals => fixture.componentInstance as unknown as Internals
  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)
  const choose = async (file: File): Promise<void> => {
    await api().onFileChosen({ target: { files: [file], value: 'x' } } as unknown as Event)
    fixture.detectChanges()
  }

  beforeEach(() => {
    loadKitchen = jasmine
      .createSpy('loadKitchen')
      .and.resolveTo({ businessId: 'b9', name: KITCHEN_PACK.kitchen.name, products: 8, dishes: 4 })
    TestBed.configureTestingModule({
      imports: [KitchenLoadDialogComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: PlatformAdminService, useValue: { loadKitchen } },
        { provide: LoggingService, useValue: { error: () => undefined } },
        { provide: TranslationService, useValue: { translate: (k: string) => k + ' {name}' } }
      ]
    })
    fixture = TestBed.createComponent(KitchenLoadDialogComponent)
    fixture.detectChanges()
  })

  it('shows what is in the file, loads it, and offers the way into the account', async () => {
    expect(find('kitchen-load-save')?.getAttribute('aria-disabled')).toBe('true')
    await choose(fileOf(KITCHEN_PACK))
    expect(find('kitchen-load-summary')?.textContent).toContain(KITCHEN_PACK.kitchen.name)
    await api().load()
    fixture.detectChanges()
    expect(loadKitchen).toHaveBeenCalledOnceWith(KITCHEN_PACK)
    const opened: string[] = []
    fixture.componentInstance.opened.subscribe((id) => opened.push(id))
    find('kitchen-load-enter')?.click()
    expect(opened).toEqual(['b9'])
  })

  it('a bad file cannot be loaded', async () => {
    await choose(fileOf('not json'))
    expect(find('kitchen-load-error')?.textContent).toContain('kitchen_load_err_format')
    await api().load()
    expect(loadKitchen).not.toHaveBeenCalled()
  })

  it('the same file twice names the account it is in, and the file can still be corrected', async () => {
    loadKitchen.and.rejectWith(
      new HttpErrorResponse({ status: 409, error: { error: 'KITCHEN_FILE_LOADED', kitchen: 'Demo bistro' } })
    )
    await choose(fileOf(KITCHEN_PACK))
    await api().load()
    fixture.detectChanges()
    expect(find('kitchen-load-error')?.textContent).toContain('kitchen_load_err_same_file Demo bistro')
    expect(find('kitchen-load-done')).toBeNull()
  })
})
