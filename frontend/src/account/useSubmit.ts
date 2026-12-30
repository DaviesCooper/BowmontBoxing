import { type FormEvent, useState } from 'react';

/** Run a form: one submit at a time, with the error to show if it fails. */
export function useSubmit(action: (form: FormData) => Promise<void>) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    setIsBusy(true);
    setError(null);
    try {
      await action(new FormData(event.currentTarget));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  }

  return { isBusy, error, onSubmit };
}
