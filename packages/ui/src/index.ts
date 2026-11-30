import { createCore } from '@promptlens/core';

export function createUi() {
  const core = createCore();
  return { name: '@promptlens/ui', core };
}

export { runCli } from './cli';
