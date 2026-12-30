import CloseIcon from '@mui/icons-material/Close';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type ReactNode, useEffect, useState } from 'react';
import { PROVIDER_NAMES, ROLE_NAMES } from '../account/accountApi';
import { Hint, Message } from '../account/AccountParts';
import { DetailsList } from '../account/DetailsList';
import { InfoList } from '../account/InfoList';
import { SignedWaiverView } from '../account/SignedWaiverView';
import { WaiverDownload } from '../account/WaiverDownload';
import { DeleteUsersDialog } from './DeleteUsersDialog';
import { StatusChip } from './StatusChip';
import { fetchUser, nameOf, todoOf, type User, type UserSummary } from './usersApi';

/** Everything about one user, over the table. */
export function UserDialog({
  summary,
  onClose,
  onDeleted,
}: {
  summary: UserSummary;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const todo = todoOf(summary);
  const isPhone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'), { noSsr: true });

  useEffect(() => {
    fetchUser(summary.id).then(setUser, (failure: Error) => setError(failure.message));
  }, [summary.id]);

  if (isDeleting) {
    return (
      <DeleteUsersDialog users={[summary]} onClose={() => setIsDeleting(false)} onDeleted={onDeleted} />
    );
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      fullScreen={isPhone}
      aria-labelledby="user-heading"
      onClose={onClose}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', pr: 2 }}>
        <DialogTitle id="user-heading" sx={{ overflowWrap: 'anywhere' }}>
          {nameOf(summary)}
        </DialogTitle>
        <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }}>
          {todo.map((label) => (
            <StatusChip key={label} label={label} isDone={false} />
          ))}
          {todo.length === 0 && <StatusChip label="Ready" isDone />}
        </Stack>
        <IconButton aria-label="Close" onClick={onClose} sx={{ ml: 'auto !important' }}>
          <CloseIcon />
        </IconButton>
      </Stack>
      <DialogContent dividers>
        {error && <Message isError>{error}</Message>}
        {!user && !error && <CircularProgress aria-label="Loading" />}
        {user && <UserDetails user={user} />}
      </DialogContent>
      <DialogActions>
        {summary.role === 'admin' ? (
          <Hint>Admins can’t be changed or deleted here.</Hint>
        ) : (
          <Button color="error" onClick={() => setIsDeleting(true)}>
            Delete account
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

function UserDetails({ user }: { user: User }) {
  const signInMethods = [
    ...(user.hasPassword ? ['Password'] : []),
    ...user.ssoProviders.map((provider) => PROVIDER_NAMES[provider]),
  ];
  return (
    <Stack spacing={2.5} divider={<Divider />}>
      <Section title="Personal details">
        <DetailsList details={user.details} />
      </Section>
      <Section title="Waiver">
        {user.waiver ? <SignedWaiverView waiver={user.waiver} /> : <Hint>Not signed yet.</Hint>}
        {user.earlierWaivers.map(({ id, title, signedAt }) => (
          <WaiverDownload
            key={id}
            id={id}
            label={`Earlier: ${title}, ${new Date(signedAt).toLocaleDateString('en-CA')}`}
          />
        ))}
      </Section>
      <Section title="Account">
        <InfoList
          items={{
            Email: (
              <>
                <Link href={`mailto:${user.email}`}>{user.email}</Link>
                {!user.isConfirmed && ' (not confirmed)'}
              </>
            ),
            Role: ROLE_NAMES[user.role],
            'Signs in with': signInMethods.join(', ') || 'Nothing yet',
            Joined: new Date(user.createdAt).toLocaleDateString('en-CA', { dateStyle: 'long' }),
          }}
        />
      </Section>
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <Typography variant="h3" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </section>
  );
}
