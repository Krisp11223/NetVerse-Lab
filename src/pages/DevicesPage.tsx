import { Cpu, GripVertical, Search, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { DeviceDetailPanel, DeviceIllustration } from '../components/devices';
import {
  DEVICE_CATALOG,
  DEVICE_CATEGORY_LIST,
  filterDeviceCatalog,
  getDeviceCategoryCount,
  getDeviceTotalInterfaces,
} from '../features/devices';
import { useProjectsStore } from '../store';
import type { DeviceCategory, DeviceModel, DeviceVisualState } from '../types';
import { cn } from '../utilities';

export function DevicesPage() {
  const [selectedCategory, setSelectedCategory] = useState<DeviceCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<string>(DEVICE_CATALOG[0].id);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<DeviceVisualState>('default');

  const favoriteDeviceModelIds = useProjectsStore((state) => state.favoriteDeviceModelIds);
  const toggleFavoriteDevice = useProjectsStore((state) => state.toggleFavoriteDevice);

  const filteredModels = useMemo(
    () =>
      filterDeviceCatalog({
        category: selectedCategory,
        searchQuery,
      }),
    [selectedCategory, searchQuery],
  );

  const selectedModel: DeviceModel = useMemo(
    () =>
      DEVICE_CATALOG.find((model) => model.id === selectedModelId) ??
      filteredModels[0] ??
      DEVICE_CATALOG[0],
    [selectedModelId, filteredModels],
  );

  const handleDragStart = (event: DragEvent<HTMLElement>, model: DeviceModel) => {
    event.dataTransfer.setData(
      'application/x-netverse-device-model',
      JSON.stringify({ modelId: model.id, category: model.category }),
    );
    event.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
            <Cpu className="h-4 w-4" />
            <span>Hardware Catalog</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Device Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Browse {DEVICE_CATALOG.length} network, wireless, security, IoT, server, and ISP/GPON hardware models with original SVG illustrations and interface specifications.
          </p>
        </div>

        <div className="text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {DEVICE_CATALOG.length} Total Models
          </p>
          <p className="mt-0.5">{DEVICE_CATEGORY_LIST.length} Categories</p>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by device name, model (e.g. NV-OLT), protocol, or medium..."
              aria-label="Search device catalog"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white dark:placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Showing {filteredModels.length} of {DEVICE_CATALOG.length} models
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Device category filters"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
              selectedCategory === 'all'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
            )}
          >
            All ({DEVICE_CATALOG.length})
          </button>
          {DEVICE_CATEGORY_LIST.map((cat) => {
            const active = selectedCategory === cat.id;
            const count = getDeviceCategoryCount(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                  active
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                )}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Catalog Grid + Sticky Detail Panel */}
      <div className="grid gap-6 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8">
          {filteredModels.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#111827]">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No matching device models
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try clearing your search query or switching to All categories.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="mt-4 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredModels.map((model) => {
                const isSelected = selectedModel.id === model.id;
                const isHovered = hoveredModelId === model.id;
                const isFavorite = favoriteDeviceModelIds.includes(model.id);
                const totalInterfaces = getDeviceTotalInterfaces(model);
                const visualState: DeviceVisualState = isSelected
                  ? 'selected'
                  : isHovered
                    ? 'hover'
                    : 'default';

                return (
                  <article
                    key={model.id}
                    draggable
                    data-device-model-id={model.id}
                    onDragStart={(e) => handleDragStart(e, model)}
                    onMouseEnter={() => setHoveredModelId(model.id)}
                    onMouseLeave={() => setHoveredModelId(null)}
                    className={cn(
                      'group flex flex-col justify-between rounded-xl border bg-white p-3.5 transition-colors dark:bg-[#111827]',
                      isSelected
                        ? 'border-sky-500 dark:border-sky-400'
                        : 'border-slate-200 hover:border-sky-400 dark:border-slate-800 dark:hover:border-sky-600',
                    )}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <GripVertical
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-slate-400"
                          />
                          {model.modelName}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavoriteDevice(model.id);
                          }}
                          aria-label={
                            isFavorite ? `Remove ${model.name} from favorites` : `Favorite ${model.name}`
                          }
                          aria-pressed={isFavorite}
                          className={cn(
                            'rounded p-1 transition-colors',
                            isFavorite
                              ? 'text-amber-500'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
                          )}
                        >
                          <Star className={cn('h-3.5 w-3.5', isFavorite && 'fill-current')} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedModelId(model.id)}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg"
                      >
                        <DeviceIllustration model={model} state={visualState} size="md" />

                        <div className="mt-3 space-y-1">
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {model.name}
                          </h2>
                          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            {model.description}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        {totalInterfaces} {totalInterfaces === 1 ? 'interface' : 'interfaces'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedModelId(model.id)}
                        className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Inspect
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-4 xl:sticky xl:top-20">
          <DeviceDetailPanel
            model={selectedModel}
            previewState={previewState}
            onPreviewStateChange={setPreviewState}
            isFavorite={favoriteDeviceModelIds.includes(selectedModel.id)}
            onToggleFavorite={() => toggleFavoriteDevice(selectedModel.id)}
          />
        </div>
      </div>
    </section>
  );
}
