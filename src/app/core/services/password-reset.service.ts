import { inject, Injectable } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import { hashPassword } from '../utils/auth-crypto'
import { API } from './http-storage.adapter'

/** Plan 790: the two public calls of the password reset (plan 789 routes). Opens no session. */
@Injectable({ providedIn: 'root' })
export class PasswordResetService {
  private readonly http = inject(HttpClient)
  private readonly authBase = environment.authApiUrl

  /** Asks for a reset link. Resolves for any 200 (the server answers alike for known and unknown addresses). */
  async requestLink(email: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<unknown>(`${this.authBase}${API.auth('forgot-password')}`, { email: email.trim() })
      )
    } catch (err) {
      throw new Error(err instanceof HttpErrorResponse && err.status === 429 ? 'RATE_LIMITED' : 'SERVER_ERROR')
    }
  }

  /** Hashes the new password in the browser, then sets it from the emailed token. */
  async setNewPassword(token: string, plain: string): Promise<void> {
    const password = await hashPassword(plain)
    try {
      await firstValueFrom(
        this.http.post<unknown>(`${this.authBase}${API.auth('reset-password')}`, { token, password })
      )
    } catch (err) {
      if (err instanceof HttpErrorResponse) {
        if (err.status === 429) throw new Error('RATE_LIMITED')
        if (err.status === 400) {
          const code = (err.error as { error?: string } | null)?.error
          throw new Error(code === 'RESET_LINK_INVALID' ? 'RESET_LINK_INVALID' : 'INVALID_PASSWORD_FORMAT')
        }
      }
      throw new Error('SERVER_ERROR')
    }
  }
}
