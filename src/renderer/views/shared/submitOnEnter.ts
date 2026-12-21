import type { KeyboardEvent } from 'react';

/**
 * A form `onKeyDown` that submits on Enter in a text field. The dialogs' submit buttons sit in
 * the dialog footer, outside the form (linked by its `form` attribute), so Enter is handled here
 * rather than left to the browser's default-button lookup. `submit` decides whether it may run.
 */
export function submitOnEnter(submit: () => void) {
  return (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    submit();
  };
}
