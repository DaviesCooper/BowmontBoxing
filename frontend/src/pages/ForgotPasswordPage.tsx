import { useState } from 'react';
import { postAccount } from '../account/accountApi';
import {
  AccountPageFrame,
  Field,
  Form,
  Message,
  PageLinks,
  SubmitButton,
} from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    const email = String(form.get('email'));
    await postAccount('password-reset', { email });
    setSentTo(email);
  });

  return (
    <AccountPageFrame title="Choose a new password">
      {sentTo ? (
        <Message>
          If {sentTo} has an account, a link to choose a new password is on its way.
        </Message>
      ) : (
        <>
          {error && <Message isError>{error}</Message>}
          <Form onSubmit={onSubmit}>
            <Field label="Email" name="email" type="email" autoComplete="username" />
            <SubmitButton isBusy={isBusy}>Email me a link</SubmitButton>
          </Form>
        </>
      )}
      <PageLinks links={{ 'Back to sign in': '/login' }} />
    </AccountPageFrame>
  );
}
