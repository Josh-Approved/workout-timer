/**
 * The interval/rest sequencing is the trust core — these tests pin the worked
 * examples the timer promises (the exact phase list a workout plays, and the
 * total duration derived from it). A refactor of buildWorkoutSequence that
 * silently drops the last rest, double-counts a recovery, or mis-orders
 * warm-up/cool-down would change what the user actually hears and sees; these
 * are the cases that catch it.
 */

import type { TimerConfig, PhaseStep } from '../../types';
import {
  buildWorkoutSequence,
  getTotalDuration,
  formatTime,
  formatDurationSpoken,
  buildPhaseAnnouncement,
  getTimerSummary,
  generateId,
} from '../workout';
import { QA_TIMERS } from '../../qa/fixtures';

let seq = 0;
const t = () => ++seq;

/** A timer with everything off except the fields a test sets — so each test
 *  isolates exactly one part of the sequence. */
function timer(p: Partial<TimerConfig> = {}): TimerConfig {
  return {
    id: `tc${t()}`,
    name: 'Test',
    initialCountdown: 0,
    warmUp: 0,
    exercise: 30,
    rest: 0,
    sets: 1,
    recovery: 0,
    cycles: 1,
    coolDown: 0,
    createdAt: t(),
    updatedAt: t(),
    ...p,
  };
}

const phases = (steps: PhaseStep[]) => steps.map((s) => s.phase);

describe('buildWorkoutSequence — phase ordering', () => {
  it('lays warm-up/work/rest/recovery/cool-down in the right order', () => {
    const steps = buildWorkoutSequence(
      timer({
        initialCountdown: 5,
        warmUp: 60,
        exercise: 20,
        rest: 10,
        sets: 2,
        recovery: 30,
        cycles: 2,
        coolDown: 40,
      }),
    );
    // initial, warm, [cycle1: ex,rest,ex, recovery], [cycle2: ex,rest,ex], cool
    expect(phases(steps)).toEqual([
      'initial_countdown',
      'warm_up',
      'exercise',
      'rest',
      'exercise',
      'recovery',
      'exercise',
      'rest',
      'exercise',
      'cool_down',
    ]);
  });

  it('omits warm-up, initial countdown and cool-down when they are zero', () => {
    const steps = buildWorkoutSequence(
      timer({ initialCountdown: 0, warmUp: 0, coolDown: 0, exercise: 20, sets: 3, rest: 5 }),
    );
    expect(phases(steps)).toEqual(['exercise', 'rest', 'exercise', 'rest', 'exercise']);
  });
});

describe('buildWorkoutSequence — the no-trailing-rest invariant', () => {
  it('never appends a rest after the very last exercise (single cycle)', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 10, sets: 4, cycles: 1 }));
    // 4 exercises, only 3 rests — no dangling rest at the end.
    expect(steps.filter((s) => s.phase === 'exercise')).toHaveLength(4);
    expect(steps.filter((s) => s.phase === 'rest')).toHaveLength(3);
    expect(steps[steps.length - 1].phase).toBe('exercise');
  });

  it('keeps the rest after the last set of a non-final cycle when recovery is 0', () => {
    // Two cycles, no recovery: the rest after cycle 1's last set IS kept (it is
    // not the final set of the final cycle); only cycle 2's last rest is dropped.
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 10, sets: 2, cycles: 2, recovery: 0 }));
    // cycle1: ex,rest,ex,rest  cycle2: ex,rest,ex
    expect(phases(steps)).toEqual(['exercise', 'rest', 'exercise', 'rest', 'exercise', 'rest', 'exercise']);
    expect(steps.filter((s) => s.phase === 'rest')).toHaveLength(3);
  });

  it('drops the rest before recovery at the end of a non-final cycle', () => {
    // When recovery > 0, the recovery replaces the rest after the cycle's last set.
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 10, sets: 2, cycles: 2, recovery: 30 }));
    // cycle1: ex,rest,ex,recovery  cycle2: ex,rest,ex
    expect(phases(steps)).toEqual(['exercise', 'rest', 'exercise', 'recovery', 'exercise', 'rest', 'exercise']);
    expect(steps.filter((s) => s.phase === 'rest')).toHaveLength(2);
  });

  it('with rest = 0 there are no rest steps at all', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 0, sets: 5, cycles: 1 }));
    expect(steps.every((s) => s.phase === 'exercise')).toBe(true);
    expect(steps).toHaveLength(5);
  });
});

