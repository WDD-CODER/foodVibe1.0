'use strict';
/** Plan 1013: the resolvers of the operator assistant, with fake callers that can only read. */
const { resolveWeekdays, resolveKey, resolveItem, matchItem } = require('../operator/resolvers');
const { skillDeclarations } = require('../operator/skill-tools');

const owner = { businessRole: 'owner' };
const staff = { businessRole: 'staff' };

/** A caller with `get` only, answering by path; a list that is not named is empty. */
const apiOf = (answers = {}) => ({
  get: vi.fn(async url => answers[url] ?? { status: 200, body: url.endsWith('global') ? { items: {} } : [] }),
});
const ok = body => ({ status: 200, body });
const key = (family, text, { api = apiOf(), user = owner } = {}) => resolveKey({ family, text }, { api, user });

describe('operator resolvers', () => {
  it('weekdays', () => {
    const cases = [
      ['ראשון ורביעי', [0, 3]],
      ['בימי ראשון, שלישי וחמישי', [0, 2, 4]],
      ['כל יום חוץ משבת', [0, 1, 2, 3, 4, 5]],
      ['כל יום', [0, 1, 2, 3, 4, 5, 6]],
      ['ראשון עד חמישי', [0, 1, 2, 3, 4]],
      ["א' ו-ד'", [0, 3]],
      ["א' ו'", [0, 5]],
      ['Sunday and Wednesday', [0, 3]],
      ['שני', [1]],
      ["כל יום חוץ מ-ו' ושבת", [0, 1, 2, 3, 4]],
    ];
    for (const [text, days] of cases) expect(resolveWeekdays(text), text).toEqual({ days });
    expect(resolveWeekdays('אין')).toEqual({ days: [], none: true });
  });

  it('weekdays never guess', () => {
    for (const text of ['ימי חול', 'סוף שבוע', 'מחר', 'ראשון ופלוני', 'ו', 'כל שני ימים']) {
      const answer = resolveWeekdays(text);
      expect(answer.error, text).toBe('unclear');
      expect(answer.unknown.length, text).toBeGreaterThan(0);
      expect(answer, text).not.toHaveProperty('days');
    }
    expect(resolveWeekdays('')).toEqual({ error: 'bad_args' });
    expect(resolveWeekdays('א'.repeat(201))).toEqual({ error: 'bad_args' });
  });

  it('keys', async () => {
    for (const text of ['ק"ג', 'ק״ג', 'קילו', 'קילוגרם', 'kg', 'KG']) {
      expect(await key('unit', text), text).toEqual({ key: 'kg' });
    }
    expect(await key('ingredientCategory', 'ירקות')).toEqual({ key: 'vegetables' });
    expect(await key('allergen', 'גלוטן')).toEqual({ key: 'gluten' });
    expect(await key('wasteReason', 'התקלקל')).toEqual({ key: 'spoiled' });
    const api = apiOf({
      '/data/taxonomyTerms': ok([{ kind: 'label', key: 'custom_x' }]),
      '/data/DICTIONARY_OVERRIDES': ok([{ items: { custom_x: 'מתכון סודי' } }]),
    });
    expect(await key('label', 'מתכון סודי', { api })).toEqual({ key: 'custom_x' });
  });

  it('keys never guess', async () => {
    const api = apiOf();
    const unknown = await key('unit', 'בקבוק', { api });
    expect(unknown).toEqual({ error: 'unknown', suggestions: expect.any(Array), canAdd: true });
    expect(unknown.suggestions.length).toBeGreaterThan(0);
    expect(unknown.suggestions.length).toBeLessThanOrEqual(5);
    for (const text of unknown.suggestions) expect(await key('unit', text)).not.toHaveProperty('suggestions');
    expect((await key('unit', 'בקבוק', { user: staff })).canAdd).toBe(false);
    expect(await key('unit', 'כף', { api })).toMatchObject({
      error: 'ambiguous', candidates: [{ key: 'tablespoon' }, { key: 'tbsp' }],
    });
    // The business has a term for one of the two only.
    const one = apiOf({ '/data/taxonomyTerms': ok([{ kind: 'unit', key: 'tbsp' }]) });
    expect(await key('unit', 'כף', { api: one })).toEqual({ key: 'tbsp' });
    expect(await key('colour', 'אדום', { api })).toEqual({ error: 'bad_args' });
    expect(Object.keys(api)).toEqual(['get']);
  });

  it('items', async () => {
    const list = ok([
      { _id: 's1', nameHebrew: 'ירקות הגליל' }, { _id: 's2', nameHebrew: 'משק' }, { _id: 's3', nameHebrew: 'משק ' },
    ]);
    const api = apiOf({ '/data/suppliers': list, '/data/clients': ok([{ _id: 'c1', name: 'Dana Levi' }]) });
    expect(await resolveItem({ type: 'suppliers', name: ' ירקות הגליל ' }, { api }))
      .toEqual({ id: 's1', name: 'ירקות הגליל', match: 'exact' });
    expect(await resolveItem({ type: 'clients', name: 'dana levi' }, { api })).toEqual({ id: 'c1', name: 'Dana Levi', match: 'exact' });
    expect(await resolveItem({ type: 'suppliers', name: 'משק' }, { api })).toEqual({
      error: 'ambiguous', candidates: [{ id: 's2', name: 'משק' }, { id: 's3', name: 'משק ' }],
    });
    expect(await resolveItem({ type: 'suppliers', name: 'ירקות' }, { api }))
      .toEqual({ error: 'not_found', near: ['ירקות הגליל'] });
    const refused = body => apiOf({ '/data/suppliers': { status: 403, body } });
    expect(await resolveItem({ type: 'suppliers', name: 'x' }, { api: refused({ error: 'x' }) }))
      .toEqual({ error: 'forbidden' });
    expect(await resolveItem({ type: 'suppliers', name: 'x' }, { api: refused({ error: 'MODULE_OFF' }) }))
      .toEqual({ error: 'module_off' });
    expect(await resolveItem({ type: 'activity_log', name: 'x' }, { api })).toEqual({ error: 'bad_args' });
  });

  it('the resolvers write nothing and are declared', () => {
    expect(Object.keys(apiOf())).toEqual(['get']);
    expect(skillDeclarations().map(d => d.name))
      .toEqual(['load_skill', 'resolve_key', 'resolve_weekdays', 'resolve_item']);
  });
});

