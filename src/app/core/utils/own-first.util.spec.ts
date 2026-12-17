import { isOwnItem, ownFirst } from './own-first.util'

describe('own-first util', () => {
  const item = (id: string, _masterId?: string) => ({ id, _masterId })

  it('isOwnItem is true without _masterId', () => {
    expect(isOwnItem(item('a'))).toBeTrue()
    expect(isOwnItem(item('b', 'm1'))).toBeFalse()
  })

  it('puts own items first, keeps order in each group and does not change the input', () => {
    const input = [
      item('s1', 'm'),
      item('o1'),
      item('s2', 'm'),
      item('o2'),
      item('s3', 'm'),
      item('o3'),
      item('s4', 'm')
    ]
    const copy = [...input]
    expect(ownFirst(input).map((i) => i.id)).toEqual(['o1', 'o2', 'o3', 's1', 's2', 's3', 's4'])
    expect(input).toEqual(copy)
  })

  it('returns an empty list for an empty or missing list', () => {
    expect(ownFirst([])).toEqual([])
    expect(ownFirst(null)).toEqual([])
  })
})
