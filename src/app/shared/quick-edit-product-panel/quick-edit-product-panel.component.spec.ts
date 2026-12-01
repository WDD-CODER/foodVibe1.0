import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { QuickEditProductPanelComponent } from './quick-edit-product-panel.component'
import { ModalShellComponent } from '../modal-shell/modal-shell.component'
import { ConfirmModalService, type ConfirmModalResult } from '@services/confirm-modal.service'
import { ProductDataService } from '@services/product-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { Product } from '@models/product.model'

const product = { _id: 'p1', nameHebrew: 'בצל', baseUnit: 'kg', categories: [], sources: [] } as unknown as Product

describe('QuickEditProductPanelComponent (plan 783)', () => {
  let openTernary: jasmine.Spy
  let updateProduct: jasmine.Spy

  beforeEach(async () => {
    openTernary = jasmine.createSpy('openTernary').and.resolveTo('cancel')
    updateProduct = jasmine.createSpy('updateProduct').and.resolveTo(product)
    await TestBed.configureTestingModule({
      imports: [QuickEditProductPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmModalService, useValue: { openTernary } },
        { provide: ProductDataService, useValue: { updateProduct } },
        { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
        { provide: UserMsgService, useValue: { onSetSuccessMsg: () => {} } }
      ]
    }).compileComponents()
  })

  describe('inline (the recipe accordion)', () => {
    let fixture: ComponentFixture<QuickEditProductPanelComponent>
    let closes: number
    let saves: number

    beforeEach(() => {
      fixture = TestBed.createComponent(QuickEditProductPanelComponent)
      fixture.componentRef.setInput('product', product)
      fixture.componentRef.setInput('tier', 'incomplete')
      closes = 0
      saves = 0
      fixture.componentInstance.cancelled.subscribe(() => closes++)
      fixture.componentInstance.saved.subscribe(() => saves++)
      fixture.detectChanges()
    })

    const typeName = (value: string): void => {
      const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#qep-name')!
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const cancel = async (answer: ConfirmModalResult): Promise<void> => {
      openTernary.and.resolveTo(answer)
      ;(fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.c-btn-ghost')!.click()
      await fixture.whenStable()
    }

    it('Cancel with nothing changed closes at once', async () => {
      await cancel('cancel')
      expect(openTernary).not.toHaveBeenCalled()
      expect(closes).toBe(1)
    })

    it('Cancel with changes asks through the confirm popup; "stay" keeps the panel open', async () => {
      typeName('בצל סגול')
      await cancel('cancel')
      expect(openTernary).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving',
        saveButtonLabel: 'save_and_leave'
      })
      expect(closes).toBe(0)
      expect((fixture.nativeElement as HTMLElement).querySelector('.qep__unsaved-overlay')).toBeNull()
    })

    it('"leave without saving" closes and saves nothing', async () => {
      typeName('בצל סגול')
      await cancel('confirm')
      expect(closes).toBe(1)
      expect(updateProduct).not.toHaveBeenCalled()
    })

    it('"save and leave" saves the product', async () => {
      typeName('בצל סגול')
      await cancel('save')
      expect(updateProduct).toHaveBeenCalledOnceWith(jasmine.objectContaining({ nameHebrew: 'בצל סגול' }))
      expect(saves).toBe(1)
    })

    it('a second close while the question is open does not ask again', async () => {
      typeName('בצל סגול')
      openTernary.and.returnValue(new Promise<ConfirmModalResult>(() => {}))
      void fixture.componentInstance.requestClose()
      void fixture.componentInstance.requestClose()
      expect(openTernary).toHaveBeenCalledTimes(1)
    })
  })

  it('inside a popup, Cancel goes through the shell and the panel asks nothing itself', () => {
    @Component({
      standalone: true,
      imports: [ModalShellComponent, QuickEditProductPanelComponent],
      template: `<app-modal-shell>
        <app-quick-edit-product-panel [product]="product" tier="incomplete" />
      </app-modal-shell>`
    })
    class Host {
      readonly product = product
    }
    const host = TestBed.createComponent(Host)
    host.detectChanges()
    const shell = host.debugElement.query(By.directive(ModalShellComponent)).componentInstance as ModalShellComponent
    const requestClose = spyOn(shell, 'requestClose').and.resolveTo()
    ;(host.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.inline-edit-actions .c-btn-ghost')!.click()
    expect(requestClose).toHaveBeenCalledTimes(1)
    expect(openTernary).not.toHaveBeenCalled()
  })
})
