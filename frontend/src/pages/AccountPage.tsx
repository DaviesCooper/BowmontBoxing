import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { type ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { messageFor, postAccount, PROVIDER_NAMES, ROLE_NAMES } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Hint, Message, SsoButtons } from '../account/AccountParts';
import { DetailsForm } from '../account/DetailsForm';
import { DetailsList } from '../account/DetailsList';
import { InfoList } from '../account/InfoList';
import { SignedWaiverView } from '../account/SignedWaiverView';
import { useSubmit } from '../account/useSubmit';
import { fetchWaiver, type SignedWaiver } from '../account/waiver';
import { WaiverForm } from '../account/WaiverForm';

export function AccountPage() {
  const { status, session, refresh } = useAccount();
  const [params] = useSearchParams();
  const [isEditing, setIsEditing] = useState(false);
  const problem = params.get('problem');
  const signOut = useSubmit(async () => {
    await postAccount('sign-out');
    await refresh();
  });

  const { account } = session;
  if (status === 'ready' && !account) return <Navigate to="/login" replace />;
  if (!account) return <AccountPageFrame title="Your account">{null}</AccountPageFrame>;

  const signOutForm = (
    <form onSubmit={signOut.onSubmit}>
      <Button type="submit" variant="outlined" loading={signOut.isBusy}>
        Sign out
      </Button>
    </form>
  );
  const signOutError = signOut.error && <Message isError>{signOut.error}</Message>;

  if (!account.hasDetails || isEditing) {
    return (
      <AccountPageFrame title={account.hasDetails ? 'Your details' : 'Finish your account'}>
        {signOutError}
        <DetailsForm
          account={account}
          onDone={account.hasDetails ? () => setIsEditing(false) : undefined}
        />
        {!account.hasDetails && (
          <>
            <Divider sx={{ my: 4 }} />
            {signOutForm}
          </>
        )}
      </AccountPageFrame>
    );
  }

  if (!account.hasSignedWaiver) {
    return (
      <AccountPageFrame title="Sign the waiver" width="document">
        {signOutError}
        <WaiverForm account={account} onEditDetails={() => setIsEditing(true)} />
        <Divider sx={{ my: 4 }} />
        {signOutForm}
      </AccountPageFrame>
    );
  }

  const canConnect = session.ssoProviders.filter(
    (provider) => !account.ssoProviders.includes(provider),
  );
  const signInMethods = [
    ...(account.hasPassword ? ['Password'] : []),
    ...account.ssoProviders.map((provider) => PROVIDER_NAMES[provider]),
  ];
  return (
    <AccountPageFrame title="Your account" width="document">
      {problem && <Message isError>{messageFor(problem)}</Message>}
      {signOutError}
      <Stack spacing={4} divider={<Divider />}>
        <Section title="Your details">
          <InfoList
            items={{
              Name: account.fullName,
              Email: account.email,
              Role: ROLE_NAMES[account.role],
            }}
          />
          <DetailsList details={account.details} />
          <Button variant="outlined" sx={{ mt: 1 }} onClick={() => setIsEditing(true)}>
            Edit details
          </Button>
        </Section>
        <Section title="Waiver">
          <OwnWaiver />
        </Section>
        <Section title="Signing in">
          <InfoList items={{ 'Sign in with': signInMethods.join(', ') }} />
          <Button component={Link} to="/forgot-password" variant="outlined" sx={{ mt: 1 }}>
            {account.hasPassword ? 'Change your password' : 'Add a password'}
          </Button>
          {canConnect.length > 0 && (
            <Stack spacing={1.5} sx={{ mt: 3 }}>
              <Hint>Add another way to sign in to this account:</Hint>
              <SsoButtons providers={canConnect} isConnecting />
            </Stack>
          )}
        </Section>
        {signOutForm}
      </Stack>
    </AccountPageFrame>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <Typography variant="h2" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {children}
    </section>
  );
}

function OwnWaiver() {
  const [waiver, setWaiver] = useState<SignedWaiver | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchWaiver().then(
      ({ signed }) => setWaiver(signed),
      (failure: Error) => setError(failure.message),
    );
  }, []);

  if (error) return <Message isError>{error}</Message>;
  return waiver ? <SignedWaiverView waiver={waiver} /> : <Hint>Loading…</Hint>;
}
