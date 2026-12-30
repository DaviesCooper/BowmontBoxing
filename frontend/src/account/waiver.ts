import { callApi, postAccount } from './accountApi';

/** One part of the waiver, from top to bottom. The club writes them in the backend's Configuration/waiver.ts. */
export type WaiverBlock =
  | { type: 'text'; text: string }
  | { type: 'field'; id: string; label: string }
  | { type: 'initials'; id: string; text: string }
  | { type: 'signature'; id: string; label: string };

/** The value is what they typed, or their drawing as a PNG data URL. */
export type FilledBlock = WaiverBlock & { value?: string };

/** A waiver that someone signed, exactly as it was then. */
export interface SignedWaiver {
  id: number;
  title: string;
  blocks: FilledBlock[];
  memberName: string;
  signedName: string;
  signedBy: 'self' | 'guardian';
  signedAt: string;
  /** False if they have to sign again. */
  isValid: boolean;
}

export interface WaiverToSign {
  version: string;
  title: string;
  blocks: WaiverBlock[];
  signedBy: 'self' | 'guardian';
  /** Who has to sign: the member, or their guardian. */
  signerName: string;
}

export async function fetchWaiver(): Promise<{ toSign: WaiverToSign; signed: SignedWaiver | null }> {
  return (await callApi('account/waiver')).json();
}

export async function signWaiver(version: string, values: Record<string, string>): Promise<void> {
  await postAccount('waiver', { version, values, isAgreed: true });
}
