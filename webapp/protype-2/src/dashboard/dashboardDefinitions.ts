// DASH-1 (US-DASH-1-01) — what each number on the Dashboard means, in the
// words of epic part 12. ONE place: the page's "How is this counted?"
// panel reads this list, and a unit test checks that every figure the page
// shows has an entry and that the numbers in the words match the code.
import {CAPTURE_TARGET_PCT, MIN_SAMPLE} from './dashboardModel';

export interface Definition {
  id: string;
  title: string;
  meaning: string;
}

export const DEFINITIONS: Definition[] = [
  {
    id: 'status_now',
    title: 'Not started, in progress, blocked, done, skipped',
    meaning:
      'Steps in each status right now, across the jobs in the chosen plan and work type. Cancelled jobs and archived plans are left out. These five are not limited by the dates.',
  },
  {
    id: 'completed_in_range',
    title: 'Finished in these dates',
    meaning: 'Steps marked done whose finish time falls inside the chosen dates. Skipped steps are not counted as finished.',
  },
  {
    id: 'completed_today',
    title: 'Finished today',
    meaning: 'Steps marked done since midnight. The day is counted on one fixed clock (UTC) for everyone.',
  },
  {
    id: 'open_jobs',
    title: 'Open jobs',
    meaning: 'Jobs that are not finished and not cancelled, in the chosen plan and work type.',
  },
  {
    id: 'process_gap',
    title: 'Process: map estimate against actual',
    meaning:
      'For each finished step, the minutes it really took minus the minutes the map expected. It answers "is the map\'s estimate right?". Time spent blocked is included in the actual. Steps finished without a start, and steps the map gave no time for, are left out and counted separately.',
  },
  {
    id: 'plan_gap',
    title: 'Plan: committed against actual',
    meaning:
      'For each card published to live, the time its steps really took together minus the minutes the planner committed for the card. It answers "did we do what we committed to on the day?". A card counts only when every one of its steps is finished and recorded.',
  },
  {
    id: 'on_track',
    title: 'Over, under, on track',
    meaning:
      'On track means within 10% of the planned time, or less than 2 minutes either way. Anything further is over or under. This is the same rule the Plan vs Action report uses.',
  },
  {
    id: 'stage_rows',
    title: 'By stage',
    meaning:
      'The process comparison for one stage of one work type, worst first. A finished job never looks under plan just because it is half done: only finished, recorded steps are added on both sides.',
  },
  {
    id: 'capture_rate',
    title: 'Start and end captured',
    meaning: `Of the steps finished in these dates, the share where the app recorded both a start and a finish. The goal is ${CAPTURE_TARGET_PCT}% or more. A step marked done without a start counts against it.`,
  },
  {
    id: 'version_trend',
    title: 'Plan accuracy by map version',
    meaning:
      'For each version of a map, the middle plan gap across its finished cards, ignoring whether it was over or under. The goal is for each new version to be smaller than the one before.',
  },
  {
    id: 'blocked_now',
    title: 'Blocked now',
    meaning: 'Steps that are blocked at this moment, grouped by the reason the person picked when they blocked it. Not limited by the dates.',
  },
  {
    id: 'long_running',
    title: 'Ran unusually long',
    meaning:
      'Finished steps that took more than twice their planned time and more than 10 minutes over it, or longer than 24 hours (probably left running). They need someone to say what happened, not to be trusted as they are.',
  },
  {
    id: 'tweaks',
    title: 'Stages the planner keeps re-timing',
    meaning:
      'Stages where published cards were given a different time from the map\'s estimate, with how often and by how much. A stage that is always re-timed is a sign the map is wrong there. Covers jobs with finished work in these dates.',
  },
  {
    id: 'not_enough_data',
    title: 'Not enough data yet',
    meaning: `A total, a stage or a version needs at least ${MIN_SAMPLE} finished samples before it shows a number. Below that a single unusual job would decide the figure.`,
  },
];

export function definitionFor(id: string): Definition | undefined {
  return DEFINITIONS.find((d) => d.id === id);
}
