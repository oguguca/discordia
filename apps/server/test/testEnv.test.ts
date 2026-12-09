import { describe, expect, it } from 'vitest';
import { TEST_SCHEMA, TEST_SCHEMA_PATTERN, testSchemaFor } from './testEnv';

describe('testSchemaFor', () => {
  it('gives each server folder its own resettable schema', () => {
    const a = testSchemaFor('C:/wt/a/apps/server');
    const b = testSchemaFor('C:/wt/b/apps/server');
    expect(a).toMatch(TEST_SCHEMA_PATTERN);
    expect(b).toMatch(TEST_SCHEMA_PATTERN);
    expect(a).not.toBe(b);
  });

  it('ignores letter case in the path', () => {
    expect(testSchemaFor('C:/WT/A/apps/server')).toBe(testSchemaFor('c:/wt/a/apps/server'));
  });

  it('never resolves to the shared legacy schema', () => {
    expect(TEST_SCHEMA).not.toBe('test');
    expect(TEST_SCHEMA_PATTERN.test('test')).toBe(false);
  });
});
