'use strict';
/**
 * Plan 675 (C-CHANNEL): the only place that knows a channel by name. `channelFor(conversation)` returns the transport
 * `{ name, real, clientSource, send, typing? }` of `conversation.channel`; nothing else in the app compares a channel
 * name.
 * Plan 754 (R-31): `typing` is optional; the simulator has none (its page draws its own dots, plan 735), WhatsApp's is
 * written with its transport.
 */
const { newId } = require('../../utils/id');
const { guestActor } = require('../../utils/actor');
const simChannel = require('./sim-channel');

/** Plan 931: the public form's conversation; a reply is shown on the guest's status page, so it is delivered at once. */
const webFormChannel = {
  name: 'web_form',
  real: true,
  clientSource: 'public_form',
  send: async () => ({ providerMessageId: 'form:' + newId(), status: 'delivered' }),
};

const BUILT = { sim: simChannel, web_form: webFormChannel };
const overrides = new Map();

/** Stand-in for a channel whose transport file is not built yet (WhatsApp until plan 683): never sends. */
function standIn(name) {
  return {
    name,
    real: true,
    clientSource: 'whatsapp',
    send: async () => ({ providerMessageId: 'none:' + newId(), status: 'failed' }),
  };
}

function channelFor(conversation) {
  const name = conversation && conversation.channel;
  if (overrides.has(name)) return overrides.get(name);
  return BUILT[name] || standIn(name);
}

function setChannelForTest(name, transport) {
  overrides.set(name, transport);
}

function resetChannelsForTest() {
  overrides.clear();
}

/** The `createdBy` of a client a real channel creates (a guest write, C-GUEST). */
const defaultActor = () => guestActor('whatsapp');

module.exports = { defaultActor, channelFor, setChannelForTest, resetChannelsForTest };
