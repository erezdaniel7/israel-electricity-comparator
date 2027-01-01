const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const readScript = filename => readFileSync(join(__dirname, '..', 'js', filename), 'utf8');
const { PLANS, calcPlanCost } = runInNewContext(
  `${readScript('plans.js')}\n${readScript('app.js')}\n({ PLANS, calcPlanCost });`,
  { document: { addEventListener() {} } }
);

const reading = (day, hour, minute = 0) => ({
  date: new Date(2027, 0, 3 + day, hour, minute),
  kwh: 1
});
const week = Array.from({ length: 7 * 96 }, (_, slot) =>
  reading(Math.floor(slot / 96), Math.floor(slot / 4) % 24, (slot % 4) * 15)
);
const cost = (id, readings) => calcPlanCost(readings, PLANS.find(plan => plan.id === id), 1);

for (const [id, rate] of [['bezeq_weekend', 0.25], ['superpower_weekend', 0.26]]) {
  test(`${id} discounts exactly Friday noon through Saturday 18:00`, () => {
    assert.equal(cost(id, [reading(5, 11, 45)]).discountedKwh, 0);
    assert.equal(cost(id, [reading(5, 12)]).discountedKwh, 1);
    assert.equal(cost(id, [reading(6, 0)]).discountedKwh, 1);
    assert.equal(cost(id, [reading(6, 17, 45)]).discountedKwh, 1);
    assert.equal(cost(id, [reading(6, 18)]).discountedKwh, 0);
    const result = cost(id, week);
    assert.equal(result.discountedKwh, 120);
    assert.equal(result.cost, week.length - 120 * rate);
  });
}

test('Cellcom weekday discount covers every hour Sunday through Thursday', () => {
  const id = 'cellcom_weekdays';
  assert.equal(cost(id, [reading(0, 0)]).discountedKwh, 1);
  assert.equal(cost(id, [reading(4, 23, 45)]).discountedKwh, 1);
  assert.equal(cost(id, [reading(5, 0)]).discountedKwh, 0);
  const result = cost(id, week);
  assert.equal(result.discountedKwh, 480);
  assert.equal(result.cost, week.length - 480 * 0.075);
});

test('Cellcom Family Plus covers weekend afternoons, not the old late-evening window', () => {
  const id = 'cellcom_family_plus';
  assert.equal(cost(id, [reading(6, 14)]).discountedKwh, 1);
  assert.equal(cost(id, [reading(1, 20)]).discountedKwh, 0);
  const result = cost(id, week);
  assert.equal(result.discountedKwh, 168);
  assert.equal(result.cost, week.length - 168 * 0.12);
});

test('Pazgas applies the new 6% rate to all consumption', () => {
  const result = cost('pazgas_247', week);
  assert.equal(result.discountedKwh, week.length);
  assert.equal(result.cost, week.length * 0.94);
});
