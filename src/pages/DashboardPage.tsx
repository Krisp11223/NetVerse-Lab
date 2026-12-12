import {
  Activity,
  ArrowRight,
  BookOpen,
  Cpu,
  ExternalLink,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Layers,
  PlayCircle,
  Plus,
  Star,
} from 'lucide-react';
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useAuthStore,
  useLearningStore,
  useProjectsStore,
  useSimulationStore,
} from '../store';

export function DashboardPage() {
  const navigate = useNavigate();
  const mode = useAuthStore((state) => state.mode);
  const user = useAuthStore((state) => state.user);
  const enterAsGuest = useAuthStore((state) => state.enterAsGuest);

  const projects = useProjectsStore((state) => state.projects);
  const favoriteDeviceModelIds = useProjectsStore((state) => state.favoriteDeviceModelIds);
  const recentActivity = useProjectsStore((state) => state.recentActivity);
  const openProject = useProjectsStore((state) => state.openProject);

  const simulationStatus = useSimulationStore((state) => state.status);
  const learningProgress = useLearningStore((state) => state.progress);

  const recentProjects = useMemo(
    () =>
      [...projects]
        .sort((a, b) => b.metadata.updatedAt.localeCompare(a.metadata.updatedAt))
        .slice(0, 4),
    [projects],
  );

  const activeSimulationsCount = simulationStatus === 'running' ? 1 : 0;
  const completedLessonsCount = learningProgress.completedLessonIds.length;
  const completedLabsCount = learningProgress.completedLabIds.length;

  const welcomeTitle =
    mode === 'authenticated' && user
      ? `Welcome back, ${user.fullName}`
      : mode === 'guest'
        ? 'Welcome to NetVerse Lab (Guest Access)'
        : 'Welcome to NetVerse Lab';

  const welcomeSubtext =
    mode === 'authenticated'
      ? 'Your engineering workspace and project overview.'
      : mode === 'guest'
        ? 'You are exploring in local guest mode. Create network topologies or start guided practice without an account.'
        : 'You are viewing the dashboard without an active account session. Sign in or continue in guest mode.';

  const handleOpenRecent = (projectId: string) => {
    const opened = openProject(projectId);
    if (opened) {
      navigate('/workspace');
    }
  };

  return (
    <section className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">Dashboard</span>
              <span aria-hidden="true">·</span>
              <span>
                {mode === 'authenticated'
                  ? 'Authenticated Session'
                  : mode === 'guest'
                    ? 'Guest Session (Local Only)'
                    : 'Unauthenticated View'}
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {welcomeTitle}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {welcomeSubtext}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {mode === 'unauthenticated' && (
              <button
                type="button"
                onClick={enterAsGuest}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Continue as Guest
              </button>
            )}
            {mode !== 'authenticated' && (
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign In
              </Link>
            )}
            <Link
              to="/projects?new=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Network</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Real Application Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Projects</span>
            <FolderKanban className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {projects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {projects.length === 0 ? 'No topologies created yet' : 'Saved locally in IndexedDB'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Simulations</span>
            <PlayCircle className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {activeSimulationsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeSimulationsCount === 0 ? 'No simulation currently running' : 'Simulation in progress'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Learning Progress</span>
            <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {completedLessonsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {completedLessonsCount === 0 ? 'No lessons completed yet' : 'Lessons completed'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Completed Labs</span>
            <FlaskConical className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {completedLabsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {completedLabsCount === 0 ? 'No guided labs completed yet' : 'Guided labs verified'}
          </p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Quick Actions</h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <Link
            to="/academy"
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-600"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Continue Learning</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          <Link
            to="/projects?new=1"
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-600"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Create New Network</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          <Link
            to="/projects"
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-600"
          >
            <span className="inline-flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Open Project</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          <Link
            to="/devices"
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-600"
          >
            <span className="inline-flex items-center gap-2">
              <Cpu className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Explore Device Library</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          <Link
            to="/labs"
            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-600"
          >
            <span className="inline-flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Start Guided Lab</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          </Link>
        </div>
      </div>

      {/* Main Content Columns */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Projects */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Projects
            </h2>
            <Link
              to="/projects"
              className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Manage all
            </Link>
          </div>

          {recentProjects.length === 0 ? (
            <div className="py-10 text-center">
              <Layers className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-white">
                No projects yet
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Create a new network project to begin organizing topologies and configurations.
              </p>
              <Link
                to="/projects?new=1"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create New Network</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentProjects.map((project) => (
                <div
                  key={project.metadata.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-2 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {project.metadata.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {project.devices.length} devices · {project.connections.length} links · Updated{' '}
                      {new Date(project.metadata.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenRecent(project.metadata.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 shrink-0 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Favorite Devices & Recent Activity */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Favorite Devices
              </h2>
              <Link
                to="/devices"
                className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Device Library
              </Link>
            </div>

            {favoriteDeviceModelIds.length === 0 ? (
              <div className="py-6 text-center">
                <Star className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-xs font-medium text-slate-900 dark:text-white">
                  No favorite devices pinned
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Devices you bookmark in the Device Library will appear here for quick access.
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {favoriteDeviceModelIds.map((modelId) => (
                  <li
                    key={modelId}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <span className="font-mono">{modelId}</span>
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Activity
              </h2>
              <Activity className="h-4 w-4 text-slate-400" />
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs font-medium text-slate-900 dark:text-white">
                  No recent activity
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Project actions you take during your session will be listed here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentActivity.slice(0, 5).map((entry) => (
                  <li key={entry.id} className="py-2.5 first:pt-2 last:pb-0 text-xs">
                    <p className="text-slate-800 dark:text-slate-200">
                      <span className="capitalize font-medium">{entry.action}</span>{' '}
                      <span className="font-semibold">{entry.projectName}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
