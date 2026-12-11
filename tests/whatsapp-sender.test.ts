// Offline tests for the WhatsApp Cloud API sender: request validation, the
// Graph payload, environment gates and Meta error mapping. All network calls
// are stubbed so the suite stays fully offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRAPH_API_VERSION, GRAPH_BASE, SendConfigurationError, parseSendRequest, sendWhatsAppMessage, textMessagePayload, whatsappConfiguration } from '../server/tools/whatsappSender.js';
import { ValidationError } from '../server/validate.js';

const env = { META_ACCESS_TOKEN: 'system-user-token', WHATSAPP_PHONE_NUMBER_ID: '1234567890' };

function stubFetch(impl: (url: any, init?: any) => Promise<Response>) {
  const original = globalThis.fetch;
  const calls: { url: string; init?: any }[] = [];
  globalThis.fetch = (async (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return impl(url, init);
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test('send requests are validated strictly: E.164 numbers, bounded text, numeric phone id', () => {
  const request = parseSendRequest({ to: '+971501234567', text: 'Hello from PlayBeat', phoneNumberId: '  987654321  ' });
  assert.deepEqual([request.to, request.text, request.phoneNumberId], ['+971501234567', 'Hello from PlayBeat', '987654321']);
  assert.throws(() => parseSendRequest({ to: '00971501234567', text: 'hi' }), ValidationError, 'local formats are rejected');
  assert.throws(() => parseSendRequest({ to: '+97150ABC', text: 'hi' }), ValidationError, 'non-numeric numbers are rejected');
  assert.throws(() => parseSendRequest({ to: '+971501234567', text: '   ' }), ValidationError, 'empty text is rejected');
  assert.throws(() => parseSendRequest({ to: '+971501234567', text: 'x'.repeat(4097) }), ValidationError, 'over-long text is rejected');
  assert.throws(() => parseSendRequest({ to: '+971501234567', text: 'hi', phoneNumberId: '12ab' }), ValidationError, 'malformed phone id is rejected');
  const minimal = parseSendRequest({ to: '+15551234567', text: 'hi' });
  assert.equal(minimal.phoneNumberId, '', 'phone number id stays optional: the environment provides it');
});

test('the Graph payload is a plain individual text message with preview URLs', () => {
  const payload = textMessagePayload({ to: '+971501234567', text: 'Hello', phoneNumberId: '123' });
  assert.deepEqual(payload, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '+971501234567', type: 'text', text: { preview_url: true, body: 'Hello' } });
});

test('configuration gates: missing token or phone number id fail closed with clear guidance', async () => {
  assert.deepEqual(whatsappConfiguration(env), { token: true, phoneNumberId: true, graphApiVersion: GRAPH_API_VERSION });
  await assert.rejects(
    sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), {}, fetch),
    (error: unknown) => error instanceof SendConfigurationError && /META_ACCESS_TOKEN/.test((error as Error).message)
  );
  await assert.rejects(
    sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), { META_ACCESS_TOKEN: 't' }, fetch),
    (error: unknown) => error instanceof SendConfigurationError && /phone number ID/.test((error as Error).message)
  );
});

test('a successful send POSTs the bearer token and returns the WhatsApp message id', async () => {
  const stub = stubFetch(async (url, init) => {
    assert.equal(String(url), `${GRAPH_BASE}/${GRAPH_API_VERSION}/1234567890/messages`);
    assert.equal(init.headers.Authorization, 'Bearer system-user-token');
    const body = JSON.parse(init.body);
    assert.equal(body.to, '+971501234567');
    assert.equal(body.text.body, 'Hello from PlayBeat');
    return Response.json({ messaging_product: 'whatsapp', contacts: [{ input: '+971501234567', wa_id: '971501234567' }], messages: [{ id: 'wamid.ABC123' }] }, { status: 200 });
  });
  try {
    const result = await sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hello from PlayBeat' }), env, fetch);
    assert.equal(result.ok, true);
    assert.equal(result.messageId, 'wamid.ABC123');
    assert.equal(stub.calls.length, 1);
  } finally {
    stub.restore();
  }
});

test('a per-request phone number id overrides the environment value', async () => {
  const stub = stubFetch(async (url) => {
    assert.match(String(url), /\/555000\/messages/);
    return Response.json({ messages: [{ id: 'wamid.OVERRIDE' }] }, { status: 200 });
  });
  try {
    const result = await sendWhatsAppMessage(parseSendRequest({ to: '+15551234567', text: 'Hi', phoneNumberId: '555000' }), env, fetch);
    assert.equal(result.messageId, 'wamid.OVERRIDE');
  } finally {
    stub.restore();
  }
});

test('Meta errors keep their status and human-readable message for the operator', async () => {
  const stub = stubFetch(async () =>
    Response.json(
      { error: { message: '(#131047) Re-engagement message is required', type: 'OAuthException', code: 131047, error_data: { details: 'Message failed to send because more than 24 hours have passed...' } } },
      { status: 403 }
    )
  );
  try {
    await assert.rejects(
      sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), env, fetch),
      (error: any) => error.metaStatus === 403 && error.metaCode === 131047 && /Re-engagement/.test(error.message) && /24 hours/.test(error.metaClickable)
    );
  } finally {
    stub.restore();
  }
});

test('network and payload failures become understandable send errors', async () => {
  const offline = stubFetch(async () => {
    throw new Error('connection reset');
  });
  try {
    await assert.rejects(sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), env, fetch), /could not be reached.*connection reset/);
  } finally {
    offline.restore();
  }
  const html = stubFetch(async () => new Response('<html>blocked</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
  try {
    await assert.rejects(sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), env, fetch), /non-JSON response \(HTTP 200\)/);
  } finally {
    html.restore();
  }
  const empty = stubFetch(async () => Response.json({ messages: [] }, { status: 200 }));
  try {
    await assert.rejects(sendWhatsAppMessage(parseSendRequest({ to: '+971501234567', text: 'Hi' }), env, fetch), /returned no message id/);
  } finally {
    empty.restore();
  }
});

test('the graph API version can be pinned through the environment', async () => {
  const stub = stubFetch(async (url) => {
    assert.match(String(url), /graph\.facebook\.com\/v20\.0\//);
    return Response.json({ messages: [{ id: 'wamid.V20' }] }, { status: 200 });
  });
  try {
    const result = await sendWhatsAppMessage(parseSendRequest({ to: '+15551234567', text: 'Hi' }), { ...env, WHATSAPP_GRAPH_API_VERSION: 'v20.0' }, fetch);
    assert.equal(result.messageId, 'wamid.V20');
  } finally {
    stub.restore();
  }
});
