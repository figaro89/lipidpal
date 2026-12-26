/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayScore, mealScore, scoreColor, weekScore } from '../src/catalog/score.ts';

const main = (...items: Parameters<typeof mealScore>[0]) => ({ main: true, items });
const snack = (...items: Parameters<typeof mealScore>[0]) => ({ main: false, items });

test('an all-green day is 100', () => {
  assert.equal(dayScore([main('green'), main('green'), snack('green')]), 100);
});

test('a day with nothing logged has no score, not zero', () => {
  assert.equal(dayScore([]), null);
  assert.equal(dayScore([main()]), null);
});

test('a meal with several items is worth their average', () => {
  assert.equal(mealScore(['yellow', 'green', 'orange']), 75);
});

test('main meals count twice as much as snacks', () => {
  assert.equal(dayScore([main('green'), snack('red')]), 75); // (100*2 + 25) / 3
});

test('the week is the average of the logged days only', () => {
  assert.equal(weekScore([100, null, 50, null, null, null, null]), 75);
  assert.equal(weekScore([null, null]), null);
});

test('score colours: 85 green, 65 yellow, 45 orange, below red', () => {
  assert.deepEqual([100, 85, 84, 65, 64, 45, 44, 25].map(scoreColor), ['green', 'green', 'yellow', 'yellow', 'orange', 'orange', 'red', 'red']);
});

test('one pizza with friends does not spoil a good week', () => {
  const goodDay = dayScore([main('green'), main('green'), main('yellow')])!;
  const pizzaDay = dayScore([main('green'), main('green'), main('orange')])!;
  const week = weekScore([goodDay, goodDay, goodDay, goodDay, goodDay, pizzaDay, goodDay])!;
  assert.equal(scoreColor(week), 'green');
});
