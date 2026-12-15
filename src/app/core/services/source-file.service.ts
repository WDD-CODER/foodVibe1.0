import { inject, Injectable } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import type { SOURCE_FILE_PURPOSES } from '@schemas/entities/stored-file.schema'
import { environment } from '../../../environments/environment'
import { downscaleImage } from '../utils/downscale-image.util'
import { API } from './http-storage.adapter'
import { LoggingService } from './logging.service'
import { TranslationService } from './translation.service'
import { UserMsgService } from './user-msg.service'

export type SourceFilePurpose = (typeof SOURCE_FILE_PURPOSES)[number]

/** The server's limit for one stored file. */
export const SOURCE_FILE_MAX_BYTES = 1_350_000

/** Windows reports a CSV as an Excel type, so a table or text file is typed by its extension. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}

export type SourceFileOpenResult = 'opened' | 'off' | 'failed'

/** Plan 885: the one way the app keeps the file something was made from, and opens it again. */
@Injectable({ providedIn: 'root' })
export class SourceFileService {
  private readonly http_ = inject(HttpClient)
  private readonly logging_ = inject(LoggingService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  /**
   * Keeps `file` and answers its id, to be sent with the save that follows. Never throws and never blocks that save:
   * when the file could not be kept the answer is null and the user is told once.
   */
  async upload(original: File, purpose: SourceFilePurpose): Promise<string | null> {
    try {
      // A phone photo is far above the limit: a smaller copy is kept instead of none.
      const isBigPhoto = original.type.startsWith('image/') && original.size > SOURCE_FILE_MAX_BYTES
      const file = isBigPhoto ? await downscaleImage(original, 2048, 0.85) : original
      if (file.size <= SOURCE_FILE_MAX_BYTES) {
        const extension = file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase()
        const { fileId } = await firstValueFrom(
          this.http_.post<{ fileId: string | null }>(this.url_(), {
            purpose,
            name: file.name.slice(0, 120),
            mimeType: TYPE_BY_EXTENSION[extension] ?? file.type,
            base64: await this.base64_(file)
          })
        )
        if (fileId) return fileId
      }
    } catch (err) {
      this.logging_.error({
        event: 'files.upload_failed',
        message: 'Source file could not be kept',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
    }
    this.userMsg_.onSetWarningMsg(this.translation_.translate('source_file_not_saved'))
    return null
  }

  /** Whether this user may open the file, and its name. A failed question answers "no". */
  async info(fileId: string): Promise<{ openable: boolean; name?: string }> {
    try {
      return await firstValueFrom(this.http_.get<{ openable: boolean; name?: string }>(`${this.url_(fileId)}/access`))
    } catch {
      return { openable: false }
    }
  }

  /**
   * Opens a stored file in a new tab. The tab is opened inside the click (a tab opened after an await is blocked on
   * phones) and pointed at the 300-second link afterwards. The link is never stored or logged.
   */
  async open(fileId: string): Promise<SourceFileOpenResult> {
    const tab = window.open('about:blank', '_blank')
    try {
      const { url } = await firstValueFrom(this.http_.get<{ url: string }>(this.url_(fileId)))
      if (!tab) throw new Error('POPUP_BLOCKED')
      tab.opener = null
      tab.location.replace(url)
      return 'opened'
    } catch (err) {
      tab?.close()
      const status = err instanceof HttpErrorResponse ? err.status : 0
      this.logging_.error({
        event: 'files.open_failed',
        message: 'Stored file could not be opened',
        context: { status }
      })
      return err instanceof HttpErrorResponse && err.error?.error === 'FILE_STORE_OFF' ? 'off' : 'failed'
    }
  }

  private url_(fileId?: string): string {
    const path = fileId ? API.files(fileId) : API.filesRoot
    return `${environment.authApiUrl}${path}`
  }

  private base64_(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
  }
}
