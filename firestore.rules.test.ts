import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules includes default-deny safety net and verified owner checks', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /isValidId\(/);
  assert.match(rulesSource, /parentUserExists\(/);
  assert.match(rulesSource, /allow list: if false;/);
  assert.match(rulesSource, /resource\.data\.uid == request\.auth\.uid/);
});

test('blueprint maxLength and ID patterns align with firestore.rules', () => {
  const uidPattern = blueprint.entities.UserProfile.properties.uid.pattern;
  assert.equal(uidPattern, '^[a-zA-Z0-9_\\-]+$');
  assert.ok(rulesSource.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.equal(blueprint.entities.UserProfile.properties.displayName.maxLength, 120);
  assert.ok(rulesSource.includes('data.displayName.size() <= 120'));
  assert.equal(blueprint.entities.DrillSession.properties.text.maxLength, 1000);
  assert.ok(rulesSource.includes('data.text.size() <= 1000'));
  assert.ok(rulesSource.includes('includeNumbersSymbols'));
  assert.ok(rulesSource.includes('settings.theme is string'));
});
