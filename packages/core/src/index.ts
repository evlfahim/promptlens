export * from './types';
export * from './schema';
export * from './store';

export const CORE_VERSION = '0.1.0';

export interface PromptLensCore {
  readonly name: string;
  readonly version: string;
}

export function createCore(): PromptLensCore {
  return { name: '@promptlens/core', version: CORE_VERSION };
}
export * from './capture';
export * from './detect';
export * from './search';
export * from './replay';
export * from './export';
export * from './snippets';
