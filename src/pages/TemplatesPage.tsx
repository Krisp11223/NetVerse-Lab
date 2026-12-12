import {
  ArrowRight,
  Download,
  FolderKanban,
  LayoutTemplate,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ProjectThumbnail, downloadProjectJson } from '../components/projects';
import {
  NETWORK_TEMPLATES,
  type NetworkTemplateCategory,
  type NetworkTemplateDefinition,
} from '../features/projects';
import { useProjectsStore, useSelectionStore } from '../store';
import type { NetworkProject } from '../types';
import { cn } from '../utilities';

interface TemplatePreviewItem {
  template: NetworkTemplateDefinition;
  previewProject: NetworkProject;
}

const TEMPLATE_CATEGORY_TABS: Array<{
  id: NetworkTemplateCategory | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All Templates' },
  { id: 'foundations', label: 'Foundations' },
  { id: 'switching-routing', label: 'Switching & Routing' },
  { id: 'wireless-services', label: 'Wireless & Services' },
  { id: 'security-enterprise', label: 'Security & Enterprise' },
  { id: 'isp-iot', label: 'ISP, GPON & IoT' },
];

export function TemplatesPage() {
  const navigate = useNavigate();
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const [categoryFilter, setCategoryFilter] = useState<NetworkTemplateCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const previewItems = useMemo<TemplatePreviewItem[]>(
    () =>
      NETWORK_TEMPLATES.map((template) => ({
        template,
        previewProject: template.build(),
      })),
    [],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return previewItems.filter(({ template }) => {
      if (categoryFilter !== 'all' && template.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        template.name.toLowerCase().includes(q) ||
        template.description.toLowerCase().includes(q) ||
        template.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [previewItems, categoryFilter, searchQuery]);

  const handleUseTemplate = (templateId: string) => {
    const created = createProjectFromTemplate(templateId);
    if (created) {
      clearSelection();
      navigate('/workspace');
    }
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
            <LayoutTemplate className="h-4 w-4" />
            <span>Starter Topologies</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Network Templates
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Launch any of the 15 pre-built starter architectures with configured hardware, interfaces, cables, and annotations. Every loaded template becomes an independent editable project saved in IndexedDB.
          </p>
        </div>

        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FolderKanban className="h-4 w-4" />
          <span>My Projects</span>
        </Link>
      </div>

      {/* Category Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Template categories"
          className="flex flex-wrap items-center gap-1.5"
        >
          {TEMPLATE_CATEGORY_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryFilter(tab.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                  active
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter templates..."
            aria-label="Search network templates"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#111827] dark:text-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear template search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Template Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No templates matched your filter
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Clear your search or switch back to All Templates to inspect all 15 starter topologies.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
            className="mt-4 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map(({ template, previewProject }) => (
            <article
              key={template.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="space-y-3">
                <ProjectThumbnail project={previewProject} />

                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {template.name}
                    </h2>
                    <span className="text-[11px] font-medium capitalize text-sky-600 dark:text-sky-400 shrink-0">
                      {template.difficulty}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {template.description}
                  </p>

                  <p className="pt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {previewProject.devices.length} devices · {previewProject.connections.length} links ·{' '}
                    {template.tags.join(', ')}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleUseTemplate(template.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap shrink-0"
                >
                  <span>Use Template</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => downloadProjectJson(previewProject)}
                  title={`Export ${template.name} as JSON`}
                  aria-label={`Export ${template.name} as JSON`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>JSON</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
