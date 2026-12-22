import type { CalendarEntry } from './school-calendar';
export const marks = ['present', 'late', 'absent', 'early'] as const;
export type Mark = (typeof marks)[number];
export type Status = Mark | 'leave' | 'pending' | 'closed';
export interface RollRow {
  studentId: string;
  name: string;
  number: string;
  classId: string;
  className: string;
  slot: string;
  course: string;
  start: string;
  end: string;
  template: boolean;
  status: Status;
  coverage: 'none' | 'partial' | 'full';
  saved: boolean;
  version: string;
  source: string;
  at: string;
  history: { at: string; mark: string; note: string; source: string }[];
}
export interface Roll {
  date: string;
  today: string;
  now: string;
  zone: string;
  editable: boolean;
  closed: boolean;
  calendar: CalendarEntry[];
  rows: RollRow[];
}
export interface RollChange {
  studentId: string;
  slot: string;
  version: string;
  mark: Mark | 'clear';
  note?: string;
}
