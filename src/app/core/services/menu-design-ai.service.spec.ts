import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing'
import { TestBed } from '@angular/core/testing'
import { MENU_DESIGN_IMAGE_MAX_BASE64 } from '@schemas/ai-menu-design.schema'
import { baseDesign } from '@schemas/menu-design/menu-base-templates'
import { environment } from '../../../environments/environment'
import { MenuDesignAiService, MenuDesignImageTooLargeError } from './menu-design-ai.service'

const FROM_IMAGE_URL = `${environment.authApiUrl}/api/v1/ai/menu-design/from-image`
const FROM_WORDS_URL = `${environment.authApiUrl}/api/v1/ai/menu-design/from-words`
const REFINE_URL = `${environment.authApiUrl}/api/v1/ai/menu-design/refine`

describe('MenuDesignAiService', () => {
  let service: MenuDesignAiService
  let http: HttpTestingController

  const answer = () => ({
    image: { mimeType: 'image/png' as const, base64: 'eA==' },
    draft: baseDesign('classic')
  })

  /** The request goes out after the picture is read, so wait for it. */
  async function expectPost(url: string): Promise<TestRequest> {
    for (let i = 0; i < 400; i++) {
      const [found] = http.match(url)
      if (found) return found
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error(`no request to ${url}`)
  }

  /** A picture of random dots: it barely compresses. */
  async function noise(edge: number): Promise<File> {
    const canvas = document.createElement('canvas')
    canvas.width = edge
    canvas.height = edge
    const ctx = canvas.getContext('2d')!
    const pixels = ctx.createImageData(edge, edge)
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : Math.random() * 256
    ctx.putImageData(pixels, 0, 0)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
    return new File([blob], 'noise.png', { type: 'image/png' })
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    service = TestBed.inject(MenuDesignAiService)
    http = TestBed.inject(HttpTestingController)
  })

  afterEach(() => http.verify())

  it('posts the words and answers the picture choices', async () => {
    const choices = [answer(), answer()]
    const result = service.fromWords('כפרי, חם, עץ')
    const req = await expectPost(FROM_WORDS_URL)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ words: 'כפרי, חם, עץ' })
    req.flush({ choices })
    expect(await result).toEqual(choices)
  })

  it("posts the picture of the chef's own menu as raw base64 and answers the picture and the design", async () => {
    const result = service.fromImage(new File(['hello'], 'menu.jpg', { type: 'image/jpeg' }))
    const req = await expectPost(FROM_IMAGE_URL)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg' })
    req.flush(answer())
    expect(await result).toEqual(answer())
  })

  it('shrinks a big picture until it fits the limit', async () => {
    const result = service.fromImage(await noise(1700))
    const req = await expectPost(FROM_IMAGE_URL)
    const { imageBase64, mimeType } = req.request.body as { imageBase64: string; mimeType: string }
    expect(mimeType).toBe('image/jpeg')
    expect(imageBase64.length).toBeLessThanOrEqual(MENU_DESIGN_IMAGE_MAX_BASE64)
    const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${imageBase64}`)).blob())
    expect([1600, 1200]).toContain(image.width)
    req.flush(answer())
    await result
  })

  it('sends nothing when the picture cannot be made small enough', async () => {
    // Not a picture the browser can decode, so it cannot be shrunk.
    const file = new File([new Uint8Array(1_500_000)], 'menu.heic', { type: 'image/heic' })
    await expectAsync(service.fromImage(file)).toBeRejectedWithError(MenuDesignImageTooLargeError)
    http.expectNone(FROM_IMAGE_URL)
  })

  it('posts the design and the words to refine', async () => {
    const design = baseDesign('modern')
    const result = service.refine(design, 'יותר כהה')
    const req = await expectPost(REFINE_URL)
    expect(req.request.body).toEqual({ design, request: 'יותר כהה' })
    req.flush({ design, fallback: false })
    expect(await result).toEqual({ design, fallback: false })
  })
})
