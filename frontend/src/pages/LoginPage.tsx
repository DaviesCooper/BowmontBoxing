import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { messageFor, postAccount } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Field, Message, SsoButtons } from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

export function LoginPage() {
  const { session, refresh } = useAccount();
  const [params] = useSearchParams();
  const problem = params.get('problem');
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    await postAccount('sign-in', { email: form.get('email'), password: form.get('password') });
    await refresh();
  });

  if (session.account) return <Navigate to="/account" replace />;

  return (
    <AccountPageFrame title="Sign in">
      {params.get('notice') === 'confirmEmail' && (
        <Message>
          Almost there. We emailed you a link to confirm your address. Open it, then sign in with
          Microsoft again.
        </Message>
      )}
      {(error || problem) && <Message isError>{error ?? messageFor(problem!)}</Message>}
      {session.ssoProviders.length > 0 && (
        <>
          <SsoButtons providers={session.ssoProviders} />
          <p className="sso-buttons__divider">or use your email</p>
        </>
      )}
      <form className="account-form" onSubmit={onSubmit}>
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
        />
        <button className="button button--primary" disabled={isBusy}>
          Sign in
        </button>
      </form>
      <p className="account-page__links">
        <Link to="/forgot-password">Forgot password</Link>
        <Link to="/sign-up">Create an account</Link>
      </p>
    </AccountPageFrame>
  );
}
