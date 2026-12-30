import { useState } from 'react';
import { postAccount } from '../account/accountApi';
import {
  AccountPageFrame,
  Form,
  Hint,
  Message,
  PageLinks,
  SubmitButton,
} from '../account/AccountParts';
import { useLinkParams } from '../account/useLinkParams';
import { useSubmit } from '../account/useSubmit';

/** A button, because some email scanners open links and would use it up. */
export function ConfirmEmailPage() {
  const token = useLinkParams().get('token');
  const [isDone, setIsDone] = useState(false);
  const { isBusy, error, onSubmit } = useSubmit(async () => {
    await postAccount('confirm-email', { token });
    setIsDone(true);
  });

  return (
    <AccountPageFrame title="Confirm your email">
      {error && <Message isError>{error}</Message>}
      {isDone && <Message>Your email is confirmed. You can sign in with Microsoft now.</Message>}
      {!isDone && token && (
        <Form onSubmit={onSubmit}>
          <Hint>
            Only confirm if you just signed in to Bowmont Boxing Club with Microsoft.
          </Hint>
          <SubmitButton isBusy={isBusy}>Confirm my email</SubmitButton>
        </Form>
      )}
      {!token && <Message isError>This link is incomplete. Open it from the email again.</Message>}
      <PageLinks links={{ 'Go to sign in': '/login' }} />
    </AccountPageFrame>
  );
}
