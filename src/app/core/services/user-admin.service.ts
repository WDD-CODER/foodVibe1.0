import { Injectable, inject } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { Observable } from 'rxjs'
import { AdminUser, AiAllowanceSaved, ImageAiSaved } from '../models/admin-user.model'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'

@Injectable({ providedIn: 'root' })
export class UserAdminService {
  private http = inject(HttpClient)
  private base = environment.apiUrl

  getUsers(): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(`${this.base}${API.admin('users')}`)
  }

  /** Plan 639: `eraseLearned` also erases what the platform learned from the business (whole-business deletes only). */
  deleteUser(
    userId: string,
    eraseLearned = false
  ): Observable<{ ok: boolean; deletedBusiness?: boolean; usersDeleted?: number }> {
    const suffix = eraseLearned ? '?eraseLearned=true' : ''
    return this.http.delete<{ ok: boolean; deletedBusiness?: boolean; usersDeleted?: number }>(
      `${this.base}${API.admin(`users/${userId}`)}${suffix}`
    )
  }

  /** Plan 736: sets one user's lifetime AI allowance (platform admin only); the used count is kept. */
  setAiAllowance(userId: string, aiAllowance: number): Observable<AiAllowanceSaved> {
    return this.http.put<AiAllowanceSaved>(`${this.base}${API.admin(`users/${userId}/ai-allowance`)}`, {
      aiAllowance
    })
  }

  /** Plan 801: the server emails the owner a reset link; the admin never receives it. */
  sendResetLink(userId: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.base}${API.admin(`users/${userId}/reset-link`)}`, {})
  }

  /** Plan 808: turns paid AI pictures on or off for one user (platform admin only). */
  setImageAi(userId: string, imageAiEnabled: boolean): Observable<ImageAiSaved> {
    return this.http.put<ImageAiSaved>(`${this.base}${API.admin(`users/${userId}/image-ai`)}`, {
      imageAiEnabled
    })
  }
}
