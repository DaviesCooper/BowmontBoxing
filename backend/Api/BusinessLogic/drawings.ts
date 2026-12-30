import { PNG } from 'pngjs';

const PREFIX = 'data:image/png;base64,';
const MAX_LENGTH = 200_000;
const MAX_WIDTH = 3000;
const MAX_HEIGHT = 1200;

/**
 * Check a drawing from the browser, and make a clean copy of it. Null if it is not a
 * PNG, is damaged or too large, or has nothing drawn on it.
 */
export function readDrawing(dataUrl: string): string | null {
  if (!dataUrl.startsWith(PREFIX) || dataUrl.length > MAX_LENGTH) return null;
  try {
    const file = Buffer.from(dataUrl.slice(PREFIX.length), 'base64');
    // The size is at the start of the file. Check it first, because a small file can
    // claim to be an image that fills the memory.
    if (file.readUInt32BE(16) > MAX_WIDTH || file.readUInt32BE(20) > MAX_HEIGHT) return null;
    const image = PNG.sync.read(file);
    const hasInk = image.data.some((value, index) => index % 4 === 3 && value > 0);
    return hasInk ? PREFIX + PNG.sync.write(image).toString('base64') : null;
  } catch {
    return null;
  }
}
