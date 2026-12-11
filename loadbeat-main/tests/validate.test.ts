import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError, asObject, str, optStr, url, uuid, oneOf, strArray, strRecord } from '../server/validate.js';

test('asObject rejects non-objects and arrays', () => {
  assert.deepEqual(asObject({ a: 1 }), { a: 1 });
  for (const bad of [null, undefined, 42, 'x', [1, 2]]) assert.throws(() => asObject(bad), ValidationError);
});

test('str enforces type and bounds', () => {
  assert.equal(str('  hi  ', 'name'), 'hi');
  assert.throws(() => str(5, 'name'), /must be a string/);
  assert.throws(() => str('ab', 'name', 10, 3), /at least 3/);
  assert.throws(() => str('x'.repeat(11), 'name', 10), /at most 10/);
  assert.equal(optStr(undefined, 'x'), '');
  assert.equal(optStr('', 'x'), '');
  assert.equal(optStr('v', 'x'), 'v');
});

test('url accepts bare hosts and rejects credentials and non-http schemes', () => {
  assert.equal(url('example.com/page'), 'https://example.com/page');
  assert.equal(url('http://example.com'), 'http://example.com/');
  assert.throws(() => url('ftp://example.com'), /http or https/);
  assert.throws(() => url('https://user:pass@example.com'), /credentials/);
  assert.throws(() => url('not a url at all :::'), ValidationError);
  assert.throws(() => url(123), /must be a string/);
});

test('uuid and oneOf validate shapes', () => {
  const id = '123e4567-e89b-12d3-a456-426614174000';
  assert.equal(uuid(id), id);
  assert.throws(() => uuid('nope'), /UUID/);
  assert.equal(oneOf('verify', ['devices', 'verify'] as const, 'action'), 'verify');
  assert.throws(() => oneOf('delete', ['devices', 'verify'] as const, 'action'), /must be one of/);
});

test('strArray and strRecord cap size and item length', () => {
  assert.deepEqual(strArray(undefined, 's'), []);
  assert.deepEqual(strArray(['a', 'b'], 's'), ['a', 'b']);
  assert.throws(() => strArray('x', 's'), /must be an array/);
  assert.throws(() => strArray(Array(501).fill('a'), 's', 500), /at most 500/);
  assert.throws(() => strArray(['x'.repeat(201)], 's', 500, 200), /at most 200/);
  assert.deepEqual(strRecord(undefined, 'k'), {});
  assert.deepEqual(strRecord({ a: '1' }, 'k'), { a: '1' });
  assert.deepEqual(strRecord({ a: 1, b: 'x' }, 'k'), { b: 'x' }, 'non-string values are ignored');
  const many: Record<string, string> = {};
  for (let i = 0; i < 17; i++) many['k' + i] = 'v';
  assert.throws(() => strRecord(many, 'k'), /at most 16/);
});
