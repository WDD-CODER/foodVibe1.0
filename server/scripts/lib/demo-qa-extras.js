'use strict';
/**
 * Plan 823 - what the demo seed lacks and a QA user's business needs: requests, inbox conversations (with messages),
 * price alerts and two team members. Pure: returns whole documents, writes nothing. Every id starts with `qa_`.
 */

const DAY = 86400000;
const MIN = 60000;

/** @param {{ now: number, ownerId: string, businessId: string, clients: { _id: string, name: string, phone: string }[], products: { _id: string, nameHebrew: string }[], suppliers: { nameHebrew: string }[] }} input */
function buildQaExtras({ now, ownerId, businessId, clients, products, suppliers }) {
  const base = { schemaVersion: 2, businessId, createdBy: ownerId };
  const ago = (days, mins = 0) => now - days * DAY - mins * MIN;

  // status, kind, client index, created days ago, history [[status, days ago]], wanted
  const requestSpecs = [
    ['new', 'event', 0, 1, [['new', 1]], { eventTypeKey: 'wedding', partySize: 120 }],
    ['qualified', 'tasting', 1, 2, [['new', 3], ['qualified', 2]], { partySize: 4 }],
    ['approved', 'event', 2, 4, [['new', 6], ['approved', 5]], { partySize: 60 }],
    ['declined', 'consultation', 3, 7, [['new', 9], ['declined', 8]], {}],
  ];
  const requests = requestSpecs.map(([status, kind, clientIdx, createdAgo, history, wanted], i) => {
    const client = clients[clientIdx];
    const req = {
      _id: `qa_req_${i + 1}`, ...base, createdAt: ago(createdAgo), updatedAt: ago(history[history.length - 1][1]),
      kind, status, channel: 'manual', clientId: client._id, guestName: client.name, guestPhone: client.phone,
      wanted, answers: [],
      statusHistory: history.map(([st, d], n) => ({
        status: st, at: ago(d), by: ownerId, byName: 'qa-bot', via: n === 0 ? 'guest' : 'member',
      })),
      publicToken: `qa_public_token_${i + 1}_0000000000`,
    };
    if (status === 'declined') req.decline = { reason: 'full', at: ago(8), by: ownerId };
    return req;
  });

  const convSpecs = [
    ['bot', 0, 0, 2, 'שלום, אפשר הצעת מחיר לחתונה?'],
    ['human', 1, 1, 0, 'מתי אפשר לבוא לטעימות?'],
    ['closed', 2, 3, 0, 'תודה רבה, הכול מסודר'],
  ];
  const conversations = [];
  const messages = [];
  convSpecs.forEach(([status, clientIdx, daysAgo, unread, text], i) => {
    const client = clients[clientIdx];
    const id = `qa_conv_${i + 1}`;
    const at = ago(daysAgo, 5);
    const waId = client.phone.replace(/\D/g, '');
    conversations.push({
      _id: id, ...base, createdAt: ago(daysAgo, 30), updatedAt: at, clientId: client._id, channel: 'sim', waId, status,
      lastMessageAt: at, lastInboundAt: at, unread, windowExpiresAt: at + DAY,
      ...(status === 'closed' ? {} : { liveKey: `sim:${waId}` }), test: true,
    });
    messages.push(
      { _id: `${id}_m1`, businessId, conversationId: id, direction: 'in', author: 'guest', kind: 'text', text, at, providerMessageId: `${id}_p1`, status: 'delivered', test: true },
      { _id: `${id}_m2`, businessId, conversationId: id, direction: 'out', author: status === 'bot' ? 'ai' : 'member', kind: 'text', text: 'קיבלנו, נחזור אליך בהקדם', at: at + MIN, providerMessageId: `${id}_p2`, status: 'sent', test: true },
    );
  });

  const notifications = [0, 1, 2, 3, 4].map(i => {
    const product = products[i];
    const from = 10 + i;
    const to = Math.round(from * (i % 2 ? 0.88 : 1.15) * 100) / 100;
    return {
      _id: `qa_notif_${i + 1}`, businessId, userId: ownerId, kind: 'price_change', productId: product._id,
      productName: product.nameHebrew, supplierName: suppliers[i % suppliers.length].nameHebrew, from, to,
      changePct: Math.round(((to - from) / from) * 1000) / 10, createdAt: ago(i, 10),
      ...(i >= 3 ? { readAt: ago(i - 1) } : {}),
    };
  });

  const teamMembers = [1, 2].map(n => ({
    _id: `qa_team_${n}`, name: `qa_cook_${n}`, email: `qa-cook-${n}@foodco.invalid`, imgUrl: '', role: 'user', passwordHash: null,
    failedAttempts: 0, lockedUntil: null, lastSyncedMasterVersion: 0, businessId, businessRole: 'staff',
    isPlatformAdmin: false, removedAt: null, createdAt: ago(30),
  }));

  return { requests, conversations, messages, notifications, teamMembers };
}

module.exports = { buildQaExtras };
