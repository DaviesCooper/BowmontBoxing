import { buffer } from 'node:stream/consumers';
import { ZipFile } from 'yazl';
import { WAIVER, type WaiverBlock } from '../../Configuration/waiver.js';
import type { SqlServerClient } from '../../Database/SqlServerClient.js';
import type { WaiverSignatureTable, WaiverSigner } from '../../Database/Tables/WaiverTables.js';
import type { StorageClient } from '../../Storage/StorageClient.js';
import { log } from '../../Utils/loggingHelpers.js';
import type { WaiverRepository } from '../DataAccess/WaiverRepository.js';
import type { Account } from './AccountService.js';
import { readDrawing } from './drawings.js';
import { requireAdmin } from './permissions.js';
import { ServiceError } from './ServiceError.js';
import { createWaiverPdf } from './waiverPdf.js';
import { isValidSignature, signerFor } from './waiverRules.js';

/** A part of a signed waiver. The value is what they typed, or their drawing as a PNG data URL. */
export type FilledBlock = WaiverBlock & { value?: string };

export interface SignedWaiver {
  id: number;
  title: string;
  blocks: FilledBlock[];
  memberName: string;
  signedName: string;
  signedBy: WaiverSigner;
  signedAt: Date;
  /** False if the person has to sign again. */
  isValid: boolean;
}

export interface WaiverToSign {
  version: string;
  title: string;
  blocks: WaiverBlock[];
  signedBy: WaiverSigner;
  /** Who has to sign: the member, or their guardian. */
  signerName: string;
}

export function describeSignature(
  account: { dateOfBirth: string | null },
  signature: WaiverSignatureTable | null,
): SignedWaiver | null {
  if (!signature) return null;
  const { id, title, memberName, signedName, signedBy, signedAt } = signature;
  const isValid = isValidSignature(account, signature);
  const blocks = JSON.parse(signature.blocks) as FilledBlock[];
  return { id, title, blocks, memberName, signedName, signedBy, signedAt, isValid };
}

const MAX_ANSWER_LENGTH = 500;
/** How many files are fetched at once for a zip. */
const FILES_AT_ONCE = 10;

/** Where someone's signed waivers are in storage. */
export const waiverFolder = (accountId: number) => `waivers/${accountId}/`;
const fileOf = (signature: { id: number; accountId: number }) =>
  `${waiverFolder(signature.accountId)}${signature.id}.pdf`;

/** What a person sees as the name of a waiver they download. */
function downloadName(signature: { memberName: string; signedAt: Date }): string {
  const name = signature.memberName.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-');
  const day = signature.signedAt.toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  return `${name} - waiver ${day}`;
}

/** The waiver with someone's answers in it. Refuses one that is not filled in completely. */
function fillIn(blocks: WaiverBlock[], values: Record<string, string>): FilledBlock[] {
  return blocks.map((block) => {
    if (block.type === 'text') return block;
    const value = (Object.hasOwn(values, block.id) ? values[block.id]! : '').trim();
    if (block.type === 'field') {
      if (!value || value.length > MAX_ANSWER_LENGTH) throw new ServiceError('waiverIncomplete');
      return { ...block, value };
    }
    const drawing = readDrawing(value);
    if (!drawing) throw new ServiceError('waiverIncomplete');
    return { ...block, value: drawing };
  });
}

/** Showing and signing the waiver. */
export class WaiverService {
  constructor(
    private readonly database: SqlServerClient,
    private readonly waivers: WaiverRepository,
    private readonly storage: StorageClient,
  ) {}

  /** The waiver to sign, and the one the person signed last, if any. */
  async show(actor: Account): Promise<{ toSign: WaiverToSign; signed: SignedWaiver | null }> {
    const toSign = this.waiverFor(actor);
    const signature = await this.database.transaction((manager) =>
      this.waivers.findLatest(manager, actor.id),
    );
    return { toSign, signed: describeSignature(actor.details, signature) };
  }

  async sign(actor: Account, input: { version: string; values: Record<string, string> }): Promise<void> {
    const { version, title, blocks, signedBy, signerName } = this.waiverFor(actor);
    // The wording may have changed while the page was open.
    if (input.version !== version) throw new ServiceError('waiverChanged');
    const filledIn = fillIn(blocks, input.values);
    if (actor.hasSignedWaiver) return;
    const signature = {
      accountId: actor.id,
      version,
      title,
      memberName: actor.fullName!,
      signedName: signerName,
      signedBy,
      signedAt: new Date(),
    };
    // The file is saved before this commits, so nobody counts as signed without one.
    await this.database.transaction(async (manager) => {
      const id = await this.waivers.add(manager, { ...signature, blocks: JSON.stringify(filledIn) });
      const pdf = await createWaiverPdf({ ...signature, id, blocks: filledIn });
      await this.storage.upload(fileOf({ id, accountId: actor.id }), pdf, 'application/pdf');
    });
    log.info('Waiver signed', { accountId: actor.id, version, signedBy });
  }

  /** The PDF of a signed waiver. People can get their own, and admins everyone's. */
  async download(actor: Account, signatureId: number): Promise<{ name: string; content: Buffer }> {
    const signature = await this.database.transaction((manager) =>
      this.waivers.findById(manager, signatureId),
    );
    if (signature?.accountId !== actor.id) requireAdmin(actor);
    const content = signature && (await this.storage.download(fileOf(signature)));
    if (!content) throw new ServiceError('noWaiverFile');
    return { name: `${downloadName(signature)}.pdf`, content };
  }

  /** A zip with the PDF that each of these people signed last. Leaves out those who never signed. */
  async zip(actor: Account, accountIds: number[]): Promise<{ count: number; content: Buffer }> {
    requireAdmin(actor);
    const chosen = new Set(accountIds);
    const latest = await this.database.transaction((manager) => this.waivers.listLatest(manager));
    const signatures = [...latest.values()].filter(({ accountId }) => chosen.has(accountId));

    const zip = new ZipFile();
    const names = new Set<string>();
    for (let start = 0; start < signatures.length; start += FILES_AT_ONCE) {
      const batch = signatures.slice(start, start + FILES_AT_ONCE);
      const files = await Promise.all(batch.map((item) => this.storage.download(fileOf(item))));
      for (const [index, content] of files.entries()) {
        const signature = batch[index]!;
        if (!content) {
          log.warn('Waiver file missing', { signatureId: signature.id });
          continue;
        }
        // Two people can have the same name.
        const name = downloadName(signature);
        const uniqueName = names.has(name.toLowerCase()) ? `${name} (${signature.id})` : name;
        names.add(uniqueName.toLowerCase());
        zip.addBuffer(content, `${uniqueName}.pdf`, { mtime: signature.signedAt });
      }
    }
    if (names.size === 0) throw new ServiceError('noWaiverFile');
    zip.end();
    log.info('Waivers downloaded', { downloadedBy: actor.id, count: names.size });
    return { count: names.size, content: await buffer(zip.outputStream) };
  }

  private waiverFor(actor: Account): WaiverToSign {
    if (!actor.hasDetails) throw new ServiceError('detailsRequired');
    const signedBy = signerFor(actor.details.dateOfBirth!);
    const signerName = signedBy === 'guardian' ? actor.details.guardianName! : actor.fullName!;
    return { ...WAIVER, signedBy, signerName };
  }
}
