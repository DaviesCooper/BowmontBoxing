import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useState } from 'react';
import { Hint, Message } from '../account/AccountParts';
import { deleteUsers, nameOf, type UserSummary } from './usersApi';

/** Asks before deleting people. Admins are left out, because nobody can delete them here. */
export function DeleteUsersDialog({
  users,
  onClose,
  onDeleted,
}: {
  users: UserSummary[];
  onClose: () => void;
  onDeleted: (ids: number[]) => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deletable = users.filter((user) => user.role !== 'admin');
  const accounts = deletable.length === 1 ? '1 account' : `${deletable.length} accounts`;

  async function remove() {
    setError(null);
    setIsDeleting(true);
    try {
      const ids = deletable.map((user) => user.id);
      await deleteUsers(ids);
      onDeleted(ids);
    } catch (failure) {
      setError(`Nobody was deleted. ${(failure as Error).message}`);
      setIsDeleting(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      aria-labelledby="delete-heading"
      onClose={() => !isDeleting && onClose()}
    >
      <DialogTitle id="delete-heading">
        {deletable.length > 0 ? `Delete ${accounts}?` : 'Admins can’t be deleted here'}
      </DialogTitle>
      {deletable.length > 0 && (
        <DialogContent>
          <Alert severity="warning">
            <AlertTitle>Their signed waivers will be deleted too</AlertTitle>
            The club will have no copy left, unless you download them first. Their details are also
            deleted, and they’re signed out. You can’t undo this.
          </Alert>
          <ul>
            {deletable.map((user) => (
              <li key={user.id}>{nameOf(user)}</li>
            ))}
          </ul>
          {deletable.length < users.length && <Hint>The admins you selected won’t be deleted.</Hint>}
          {error && <Message isError>{error}</Message>}
        </DialogContent>
      )}
      <DialogActions>
        <Button disabled={isDeleting} onClick={onClose}>
          Cancel
        </Button>
        {deletable.length > 0 && (
          <Button color="error" variant="contained" loading={isDeleting} onClick={() => void remove()}>
            Delete {accounts}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
