import { describe, expect, it } from 'vitest';
import { createCore, CORE_VERSION } from './index';

describe('core scaffold', () => {
  it('exposes a core descriptor', () => {
    const core = createCore();
    expect(core.name).toBe('@promptlens/core');
    expect(core.version).toBe(CORE_VERSION);
  });
});
