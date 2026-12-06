/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { WELCOME_VERSION, welcomeIsDue } from './welcome.ts';

test('the welcome plays on a new device, and once more on one that saw the old welcome', () => {
  assert.equal(welcomeIsDue(null), true);
  assert.equal(welcomeIsDue('2026-11-18T20:00:00.000Z'), true); // the old flag held a date
  assert.equal(welcomeIsDue(WELCOME_VERSION), false);
});
