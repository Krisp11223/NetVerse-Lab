import { serializeProjectToJson } from '../../features/projects';
import type { NetworkProject } from '../../types';

export function downloadProjectJson(project: NetworkProject): void {
  const json = serializeProjectToJson(project);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeSlug = project.metadata.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeSlug || 'netverse-topology'}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
