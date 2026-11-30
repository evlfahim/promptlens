import { describe, expect, it } from 'vitest';
import { createUi } from './index';

describe('ui scaffold', () => {
  it('wraps the core package', () => {
    const ui = createUi();
    expect(ui.name).toBe('@promptlens/ui');
    expect(ui.core.name).toBe('@promptlens/core');
  });
});
