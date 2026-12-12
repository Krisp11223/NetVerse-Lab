import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LearningMode, LearningProgress } from '../types';
import { getAppMetaFromDb, setAppMetaInDb } from '../services';

export interface LearningState {
  progress: LearningProgress;
  activeLabId: string | null;
  activeLabMode: LearningMode;
  setActiveCourse: (courseId: string | null) => void;
  setActiveLesson: (lessonId: string | null) => void;
  setActiveLabSession: (labId: string | null, mode?: LearningMode) => void;
  markLessonCompleted: (lessonId: string) => void;
  markExerciseCompleted: (exerciseId: string) => void;
  recordQuizResult: (lessonId: string, scorePercent: number, passed: boolean) => void;
  markLabCompleted: (labId: string) => void;
  recordLabEvaluation: (params: {
    labId: string;
    score: number;
    maxScore: number;
    passed: boolean;
    mode: LearningMode;
  }) => void;
  hydrateLearningFromIndexedDb: () => Promise<void>;
  resetLearningProgress: () => void;
}

export const DEFAULT_LEARNING_PROGRESS: LearningProgress = {
  completedLessonIds: [],
  completedLabIds: [],
  completedExerciseIds: [],
  quizScoresByLessonId: {},
  labScoresById: {},
  activeCourseId: null,
  activeLessonId: null,
  lastAccessedAt: null,
};

function syncProgressToIndexedDb(progress: LearningProgress) {
  void setAppMetaInDb('learning-progress', progress);
}

export const useLearningStore = create<LearningState>()(
  persist(
    (set, get) => ({
      progress: DEFAULT_LEARNING_PROGRESS,
      activeLabId: null,
      activeLabMode: 'guided',

      setActiveCourse: (activeCourseId) =>
        set((state) => {
          const next = {
            ...state.progress,
            activeCourseId,
            lastAccessedAt: new Date().toISOString(),
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      setActiveLesson: (activeLessonId) =>
        set((state) => {
          const next = {
            ...state.progress,
            activeLessonId,
            lastAccessedAt: new Date().toISOString(),
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      setActiveLabSession: (activeLabId, mode) =>
        set((state) => ({
          activeLabId,
          activeLabMode: mode ?? state.activeLabMode,
        })),

      markLessonCompleted: (lessonId) =>
        set((state) => {
          const exists = state.progress.completedLessonIds.includes(lessonId);
          const next: LearningProgress = {
            ...state.progress,
            completedLessonIds: exists
              ? state.progress.completedLessonIds
              : [...state.progress.completedLessonIds, lessonId],
            lastAccessedAt: new Date().toISOString(),
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      markExerciseCompleted: (exerciseId) =>
        set((state) => {
          const prev = state.progress.completedExerciseIds ?? [];
          if (prev.includes(exerciseId)) return state;
          const next: LearningProgress = {
            ...state.progress,
            completedExerciseIds: [...prev, exerciseId],
            lastAccessedAt: new Date().toISOString(),
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      recordQuizResult: (lessonId, scorePercent, passed) =>
        set((state) => {
          const prevScores = state.progress.quizScoresByLessonId ?? {};
          const prevEntry = prevScores[lessonId];
          const now = new Date().toISOString();
          const completedLessons =
            passed && !state.progress.completedLessonIds.includes(lessonId)
              ? [...state.progress.completedLessonIds, lessonId]
              : state.progress.completedLessonIds;
          const next: LearningProgress = {
            ...state.progress,
            completedLessonIds: completedLessons,
            quizScoresByLessonId: {
              ...prevScores,
              [lessonId]: {
                scorePercent: Math.max(prevEntry?.scorePercent ?? 0, scorePercent),
                passed: Boolean(prevEntry?.passed || passed),
                attempts: (prevEntry?.attempts ?? 0) + 1,
                lastAttemptAt: now,
              },
            },
            lastAccessedAt: now,
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      markLabCompleted: (labId) =>
        set((state) => {
          const exists = state.progress.completedLabIds.includes(labId);
          const next: LearningProgress = {
            ...state.progress,
            completedLabIds: exists
              ? state.progress.completedLabIds
              : [...state.progress.completedLabIds, labId],
            lastAccessedAt: new Date().toISOString(),
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      recordLabEvaluation: ({ labId, score, maxScore, passed, mode }) =>
        set((state) => {
          const now = new Date().toISOString();
          const prevLabs = state.progress.labScoresById ?? {};
          const prevBest = prevLabs[labId];
          const completedLabs =
            passed && !state.progress.completedLabIds.includes(labId)
              ? [...state.progress.completedLabIds, labId]
              : state.progress.completedLabIds;
          const next: LearningProgress = {
            ...state.progress,
            completedLabIds: completedLabs,
            labScoresById: {
              ...prevLabs,
              [labId]: {
                score: Math.max(prevBest?.score ?? 0, score),
                maxScore,
                passed: Boolean(prevBest?.passed || passed),
                mode,
                completedAt: now,
              },
            },
            lastAccessedAt: now,
          };
          syncProgressToIndexedDb(next);
          return { progress: next };
        }),

      hydrateLearningFromIndexedDb: async () => {
        const res = await getAppMetaFromDb('learning-progress');
        if (!res.ok || !res.data) return;
        const current = get().progress;
        // Merge safely so whichever store has more progress is preserved
        const mergedLessons = Array.from(
          new Set([
            ...current.completedLessonIds,
            ...(res.data.completedLessonIds ?? []),
          ]),
        );
        const mergedLabs = Array.from(
          new Set([
            ...current.completedLabIds,
            ...(res.data.completedLabIds ?? []),
          ]),
        );
        const mergedExercises = Array.from(
          new Set([
            ...(current.completedExerciseIds ?? []),
            ...(res.data.completedExerciseIds ?? []),
          ]),
        );
        set({
          progress: {
            ...DEFAULT_LEARNING_PROGRESS,
            ...res.data,
            ...current,
            completedLessonIds: mergedLessons,
            completedLabIds: mergedLabs,
            completedExerciseIds: mergedExercises,
            quizScoresByLessonId: {
              ...(res.data.quizScoresByLessonId ?? {}),
              ...(current.quizScoresByLessonId ?? {}),
            },
            labScoresById: {
              ...(res.data.labScoresById ?? {}),
              ...(current.labScoresById ?? {}),
            },
          },
        });
      },

      resetLearningProgress: () => {
        syncProgressToIndexedDb(DEFAULT_LEARNING_PROGRESS);
        set({ progress: DEFAULT_LEARNING_PROGRESS });
      },
    }),
    {
      name: 'netverse-learning-progress',
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<LearningState> | undefined;
        return {
          ...currentState,
          ...persisted,
          progress: {
            ...DEFAULT_LEARNING_PROGRESS,
            ...(persisted?.progress ?? {}),
          },
        };
      },
    },
  ),
);
