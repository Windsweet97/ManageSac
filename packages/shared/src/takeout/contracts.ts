// JSON 契约。日期用学校自然日，精确时间通过 ISO 时间戳传输。
export const MAX_STUDENTS = 300;
export const ROSTER_PAGE_SIZE = 30;
export const RULE_PREVIEW_SIZE = 2;
export const MAX_NOTE_LENGTH = 200;
export const mealOptions = [
  { value: 'BREAKFAST', label: '早餐' },
  { value: 'LUNCH', label: '午餐' },
  { value: 'DINNER', label: '晚餐' },
] as const;
export const weekdayOptions = [
  { value: 'MONDAY', label: '一' },
  { value: 'TUESDAY', label: '二' },
  { value: 'WEDNESDAY', label: '三' },
  { value: 'THURSDAY', label: '四' },
  { value: 'FRIDAY', label: '五' },
  { value: 'SATURDAY', label: '六' },
  { value: 'SUNDAY', label: '日' },
] as const;
export const typeOptions = [
  { value: 'SINGLE_DAY', label: '单日' },
  { value: 'DATE_RANGE', label: '日期区间' },
  { value: 'WEEKLY', label: '每周固定' },
  { value: 'LONG_TERM', label: '长期' },
] as const;

export type Meal = (typeof mealOptions)[number]['value'];
export type Weekday = (typeof weekdayOptions)[number]['value'];
export type RuleType = (typeof typeOptions)[number]['value'];

export interface RuleForm {
  type: RuleType;
  startDate: string;
  endDate: string;
  weekdays: Weekday[];
  meals: Meal[];
  note: string;
}

export interface RuleInput {
  studentIds: string[];
  type: RuleType;
  startDate: string;
  endDate?: string;
  weekdays?: Weekday[];
  meals: Meal[];
  note?: string;
}

export interface Permission extends Omit<RuleForm, 'note'> {
  id: string;
  studentId: string;
  status: 'ACTIVE' | 'REVOKED';
  note: string | null;
  createdByName?: string;
  revokedByName?: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface StudentIdentity {
  studentId: string;
  studentName: string;
  homeroomClassName: string | null;
}

export interface Student extends StudentIdentity {
  manageable: boolean;
  permissions: Permission[];
}

export interface RosterStudent extends Student {
  homeroomClassId: string | null;
  activeCount: number;
  revokedCount: number;
}

export interface Pickup extends StudentIdentity {
  meal: Meal;
  status: 'PENDING' | 'CONFIRMED';
  pickupId?: string;
  confirmedAt: string | null;
  confirmedByName: string | null;
}

interface SchoolDay {
  date: string;
  timeZone: string;
}

export interface Today extends SchoolDay {
  meal: Meal;
  pending: Pickup[];
  confirmed: Pickup[];
}

export interface Overview extends SchoolDay {
  currentMeal: Meal;
  meals: { meal: Meal; pending: number; confirmed: number }[];
}

export interface RosterQuery {
  page?: number;
  search?: string;
  homeroom?: string;
}

export interface Roster extends SchoolDay {
  students: RosterStudent[];
  page: number;
  total: number;
  classes: { id: string; name: string }[];
  canManage: boolean;
  // 全部可写对象超过单次上限时只允许逐页选择。
  targets: StudentIdentity[] | null;
}

export interface AcademicYear {
  id: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: string;
}
