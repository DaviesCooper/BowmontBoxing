import { BlobServiceClient, RestError } from '@azure/storage-blob';
import { ApiConfig } from '../Configuration/ApiConfig.js';

/** Private files in Azure Blob Storage. Only the backend can read them. */
export class StorageClient {
  private readonly container;
  private ready: Promise<unknown> | null = null;

  constructor({ CONNECTION_STRING, CONTAINER } = ApiConfig.StorageConfig) {
    this.container = BlobServiceClient.fromConnectionString(CONNECTION_STRING, {
      retryOptions: { maxTries: 3, tryTimeoutInMs: 15_000, maxRetryDelayInMs: 2_000 },
    }).getContainerClient(CONTAINER);
  }

  async upload(name: string, content: Buffer, contentType: string): Promise<void> {
    // Creates the container the first time, and tries again later if that failed.
    this.ready ??= this.container.createIfNotExists();
    await this.ready.catch((error) => {
      this.ready = null;
      throw error;
    });
    await this.container
      .getBlockBlobClient(name)
      .uploadData(content, { blobHTTPHeaders: { blobContentType: contentType } });
  }

  /** The content of a file, or null if there is no such file. */
  async download(name: string): Promise<Buffer | null> {
    try {
      return await this.container.getBlobClient(name).downloadToBuffer();
    } catch (error) {
      if (error instanceof RestError && error.statusCode === 404) return null;
      throw error;
    }
  }

  /** Delete every file whose name starts with this. */
  async deleteAll(prefix: string): Promise<void> {
    try {
      for await (const { name } of this.container.listBlobsFlat({ prefix })) {
        await this.container.deleteBlob(name);
      }
    } catch (error) {
      if (!(error instanceof RestError && error.statusCode === 404)) throw error;
    }
  }
}
