import { useState } from 'react';
import { Link } from 'react-router-dom';
import { postAccount } from '../account/accountApi';
import { AccountPageFrame, Message } from '../account/AccountParts';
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
        <form className="account-form" onSubmit={onSubmit}>
          <p className="account-page__hint">
            Only confirm if you just signed in to Bowmont Boxing Club with Microsoft.
          </p>
          <button className="button button--primary" disabled={isBusy}>
            Confirm my email
          </button>
        </form>
      )}
      {!token && <Message isError>This link is incomplete. Open it from the email again.</Message>}
      <p className="account-page__links">
        <Link to="/login">Go to sign in</Link>
      </p>
    </AccountPageFrame>
  );
}
