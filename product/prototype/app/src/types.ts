export type JobStatus = 'not_started' | 'in_progress' | 'blocked' | 'done' | 'skipped';

export interface Note {
  id: string;
  stepId?: string;
  stepTitle?: string;
  author: string;
  role?: string;
  avatar?: string;
  timestamp: string;
  text: string;
}

export interface Step {
  id: string;
  position: number;
  stageName: string;
  instruction: string;
  doneWhen: string;
  expectedMinutes: number;
  elapsedSeconds: number;
  status: JobStatus;
  blockedReason?: string;
  skipReason?: string;
  completedAt?: string;
  completedBy?: string;
  notes: Note[];
}

export interface CameFromInfo {
  jobId: string;
  jobTitle: string;
  stageName: string;
}

export interface Job {
  id: string;
  jobNumber: string; // e.g. "1042"
  title: string;
  flowName: string;
  scheduledStartTime: string; // e.g. "8:30 AM"
  scheduledWindow: string; // e.g. "8:30 AM – 10:00 AM"
  date: string; // "YYYY-MM-DD"
  quantity: string;
  cameFrom?: CameFromInfo;
  steps: Step[];
  notes: Note[];
  finishedAt?: string;
}

export type MainTab = 'today' | 'notifications' | 'profile';
export type JobTab = 'overview' | 'steps' | 'notes' | 'details';
