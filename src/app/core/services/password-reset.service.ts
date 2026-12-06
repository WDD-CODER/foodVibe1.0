import { inject, Injectable } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import { HttpClient } from '@angular/common/http'
import { environment } from '../../../environments/environment'
import { AuthError } from '../utils/auth-messages.util'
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
      // Plan 870: the code and the rate-limit wait travel on (an AuthError).
      throw AuthError.from(err)
    }
  }

  /** Plan 875: sends the plain new password (as `/login` does) so the server can refuse the current one, then sets it from the emailed token. */
  async setNewPassword(token: string, plain: string): Promise<void> {
    const password = plain.trim()
    try {
      await firstValueFrom(
        this.http.post<unknown>(`${this.authBase}${API.auth('reset-password')}`, { token, password })
      )
    } catch (err) {
      throw AuthError.from(err)
    }
  }
}
