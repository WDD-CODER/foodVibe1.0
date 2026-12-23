import { TestBed } from '@angular/core/testing'
import { Router, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router'
import { signal } from '@angular/core'
import type { ModuleKey } from '@schemas/modules-pure'
import { BusinessService } from '@services/business.service'
import { ModuleService } from '@services/module.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { moduleGuard } from './module.guard'

describe('moduleGuard', () => {
  const user = signal<{ _id: string } | null>({ _id: 'u1' })
  let on: ModuleKey[]
  let resolveReady: () => void
  let readyPromise: Promise<void>
  let userMsg: jasmine.SpyObj<UserMsgService>

  const run = (keys: ModuleKey[]) =>
    TestBed.runInInjectionContext(() => moduleGuard(keys)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot))

  beforeEach(() => {
    user.set({ _id: 'u1' })
    on = ['events']
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetInfoMsg'])
    readyPromise = Promise.resolve()
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { user_: user } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        {
          provide: ModuleService,
          useValue: {
            has: (k: ModuleKey | ModuleKey[]) => [k].flat().some((x) => on.includes(x)),
            ready: () => readyPromise
          }
        },
        { provide: Router, useValue: { createUrlTree: (c: string[]) => ({ path: c.join('/') }) as unknown as UrlTree } }
      ]
    })
  })

  it('returns true with the module', async () => {
    expect(await run(['events'])).toBeTrue()
  })

  it('returns the /dashboard UrlTree without it', async () => {
    const res = (await run(['frontdesk'])) as unknown as { path: string }
    expect(res.path).toBe('/dashboard')
  })

  it('says the page is not open, once, when the module is closed (plan 932)', async () => {
    await run(['frontdesk'])
    expect(userMsg.onSetInfoMsg).toHaveBeenCalledOnceWith('module_closed_page')
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
  })

  it('shows no message when the module is open (plan 932)', async () => {
    await run(['events'])
    expect(userMsg.onSetInfoMsg).not.toHaveBeenCalled()
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
  })

  it('waits for ready() before it answers', async () => {
    readyPromise = new Promise<void>((r) => (resolveReady = r))
    let answered = false
    const p = Promise.resolve(run(['events'])).then(() => (answered = true))
    await Promise.resolve()
    expect(answered).toBeFalse()
    resolveReady()
    await p
    expect(answered).toBeTrue()
  })

  it('lets /diagnosis open as soon as the business is read again with the module on (plan 646)', async () => {
    const business = signal<{ _id: string; modules?: ModuleKey[] }>({ _id: 'b1', modules: ['events'] })
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { user_: user } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } },
        { provide: BusinessService, useValue: { business_: business, loaded_: signal(true) } },
        { provide: Router, useValue: { createUrlTree: (c: string[]) => ({ path: c.join('/') }) as unknown as UrlTree } }
      ]
    })
    const before = (await run(['consultant_diag'])) as unknown as { path: string }
    expect(before.path).toBe('/dashboard')
    business.set({ _id: 'b1', modules: ['events', 'consultant_diag'] })
    expect(await run(['consultant_diag'])).toBeTrue()
  })

  it('returns true when signed out', async () => {
    user.set(null)
    expect(await run(['frontdesk'])).toBeTrue()
  })
})
