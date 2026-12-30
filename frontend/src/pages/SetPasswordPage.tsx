import { Link, useNavigate } from 'react-router-dom';
import { postAccount } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Field, Message } from '../account/AccountParts';
import { useLinkParams } from '../account/useLinkParams';
import { useSubmit } from '../account/useSubmit';

/** Where the links for signing up, invites and forgotten passwords all lead. */
export function SetPasswordPage() {
  const { refresh } = useAccount();
  const navigate = useNavigate();
  const link = useLinkParams();
  const token = link.get('token');
  const { isBusy, error, onSubmit } = useSubmit(async (form) => {
    await postAccount('password', {
      token,
      password: form.get('password'),
      fullName: form.get('fullName') ?? undefined,
    });
    await refresh();
    navigate('/account', { replace: true });
  });

  return (
    <AccountPageFrame title="Choose a password">
      {error && <Message isError>{error}</Message>}
      {token ? (
        <form className="account-form" onSubmit={onSubmit}>
          {link.has('name') && (
            <Field label="Your name" name="fullName" autoComplete="name" maxLength={100} />
          )}
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            hint="At least 12 characters. A few random words work well."
          />
          <button className="button button--primary" disabled={isBusy}>
            Save and sign in
          </button>
        </form>
      ) : (
        <Message isError>This link is incomplete. Open it from the email again.</Message>
      )}
      <p className="account-page__links">
        <Link to="/forgot-password">Get a new link</Link>
      </p>
    </AccountPageFrame>
  );
}