describe('buildWorkoutSequence — recovery between cycles', () => {
  it('inserts recovery between cycles but never after the last cycle', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 0, sets: 1, cycles: 3, recovery: 30 }));
    // ex (cy1) recovery ex (cy2) recovery ex (cy3)  — 2 recoveries for 3 cycles
    expect(phases(steps)).toEqual(['exercise', 'recovery', 'exercise', 'recovery', 'exercise']);
    expect(steps.filter((s) => s.phase === 'recovery')).toHaveLength(2);
  });

  it('with recovery = 0 there are no recovery steps', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 20, sets: 1, cycles: 3, recovery: 0 }));
    expect(steps.every((s) => s.phase === 'exercise')).toBe(true);
    expect(steps).toHaveLength(3);
  });
});

describe('buildWorkoutSequence — set/cycle bookkeeping', () => {
  it('tags each exercise/rest with its 1-based set and cycle number', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 20, rest: 10, sets: 2, cycles: 2, recovery: 5 }));
    const ex = steps.filter((s) => s.phase === 'exercise');
    expect(ex.map((s) => [s.cycleNumber, s.setNumber])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    const recovery = steps.find((s) => s.phase === 'recovery');
    expect(recovery?.cycleNumber).toBe(1); // recovery is tagged with the cycle it follows
  });
});

describe('buildWorkoutSequence — degenerate inputs', () => {
  it('zero cycles yields an empty work block (only framing phases survive)', () => {
    const steps = buildWorkoutSequence(timer({ cycles: 0, exercise: 20, sets: 4, warmUp: 30, coolDown: 30 }));
    // No cycles → no exercise/rest/recovery at all; just warm-up + cool-down.
    expect(phases(steps)).toEqual(['warm_up', 'cool_down']);
  });

  it('zero sets yields no exercises even with cycles > 0', () => {
    const steps = buildWorkoutSequence(timer({ cycles: 3, sets: 0, exercise: 20, recovery: 15 }));
    expect(steps.filter((s) => s.phase === 'exercise')).toHaveLength(0);
    // recovery still falls between the (empty) cycles: 2 for 3 cycles.
    expect(steps.filter((s) => s.phase === 'recovery')).toHaveLength(2);
  });

  it('a single set, single cycle is just one exercise', () => {
    const steps = buildWorkoutSequence(timer({ exercise: 25, rest: 10, sets: 1, cycles: 1 }));
    expect(steps).toEqual([{ phase: 'exercise', duration: 25, setNumber: 1, cycleNumber: 1 }]);
  });
});

describe('getTotalDuration — duration is the sum of the played sequence', () => {
  it('matches the worked total for the seeded Standard Tabata', () => {
    // QA Standard Tabata: countdown 10, no warm, 20s work, 10s rest, 8 sets,
    // 1 cycle, 60s cool. 8 work + 7 rest (last rest dropped):
    //   10 + 8*20 + 7*10 + 60 = 10 + 160 + 70 + 60 = 300
    const tabata = QA_TIMERS.find((x) => x.id === 'qa-tabata')!;
    expect(getTotalDuration(tabata)).toBe(300);
  });

  it('counts recovery between cycles', () => {
    // 2 cycles, 2 sets, 20s work, 10s rest, 30s recovery, no framing:
    //   work 4*20=80, rest 2*10=20 (recovery replaces the between-cycle rest), recovery 1*30=30
    //   total = 130
    const total = getTotalDuration(timer({ exercise: 20, rest: 10, sets: 2, cycles: 2, recovery: 30 }));
    expect(total).toBe(130);
  });

  it('equals the literal sum of every step duration (no hidden phases)', () => {
    const tc = timer({ initialCountdown: 5, warmUp: 60, exercise: 20, rest: 10, sets: 3, cycles: 2, recovery: 30, coolDown: 40 });
    const steps = buildWorkoutSequence(tc);
    const handSum = steps.reduce((s, p) => s + p.duration, 0);
    expect(getTotalDuration(tc)).toBe(handSum);
  });

  it('is zero for a workout with no phases (zero cycles, no framing)', () => {
    expect(getTotalDuration(timer({ cycles: 0, warmUp: 0, coolDown: 0, initialCountdown: 0 }))).toBe(0);
  });
});

