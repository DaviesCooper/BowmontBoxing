import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  type AccountSummary,
  canManage,
  fetchAccounts,
  postAccount,
  ROLE_NAMES,
} from '../account/accountApi';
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
      {account?.role === 'admin' && <StaffList />}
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

/** Everyone with an account, for admins to choose who is staff. */
function StaffList() {
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAccounts().then(setAccounts, (failure: Error) => setError(failure.message));
  }, []);

  const replace = (changed: AccountSummary) =>
    setAccounts((all) => all && all.map((item) => (item.id === changed.id ? changed : item)));

  return (
    <section className="account-page__section" aria-labelledby="staff-heading">
      <h2 id="staff-heading" className="account-page__title">
        Choose who is staff
      </h2>
      <p className="account-page__hint">
        Staff can create accounts for other people. Someone you invite shows here once they’ve chosen
        a password.
      </p>
      {error && <Message isError>{error}</Message>}
      {!accounts && !error && <p className="account-page__hint">Loading…</p>}
      <ul className="staff-list">
        {accounts?.map((account) => (
          <StaffRow key={account.id} account={account} onChange={replace} />
        ))}
      </ul>
    </section>
  );
}

function StaffRow({
  account,
  onChange,
}: {
  account: AccountSummary;
  onChange: (changed: AccountSummary) => void;
}) {
  const isStaff = account.role === 'staff';
  const name = account.fullName ?? account.email;
  const { isBusy, error, onSubmit } = useSubmit(async () => {
    await postAccount('staff', { accountId: account.id, isStaff: !isStaff });
    onChange({ ...account, role: isStaff ? 'member' : 'staff' });
  });

  return (
    <li className="staff-list__row">
      <div className="staff-list__person">
        <strong>{name}</strong>
        <span>{account.email}</span>
        <span>{ROLE_NAMES[account.role]}</span>
      </div>
      {account.role !== 'admin' && (
        <form onSubmit={onSubmit}>
          <button
            className="staff-list__button"
            disabled={isBusy}
            aria-label={isStaff ? `Remove ${name} from staff` : `Make ${name} staff`}
          >
            {isStaff ? 'Remove staff' : 'Make staff'}
          </button>
        </form>
      )}
      {error && <Message isError>{error}</Message>}
    </li>
  );
}
