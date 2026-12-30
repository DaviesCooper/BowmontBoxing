import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { messageFor, postAccount, PROVIDER_NAMES, ROLE_NAMES } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Message, SsoButtons } from '../account/AccountParts';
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
            <dt>Role</dt>
            <dd>{ROLE_NAMES[account.role]}</dd>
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
        </>
      )}
    </AccountPageFrame>
  );
}
