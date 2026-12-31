import { useState } from 'react';
import type { Href } from 'expo-router';
import { useFormExitConfirmation } from '@/hooks/useFormExitConfirmation';
import { useStepAnimation } from '@/hooks/useStepAnimation';
import { exitScreen } from '@/lib/exitScreen';

interface Options<S extends string> {
  /** The questions in order. The last one is the summary. */
  steps: S[];
  isEditing: boolean;
  /** Everything the user can change. Leaving asks first when it differs from what the form opened with. */
  values: unknown;
  saving: boolean;
  /** Where leaving leads when the form was opened from a link. */
  fallback: Href;
  /** An edit that was opened for one question starts there, and goes on to the summary. */
  startAt?: S;
}

/**
 * The way through an add / edit form.
 *
 * Adding walks the steps in order. Editing starts on the summary. From the
 * summary (or another step) `openStep` visits a single step and comes back.
 */
export function useStepForm<S extends string>({ steps, isEditing, values, saving, fallback, startAt }: Options<S>) {
  const summary = steps[steps.length - 1];
  const visit = isEditing && startAt && startAt !== summary && steps.includes(startAt) ? startAt : null;
  const [step, setStep] = useState<S>(visit ?? (isEditing ? summary : steps[0]));
  // Where to return to from a step that was opened on its own, the nearest last
  const [returnPath, setReturnPath] = useState<S[]>(visit ? [summary] : []);
  const { fadeAnim, slideAnim, animateTransition } = useStepAnimation();

  const current = JSON.stringify(values);
  const [initial] = useState(current);
  useFormExitConfirmation(!saving && current !== initial);

  const index = steps.indexOf(step);
  const isVisit = returnPath.length > 0;
  const isStart = !isVisit && (isEditing || index === 0);

  function show(direction: 'forward' | 'back', next: S, path: S[]) {
    animateTransition(direction, () => {
      setStep(next);
      setReturnPath(path);
    });
  }

  function goBack() {
    if (isVisit) show('back', returnPath[returnPath.length - 1], returnPath.slice(0, -1));
    else if (isStart) exitScreen(fallback);
    else show('back', steps[index - 1], []);
  }

  function goNext() {
    if (isVisit) goBack();
    else if (steps[index + 1]) show('forward', steps[index + 1], []);
  }

  return {
    step,
    index,
    stepCount: steps.length,
    isSummary: step === summary,
    /** On a step that was opened on its own, and returns to where it was opened from. */
    isVisit,
    /** Back leaves the form. */
    isStart,
    showsProgress: !isVisit && !isEditing,
    goBack,
    goNext,
    /** Leaves the form from any step (the X in the header, and Escape on a wide window). */
    close: () => exitScreen(fallback),
    openStep: (target: S) => show('forward', target, [...returnPath, step]),
    /** On a visit: goes on to another step that the answer turned out to need, then back as before. */
    continueTo: (target: S) => show('forward', target, returnPath),
    fadeAnim,
    slideAnim,
  };
}

export type StepForm = Omit<ReturnType<typeof useStepForm>, 'openStep' | 'continueTo' | 'step'> & { step: string };
