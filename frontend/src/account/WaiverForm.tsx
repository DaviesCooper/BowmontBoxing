import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import { useEffect, useState } from 'react';
import type { Account } from './accountApi';
import { useAccount } from './AccountContext';
import { Field, Form, Hint, Message, SubmitButton } from './AccountParts';
import { DrawingPad } from './DrawingPad';
import { useSubmit } from './useSubmit';
import { fetchWaiver, signWaiver, type WaiverToSign } from './waiver';
import { WaiverDocument } from './WaiverDocument';

/** Filling in and signing the waiver. Nobody can use their account before this is done. */
export function WaiverForm({ account, onEditDetails }: { account: Account; onEditDetails: () => void }) {
  const { refresh } = useAccount();
  const [waiver, setWaiver] = useState<WaiverToSign | null>(null);
  const [drawings, setDrawings] = useState<Record<string, string>>({});
  const [hasSignedBefore, setHasSignedBefore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    const { version, blocks } = waiver!;
    const isMissing = (type: string) =>
      blocks.some((block) => block.type === type && 'id' in block && !drawings[block.id]);
    if (isMissing('initials')) throw new Error('Draw your initials in every box that asks for them.');
    if (isMissing('signature')) throw new Error('Draw your signature.');
    await signWaiver(version, { ...(Object.fromEntries(form) as Record<string, string>), ...drawings });
    await refresh();
  });

  useEffect(() => {
    fetchWaiver().then(
      ({ toSign, signed }) => {
        setWaiver(toSign);
        setHasSignedBefore(signed !== null);
      },
      (failure: Error) => setLoadError(failure.message),
    );
  }, []);

  if (loadError) return <Message isError>{loadError}</Message>;
  if (!waiver) return <Hint>Loading…</Hint>;

  const isGuardian = waiver.signedBy === 'guardian';
  const draw = (id: string) => (drawing: string) => setDrawings((old) => ({ ...old, [id]: drawing }));
  return (
    <Form onSubmit={onSubmit}>
      <Hint>
        {hasSignedBefore
          ? 'The waiver needs a new signature before you can use your account.'
          : 'One last step: fill in and sign the club’s waiver.'}{' '}
        Draw with your finger, a pen or your mouse.
      </Hint>
      {isGuardian && (
        <Message>
          {account.fullName} is under 18, so {waiver.signerName}, their parent or guardian, must fill
          this in and sign it.
        </Message>
      )}
      <WaiverDocument
        title={waiver.title}
        blocks={waiver.blocks}
        renderBlank={(block) => {
          if (block.type === 'field') {
            return <Field label={block.label} name={block.id} autoComplete="off" maxLength={500} />;
          }
          return block.type === 'initials' ? (
            <DrawingPad label="Your initials" height={80} onChange={draw(block.id)} />
          ) : (
            <DrawingPad
              label={`${block.label} of ${waiver.signerName}`}
              height={180}
              onChange={draw(block.id)}
            />
          );
        }}
      />
      <FormControlLabel
        control={<Checkbox required />}
        label={
          isGuardian
            ? `I am ${account.fullName}’s parent or guardian. I have read this waiver and agree to it for them.`
            : 'I have read this waiver and agree to it.'
        }
        sx={{ '& .MuiFormControlLabel-asterisk': { display: 'none' } }}
      />
      {error && <Message isError>{error}</Message>}
      <Stack direction="row" spacing={1.5}>
        <SubmitButton isBusy={isBusy}>Sign waiver</SubmitButton>
        <Button onClick={onEditDetails}>Edit details</Button>
      </Stack>
    </Form>
  );
}
