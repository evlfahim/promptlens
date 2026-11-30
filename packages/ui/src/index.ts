import { createCore } from '@promptlens/core';

export function createUi() {
  const core = createCore();
  return { name: '@promptlens/ui', core };
}

export { runCli } from './cli';
export { buildDashboardData, renderDashboardHtml, computeStats } from './dashboard';
export { createDashboardServer, startDashboard, DashboardPortError } from './server';
