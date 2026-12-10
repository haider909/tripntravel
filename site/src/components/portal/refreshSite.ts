import type { PortalTools } from './types';

// Updates the website straight away. If this fails, it still updates within a few minutes.
export async function refreshSite(tools: PortalTools) {
  const token = await tools.token();
  await fetch('/api/refresh/', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}
