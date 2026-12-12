import type { NetworkProject } from './project';

export type AcademyDifficulty = 'foundations' | 'associate' | 'professional' | 'specialist';

export type LessonContentType = 'reading' | 'interactive-diagram' | 'cli-drill' | 'quiz';

export type LearningMode = 'guided' | 'practice' | 'challenge';

export type LessonDiagramType =
  | 'osi-stack'
  | 'ethernet-frame'
  | 'vlan-tagging'
  | 'routing-lpm'
  | 'nat-pat'
  | 'dhcp-dora'
  | 'gpon-odn'
  | 'isp-hierarchy'
  | 'wireless-rf'
  | 'firewall-zones';

export interface LessonExercise {
  id: string;
  prompt: string;
  checkType: 'choice' | 'text';
  options?: string[];
  answerKey: string;
  hint: string;
  explanation: string;
}

export interface LessonSection {
  id: string;
  heading: string;
  body: string;
  keyTakeaways?: string[];
  diagramType?: LessonDiagramType;
  diagramTitle?: string;
  diagramCaption?: string;
  codeExample?: string;
  exercise?: LessonExercise;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  summary: string;
  order: number;
  durationMinutes: number;
  contentType: LessonContentType;
  objectives: string[];
  tags?: string[];
  sections?: LessonSection[];
  quiz?: QuizQuestion[];
  passingScorePercent?: number;
}

export interface LabObjective {
  id: string;
  description: string;
  required?: boolean;
}

export interface LabEvaluationCriterionResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  remediation?: string;
}

export interface LabEvaluationReport {
  labId: string;
  passed: boolean;
  score: number;
  maxScore: number;
  evaluatedAt: string;
  mode: LearningMode;
  summary: string;
  criteria: LabEvaluationCriterionResult[];
}

export interface Lab {
  id: string;
  courseId?: string;
  lessonId?: string;
  labNumber?: number;
  title: string;
  description: string;
  scenario?: string;
  difficulty: AcademyDifficulty;
  estimatedMinutes: number;
  objectives: LabObjective[];
  requiredDevices?: string[];
  starterProjectId?: string;
  buildStarterTopology?: () => NetworkProject;
  steps?: string[];
  configurationTasks?: string[];
  verificationTasks?: string[];
  expectedResults?: string[];
  hints?: string[];
  supportedModes?: LearningMode[];
  maxScore?: number;
  tags: string[];
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: AcademyDifficulty;
  category: string;
  estimatedHours: number;
  lessons: Lesson[];
  labs: Lab[];
  prerequisites?: string[];
}

export interface QuizScoreRecord {
  scorePercent: number;
  passed: boolean;
  attempts: number;
  lastAttemptAt: string;
}

export interface LabScoreRecord {
  score: number;
  maxScore: number;
  passed: boolean;
  mode: LearningMode;
  completedAt: string;
}

export interface LearningProgress {
  completedLessonIds: string[];
  completedLabIds: string[];
  completedExerciseIds?: string[];
  quizScoresByLessonId?: Record<string, QuizScoreRecord>;
  labScoresById?: Record<string, LabScoreRecord>;
  activeCourseId: string | null;
  activeLessonId: string | null;
  lastAccessedAt: string | null;
}