describe('formatTime — mm:ss clock', () => {
  it('zero-pads minutes and seconds', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(5)).toBe('00:05');
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(600)).toBe('10:00');
  });

  it('renders durations over an hour as raw minutes (no hours field)', () => {
    expect(formatTime(3661)).toBe('61:01');
  });
});

describe('formatDurationSpoken — natural-language duration', () => {
  it('singularizes one second / one minute', () => {
    expect(formatDurationSpoken(1)).toBe('1 second');
    expect(formatDurationSpoken(60)).toBe('1 minute');
  });

  it('pluralizes and joins minutes and seconds', () => {
    expect(formatDurationSpoken(20)).toBe('20 seconds');
    expect(formatDurationSpoken(90)).toBe('1 minute and 30 seconds');
    expect(formatDurationSpoken(125)).toBe('2 minutes and 5 seconds');
  });

  it('drops the seconds clause on a whole number of minutes', () => {
    expect(formatDurationSpoken(120)).toBe('2 minutes');
  });

  it('singularizes the seconds clause when it joins a minutes clause', () => {
    // The one case where the joined clause's own singular/plural branch shows:
    // 61s must say "1 second", never "1 seconds" (and never a stray suffix).
    expect(formatDurationSpoken(61)).toBe('1 minute and 1 second');
  });
});

describe('buildPhaseAnnouncement — spoken phase cues', () => {
  it('adds set context for exercise, and cycle context when there is more than one cycle', () => {
    const step: PhaseStep = { phase: 'exercise', duration: 20, setNumber: 2, cycleNumber: 1 };
    expect(buildPhaseAnnouncement(step, 8, 1)).toBe('Exercise, set 2 of 8, 20 seconds');
    expect(buildPhaseAnnouncement(step, 8, 4)).toBe('Exercise, set 2 of 8, cycle 1 of 4, 20 seconds');
  });

  it('describes a recovery by the cycle it follows', () => {
    const step: PhaseStep = { phase: 'recovery', duration: 60, cycleNumber: 1 };
    expect(buildPhaseAnnouncement(step, 0, 3)).toBe('Recovery, after cycle 1 of 3, 1 minute');
  });

  it('falls back to name + duration for framing phases', () => {
    expect(buildPhaseAnnouncement({ phase: 'warm_up', duration: 60 }, 0, 1)).toBe('Warm up, 1 minute');
    expect(buildPhaseAnnouncement({ phase: 'initial_countdown', duration: 10 }, 0, 1)).toBe('Get ready, 10 seconds');
  });

  it('announces a rest with its set and cycle context, by name', () => {
    // Rest is spoken with the same set/cycle context as exercise — and the
    // name itself must be the word "Rest", not silence.
    const step: PhaseStep = { phase: 'rest', duration: 10, setNumber: 1, cycleNumber: 2 };
    expect(buildPhaseAnnouncement(step, 8, 4)).toBe('Rest, set 1 of 8, cycle 2 of 4, 10 seconds');
  });

  it('announces cool-down and completion by their exact names', () => {
    expect(buildPhaseAnnouncement({ phase: 'cool_down', duration: 60 }, 0, 1)).toBe('Cool down, 1 minute');
    expect(buildPhaseAnnouncement({ phase: 'complete', duration: 0 }, 0, 1)).toBe('Workout complete, 0 seconds');
  });

  // The set-context gate has three conjuncts (exercise/rest phase, a set
  // number, a positive set count). Each test below knocks out exactly one, so
  // a gate that opens too eagerly — announcing "set undefined of 3" or
  // "set 2 of 0" — is caught by the exact-string pins.
  it('never adds set context to a framing phase, even when set fields are supplied', () => {
    const step: PhaseStep = { phase: 'warm_up', duration: 30, setNumber: 1, cycleNumber: 1 };
    expect(buildPhaseAnnouncement(step, 3, 2)).toBe('Warm up, 30 seconds');
  });

  it('omits set context when the step has no set number', () => {
    expect(buildPhaseAnnouncement({ phase: 'exercise', duration: 20 }, 3, 1)).toBe('Exercise, 20 seconds');
  });

  it('omits set context when the cycle has no sets to count', () => {
    const step: PhaseStep = { phase: 'exercise', duration: 20, setNumber: 2, cycleNumber: 1 };
    expect(buildPhaseAnnouncement(step, 0, 1)).toBe('Exercise, 20 seconds');
  });

  it('omits cycle context from a set announcement when the step has no cycle number', () => {
    const step: PhaseStep = { phase: 'exercise', duration: 30, setNumber: 1 };
    expect(buildPhaseAnnouncement(step, 2, 3)).toBe('Exercise, set 1 of 2, 30 seconds');
  });

  // Same treatment for the recovery gate: each conjunct (cycle number present,
  // more than one cycle) dropped in turn must fall back to the plain phrase,
  // never "after cycle undefined of 3" / "after cycle 1 of 1".
  it('announces a plain recovery when the step has no cycle number', () => {
    expect(buildPhaseAnnouncement({ phase: 'recovery', duration: 45 }, 0, 3)).toBe('Recovery, 45 seconds');
  });

  it('announces a plain recovery in a single-cycle workout', () => {
    const step: PhaseStep = { phase: 'recovery', duration: 30, cycleNumber: 1 };
    expect(buildPhaseAnnouncement(step, 0, 1)).toBe('Recovery, 30 seconds');
  });
});

