import { useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { messageFor, postAccount, PROVIDER_NAMES } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Field, Message, SsoButtons } from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

export function AccountPage() {
  const { status, session, refresh } = useAccount();
  const [params] = useSearchParams();
  const problem = params.get('problem');
  const signOut = useSubmit(async () => {
    await postAccount('sign-out');
    await refresh();
  });

  const { account } = session;
  if (status === 'ready' && !account) return <Navigate to="/login" replace />;

  const canConnect = session.ssoProviders.filter(
    (provider) => !account?.ssoProviders.includes(provider),
  );
  const signInMethods = [
    ...(account?.hasPassword ? ['Password'] : []),
    ...(account?.ssoProviders.map((provider) => PROVIDER_NAMES[provider]) ?? []),
  ];

  return (
    <AccountPageFrame title="Your account">
      {account && (
        <>
          {(problem || signOut.error) && (
            <Message isError>{signOut.error ?? messageFor(problem!)}</Message>
          )}
          <dl className="account-details">
            <dt>Name</dt>
            <dd>{account.fullName ?? 'Not set'}</dd>
            <dt>Email</dt>
            <dd>{account.email}</dd>
            <dt>Admin</dt>
            <dd>{account.isAdmin ? 'Yes' : 'No'}</dd>
            <dt>Sign in with</dt>
            <dd>{signInMethods.join(', ')}</dd>
          </dl>
          {canConnect.length > 0 && (
            <>
              <p className="account-page__hint">Add another way to sign in to this account:</p>
              <SsoButtons providers={canConnect} isConnecting />
            </>
          )}
          <p className="account-page__links">
            <Link to="/forgot-password">
              {account.hasPassword ? 'Change your password' : 'Add a password'}
            </Link>
          </p>
          <form className="account-page__section" onSubmit={signOut.onSubmit}>
            <button className="button button--secondary" disabled={signOut.isBusy}>
              Sign out
            </button>
          </form>
          {account.isAdmin && <InviteForm />}
        </>
      )}
    </AccountPageFrame>
  );
}

function InviteForm() {
  const form = useRef<HTMLFormElement>(null);
  const [invited, setInvited] = useState<string | null>(null);
  const { isBusy, error, onSubmit } = useSubmit(async (data) => {
    setInvited(null);
    const email = String(data.get('email'));
    await postAccount('invites', { email, fullName: data.get('fullName') });
    setInvited(email);
    form.current?.reset();
  });

  return (
    <section className="account-page__section" aria-labelledby="invite-heading">
      <h2 id="invite-heading" className="account-page__title">
        Create an account for someone
      </h2>
      <p className="account-page__hint">
        They’ll get an email with a link to choose a password. It works for 7 days.
      </p>
      {error && <Message isError>{error}</Message>}
      {invited && <Message>Invite sent to {invited}.</Message>}
      <form ref={form} className="account-form" onSubmit={onSubmit}>
        <Field label="Their name" name="fullName" autoComplete="off" maxLength={100} />
        <Field label="Their email" name="email" type="email" autoComplete="off" maxLength={254} />
        <button className="button button--primary" disabled={isBusy}>
          Send invite
        </button>
      </form>
    </section>
  );
}
