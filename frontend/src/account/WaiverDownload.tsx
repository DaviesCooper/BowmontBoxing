import FileDownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import Button from '@mui/material/Button';
import { useState } from 'react';
import { Message } from './AccountParts';
import { downloadFile } from './downloadFile';

export function WaiverDownload({ id, label }: { id: number; label: string }) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    setIsBusy(true);
    try {
      await downloadFile(`waivers/${id}`, 'waiver.pdf');
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div>
      <Button
        startIcon={<FileDownloadIcon />}
        loading={isBusy}
        loadingPosition="start"
        onClick={() => void download()}
      >
        {label}
      </Button>
      {error && <Message isError>{error}</Message>}
    </div>
  );
}