describe('getTimerSummary — list-row blurb', () => {
  it('includes work, rest, sets, and cycles only when more than one', () => {
    expect(getTimerSummary(timer({ exercise: 20, rest: 10, sets: 8, cycles: 1 }))).toBe(
      '20 seconds work · 10 seconds rest · 8 sets',
    );
    expect(getTimerSummary(timer({ exercise: 30, rest: 0, sets: 1, cycles: 3 }))).toBe(
      '30 seconds work · 1 set · 3 cycles',
    );
  });

  // The `dur` helper (work/rest phrasing) has two branches: seconds under a
  // minute, whole minutes at or above one. These pin both branches and the
  // exact 60-second boundary so a refactor that drops the minutes branch,
  // mis-rounds it, or flips the singular/plural or boundary comparison is caught.
  it('singularizes a one-second work interval', () => {
    expect(getTimerSummary(timer({ exercise: 1, rest: 0, sets: 1, cycles: 1 }))).toBe(
      '1 second work · 1 set',
    );
  });

  it('switches to whole minutes exactly at 60 seconds', () => {
    // 59s stays in seconds, 60s becomes "1 min" — pins the < 60 boundary.
    expect(getTimerSummary(timer({ exercise: 59, rest: 0, sets: 1, cycles: 1 }))).toBe(
      '59 seconds work · 1 set',
    );
    expect(getTimerSummary(timer({ exercise: 60, rest: 0, sets: 1, cycles: 1 }))).toBe(
      '1 min work · 1 set',
    );
  });

  it('renders minutes for longer work and rest intervals (floored)', () => {
    // 90s → "1 min" (floored, not 1.5), 120s rest → "2 min".
    expect(getTimerSummary(timer({ exercise: 90, rest: 120, sets: 2, cycles: 1 }))).toBe(
      '1 min work · 2 min rest · 2 sets',
    );
  });
});