describe('plan 1056: near names', () => {
  const listOf = (...names) => names.map((nameHebrew, at) => ({ _id: 'p' + at, nameHebrew }));
  const match = (name, ...names) => matchItem(listOf(...names), name, 'nameHebrew');
  const near = (id, name) => ({ id, name, match: 'near' });

  it('finds the singular, the plural and the other spelling', () => {
    expect(match('עגבניה', 'עגבניות', 'מלח')).toEqual(near('p0', 'עגבניות'));
    expect(match('עגבניות', 'עגבנייה')).toEqual(near('p0', 'עגבנייה'));
    expect(match('לימון', 'לימונים')).toEqual(near('p0', 'לימונים'));
    expect(match('ביצים', 'ביצה')).toEqual(near('p0', 'ביצה'));
    expect(match('חנויות', 'חנות')).toEqual(near('p0', 'חנות'));
  });

  it('a leading ה is set aside, and an equal name still wins', () => {
    expect(match('הלימון', 'לימון')).toEqual(near('p0', 'לימון'));
    expect(match('לימון', 'לימונים', 'לימון')).toEqual({ id: 'p1', name: 'לימון', match: 'exact' });
  });

  it('never picks one of two onions', () => {
    expect(match('הבצל', 'בצל יבש', 'בצל ירוק')).toEqual({ error: 'not_found', near: ['בצל יבש', 'בצל ירוק'] });
  });

  it('one letter apart is a match only when it is one item', () => {
    expect(match('פטרוזליה', 'פטרוזיליה')).toEqual(near('p0', 'פטרוזיליה'));
    expect(match('חלבה', 'חלבו', 'חלבי')).toEqual({
      error: 'ambiguous', candidates: [{ id: 'p0', name: 'חלבו' }, { id: 'p1', name: 'חלבי' }],
    });
  });

  it('a word of three letters is never matched by distance', () => {
    expect(match('קמח', 'קמה')).toEqual({ error: 'not_found', near: [] });
    expect(match('בצל', 'בצלי')).toMatchObject({ error: 'not_found' });
  });
});
