import type { AcademyDifficulty, Course } from '../../types';
import { ACADEMY_COURSES, getAcademyCourseById, getAcademyLessonById } from './courses';
import { PRACTICAL_LABS, getPracticalLabById } from './labs';

export const ACADEMY_FEATURE_ID = 'academy' as const;

export interface AcademyCatalogFilter {
  difficulty?: AcademyDifficulty;
  category?: string;
}

export type CourseCatalog = ReadonlyArray<Course>;

export const POPULATED_ACADEMY_COURSES: Course[] = ACADEMY_COURSES.map((course) => ({
  ...course,
  labs: PRACTICAL_LABS.filter((lab) => lab.courseId === course.id),
}));

export {
  ACADEMY_COURSES,
  PRACTICAL_LABS,
  getAcademyCourseById,
  getAcademyLessonById,
  getPracticalLabById,
};

export * from './evaluator';
