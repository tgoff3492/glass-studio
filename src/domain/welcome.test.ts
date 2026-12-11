/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { markWelcomePlayed, welcomeIsDue } from './welcome.ts';

test('the welcome plays on every launch, once', () => {
  // A fresh launch: due, whatever the device has seen before.
  assert.equal(welcomeIsDue(), true);
  markWelcomePlayed();
  // Once it has played, the rest of this launch goes straight to the app.
  assert.equal(welcomeIsDue(), false);
});
