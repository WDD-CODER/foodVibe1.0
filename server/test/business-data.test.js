'use strict';
/** Plan 800 - the per-business filter, secret stripping and helpers (no database). */

const path = require('path');
const { COLLECTIONS } = require('../constants/collections');
const {
  BUSINESS_COLLECTIONS, businessFilter, filterFor, cleanUserIds, stripSecrets, toCsv, confirmationMatches, resolveOutRoot, checkTargetFlags,
} = require('../scripts/lib/business-data');

const REPO = path.resolve(__dirname, '..', '..');

describe('collection list', () => {
  it('has every registry name and the extras, once each', () => {
    for (const c of COLLECTIONS) expect(BUSINESS_COLLECTIONS).toContain(c.name);
    for (const n of ['GEMINI_SHOTS', 'usageDays', 'conversations', 'messages']) expect(BUSINESS_COLLECTIONS).toContain(n);
    expect(new Set(BUSINESS_COLLECTIONS).size).toBe(BUSINESS_COLLECTIONS.length);
  });
});

describe('businessFilter', () => {
  it('is exactly { businessId } for a real id', () => {
    expect(businessFilter('b1')).toEqual({ businessId: 'b1' });
  });
  it('throws for the master, empty, blank, null, a number and an object', () => {
    for (const bad of ['__master__', '', ' ', null, undefined, 5, {}, { $ne: 'x' }, ' b1']) {
      expect(() => businessFilter(bad)).toThrow();
    }
  });
});

