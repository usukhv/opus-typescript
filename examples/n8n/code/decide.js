// Reads the model's answer: its reply call becomes the message to send, its handoff call (or a failure after the
// retries) the handoff. The customer gets a person rather than silence.
const completion = $input.first().json;
const conversation = $('Verify signature').first().json.conversation_id;
const mode = $('Build prompt').first().json.mode;

const message = ((completion.choices || [])[0] || {}).message || {};
const call = ((message.tool_calls || [])[0] || {}).function || {};
let args = {};
try {
  args = JSON.parse(call.arguments || '{}');
} catch (error) {
  args = {};
}

if (call.name === 'reply' && typeof args.text === 'string' && args.text.trim() !== '') {
  const body = { conversation, text: args.text };
  if (mode === 'suggest') body.mode = 'suggest';
  return [{ json: { action: 'reply', body } }];
}
if (call.name !== 'handoff' && typeof message.content === 'string' && message.content.trim() !== '') {
  const body = { conversation, text: message.content.trim() };
  if (mode === 'suggest') body.mode = 'suggest';
  return [{ json: { action: 'reply', body } }];
}
const reason = call.name === 'handoff'
  ? String(args.reason || 'asked for a person')
  : completion.error ? 'the assistant is unavailable' : 'the model gave no answer';
return [{ json: { action: 'handoff', conversation, body: { reason } } }];
