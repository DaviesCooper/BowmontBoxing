import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { postAccount } from '../account/accountApi';
import { Field, Form, Hint, Message, SubmitButton } from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

/** Create an account for someone else. For staff and admins. */
export function InvitePanel() {
  const [invited, setInvited] = useState<string | null>(null);
  const [inviteCount, setInviteCount] = useState(0);
  const { isBusy, error, onSubmit } = useSubmit(async (data) => {
    setInvited(null);
    const email = String(data.get('email'));
    await postAccount('invites', { email, fullName: data.get('fullName') });
    setInvited(email);
    setInviteCount((count) => count + 1);
  });

  return (
    <Box component="section" aria-labelledby="invite-heading" sx={{ maxWidth: '28rem' }}>
      <Typography id="invite-heading" variant="h2">
        Create an account for someone
      </Typography>
      <Hint>They’ll get an email with a link to choose a password. It works for 7 days.</Hint>
      <Box sx={{ mt: 2 }}>
        {error && <Message isError>{error}</Message>}
        {invited && <Message>Invite sent to {invited}.</Message>}
        {/* A new key empties the form after each invite. */}
        <Form key={inviteCount} onSubmit={onSubmit}>
          <Field label="Their name" name="fullName" autoComplete="off" maxLength={100} />
          <Field label="Their email" name="email" type="email" autoComplete="off" maxLength={254} />
          <SubmitButton isBusy={isBusy}>Send invite</SubmitButton>
        </Form>
      </Box>
    </Box>
  );
}