describe('filterFor', () => {
  const text = (f) => JSON.stringify(f);
  it('never names the master or another id, for every collection', () => {
    const ids = ['u1', 'u2', '__global__', '__master__'];
    for (const name of [...BUSINESS_COLLECTIONS, 'app_logs']) {
      for (const opts of [{}, { grantsHeld: false }]) {
        const t = text(filterFor(name, 'b1', ids, opts));
        expect(t).not.toContain('__master__');
        expect(t).not.toContain('__global__');
        expect(t).not.toMatch(/\$exists|\$ne|\$nin/);
        const quoted = [...t.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
        for (const q of quoted) {
          if (['businessId', 'userId', '$in', '$or', '_id'].includes(q)) continue;
          expect(['b1', 'u1', 'u2']).toContain(q);
        }
      }
    }
  });
  it('matches the users rows of user-keyed collections and both directions of grants', () => {
    expect(filterFor('aiUsage', 'b1', ['u1'])).toEqual({ $or: [{ businessId: 'b1' }, { userId: { $in: ['u1'] } }] });
    expect(filterFor('businessAccess', 'b1', ['u1'])).toEqual({ $or: [{ businessId: 'b1' }, { userId: { $in: ['u1'] } }] });
    expect(filterFor('businessAccess', 'b1', ['u1'], { grantsHeld: false })).toEqual({ businessId: 'b1' });
    expect(filterFor('app_logs', 'b1', ['u1'])).toEqual({ userId: { $in: ['u1'] } });
    expect(filterFor('recipes', 'b1', ['u1'])).toEqual({ businessId: 'b1' });
  });
  it('an empty user list matches nothing for app_logs and adds no user branch elsewhere', () => {
    expect(filterFor('app_logs', 'b1', [])).toEqual({ _id: { $in: [] } });
    expect(filterFor('notifications', 'b1', [])).toEqual({ businessId: 'b1' });
  });
  it('drops the shared pseudo users from the id list', () => {
    expect(cleanUserIds(['u1', '__global__', '__master__', 'u1', ''])).toEqual(['u1']);
  });
  it('refuses the master', () => {
    expect(() => filterFor('recipes', '__master__')).toThrow();
  });
});

describe('stripSecrets', () => {
  it('a users row loses exactly the listed fields', () => {
    const row = {
      _id: 'u1', businessId: 'b1', email: 'a@b.c', passwordHash: 'h', failedAttempts: 2, lockedUntil: 5,
      termsAcceptedIp: '1.2.3.4', aiAllowanceHistory: [{ by: 'admin' }], aiMonthlyTokenCap: 10, businessRole: 'owner',
    };
    const { doc, dropped } = stripSecrets(row, 'users');
    expect(Object.keys(doc).sort()).toEqual(['_id', 'aiMonthlyTokenCap', 'businessId', 'businessRole', 'email']);
    expect(dropped.sort()).toEqual(['aiAllowanceHistory', 'failedAttempts', 'lockedUntil', 'passwordHash', 'termsAcceptedIp']);
  });
  it('requests and bookings lose publicToken; stored files lose provider fields', () => {
    expect(stripSecrets({ _id: 'r', publicToken: 't', guestName: 'x' }, 'requests').doc).toEqual({ _id: 'r', guestName: 'x' });
    expect(stripSecrets({ _id: 'k', publicToken: 't' }, 'bookings').doc).toEqual({ _id: 'k' });
    expect(stripSecrets({ _id: 'f', providerId: 'p', provider: 'cloudinary', bytes: 3 }, 'storedFiles').doc).toEqual({ _id: 'f', bytes: 3 });
  });
  it('drops secret-looking keys at any depth and keeps token counters', () => {
    const row = { a: { apiKey: 'k', refreshToken: 't', deep: [{ secret: 's', ok: 1 }] }, aiMonthlyTokenCap: 5, totalTokens: 9, name: 'n' };
    const { doc, dropped } = stripSecrets(row, 'other');
    expect(doc).toEqual({ a: { deep: [{ ok: 1 }] }, aiMonthlyTokenCap: 5, totalTokens: 9, name: 'n' });
    expect(dropped.sort()).toEqual(['apiKey', 'refreshToken', 'secret']);
  });
  it('does not change its input', () => {
    const row = { passwordHash: 'h', nested: { token: 't' } };
    const copy = JSON.parse(JSON.stringify(row));
    stripSecrets(row, 'users');
    expect(row).toEqual(copy);
  });
});

describe('toCsv', () => {
  it('writes the byte-order mark, \\r\\n, quoting and nested JSON', () => {
    const csv = toCsv([
      { name: 'שלום', note: 'a, b', q: 'say "hi"', multi: 'l1\nl2', nested: { x: 1 } },
      { name: 'b', extra: 5 },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('name,note,q,multi,nested,extra');
    expect(lines[1]).toBe('שלום,"a, b","say ""hi""","l1\nl2","{""x"":1}",');
    expect(lines[2]).toBe('b,,,,,5');
  });
  it('empty rows give only the mark', () => {
    expect(toCsv([])).toBe('\uFEFF');
  });
});

describe('confirmationMatches', () => {
  it('is exact after trimming, case sensitive, and empty never matches', () => {
    expect(confirmationMatches('Cafe Noa', '  Cafe Noa ')).toBe(true);
    expect(confirmationMatches('Cafe Noa', 'cafe noa')).toBe(false);
    expect(confirmationMatches('Cafe Noa', '')).toBe(false);
    expect(confirmationMatches('', '')).toBe(false);
    expect(confirmationMatches('  ', '  ')).toBe(false);
    expect(confirmationMatches(undefined, 'x')).toBe(false);
  });
});

describe('resolveOutRoot', () => {
  it('refuses a path inside the repo and defaults to a folder beside it', () => {
    expect(() => resolveOutRoot(path.join(REPO, 'exports'))).toThrow(/outside the repo/);
    expect(() => resolveOutRoot(REPO)).toThrow();
    expect(resolveOutRoot()).toBe(path.resolve(REPO, '..', 'foodvibe-business-exports'));
    expect(resolveOutRoot(path.join(REPO, '..', 'elsewhere'))).toBe(path.resolve(REPO, '..', 'elsewhere'));
  });
});

describe('checkTargetFlags', () => {
  it('applies the target rules', () => {
    expect(() => checkTargetFlags({ business: 'b' })).toThrow(/--target/);
    expect(() => checkTargetFlags({ target: 'local' })).toThrow(/--business/);
    expect(() => checkTargetFlags({ target: 'atlas', business: 'b' })).toThrow(/confirm-host/);
    expect(() => checkTargetFlags({ target: 'atlas', business: 'b', db: 'x', 'confirm-host': 'h' })).toThrow(/--db/);
    expect(checkTargetFlags({ target: 'local', business: 'b', db: 'scratch_1' }).db).toBe('scratch_1');
  });
});
