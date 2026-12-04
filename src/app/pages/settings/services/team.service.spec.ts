import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing'
import { TeamService } from './team.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'

describe('TeamService.resetStaffPassword (plan 801)', () => {
  let service: TeamService
  let http: HttpTestingController
  let msg: jasmine.SpyObj<UserMsgService>

  /** hashPassword (PBKDF2) is async: wait until the PUT is out, then take it. */
  const takeRequest = async (): Promise<TestRequest> => {
    for (let i = 0; i < 200; i++) {
      const found = http.match((r) => r.url.endsWith('/business/team/s1/password'))
      if (found.length) return found[0]
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error('the password request was never sent')
  }

  beforeEach(() => {
    msg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserMsgService, useValue: msg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    service = TestBed.inject(TeamService)
    http = TestBed.inject(HttpTestingController)
  })

  it('sends a salt:hash string, never the plain password, and toasts success', async () => {
    const done = service.resetStaffPassword('s1', 'abcdefg1')
    const req = await takeRequest()
    expect(req.request.method).toBe('PUT')
    expect(req.request.body.password).toMatch(/^[0-9a-f]+:[0-9a-f]+$/)
    expect(JSON.stringify(req.request.body)).not.toContain('abcdefg1')
    req.flush({ ok: true })
    expect(await done).toEqual({ ok: true })
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('team_reset_password_done')
    http.verify()
  })

  it('a 404 returns server_error and no success toast', async () => {
    const done = service.resetStaffPassword('s1', 'abcdefg1')
    const req = await takeRequest()
    req.flush({}, { status: 404, statusText: 'Not Found' })
    expect(await done).toEqual({ ok: false, errorKey: 'server_error' })
    expect(msg.onSetSuccessMsg).not.toHaveBeenCalled()
  })
})

describe('TeamService invite links (plan 871)', () => {
  let service: TeamService
  let http: HttpTestingController
  let msg: jasmine.SpyObj<UserMsgService>
  const ROW = { _id: 'i1', email: 'a@x.com', createdAt: 1, expiresAt: 2, lastSentAt: 1, status: 'pending' }

  beforeEach(() => {
    msg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: UserMsgService, useValue: msg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    service = TestBed.inject(TeamService)
    http = TestBed.inject(HttpTestingController)
  })

  it('keeps the link of a created invite and says when no email went', async () => {
    const done = service.inviteStaff('a@x.com')
    http
      .expectOne((r) => r.url.endsWith('/business/team/invites'))
      .flush({ ...ROW, emailSent: false, link: 'https://app/join/t' })
    await done
    expect(service.links_()['i1']).toBe('https://app/join/t')
    expect(msg.onSetErrorMsg).toHaveBeenCalledWith('invite_email_not_sent')
    expect(msg.onSetSuccessMsg).not.toHaveBeenCalled()
  })

  it('says sent when the email went', async () => {
    const done = service.inviteStaff('a@x.com')
    http
      .expectOne((r) => r.url.endsWith('/business/team/invites'))
      .flush({ ...ROW, emailSent: true, link: 'https://app/join/t' })
    await done
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('team_invite_sent')
  })

  it('copies the link, or shows it in a toast when the clipboard fails', async () => {
    const done = service.inviteStaff('a@x.com')
    http
      .expectOne((r) => r.url.endsWith('/business/team/invites'))
      .flush({ ...ROW, emailSent: true, link: 'https://app/join/t' })
    await done
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo()
    await service.copyInviteLink('i1')
    expect(write).toHaveBeenCalledWith('https://app/join/t')
    expect(msg.onSetSuccessMsg).toHaveBeenCalledWith('invite_link_copied')
    write.and.rejectWith(new Error('denied'))
    await service.copyInviteLink('i1')
    expect(msg.onSetErrorMsg).toHaveBeenCalledWith('invite_copy_failed')
  })
})
