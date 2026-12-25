import { describe, expect, test } from 'bun:test';
import {
  BAG_SLOTS,
  buy,
  eat,
  FOODS,
  foodById,
  HUNGER,
  MONEY,
  newEconomy,
  parseEconomy,
  passTime,
  RENTAL,
  rideMinutes,
} from '../../src/game/economy';

describe('economy', () => {
  test('buys into the bag while there is money and room', () => {
    const e = newEconomy();
    expect(buy(e, foodById('borscht')!)).toBe('ok');
    expect(e.money).toBe(MONEY.start - 45);
    e.money = 5;
    expect(buy(e, foodById('apple')!)).toBe('money');
    e.money = 1000;
    e.bag = Array.from({ length: BAG_SLOTS }, () => 'apple');
    expect(buy(e, foodById('apple')!)).toBe('full');
    expect(e.money).toBe(1000);
  });

  test('eating empties the slot and fills the stomach up to the top', () => {
    const e = { ...newEconomy(), stomach: 90, bag: ['water', 'borscht'] };
    expect(eat(e, 1)?.id).toBe('borscht');
    expect(e.bag).toEqual(['water']);
    expect(e.stomach).toBe(HUNGER.max);
    expect(eat(e, 5)).toBeNull();
  });

  test('a full stomach lasts between 15 and 20 minutes', () => {
    const e = newEconomy();
    passTime(e, 15 * 60);
    expect(e.stomach).toBeGreaterThan(0);
    passTime(e, 5 * 60);
    expect(e.stomach).toBe(0);
  });

  test('the allowance feeds a player who has nothing', () => {
    const e = { ...newEconomy(), money: 0 };
    expect(passTime(e, MONEY.allowanceEveryS - 1)).toBe(0);
    expect(passTime(e, 1)).toBe(MONEY.allowance);
    const earnedPerMeal = (MONEY.allowance / MONEY.allowanceEveryS) * (HUNGER.max / HUNGER.perS);
    const meals = FOODS.filter(f => f.eating !== 'drink');
    const dearest = Math.max(...meals.map(f => f.price / f.food));
    expect(earnedPerMeal).toBeGreaterThan(dearest * HUNGER.max);
  });

  test('the unlock fee covers the first minute', () => {
    expect(rideMinutes(0)).toBe(0);
    expect(rideMinutes(60)).toBe(0);
    expect(rideMinutes(61)).toBe(1);
    expect(RENTAL.scooter.unlock).toBeGreaterThan(RENTAL.bicycle.unlock);
  });

  test('a damaged save starts anew, a good one stays', () => {
    expect(parseEconomy('{oops')).toEqual(newEconomy());
    const tests = { day: 'd1', paid: { 'be-past': 1 } };
    const saved = { money: 7, stomach: 12, bag: ['apple', 'nothing'], allowanceS: 30, tests };
    expect(parseEconomy(JSON.stringify(saved))).toEqual({ ...saved, bag: ['apple'] });
  });
});
