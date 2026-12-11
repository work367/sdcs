#!/usr/bin/env node
// Runs every test file in tests/ sequentially with the tsx loader so a single
// `npm test` covers the whole suite on Node 22+, without external services.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const files = readdirSync('tests')
  .filter((name) => name.endsWith('.test.ts') || name.endsWith('.test.mjs'))
  .sort();

if (!files.length) {
  console.error('No test files found in tests/.');
  process.exit(1);
}

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', path.join('tests', file)], { stdio: 'inherit' });
  if (result.status !== 0) failed++;
}

if (failed) {
  console.error(`\n${failed} test file(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${files.length} test files passed.`);
