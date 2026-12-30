import { useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { canManage, postAccount } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Field, Message } from '../account/AccountParts';
import { useSubmit } from '../account/useSubmit';

/** What staff and admins can do. The server checks their role, whatever this page shows. */
export function ManagePage() {
  const { status, session } = useAccount();
  const { account } = session;
  if (status === 'ready' && !account) return <Navigate to="/login" replace />;

  return (
    <AccountPageFrame title="Manage">
      {canManage(account) ? <InviteForm /> : <Message isError>Only staff can use this page.</Message>}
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
    <section aria-labelledby="invite-heading">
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
