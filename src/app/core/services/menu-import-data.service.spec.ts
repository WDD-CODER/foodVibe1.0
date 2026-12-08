import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { HttpErrorResponse } from '@angular/common/http'

import type { MenuImport, MenuImportChange } from '../models/menu-import.model'
import { StorageService } from './async-storage.service'
import { LoggingService } from './logging.service'
import { MenuImportDataService } from './menu-import-data.service'
import { UserService } from './user.service'

const KEY = 'fv_menu_import:biz1:imp1'

const change = (over: Partial<MenuImportChange> = {}): MenuImportChange => ({
  _id: 'imp1',
  createdAt: 100,
  fileName: 'menu.jpg',
  rows: [{ id: 1, name: 'חומוס', description: '', selected: false, state: 'idle' }],
  done: false,
  ...over
})

const stored = (over: Partial<MenuImport> = {}): MenuImport => ({
  ...change(),
  businessId: 'biz1',
  createdBy: 'u1',
  updatedAt: 1000,
  ...over
})

describe('MenuImportDataService', () => {
  let service: MenuImportDataService
  let storage: jasmine.SpyObj<StorageService>

  const clearCopies = () =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('fv_menu_import:'))
      .forEach((k) => localStorage.removeItem(k))

  beforeEach(() => {
    clearCopies()
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['query', 'post', 'put'])
    storage.query.and.resolveTo([])
    storage.post.and.callFake((async (_t: string, doc: MenuImport) => ({ ...doc, updatedAt: 5000 })) as never)
    storage.put.and.callFake((async (_t: string, doc: MenuImport) => ({ ...doc, updatedAt: 6000 })) as never)
    TestBed.configureTestingModule({
      providers: [
        MenuImportDataService,
        { provide: StorageService, useValue: storage },
        { provide: LoggingService, useValue: jasmine.createSpyObj('LoggingService', ['info', 'warn', 'error']) },
        { provide: UserService, useValue: { user_: signal({ _id: 'u1', businessId: 'biz1' }) } }
      ]
    })
    service = TestBed.inject(MenuImportDataService)
  })

  afterEach(clearCopies)

  it('writes the browser copy at once and saves a new import, then updates it', async () => {
    service.change(change())
    expect(JSON.parse(localStorage.getItem(KEY)!).rows[0].name).toBe('חומוס')
    await service.flush()
    expect(storage.post).toHaveBeenCalledTimes(1)
    expect(storage.post.calls.mostRecent().args[0]).toBe('menuImports')
    expect(JSON.parse(localStorage.getItem(KEY)!).updatedAt).toBe(5000)

    service.change(change({ fileName: 'other.jpg' }))
    await service.flush()
    expect(storage.put).toHaveBeenCalledTimes(1)
  })

  it('keeps the browser copy when the server save fails', async () => {
    storage.post.and.rejectWith(new HttpErrorResponse({ status: 500 }))
    service.change(change())
    await service.flush()
    expect(localStorage.getItem(KEY)).not.toBeNull()
  })

  it('drops the browser copy once a done import reached the server', async () => {
    service.change(change({ done: true }))
    await service.flush()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('loads the open import from the server', async () => {
    storage.query.and.resolveTo([stored()])
    expect((await service.loadOpen())?._id).toBe('imp1')
  })

  it('prefers the newer of the browser copy and the server record', async () => {
    localStorage.setItem(KEY, JSON.stringify(stored({ updatedAt: 2000, fileName: 'browser.jpg' })))
    storage.query.and.resolveTo([stored({ fileName: 'server.jpg' })])
    expect((await service.loadOpen())?.fileName).toBe('browser.jpg')

    localStorage.setItem(KEY, JSON.stringify(stored({ updatedAt: 500, fileName: 'browser.jpg' })))
    expect((await service.loadOpen())?.fileName).toBe('server.jpg')
  })

  it('uses the browser copy when the server cannot be reached', async () => {
    localStorage.setItem(KEY, JSON.stringify(stored()))
    storage.query.and.rejectWith(new HttpErrorResponse({ status: 0 }))
    expect((await service.loadOpen())?._id).toBe('imp1')
  })

  it('opens nothing when the latest import is done, or when it is another user’s', async () => {
    storage.query.and.resolveTo([stored({ _id: 'old' }), stored({ createdAt: 200, done: true })])
    expect(await service.loadOpen()).toBeNull()
    storage.query.and.resolveTo([stored({ createdBy: 'u2' })])
    expect(await service.loadOpen()).toBeNull()
  })
})
