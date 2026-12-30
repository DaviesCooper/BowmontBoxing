import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { postAccount } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Field, Message, SsoButtons } from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

export function SignUpPage() {
  const { session } = useAccount();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    const email = String(form.get('email'));
    await postAccount('sign-up', { email });
    setSentTo(email);
  });

  if (session.account) return <Navigate to="/account" replace />;

  return (
    <AccountPageFrame title="Create an account">
      {sentTo ? (
        <Message>
          Check your inbox. We sent {sentTo} a link to choose a password and finish your account.
        </Message>
      ) : (
        <>
          {error && <Message isError>{error}</Message>}
          {session.ssoProviders.length > 0 && (
            <>
              <SsoButtons providers={session.ssoProviders} />
              <p className="sso-buttons__divider">or use your email</p>
            </>
          )}
          <form className="account-form" onSubmit={onSubmit}>
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              hint="We’ll email you a link to choose a password."
            />
            <button className="button button--primary" disabled={isBusy}>
              Email me a link
            </button>
          </form>
        </>
      )}
      <p className="account-page__links">
        <Link to="/login">I already have an account</Link>
      </p>
    </AccountPageFrame>
  );
}
