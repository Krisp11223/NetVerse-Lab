import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LessonDiagram } from '../components/academy/LessonDiagram';
import { POPULATED_ACADEMY_COURSES } from '../features/academy';
import { useLearningStore } from '../store';
import type { AcademyDifficulty } from '../types';
import { cn } from '../utilities';

export function AcademyPage() {
  const progress = useLearningStore((state) => state.progress);
  const setActiveCourse = useLearningStore((state) => state.setActiveCourse);
  const setActiveLesson = useLearningStore((state) => state.setActiveLesson);
  const markLessonCompleted = useLearningStore((state) => state.markLessonCompleted);
  const markExerciseCompleted = useLearningStore((state) => state.markExerciseCompleted);
  const recordQuizResult = useLearningStore((state) => state.recordQuizResult);

  const [difficultyFilter, setDifficultyFilter] = useState<'all' | AcademyDifficulty>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [exerciseAnswers, setExerciseAnswers] = useState<Record<string, string>>({});
  const [exerciseChecked, setExerciseChecked] = useState<Record<string, boolean>>({});
  const [showExerciseHint, setShowExerciseHint] = useState<Record<string, boolean>>({});
  const [quizSelections, setQuizSelections] = useState<Record<string, Record<string, number>>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<Record<string, boolean>>({});

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return POPULATED_ACADEMY_COURSES.filter((c) => {
      if (difficultyFilter !== 'all' && c.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [difficultyFilter, searchQuery]);

  const activeCourse =
    POPULATED_ACADEMY_COURSES.find((c) => c.id === progress.activeCourseId) ??
    filteredCourses[0] ??
    POPULATED_ACADEMY_COURSES[0];

  const activeLesson =
    activeCourse.lessons.find((l) => l.id === progress.activeLessonId) ??
    activeCourse.lessons[0];

  const totalLessons = POPULATED_ACADEMY_COURSES.reduce((sum, c) => sum + c.lessons.length, 0);
  const completedLessons = progress.completedLessonIds.length;
  const overallPct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  const isLessonDone = progress.completedLessonIds.includes(activeLesson.id);
  const lessonQuizRecord = progress.quizScoresByLessonId?.[activeLesson.id];

  const handleSelectCourse = (courseId: string) => {
    const found = POPULATED_ACADEMY_COURSES.find((c) => c.id === courseId);
    setActiveCourse(courseId);
    if (found?.lessons[0]) {
      setActiveLesson(found.lessons[0].id);
    }
  };

  const handleSubmitQuiz = () => {
    const quiz = activeLesson.quiz ?? [];
    if (quiz.length === 0) return;
    const answers = quizSelections[activeLesson.id] ?? {};
    let correct = 0;
    for (const q of quiz) {
      if (answers[q.id] === q.correctIndex) correct += 1;
    }
    const pct = Math.round((correct / quiz.length) * 100);
    const passed = pct >= (activeLesson.passingScorePercent ?? 70);
    setQuizSubmitted((prev) => ({ ...prev, [activeLesson.id]: true }));
    recordQuizResult(activeLesson.id, pct, passed);
  };

  return (
    <section className="space-y-6">
      {/* Header & Overall Mastery */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Structured Curriculum
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                13 Courses · {totalLessons} Lessons · 25 Linked Labs
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Networking Academy
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Progressive networking curriculum spanning packet encapsulation, switching, VLANs, routing, services, wireless, security, ISP architecture, fiber optics, and GPON/FTTH.
            </p>
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                {completedLessons} / {totalLessons} Lessons Complete ({overallPct}%)
              </span>
            </div>
            <div className="h-2 w-52 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-sky-600 dark:bg-sky-500 transition-all"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <Link
              to="/labs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FlaskConical className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Open 25 Practical Labs</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Split: 13 Course Catalog (Left) + Active Lesson Viewer (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Course Catalog */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] space-y-3 h-fit">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter 13 courses..."
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'foundations', label: 'Foundations' },
                  { id: 'associate', label: 'Associate' },
                  { id: 'professional', label: 'Pro' },
                  { id: 'specialist', label: 'Specialist' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDifficultyFilter(tab.id)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                    difficultyFilter === tab.id
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto dark:divide-slate-800/80">
            {filteredCourses.map((course, idx) => {
              const selected = activeCourse.id === course.id;
              const doneInCourse = course.lessons.filter((l) =>
                progress.completedLessonIds.includes(l.id),
              ).length;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => handleSelectCourse(course.id)}
                  className={cn(
                    'flex w-full flex-col items-start gap-1 py-3 px-2.5 text-left transition-colors rounded-md',
                    selected
                      ? 'bg-sky-50 dark:bg-sky-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {idx + 1}. {course.title}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                      {doneInCourse}/{course.lessons.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="capitalize">{course.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{course.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{course.estimatedHours}h</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Course & Lesson Reader */}
        <div className="lg:col-span-8 space-y-5">
          {/* Course Banner & Lesson Stepper */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span className="capitalize font-medium">{activeCourse.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeCourse.category}</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {activeCourse.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeCourse.description}
                </p>
              </div>
              {activeCourse.labs.length > 0 && (
                <Link
                  to="/labs"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>{activeCourse.labs.length} Related Lab(s)</span>
                </Link>
              )}
            </div>

            {/* Lesson Selector Pills (plain text segmented tabs, no pill badge clutter) */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {activeCourse.lessons.map((lesson) => {
                const isActive = lesson.id === activeLesson.id;
                const done = progress.completedLessonIds.includes(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setActiveLesson(lesson.id)}
                    className={cn(
                      'flex flex-col items-start justify-between rounded-lg border p-3 text-left transition-colors',
                      isActive
                        ? 'border-sky-500 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>Lesson {lesson.order}</span>
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <span>{lesson.durationMinutes}m</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                      {lesson.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Lesson Body */}
          <article className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                  <BookOpen className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Lesson {activeLesson.order}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLesson.durationMinutes} min</span>
                  {isLessonDone && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Completed
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {activeLesson.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {activeLesson.summary}
                </p>
              </div>

              <button
                type="button"
                onClick={() => markLessonCompleted(activeLesson.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0',
                  isLessonDone
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950',
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isLessonDone ? 'Lesson Completed' : 'Mark Lesson Complete'}</span>
              </button>
            </div>

            {/* Learning Objectives */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120]">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Learning Objectives
              </h4>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {activeLesson.objectives.map((obj) => (
                  <li key={obj}>{obj}</li>
                ))}
              </ul>
            </div>

            {/* Lesson Sections */}
            {(activeLesson.sections ?? []).map((sec) => {
              const ex = sec.exercise;
              const selectedOpt = ex ? exerciseAnswers[ex.id] ?? '' : '';
              const isChecked = ex ? Boolean(exerciseChecked[ex.id]) : false;
              const isCorrect = ex ? selectedOpt === ex.answerKey : false;

              return (
                <div key={sec.id} className="space-y-4">
                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {sec.heading}
                  </h4>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {sec.body}
                  </p>

                  {sec.keyTakeaways && sec.keyTakeaways.length > 0 && (
                    <div className="rounded-lg border border-sky-200/70 bg-sky-50/50 p-3.5 dark:border-sky-900/50 dark:bg-sky-950/20">
                      <p className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                        Key Engineering Takeaways
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                        {sec.keyTakeaways.map((kt) => (
                          <li key={kt}>{kt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {sec.diagramType && (
                    <LessonDiagram
                      type={sec.diagramType}
                      title={sec.diagramTitle}
                      caption={sec.diagramCaption}
                    />
                  )}

                  {sec.codeExample && (
                    <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-800">
                      {sec.codeExample}
                    </pre>
                  )}

                  {ex && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                          <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                          <span>Interactive Concept Check</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShowExerciseHint((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                        >
                          <HelpCircle className="h-3 w-3" />
                          <span>{showExerciseHint[ex.id] ? 'Hide Hint' : 'Show Hint'}</span>
                        </button>
                      </div>

                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {ex.prompt}
                      </p>

                      {showExerciseHint[ex.id] && (
                        <p className="text-[11px] italic text-amber-700 dark:text-amber-300">
                          Hint: {ex.hint}
                        </p>
                      )}

                      <div className="space-y-1.5">
                        {(ex.options ?? []).map((opt) => (
                          <label
                            key={opt}
                            className={cn(
                              'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs transition-colors',
                              selectedOpt === opt
                                ? 'border-sky-500 bg-sky-50 dark:border-sky-500 dark:bg-sky-950/40'
                                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]',
                            )}
                          >
                            <input
                              type="radio"
                              name={`ex-${ex.id}`}
                              checked={selectedOpt === opt}
                              onChange={() => {
                                setExerciseAnswers((prev) => ({ ...prev, [ex.id]: opt }));
                                setExerciseChecked((prev) => ({ ...prev, [ex.id]: false }));
                              }}
                              className="accent-sky-600"
                            />
                            <span className="text-slate-800 dark:text-slate-200">{opt}</span>
                          </label>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={!selectedOpt}
                          onClick={() => {
                            setExerciseChecked((prev) => ({ ...prev, [ex.id]: true }));
                            if (selectedOpt === ex.answerKey) {
                              markExerciseCompleted(ex.id);
                            }
                          }}
                          className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950"
                        >
                          Check Answer
                        </button>

                        {isChecked && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 text-xs font-medium',
                              isCorrect
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400',
                            )}
                          >
                            {isCorrect ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <XCircle className="h-4 w-4" />
                            )}
                            <span>{ex.explanation}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Lesson Mastery Quiz */}
            {(activeLesson.quiz ?? []).length > 0 && (
              <div className="border-t border-slate-200 pt-5 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                      Lesson Knowledge Quiz
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pass threshold: {activeLesson.passingScorePercent ?? 70}% · Automatically records mastery on pass
                    </p>
                  </div>
                  {lessonQuizRecord && (
                    <span
                      className={cn(
                        'font-mono text-xs font-semibold tabular-nums',
                        lessonQuizRecord.passed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400',
                      )}
                    >
                      Best Score: {lessonQuizRecord.scorePercent}% ({lessonQuizRecord.attempts} attempts)
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  {(activeLesson.quiz ?? []).map((q, qIdx) => {
                    const chosen = quizSelections[activeLesson.id]?.[q.id];
                    const submitted = Boolean(quizSubmitted[activeLesson.id]);
                    return (
                      <div
                        key={q.id}
                        className="rounded-lg border border-slate-200 p-4 dark:border-slate-800 space-y-2.5"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Q{qIdx + 1}. {q.prompt}
                        </p>
                        <div className="space-y-1.5">
                          {q.options.map((opt, oIdx) => (
                            <label
                              key={opt}
                              className={cn(
                                'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs',
                                chosen === oIdx
                                  ? 'border-sky-500 bg-sky-50 dark:border-sky-500 dark:bg-sky-950/30'
                                  : 'border-slate-200 dark:border-slate-800',
                              )}
                            >
                              <input
                                type="radio"
                                name={`quiz-${activeLesson.id}-${q.id}`}
                                checked={chosen === oIdx}
                                onChange={() =>
                                  setQuizSelections((prev) => ({
                                    ...prev,
                                    [activeLesson.id]: {
                                      ...(prev[activeLesson.id] ?? {}),
                                      [q.id]: oIdx,
                                    },
                                  }))
                                }
                                className="accent-sky-600"
                              />
                              <span className="text-slate-700 dark:text-slate-200">{opt}</span>
                            </label>
                          ))}
                        </div>
                        {submitted && (
                          <p
                            className={cn(
                              'text-xs font-medium',
                              chosen === q.correctIndex
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400',
                            )}
                          >
                            {chosen === q.correctIndex ? 'Correct: ' : 'Incorrect: '}
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                  >
                    Grade Quiz
                  </button>

                  {activeCourse.labs[0] && (
                    <Link
                      to="/labs"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
                    >
                      <span>Apply Concepts in Practical Lab: {activeCourse.labs[0].title}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
