// WhatsApp Cloud API sender (Meta Graph). Messages are sent server-side so
// the system-user access token stays in the deployment environment and is
// never shipped to the browser. Only plain-text messages are supported:
// free-form text reaches a contact only inside the 24-hour customer service
// window; outside it Meta rejects the send and the error is surfaced as-is.
import { ValidationError } from '../validate.js';

export const GRAPH_BASE = 'https://graph.facebook.com';
export const GRAPH_API_VERSION = 'v21.0';
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const TEXT_MAX = 4096; // WhatsApp Cloud API message body limit.

export interface SendRequest {
  to: string;
  text: string;
  phoneNumberId: string;
}

export interface SendResult {
  ok: true;
  to: string;
  messageId: string;
}

export interface WhatsAppEnv {
  META_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_GRAPH_API_VERSION?: string;
  [key: string]: unknown;
}

export class SendConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SendConfigurationError';
  }
}

/** Which parts of the WhatsApp send configuration are present in the environment. */
export function whatsappConfiguration(env: WhatsAppEnv): { token: boolean; phoneNumberId: boolean; graphApiVersion: string } {
  return {
    token: Boolean(env.META_ACCESS_TOKEN),
    phoneNumberId: Boolean(env.WHATSAPP_PHONE_NUMBER_ID),
    graphApiVersion: String(env.WHATSAPP_GRAPH_API_VERSION || GRAPH_API_VERSION),
  };
}

export function parseSendRequest(data: Record<string, unknown>): SendRequest {
  const to = String(data.to ?? '').trim();
  if (!E164_PATTERN.test(to)) throw new ValidationError('to must be an E.164 phone number with country code, for example +971501234567.');
  const text = String(data.text ?? '').trim();
  if (!text) throw new ValidationError('text must contain the message to send.');
  if (text.length > TEXT_MAX) throw new ValidationError(`text must be ${TEXT_MAX} characters or fewer.`);
  const phoneNumberId = String(data.phoneNumberId ?? '').trim();
  if (phoneNumberId && !/^\d{3,20}$/.test(phoneNumberId)) throw new ValidationError('phoneNumberId must be the numeric WhatsApp Business phone number ID.');
  return { to, text, phoneNumberId };
}

/** Renders the Cloud API request payload for a plain text message. */
export function textMessagePayload(request: SendRequest): Record<string, unknown> {
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: request.to, type: 'text', text: { preview_url: true, body: request.text } };
}

function describeMetaError(payload: any): string {
  const error = payload?.error ?? {};
  const parts = [error.message, error.error_data?.description, error.type ? `(${error.type})` : ''].filter(Boolean);
  return parts.join(' ') || 'Meta rejected the message without a detailed error.';
}

export async function sendWhatsAppMessage(request: SendRequest, env: WhatsAppEnv, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const config = whatsappConfiguration(env);
  if (!config.token) throw new SendConfigurationError('WhatsApp sending is not configured: set META_ACCESS_TOKEN in the deployment environment.');
  const phoneNumberId = request.phoneNumberId || String(env.WHATSAPP_PHONE_NUMBER_ID || '');
  if (!phoneNumberId) throw new SendConfigurationError('No WhatsApp phone number ID: set WHATSAPP_PHONE_NUMBER_ID or enter it in the WhatsApp tab.');

  const url = `${GRAPH_BASE}/${config.graphApiVersion}/${phoneNumberId}/messages`;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.META_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(textMessagePayload(request)),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error: any) {
    throw Error(`The WhatsApp Cloud API could not be reached: ${error?.message || 'network failure'}.`, { cause: error });
  }

  let payload: any;
  try {
    payload = await response.json();
  } catch (error) {
    throw Error(`The WhatsApp Cloud API returned a non-JSON response (HTTP ${response.status}).`, { cause: error });
  }
  if (!response.ok) {
    const error: any = Error(describeMetaError(payload));
    error.metaStatus = response.status;
    error.metaCode = payload?.error?.code;
    error.metaSubcode = payload?.error?.error_subcode;
    error.metaClickable = payload?.error?.error_data?.details || undefined;
    throw error;
  }
  const messageId = String(payload?.messages?.[0]?.id ?? '');
  if (!messageId) throw Error('The WhatsApp Cloud API accepted the message but returned no message id.');
  return { ok: true, to: request.to, messageId };
}
