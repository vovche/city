import { expect, test } from 'bun:test';
import { schoolPlanting } from '../../src/site/school-planting';
import { SCHOOL_SITE } from '../../src/site/school-world';

test('the schoolyard spruces are planted at town size around the school', () => {
  const trees = schoolPlanting();
  expect(trees.length).toBeGreaterThan(10);
  for (const tree of trees) {
    expect(Math.hypot(tree.x - SCHOOL_SITE.x, tree.z - SCHOOL_SITE.z)).toBeLessThan(100);
    expect(tree.height).toBeGreaterThanOrEqual(8);
    expect(Number.isFinite(tree.y)).toBe(true);
  }
});
