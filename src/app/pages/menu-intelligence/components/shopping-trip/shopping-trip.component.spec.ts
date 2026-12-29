import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import type { Supplier } from '@models/supplier.model'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { computeEventPlan } from 'src/app/core/engine/event-plan.engine'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import {
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng
} from 'src/app/core/engine/testing/event-plan.fixture'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { ShoppingTripComponent } from './shopping-trip.component'

describe('ShoppingTripComponent', () => {
  it('names the supplier the order sheet names after the stock is taken off', () => {
    const product = makeProduct({
      _id: 'p',
      nameHebrew: 'תה',
      sources: [
        { supplierId: 'A', price: 10 },
        { supplierId: 'B', price: 9 }
      ],
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, uom: 'kg', supplierIds: ['B'] }]
    })
    const dish = makeRecipe({ _id: 'd', nameHebrew: 'd', recipeType: 'dish', ingredients: [productIng('p', 10, 'kg')] })
    const event = makeEvent([{ recipeId: 'd', derivedPortions: 1 }])
    const plan = computeEventPlan(makeInput(event, [product], [dish]))
    TestBed.configureTestingModule({
      imports: [ShoppingTripComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: MenuEventDataService, useValue: { allMenuEvents_: signal([event]) } },
        { provide: EventPlanService, useValue: { planFor: () => plan } },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal([product]),
            productsById_: signal(new Map([['p', product]])),
            suppliersById_: signal(new Map(['A', 'B'].map((id) => [id, { _id: id, nameHebrew: id } as Supplier])))
          }
        },
        { provide: EventPipelineService, useValue: {} },
        { provide: UserMsgService, useValue: {} },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    const fixture = TestBed.createComponent(ShoppingTripComponent)
    fixture.componentRef.setInput('eventId', event._id)
    fixture.detectChanges()
    const lines = (): unknown[] =>
      (
        fixture.componentInstance as unknown as {
          trip_: () => { groups: { lines: { supplierName: string; purchaseText: string; qtyText: string }[] }[] }
        }
      )
        .trip_()
        .groups[0].lines.map((l) => [l.supplierName, l.purchaseText, l.qtyText])
    expect(lines()).toEqual([['B', '1 box', '10 ק"ג']])
    fixture.componentRef.setInput('stock', { onHand: [{ productId: 'p', baseQuantity: 7, countedAt: 1 }] })
    fixture.detectChanges()
    expect(lines()).toEqual([['A', '', '10 ק"ג']])
  })
})
