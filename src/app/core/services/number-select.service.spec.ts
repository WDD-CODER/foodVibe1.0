import { TestBed } from '@angular/core/testing'
import { NumberSelectService } from './number-select.service'

describe('NumberSelectService', () => {
  let el: HTMLInputElement

  const EDITABLE: Record<string, string>[] = [
    { type: 'number' },
    { type: 'text', inputmode: 'decimal' },
    { type: 'text', inputmode: 'numeric' }
  ]
  const LEFT_ALONE: Record<string, string>[] = [
    { type: 'text' },
    { type: 'number', readonly: '' },
    { type: 'number', disabled: '' }
  ]

  const box = (attrs: Record<string, string>): HTMLInputElement => {
    el?.remove()
    el = document.createElement('input')
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
    el.value = '0'
    return document.body.appendChild(el)
  }
  const fire = (type: string): void => void el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
  const focusIn = (): void => void el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))

  beforeEach(() => TestBed.inject(NumberSelectService).start())

  afterEach(() => el.remove())

  for (const attrs of EDITABLE) {
    it(`selects the number when the box gets focus: ${JSON.stringify(attrs)}`, () => {
      const select = spyOn(box(attrs), 'select')
      focusIn()
      expect(select).toHaveBeenCalled()
    })
  }

  it('selects again when the first click ends, and leaves later clicks alone', () => {
    box({ type: 'text', inputmode: 'decimal' })
    fire('mousedown')
    focusIn()
    el.setSelectionRange(1, 1)
    fire('mouseup')
    expect([el.selectionStart, el.selectionEnd]).toEqual([0, 1])
    el.setSelectionRange(1, 1)
    fire('mouseup')
    expect([el.selectionStart, el.selectionEnd]).toEqual([1, 1])
  })

  it('leaves ordinary text, read-only and disabled numbers alone', () => {
    for (const attrs of LEFT_ALONE) {
      const select = spyOn(box(attrs), 'select')
      focusIn()
      expect(select).not.toHaveBeenCalled()
    }
  })
})
