import dictionary from '../../../../public/assets/data/dictionary.json'
import { TOURS } from './tour-registry'

describe('tour registry', () => {
  it('holds the three tours, each with a unique id and route, a ready anchor and Hebrew words', () => {
    const ids = TOURS.map((tour) => tour.id)
    const routes = TOURS.map((tour) => tour.route)
    const general = dictionary.general as Record<string, string>

    expect(ids).toEqual(['dashboard', 'inventory-list', 'recipe-builder'])
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(routes).size).toBe(routes.length)
    for (const tour of TOURS) {
      expect(tour.readyAnchor).toBeTruthy()
      for (const step of tour.steps) {
        expect(general[step.titleKey]).withContext(step.titleKey).toBeTruthy()
        expect(general[step.textKey]).withContext(step.textKey).toBeTruthy()
      }
    }
  })
})
