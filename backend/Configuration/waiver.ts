/** One part of the waiver, from top to bottom. Each `id` must be different. */
export type WaiverBlock =
  | { type: 'text'; text: string }
  /** A blank to fill in. */
  | { type: 'field'; id: string; label: string }
  /** A clause to draw one's initials next to. */
  | { type: 'initials'; id: string; text: string }
  | { type: 'signature'; id: string; label: string };

/**
 * The waiver that everyone must sign before they can use their account. Everything in it
 * must be filled in.
 *
 * TODO: this is a placeholder with no legal value. Replace it with the club's real waiver
 * before going live.
 *
 * Change `version` whenever anything here changes: everyone then has to sign again. What
 * people signed before stays in the database as it was.
 */
export const WAIVER: { version: string; title: string; blocks: WaiverBlock[] } = {
  version: 'placeholder-2',
  title: 'Waiver (placeholder)',
  blocks: [
    {
      type: 'text',
      text: 'THIS IS PLACEHOLDER TEXT. It is not a real waiver and has no legal effect. The club’s real waiver will replace it, and everyone will then be asked to sign that one.',
    },
    { type: 'field', id: 'example1', label: 'Example blank 1' },
    { type: 'field', id: 'example2', label: 'Example blank 2' },
    {
      type: 'initials',
      id: 'risks',
      text: 'The first example clause to initial. The real waiver will describe the risks of boxing and of training at the club.',
    },
    {
      type: 'initials',
      id: 'agreement',
      text: 'The second example clause to initial. The real waiver will say what the member agrees to, and what the club is and is not responsible for.',
    },
    { type: 'signature', id: 'signature', label: 'Signature' },
  ],
};
