import { useState } from 'react';
import { Link } from 'react-router-dom';
import { postAccount } from '../account/accountApi';
import { AccountPageFrame, Field, Message } from '../account/AccountParts';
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
          <form className="account-form" onSubmit={onSubmit}>
            <Field label="Email" name="email" type="email" autoComplete="username" />
            <button className="button button--primary" disabled={isBusy}>
              Email me a link
            </button>
          </form>
        </>
      )}
      <p className="account-page__links">
        <Link to="/login">Back to sign in</Link>
      </p>
    </AccountPageFrame>
  );
}
