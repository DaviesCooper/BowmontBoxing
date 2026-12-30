import { callApi } from './accountApi';

/** Save a file from the server, under the name the server gives it. */
export async function downloadFile(
  path: string,
  fallbackName: string,
  options?: { method: string; body: object },
): Promise<Response> {
  const response = await callApi(path, options);
  const disposition = response.headers.get('Content-Disposition') ?? '';
  // Names with accents come in their own, encoded form.
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename="([^"]+)"/i.exec(disposition)?.[1];
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = encoded ? decodeURIComponent(encoded) : (plain ?? fallbackName);
  link.click();
  // Not at once, because some browsers have not started reading the file yet.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return response;
}
