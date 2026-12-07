// Verifies the delivery's Opus-Signature on its raw bytes, then routes it: invalid, ignore or message.
// Needs NODE_FUNCTION_ALLOW_BUILTIN=crypto and the secret in OPUS_WEBHOOK_SECRET (with N8N_BLOCK_ENV_ACCESS_IN_NODE=false).
const crypto = require('crypto');
const TOLERANCE_SECONDS = 300;

let configured = '';
try {
  configured = $env.OPUS_WEBHOOK_SECRET || '';
} catch (error) {
  configured = '';
}
const secrets = configured.split(',').map((secret) => secret.trim()).filter(Boolean);
if (secrets.length === 0) {
  throw new Error('OPUS_WEBHOOK_SECRET is not readable here: set it, and N8N_BLOCK_ENV_ACCESS_IN_NODE=false (see README)');
}

const item = $input.first();
const raw = await this.helpers.getBinaryDataBuffer(0, 'data');
const parts = String(item.json.headers['opus-signature'] || '').split(',').map((part) => part.trim());
const timestamp = (parts.find((part) => part.startsWith('t=')) || '').slice(2);
const signatures = parts.filter((part) => part.startsWith('v1=')).map((part) => Buffer.from(part.slice(3), 'hex'));
const fresh = /^\d+$/.test(timestamp) && Math.abs(Date.now() / 1000 - Number(timestamp)) <= TOLERANCE_SECONDS;

function signedBy(secret) {
  const expected = crypto.createHmac('sha256', secret).update(timestamp + '.').update(raw).digest();
  return signatures.some((given) => given.length === expected.length && crypto.timingSafeEqual(given, expected));
}

if (!fresh || !secrets.some(signedBy)) {
  return [{ json: { route: 'invalid' } }];
}
const event = JSON.parse(raw.toString('utf8'));
if (event.type !== 'message.received') {
  return [{ json: { route: 'ignore', event_id: event.id, type: event.type } }];
}
return [{ json: { route: 'message', event_id: event.id, conversation_id: event.data.conversation.id } }];
