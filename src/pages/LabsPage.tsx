import {
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  Play,
  Radio,
  Search,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PRACTICAL_LABS,
  evaluateLabAgainstProject,
} from '../features/academy';
import {
  useLearningStore,
  useProjectsStore,
  useSimulationStore,
} from '../store';
import type {
  AcademyDifficulty,
  Lab,
  LabEvaluationReport,
  LearningMode,
} from '../types';
import { cn } from '../utilities';

export function LabsPage({ initialMode }: { initialMode?: LearningMode }) {
  const navigate = useNavigate();
  const activeProject = useProjectsStore((state) => state.activeProject);
  const importProjectFromJson = useProjectsStore((state) => state.importProjectFromJson);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const progress = useLearningStore((state) => state.progress);
  const activeLabId = useLearningStore((state) => state.activeLabId);
  const activeLabMode = useLearningStore((state) => state.activeLabMode);
  const setActiveLabSession = useLearningStore((state) => state.setActiveLabSession);
  const recordLabEvaluation = useLearningStore((state) => state.recordLabEvaluation);

  const [mode, setMode] = useState<LearningMode>(initialMode ?? activeLabMode ?? 'guided');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | AcademyDifficulty>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPracticeHints, setShowPracticeHints] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [evaluationReport, setEvaluationReport] = useState<LabEvaluationReport | null>(null);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  const filteredLabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PRACTICAL_LABS.filter((lab) => {
      if (difficultyFilter !== 'all' && lab.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return (
        lab.title.toLowerCase().includes(q) ||
        lab.description.toLowerCase().includes(q) ||
        lab.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [difficultyFilter, searchQuery]);

  const selectedLab: Lab =
    PRACTICAL_LABS.find((l) => l.id === activeLabId) ??
    filteredLabs[0] ??
    PRACTICAL_LABS[0];

  const handleSelectLab = (labId: string) => {
    setActiveLabSession(labId, mode);
    setEvaluationReport(null);
    setLaunchNotice(null);
    setShowPracticeHints(false);
  };

  const handleModeChange = (nextMode: LearningMode) => {
    setMode(nextMode);
    setActiveLabSession(selectedLab.id, nextMode);
    setShowPracticeHints(false);
  };

  const handleLaunchTopology = async (openTarget: 'workspace' | 'gpon' | 'stay') => {
    if (!selectedLab.buildStarterTopology) return;
    const starter = selectedLab.buildStarterTopology();
    if (mode === 'challenge') {
      starter.metadata.name = `Challenge: ${selectedLab.title}`;
    }
    const importOutcome = await importProjectFromJson(starter);
    if (!importOutcome.ok) {
      setLaunchNotice(`Unable to load starter topology: ${importOutcome.error}`);
      return;
    }
    syncActiveProject(importOutcome.project.metadata.id);
    setActiveLabSession(selectedLab.id, mode);
    setEvaluationReport(null);
    setLaunchNotice(
      `Loaded starter topology "${importOutcome.project.metadata.name}" into your active workspace (${importOutcome.project.devices.length} devices, ${importOutcome.project.connections.length} links).`,
    );
    if (openTarget === 'workspace') {
      navigate('/workspace');
    } else if (openTarget === 'gpon') {
      navigate('/gpon');
    }
  };

  const handleEvaluateActiveProject = () => {
    const report = evaluateLabAgainstProject(selectedLab, activeProject, mode);
    setEvaluationReport(report);
    recordLabEvaluation({
      labId: selectedLab.id,
      score: report.score,
      maxScore: report.maxScore,
      passed: report.passed,
      mode,
    });
  };

  const isGponLab = (selectedLab.labNumber ?? 0) >= 22;
  const completedCount = progress.completedLabIds.length;
  const labBestRecord = progress.labScoresById?.[selectedLab.id];

  return (
    <section className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                {mode === 'challenge' ? 'Applied Challenges' : 'Hands-On Engineering Labs'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {completedCount} / {PRACTICAL_LABS.length} Labs Passed
              </span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Active Project: {activeProject.metadata.name}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {mode === 'challenge' ? 'Challenge Mode' : 'Guided & Practical Labs'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Launch real starter topologies into the Workspace or GPON Studio, configure interfaces, routing, VLANs, services, and optical budgets, then verify against the live simulation evaluator.
            </p>
          </div>

          {/* 3 Learning Modes */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Learning Mode
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B1120]">
              {(
                [
                  { id: 'guided', label: 'Guided Mode' },
                  { id: 'practice', label: 'Practice Mode' },
                  { id: 'challenge', label: 'Challenge Mode' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeChange(m.id)}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors',
                    mode === m.id
                      ? m.id === 'challenge'
                        ? 'bg-amber-600 text-white'
                        : 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: 25 Labs Catalog (Left) + Lab Workbench Detail & Evaluator (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Lab Catalog */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] space-y-3 h-fit">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${PRACTICAL_LABS.length} practical labs...`}
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: `All (${PRACTICAL_LABS.length})` },
                  { id: 'foundations', label: 'Foundations' },
                  { id: 'associate', label: 'Associate' },
                  { id: 'professional', label: 'Pro' },
                  { id: 'specialist', label: 'Specialist' },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setDifficultyFilter(flt.id)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                    difficultyFilter === flt.id
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                  )}
                >
                  {flt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto dark:divide-slate-800/80">
            {filteredLabs.map((lab) => {
              const selected = selectedLab.id === lab.id;
              const passed = progress.completedLabIds.includes(lab.id);
              const best = progress.labScoresById?.[lab.id];
              return (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => handleSelectLab(lab.id)}
                  className={cn(
                    'flex w-full flex-col items-start gap-1 py-2.5 px-2.5 text-left transition-colors rounded-md',
                    selected
                      ? 'bg-sky-50 dark:bg-sky-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {lab.labNumber}. {lab.title}
                    </span>
                    {passed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : best ? (
                      <span className="font-mono text-[10px] tabular-nums text-amber-600 dark:text-amber-400">
                        {best.score}%
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="capitalize">{lab.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{lab.estimatedMinutes}m</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{lab.tags.slice(0, 2).join(', ')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Lab Details + Live Evaluator */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'challenge' ? (
                    <Trophy className="h-4 w-4 text-amber-500" />
                  ) : (
                    <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  )}
                  <span className="font-mono">Lab {selectedLab.labNumber} / {PRACTICAL_LABS.length}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{selectedLab.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{selectedLab.estimatedMinutes} min</span>
                  {labBestRecord && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={cn(
                          'font-mono font-semibold tabular-nums',
                          labBestRecord.passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400',
                        )}
                      >
                        Best: {labBestRecord.score}/{labBestRecord.maxScore}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {selectedLab.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedLab.description}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleLaunchTopology('stay')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Load Starter Topology</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLaunchTopology('workspace')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Launch in Workspace</span>
              </button>

              {isGponLab && (
                <button
                  type="button"
                  onClick={() => void handleLaunchTopology('gpon')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 whitespace-nowrap"
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Launch in GPON Studio</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleEvaluateActiveProject}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Submit &amp; Evaluate Active Project</span>
              </button>
            </div>

            {launchNotice && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2">
                <span>{launchNotice}</span>
                <div className="flex items-center gap-3 font-semibold">
                  <Link to="/workspace" className="underline">
                    Open Workspace
                  </Link>
                  {isGponLab && (
                    <Link to="/gpon" className="underline">
                      Open GPON Studio
                    </Link>
                  )}
                </div>
              </div>
            )}

            {/* State-Based Evaluation Report */}
            {evaluationReport && (
              <div
                className={cn(
                  'rounded-xl border p-4 space-y-3',
                  evaluationReport.passed
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                    : 'border-red-300 bg-red-50/60 dark:border-red-900/70 dark:bg-red-950/30',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {evaluationReport.passed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {evaluationReport.passed ? 'Lab Passed' : 'Verification Incomplete'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {evaluationReport.score}/{evaluationReport.maxScore}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {evaluationReport.summary}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] uppercase text-slate-500 dark:text-slate-400">
                    {evaluationReport.mode} mode
                  </span>
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {evaluationReport.criteria.map((c) => (
                    <div key={c.id} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {c.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
                          )}
                          {c.label}
                        </span>
                        <span
                          className={cn(
                            'font-mono text-[11px] font-semibold shrink-0',
                            c.passed
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400',
                          )}
                        >
                          {c.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <p className="pl-5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {c.detail}
                      </p>
                      {!c.passed && c.remediation && mode !== 'challenge' && (
                        <p className="pl-5 text-[11px] text-amber-700 dark:text-amber-300">
                          Fix: {c.remediation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Scenario + Required Devices */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120] space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Scenario
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedLab.scenario}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120] space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Required Devices &amp; Roles
                </h3>
                <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                  {(selectedLab.requiredDevices ?? []).join(' · ')}
                </p>
                <h4 className="pt-2 text-xs font-semibold text-slate-900 dark:text-white">
                  Expected Results
                </h4>
                <ul className="list-disc pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {(selectedLab.expectedResults ?? []).map((res) => (
                    <li key={res}>{res}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Learning Objectives & Tasks */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Learning Objectives
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {selectedLab.objectives.map((o) => (
                    <li key={o.id}>{o.description}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Configuration &amp; Verification Tasks
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {(selectedLab.configurationTasks ?? []).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                  {(selectedLab.verificationTasks ?? []).map((v) => (
                    <li key={v} className="text-sky-700 dark:text-sky-300">
                      Verify: {v}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Step-by-Step Instructions & Hints conditioned by Mode */}
            {mode === 'guided' && (selectedLab.steps ?? []).length > 0 && (
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Step-by-Step Guided Instructions
                </h3>
                <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {(selectedLab.steps ?? []).map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            )}

            {mode === 'practice' && (
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Practice Mode hides step-by-step commands so you rely on configuration &amp; verification tasks.
                </p>
              </div>
            )}

            {mode === 'challenge' && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                Challenge Mode active: walkthrough steps, hints, and remediation fixes are disabled. Use only Workspace diagnostics, CLI, and simulation tools to pass evaluation.
              </div>
            )}

            {/* Hints */}
            {mode !== 'challenge' && (selectedLab.hints ?? []).length > 0 && (
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <HelpCircle className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Engineering Hints</span>
                  </h3>
                  {mode === 'practice' && (
                    <button
                      type="button"
                      onClick={() => setShowPracticeHints((v) => !v)}
                      className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {showPracticeHints ? 'Hide Hints' : 'Reveal Hints'}
                    </button>
                  )}
                </div>
                {(mode === 'guided' || showPracticeHints) && (
                  <ul className="list-disc space-y-1 pl-4 text-xs text-amber-800 dark:text-amber-300">
                    {(selectedLab.hints ?? []).map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
