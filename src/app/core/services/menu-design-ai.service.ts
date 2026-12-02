import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { firstValueFrom } from 'rxjs'
import {
  MENU_DESIGN_IMAGE_MAX_BASE64,
  type MenuDesignAiResult,
  type MenuDesignFromImageRequest,
  type MenuDesignFromImageResponse,
  type MenuDesignFromWordsResponse
} from '@schemas/ai-menu-design.schema'
import type { MenuDesignDraft } from '@schemas/entities/menu-design.schema'
import { downscaleImage } from '@utils/downscale-image.util'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'

/** The longest side and the JPEG quality of the picture sent to the AI; the second is for a picture still too big. */
const IMAGE_TRIES = [
  { maxEdge: 1600, quality: 0.8 },
  { maxEdge: 1200, quality: 0.6 }
] as const

/** The picture stays over the server's limit even after the smaller try. */
export class MenuDesignImageTooLargeError extends Error {}

type SentPicture = Pick<MenuDesignFromImageRequest, 'imageBase64' | 'mimeType'>

/** Plans 766, 773 and 775: the menu designer's AI calls. The server asks the model; the browser holds no key. */
@Injectable({ providedIn: 'root' })
export class MenuDesignAiService {
  private readonly http_ = inject(HttpClient)
  private readonly base_ = environment.authApiUrl

  /** The design changed as the words ask; `fallback` means the AI gave nothing usable and `design` is the sent one. */
  refine(design: MenuDesignDraft, request: string): Promise<MenuDesignAiResult> {
    return firstValueFrom(
      this.http_.post<MenuDesignAiResult>(`${this.base_}${API.ai('menu-design/refine')}`, { design, request })
    )
  }

  /** Up to two empty menu pictures drawn from the words, each with a design to put on it. Nothing is stored. */
  async fromWords(words: string): Promise<MenuDesignFromWordsResponse['choices']> {
    const res = await firstValueFrom(
      this.http_.post<MenuDesignFromWordsResponse>(`${this.base_}${API.ai('menu-design/from-words')}`, { words })
    )
    return res.choices
  }

  /** The chef's own menu picture: the same picture without its text, and a design to put on it. Nothing is stored. */
  async fromImage(file: File): Promise<MenuDesignFromImageResponse> {
    const picture = await this.sentPicture_(file)
    return firstValueFrom(
      this.http_.post<MenuDesignFromImageResponse>(`${this.base_}${API.ai('menu-design/from-image')}`, picture)
    )
  }

  /** The picture shrunk to fit the server's body limit, as raw base64 with its type. */
  private async sentPicture_(file: File): Promise<SentPicture> {
    for (const { maxEdge, quality } of IMAGE_TRIES) {
      const image = await downscaleImage(file, maxEdge, quality)
      const imageBase64 = await this.base64Of_(image)
      if (imageBase64.length <= MENU_DESIGN_IMAGE_MAX_BASE64) {
        // The server refuses any other type; the cast only satisfies the request type.
        return { imageBase64, mimeType: image.type as SentPicture['mimeType'] }
      }
    }
    throw new MenuDesignImageTooLargeError('menu design picture is too large')
  }

  private base64Of_(file: File): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      // Without the data-url prefix (e.g. "data:image/jpeg;base64,").
      reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '')
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }
}
