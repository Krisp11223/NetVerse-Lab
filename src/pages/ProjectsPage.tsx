import {
  AlertCircle,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderKanban,
  History,
  LayoutTemplate,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ConfirmDeleteModal,
  ImportProjectModal,
  ProjectEditorModal,
  ProjectHistoryModal,
  ProjectThumbnail,
  downloadProjectJson,
} from '../components/projects';
import { AiAssistantPanel } from '../components/ai/AiAssistantPanel';
import { cloudSyncService, getProjectPersistenceStatus } from '../services';
import { useProjectsStore } from '../store';
import type { NetworkProject } from '../types';

export function ProjectsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const projects = useProjectsStore((state) => state.projects);
  const activeProject = useProjectsStore((state) => state.activeProject);
  const storageHydrated = useProjectsStore((state) => state.storageHydrated);
  const persistenceError = useProjectsStore((state) => state.persistenceError);
  const clearPersistenceError = useProjectsStore((state) => state.clearPersistenceError);
  const createProject = useProjectsStore((state) => state.createProject);
  const openProject = useProjectsStore((state) => state.openProject);
  const renameProject = useProjectsStore((state) => state.renameProject);
  const duplicateProject = useProjectsStore((state) => state.duplicateProject);
  const deleteProject = useProjectsStore((state) => state.deleteProject);

  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [renamingProject, setRenamingProject] = useState<NetworkProject | null>(null);
  const [deletingProject, setDeletingProject] = useState<NetworkProject | null>(null);
  const [historyProject, setHistoryProject] = useState<NetworkProject | null>(null);

  const persistenceStatus = useMemo(() => getProjectPersistenceStatus(), []);
  const cloudStatus = useMemo(() => cloudSyncService.getStatus(), []);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowCreateModal(true);
      setSearchParams({}, { replace: true });
    } else if (searchParams.get('import') === '1') {
      setShowImportModal(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const sortedProjects = useMemo(
    () =>
      [...projects].sort((a, b) =>
        b.metadata.updatedAt.localeCompare(a.metadata.updatedAt),
      ),
    [projects],
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedProjects;
    return sortedProjects.filter((project) => {
      const nameMatch = project.metadata.name.toLowerCase().includes(q);
      const descMatch = project.metadata.description.toLowerCase().includes(q);
      const tagMatch = project.metadata.tags.some((tag) => tag.toLowerCase().includes(q));
      return nameMatch || descMatch || tagMatch;
    });
  }, [sortedProjects, searchQuery]);

  const recentProjects = useMemo(() => sortedProjects.slice(0, 3), [sortedProjects]);

  const handleOpenProject = (projectId: string) => {
    const opened = openProject(projectId);
    if (opened) {
      navigate('/workspace');
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
            <FolderKanban className="h-4 w-4" />
            <span>Project Management</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            My Projects
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Create, import, organize, recover, and open network topology projects persisted locally in IndexedDB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/templates"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LayoutTemplate className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>Templates</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Persistence & Cloud Boundary Banner */}
      <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300">
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {persistenceStatus.label} · {cloudStatus.connected ? 'Cloud Synced' : 'Local Only'}
            </p>
            <p className="text-slate-500 dark:text-slate-400">{persistenceStatus.notice}</p>
          </div>
        </div>
        {!storageHydrated && (
          <span className="font-mono text-[11px] text-slate-400 shrink-0">
            Syncing IndexedDB...
          </span>
        )}
      </div>

      {persistenceError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <span>{persistenceError}</span>
          </span>
          <button
            type="button"
            onClick={clearPersistenceError}
            className="text-xs font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <AiAssistantPanel mode="design" />

      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name, note, or tag..."
            aria-label="Search projects"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#111827] dark:text-white dark:placeholder:text-slate-500"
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
          {filteredProjects.length} of {projects.length}{' '}
          {projects.length === 1 ? 'project' : 'projects'}
        </p>
      </div>

      {/* Recent Projects Strip when projects exist and no search active */}
      {recentProjects.length > 0 && !searchQuery.trim() && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Projects
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {recentProjects.map((project) => (
              <button
                key={`recent-${project.metadata.id}`}
                type="button"
                onClick={() => handleOpenProject(project.metadata.id)}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-sky-600"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {project.metadata.name}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    Updated {new Date(project.metadata.updatedAt).toLocaleString()}
                  </p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Empty States or Project Grid */}
      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
          <FolderKanban className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No network projects saved yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Start from a blank canvas, import an exported JSON file, or launch one of the 15 editable starter network templates.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Plus className="h-4 w-4" />
              <span>Create First Project</span>
            </button>
            <Link
              to="/templates"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LayoutTemplate className="h-4 w-4" />
              <span>Explore Templates</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-4 w-4" />
              <span>Import JSON</span>
            </button>
          </div>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching projects
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            No projects matched &ldquo;{searchQuery}&rdquo;. Clear the search filter or create a new project.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Clear Search
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => {
            const isActive = activeProject?.metadata.id === project.metadata.id;
            return (
              <article
                key={project.metadata.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
              >
                <div className="space-y-3">
                  <ProjectThumbnail project={project} />

                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {project.metadata.name}
                      </h3>
                      {isActive && (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                          Active
                        </span>
                      )}
                    </div>

                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {project.metadata.description || 'No project description provided.'}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        Modified {new Date(project.metadata.updatedAt).toLocaleString()}
                      </span>
                      {project.metadata.difficulty && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{project.metadata.difficulty}</span>
                        </>
                      )}
                      {project.metadata.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{project.metadata.tags.join(', ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleOpenProject(project.metadata.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open</span>
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => downloadProjectJson(project)}
                      aria-label={`Export ${project.metadata.name} JSON`}
                      title="Export JSON"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryProject(project)}
                      aria-label={`Version history for ${project.metadata.name}`}
                      title="Version history & recovery"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingProject(project)}
                      aria-label={`Rename ${project.metadata.name}`}
                      title="Rename project"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateProject(project.metadata.id)}
                      aria-label={`Duplicate ${project.metadata.name}`}
                      title="Duplicate project"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingProject(project)}
                      aria-label={`Delete ${project.metadata.name}`}
                      title="Delete project"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <ProjectEditorModal
          mode="create"
          onClose={() => setShowCreateModal(false)}
          onSubmit={(values) => {
            createProject(values);
            setShowCreateModal(false);
          }}
        />
      )}

      {showImportModal && (
        <ImportProjectModal
          onClose={() => setShowImportModal(false)}
          onImported={() => {
            setShowImportModal(false);
            navigate('/workspace');
          }}
        />
      )}

      {historyProject && (
        <ProjectHistoryModal
          project={historyProject}
          onClose={() => setHistoryProject(null)}
        />
      )}

      {renamingProject && (
        <ProjectEditorModal
          mode="rename"
          initialName={renamingProject.metadata.name}
          initialDescription={renamingProject.metadata.description}
          onClose={() => setRenamingProject(null)}
          onSubmit={(values) => {
            renameProject(renamingProject.metadata.id, values.name, values.description);
            setRenamingProject(null);
          }}
        />
      )}

      {deletingProject && (
        <ConfirmDeleteModal
          projectName={deletingProject.metadata.name}
          onCancel={() => setDeletingProject(null)}
          onConfirm={() => {
            deleteProject(deletingProject.metadata.id);
            setDeletingProject(null);
          }}
        />
      )}
    </section>
  );
}