describe('generateId — unique local id', () => {
  it('returns a non-empty base36 token (letters/digits only, no separators)', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    // Base36 of a timestamp plus a random suffix — no dot, no NaN, no truncation.
    expect(id).toMatch(/^[0-9a-z]+$/);
    expect(id.length).toBeGreaterThan(5);
  });

  it('produces distinct ids on successive calls', () => {
    // Same-millisecond calls still differ via the random suffix (~1-in-60M
    // collision), so a burst stays effectively unique.
    const ids = Array.from({ length: 50 }, () => generateId());
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ---------------------------------------------------------------------------
// Custom sequences, AMRAP and For Time (added 2026-10-17). The three new
// shapes share the engine with the interval timer, so what they expand to is
// the whole contract: the exact step list, its labels, and its total.
// ---------------------------------------------------------------------------

import {
  FOR_TIME_OPEN_SECONDS,
  isOpenEnded,
  hasRoundCounter,
  newSequenceInterval,
} from '../workout';
import type { SequenceInterval } from '../../types';

function sequenceTimer(
  intervals: SequenceInterval[],
  p: Partial<TimerConfig> = {},
): TimerConfig {
  return timer({ kind: 'sequence', exercise: 0, sets: 1, cycles: 1, intervals, repeats: 1, ...p });
}

const iv = (name: string, duration: number, kind: 'work' | 'rest' = 'work'): SequenceInterval => ({
  id: `iv-${name}-${duration}`,
  name,
  duration,
  kind,
});

describe('buildWorkoutSequence — custom sequence expansion', () => {
  it('plays the list in order, one step per interval, named and kinded', () => {
    const steps = buildWorkoutSequence(
      sequenceTimer([iv('Push-ups', 30), iv('Rest', 15, 'rest'), iv('Squats', 45)]),
    );
    expect(steps).toEqual([
      { phase: 'exercise', duration: 30, setNumber: 1, cycleNumber: 1, inSequence: true, label: 'Push-ups' },
      { phase: 'rest', duration: 15, setNumber: 2, cycleNumber: 1, inSequence: true, label: 'Rest' },
      { phase: 'exercise', duration: 45, setNumber: 3, cycleNumber: 1, inSequence: true, label: 'Squats' },
    ]);
  });

  it('repeats the whole list `repeats` times, numbering each round', () => {
    const steps = buildWorkoutSequence(
      sequenceTimer([iv('A', 10), iv('B', 5, 'rest')], { repeats: 3 }),
    );
    expect(steps.map((s) => [s.label, s.cycleNumber, s.setNumber])).toEqual([
      ['A', 1, 1], ['B', 1, 2],
      ['A', 2, 1], ['B', 2, 2],
      ['A', 3, 1], ['B', 3, 2],
    ]);
    // A trailing rest the user built is played — nothing is dropped.
    expect(steps[steps.length - 1].phase).toBe('rest');
  });

  it('frames the list with countdown, warm-up and cool-down when set', () => {
    const steps = buildWorkoutSequence(
      sequenceTimer([iv('A', 10)], { initialCountdown: 5, warmUp: 20, coolDown: 30, repeats: 2 }),
    );
    expect(phases(steps)).toEqual(['initial_countdown', 'warm_up', 'exercise', 'exercise', 'cool_down']);
    // Framing phases are not part of the list: no label, no position.
    expect(steps[0].label).toBeUndefined();
    expect(steps[0].setNumber).toBeUndefined();
  });

  it('skips zero-length intervals and keeps numbering contiguous', () => {
    const steps = buildWorkoutSequence(sequenceTimer([iv('A', 10), iv('Gone', 0), iv('C', 10)]));
    expect(steps.map((s) => [s.label, s.setNumber])).toEqual([['A', 1], ['C', 2]]);
  });

  it('leaves an unnamed interval unlabelled so the phase word shows instead', () => {
    const steps = buildWorkoutSequence(sequenceTimer([iv('   ', 10, 'rest')]));
    expect(steps[0].phase).toBe('rest');
    expect(steps[0].label).toBeUndefined();
  });

  it('an empty list (or repeats < 1) yields only the framing phases', () => {
    expect(buildWorkoutSequence(sequenceTimer([], { coolDown: 30 })).map((s) => s.phase)).toEqual(['cool_down']);
    expect(buildWorkoutSequence(sequenceTimer([iv('A', 10)], { repeats: 0 }))).toHaveLength(1);
  });

  it('totals the played list', () => {
    const t = sequenceTimer([iv('A', 30), iv('B', 15, 'rest')], { repeats: 2, warmUp: 10 });
    expect(getTotalDuration(t)).toBe(10 + 2 * (30 + 15));
  });
});

describe('buildWorkoutSequence — AMRAP', () => {
  it('is the countdown then one AMRAP block of the time cap', () => {
    const steps = buildWorkoutSequence(timer({ kind: 'amrap', initialCountdown: 10, timeCap: 600 }));
    expect(steps).toEqual([
      { phase: 'initial_countdown', duration: 10 },
      { phase: 'amrap', duration: 600 },
    ]);
    expect(getTotalDuration(timer({ kind: 'amrap', timeCap: 600 }))).toBe(600);
  });

  it('ignores the interval fields entirely', () => {
    const steps = buildWorkoutSequence(
      timer({ kind: 'amrap', timeCap: 300, exercise: 20, rest: 10, sets: 8, cycles: 4, warmUp: 60, coolDown: 60 }),
    );
    expect(phases(steps)).toEqual(['amrap']);
  });

  it('produces no block without a cap (the editor refuses to save one)', () => {
    expect(buildWorkoutSequence(timer({ kind: 'amrap', timeCap: 0 }))).toEqual([]);
  });
});

describe('buildWorkoutSequence — For Time', () => {
  it('is one count-up block to the cap when a cap is set', () => {
    const steps = buildWorkoutSequence(timer({ kind: 'for_time', timeCap: 900, initialCountdown: 0 }));
    expect(steps).toEqual([{ phase: 'for_time', duration: 900, countUp: true }]);
    expect(isOpenEnded(timer({ kind: 'for_time', timeCap: 900 }))).toBe(false);
  });

  it('is an open-ended count-up block without a cap', () => {
    const t = timer({ kind: 'for_time', timeCap: 0, initialCountdown: 5 });
    const steps = buildWorkoutSequence(t);
    expect(phases(steps)).toEqual(['initial_countdown', 'for_time']);
    expect(steps[1]).toEqual({ phase: 'for_time', duration: FOR_TIME_OPEN_SECONDS, countUp: true });
    expect(isOpenEnded(t)).toBe(true);
    expect(isOpenEnded(timer({ kind: 'for_time' }))).toBe(true);
  });

  it('only AMRAP and For Time carry the round counter', () => {
    expect(hasRoundCounter({ kind: 'amrap' })).toBe(true);
    expect(hasRoundCounter({ kind: 'for_time' })).toBe(true);
    expect(hasRoundCounter({ kind: 'sequence' })).toBe(false);
    expect(hasRoundCounter({})).toBe(false);
  });
});

describe('legacy timers (no kind) still build the interval shape', () => {
  it('treats a missing kind as intervals', () => {
    const legacy = timer({ exercise: 20, rest: 10, sets: 2 });
    delete (legacy as Partial<TimerConfig>).kind;
    expect(phases(buildWorkoutSequence(legacy))).toEqual(['exercise', 'rest', 'exercise']);
  });
});

describe('buildPhaseAnnouncement — named intervals and the new modes', () => {
  it('speaks a named interval by its name, with its round when the list repeats', () => {
    const step: PhaseStep = { phase: 'exercise', duration: 30, setNumber: 2, cycleNumber: 1, inSequence: true, label: 'Push-ups' };
    expect(buildPhaseAnnouncement(step, 3, 1)).toBe('Push-ups, 30 seconds');
    expect(buildPhaseAnnouncement(step, 3, 2)).toBe('Push-ups, round 1 of 2, 30 seconds');
  });

  it('a named rest is spoken by its name too, never as "Rest, set n"', () => {
    const step: PhaseStep = { phase: 'rest', duration: 15, setNumber: 2, cycleNumber: 1, inSequence: true, label: 'Shake out' };
    expect(buildPhaseAnnouncement(step, 3, 1)).toBe('Shake out, 15 seconds');
  });

  it('announces AMRAP with its cap and For Time with or without one', () => {
    expect(buildPhaseAnnouncement({ phase: 'amrap', duration: 600 }, 0, 1)).toBe('AMRAP, 10 minutes');
    expect(buildPhaseAnnouncement({ phase: 'for_time', duration: 900, countUp: true }, 0, 1)).toBe('For time, 15 minutes cap');
    expect(buildPhaseAnnouncement({ phase: 'for_time', duration: FOR_TIME_OPEN_SECONDS, countUp: true }, 0, 1)).toBe('For time');
  });
});

describe('getTimerSummary — the new kinds', () => {
  it('summarizes a sequence by its interval count and rounds', () => {
    expect(getTimerSummary(sequenceTimer([iv('A', 10), iv('B', 10)]))).toBe('2 intervals');
    expect(getTimerSummary(sequenceTimer([iv('A', 10)], { repeats: 3 }))).toBe('1 interval · 3 rounds');
  });

  it('summarizes AMRAP and For Time by their cap', () => {
    expect(getTimerSummary(timer({ kind: 'amrap', timeCap: 720 }))).toBe('AMRAP · 12 min');
    expect(getTimerSummary(timer({ kind: 'for_time', timeCap: 1200 }))).toBe('For time · 20 min cap');
    expect(getTimerSummary(timer({ kind: 'for_time', timeCap: 0 }))).toBe('For time · no cap');
  });
});

describe('newSequenceInterval', () => {
  it('mints a fresh id per interval', () => {
    const a = newSequenceInterval('Work', 30, 'work');
    const b = newSequenceInterval('Work', 30, 'work');
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ name: 'Work', duration: 30, kind: 'work' });
  });
});
