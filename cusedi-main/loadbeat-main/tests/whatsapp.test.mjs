import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractContactsFromHtml as extract, normalizePhone } from '../server/engine/contactExtractor.ts';
test('public link formats, escaping and cross-country numbers', () => {
  for (const link of [
    'https://wa.me/923001234567',
    'https://api.whatsapp.com/send?text=hello&amp;phone=%2B923001234567',
    'whatsapp://send?phone=923001234567&text=hello',
    'https://web.whatsapp.com/send?phone=923001234567',
    'https:\\/\\/wa.me\\/923001234567',
  ]) {
    const result = extract(`<a href="${link}">Chat</a>`, '', 'United Arab Emirates');
    assert.equal(result.whatsAppNumber, '+923001234567', link);
    assert.equal(result.whatsAppLink, 'https://wa.me/923001234567');
  }
  assert.equal(normalizePhone('923001234567', 'Pakistan').phone, '+923001234567');
});
test('visible labels work across inline markup; plain phones stay unconfirmed', () => {
  assert.equal(extract('WhatsApp: <b>0300 1234567</b>', '', 'Pakistan').whatsAppNumber, '+923001234567');
  for (const html of ['<a href="tel:+923001234567">Call</a>', '<a href="https://wa.me/message/ABC">Chat</a>', '<a href="https://wa.me/123">Chat</a>', '<script>whatsapp: 923001234567</script>']) {
    assert.notEqual(extract(html, '', 'Pakistan').whatsAppStatus, 'CONFIRMED_PUBLIC_WHATSAPP');
  }
});
test('extract every explicit linked number into the phone list', () => {
  const result = extract('<a href="https://wa.me/923001234567">A</a><a href="https://wa.me/923009876543">B</a>');
  assert.deepEqual(result.phones, ['+923001234567', '+923009876543']);
});
