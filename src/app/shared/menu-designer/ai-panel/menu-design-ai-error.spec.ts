import { HttpErrorResponse } from '@angular/common/http'
import { menuDesignAiErrorKey } from './menu-design-ai-error'

describe('menuDesignAiErrorKey (plan 808)', () => {
  it('maps a 403 IMAGE_AI_OFF to the "turned off on purpose" key', () => {
    const err = new HttpErrorResponse({ status: 403, error: { error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' } })
    expect(menuDesignAiErrorKey(err, 'other')).toBe('menu_design_ai_image_off')
  })

  it('keeps the key of a reason it does not know', () => {
    expect(menuDesignAiErrorKey(new HttpErrorResponse({ status: 500, error: { error: 'x' } }), 'other')).toBe('other')
  })
})
