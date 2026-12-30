import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import type { FilledBlock } from './WaiverService.js';

// PDF's built-in fonts lack most accented letters, which people have in their names.
const fonts = createRequire(import.meta.url);
const REGULAR = fonts.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
const BOLD = fonts.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');

const MARGIN = 60;
const INITIALS_SIZE = { width: 90, height: 45 };
const SIGNATURE_SIZE = { width: 260, height: 80 };
const GAP = 24;

export interface WaiverPdfInput {
  id: number;
  title: string;
  version: string;
  blocks: FilledBlock[];
  memberName: string;
  signedName: string;
  signedBy: 'self' | 'guardian';
  signedAt: Date;
}

/** The signed waiver as a PDF, with the answers, initials and signatures on it. */
export async function createWaiverPdf(waiver: WaiverPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'LETTER',
    margin: MARGIN,
    info: { Title: `${waiver.title}: ${waiver.memberName}`, CreationDate: waiver.signedAt },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const width = doc.page.width - 2 * MARGIN;
  /** Start a new page if something this high does not fit on this one. */
  const makeRoom = (height: number) => {
    if (doc.y + height > doc.page.height - MARGIN) doc.addPage();
  };
  const caption = (text: string, x = MARGIN) =>
    doc.font(REGULAR).fontSize(8).fillColor('#555').text(text, x, doc.y, { width }).fillColor('#000');
  const line = (x: number, y: number, length: number) =>
    doc.moveTo(x, y).lineTo(x + length, y).lineWidth(0.5).stroke();

  doc.font(BOLD).fontSize(16).text(waiver.title).moveDown();
  for (const block of waiver.blocks) {
    doc.font(REGULAR).fontSize(10.5);
    if (block.type === 'text') {
      doc.text(block.text, MARGIN, doc.y, { width });
    } else if (block.type === 'field') {
      makeRoom(doc.heightOfString(block.value!, { width }) + 20);
      caption(block.label);
      doc.fontSize(10.5).text(block.value!, { width });
      line(MARGIN, doc.y + 1, width);
    } else if (block.type === 'initials') {
      const textWidth = width - INITIALS_SIZE.width - GAP;
      const textHeight = doc.heightOfString(block.text, { width: textWidth });
      makeRoom(Math.min(Math.max(textHeight, INITIALS_SIZE.height), doc.page.height - 2 * MARGIN));
      const top = doc.y;
      const x = MARGIN + textWidth + GAP;
      doc.image(dataOf(block.value!), x, top, { fit: [INITIALS_SIZE.width, INITIALS_SIZE.height] });
      line(x, top + INITIALS_SIZE.height, INITIALS_SIZE.width);
      doc.text(block.text, MARGIN, top, { width: textWidth });
      // A clause longer than a page has moved on to the next one, so its own end counts.
      if (doc.y >= top) doc.y = Math.max(doc.y, top + INITIALS_SIZE.height);
    } else {
      makeRoom(SIGNATURE_SIZE.height + 30);
      const top = doc.y;
      doc.image(dataOf(block.value!), MARGIN, top, {
        fit: [SIGNATURE_SIZE.width, SIGNATURE_SIZE.height],
      });
      doc.y = top + SIGNATURE_SIZE.height;
      line(MARGIN, doc.y, SIGNATURE_SIZE.width);
      doc.y += 3;
      caption(`${block.label} of ${waiver.signedName}`);
    }
    doc.moveDown();
  }

  const signedAt = waiver.signedAt.toLocaleString('en-CA', {
    dateStyle: 'long',
    timeStyle: 'long',
    timeZone: 'America/Edmonton',
  });
  const signer =
    waiver.signedBy === 'guardian'
      ? `${waiver.signedName}, parent or guardian of ${waiver.memberName}`
      : waiver.signedName;
  makeRoom(50);
  caption(`Member: ${waiver.memberName}`);
  caption(`Signed online by ${signer}, on ${signedAt}`);
  caption(`Waiver version ${waiver.version}, record ${waiver.id}`);
  doc.end();
  return finished;
}

function dataOf(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}
