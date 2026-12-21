// Проверки расчётов: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import esbuild from 'esbuild';

const out = await esbuild.build({ entryPoints: ['src/data/logic.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral' });
const L = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const DAY = 864e5;
const fine = (days, article) => L.fineInfo({ amount: 750, status: 'unpaid', article, resolutionDate: Date.now() - days * DAY });

test('скидка на штраф: 25% в течение 30 дней', () => {
  assert.equal(fine(0).toPay, 562.5);
  assert.equal(fine(30).toPay, 562.5);
  assert.equal(fine(31).toPay, 750);
  assert.equal(fine(5, 'ст. 12.8 ч.1').toPay, 750);
});

test('статья КоАП не берётся из даты и суммы', () => {
  const art = (s) => L.parseFineText(s).article;
  assert.equal(art('Постановление № 18810177261012345678 от 12.10.2026, ст. 12.9 ч.2, 500 руб.'), 'ст. 12.9 ч.2');
  assert.equal(art('Постановление от 21.12.2026, ст. 12.16 ч.1 КоАП'), 'ст. 12.16 ч.1');
  assert.equal(art('от 12.10.26 статья 12.9 часть 2'), 'ст. 12.9 ч.2');
  assert.equal(art('Нарушение 12.9 ч.2 от 12.12.2026'), 'ст. 12.9 ч.2');
  assert.equal(art('Штраф 750 руб. от 12.09.2026'), undefined);
});

const f = (day, mileage, liters, fullTank = true) => ({ id: String(day), date: day * DAY, mileage, liters, fullTank, fuelType: 'АИ-95' });

test('расход: литры заправки без пробега не теряются', () => {
  assert.equal(L.consumption([f(1, 1000, 40), f(2, 1300, 20, false), f(3, 1600, 28)]).avg, 8);
  assert.equal(L.consumption([f(1, 1000, 40), f(2, undefined, 20, false), f(3, 1600, 28)]).avg, 8);
  assert.equal(L.consumption([f(1, 1000, 40), f(2, undefined, 24), f(3, 1600, 24)]).avg, 8);
  // до первого полного бака и после последнего литры не учитываются
  assert.equal(L.consumption([f(1, undefined, 30), f(2, 1000, 40), f(3, 1600, 48), f(4, undefined, 30)]).avg, 8);
});

test('форма заправки не меняет введённое вручную', () => {
  const fill = (liters, price, total, edited, fixed, auto) => L.fuelAutoFill({ liters, price, total }, edited, new Set(fixed), auto);
  assert.equal(fill(40, 60, 2300, 'total', ['liters', 'price', 'total'], 'total'), null); // скидка в чеке
  assert.deepEqual(fill(40, 60, undefined, 'price', ['liters', 'price']), { field: 'total', value: 2400 });
  assert.deepEqual(fill(undefined, 60, 2400, 'total', ['price', 'total']), { field: 'liters', value: 40 });
  assert.deepEqual(fill(4, 60, 2400, 'total', ['price', 'total'], 'liters'), { field: 'liters', value: 40 });
  assert.deepEqual(fill(40, 60, 2300, 'total', ['total']), { field: 'price', value: 57.5 }); // правка сохранённой записи
});
