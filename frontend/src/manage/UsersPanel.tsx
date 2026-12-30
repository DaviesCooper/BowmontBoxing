import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import type { Theme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { DataGrid, type GridColDef, type GridFilterModel } from '@mui/x-data-grid';
import { useEffect, useState } from 'react';
import { ROLE_NAMES } from '../account/accountApi';
import { Hint, Message } from '../account/AccountParts';
import { DeleteUsersDialog } from './DeleteUsersDialog';
import { exportUsers } from './exportUsers';
import { StatusChip } from './StatusChip';
import { UserDialog } from './UserDialog';
import { downloadWaivers, fetchUsers, nameOf, saveStaff, type UserSummary } from './usersApi';
import { UsersToolbar } from './UsersToolbar';

/** The filters that are one click away. The table's own filter panel has all the others. */
const QUICK_FILTERS: { label: string; field?: string; value?: string; includes: (user: UserSummary) => boolean }[] = [
  { label: 'Everyone', includes: () => true },
  { label: 'Members', field: 'role', value: ROLE_NAMES.member, includes: ({ role }) => role === 'member' },
  { label: 'Staff', field: 'role', value: ROLE_NAMES.staff, includes: ({ role }) => role === 'staff' },
  { label: 'Admins', field: 'role', value: ROLE_NAMES.admin, includes: ({ role }) => role === 'admin' },
  { label: 'Missing details', field: 'details', value: 'Missing', includes: (user) => !user.hasDetails },
  { label: 'No waiver', field: 'waiver', value: 'Not signed', includes: (user) => !user.waiverSignedAt },
  { label: 'Not confirmed', field: 'isConfirmed', value: 'No', includes: (user) => !user.isConfirmed },
];

const compareText = (a: string, b: string) => a.localeCompare(b, 'en-CA', { numeric: true });
const formatDay = (date: Date | null) => date?.toLocaleDateString('en-CA') ?? '';

/** Everyone with an account, for admins to look up, export, delete and make staff. */
export function UsersPanel() {
  const [users, setUsers] = useState<UserSummary[] | null>(null);
  const [filterModel, setFilterModel] = useState<GridFilterModel>({ items: [] });
  /** The ids of the people to export or delete. A search or a filter does not change them. */
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  /** What is not saved yet: whether each changed user, by id, should be staff. */
  const [changes, setChanges] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [opened, setOpened] = useState<UserSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isPhone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'), { noSsr: true });

  useEffect(() => {
    fetchUsers().then(setUsers, (failure: Error) => setError(failure.message));
  }, []);

  const isChanging = changes.size > 0;
  useEffect(() => {
    if (!isChanging) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isChanging]);

  function chooseStaff(user: UserSummary, isStaff: boolean) {
    setChanges((old) => {
      const next = new Map(old);
      if (isStaff === (user.role === 'staff')) next.delete(user.id);
      else next.set(user.id, isStaff);
      return next;
    });
  }

  async function save() {
    setError(null);
    setIsSaving(true);
    try {
      await saveStaff([...changes].map(([accountId, isStaff]) => ({ accountId, isStaff })));
      setUsers(
        (all) =>
          all?.map((user) => {
            const isStaff = changes.get(user.id);
            return isStaff === undefined ? user : { ...user, role: isStaff ? 'staff' : 'member' };
          }) ?? null,
      );
      setChanges(new Map());
      setNotice('Changes saved.');
    } catch (failure) {
      setError(`Nothing was saved. ${(failure as Error).message}`);
    } finally {
      setIsSaving(false);
    }
  }

  async function download(ids: number[]) {
    setError(null);
    setIsExporting(true);
    try {
      await exportUsers(ids);
    } catch (failure) {
      setError(`The file wasn’t made. ${(failure as Error).message}`);
    } finally {
      setIsExporting(false);
    }
  }

  async function zipWaivers(ids: number[]) {
    setError(null);
    setIsZipping(true);
    try {
      const count = await downloadWaivers(ids);
      const missing = ids.length - count;
      setNotice(
        `Downloaded ${count} ${count === 1 ? 'waiver' : 'waivers'}.` +
          (missing > 0 ? ` ${missing} of the people selected had none.` : ''),
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setIsZipping(false);
    }
  }

  async function copyEmails(ids: number[]) {
    setError(null);
    const emails = new Map(users?.map((user) => [user.id, user.email]));
    try {
      await navigator.clipboard.writeText(ids.map((id) => emails.get(id)).join(', '));
      setNotice(ids.length === 1 ? 'Copied 1 email.' : `Copied ${ids.length} emails.`);
    } catch {
      setError('Your browser didn’t allow copying.');
    }
  }

  function forget(deletedIds: number[]) {
    const deleted = new Set(deletedIds);
    setOpened(null);
    setIsDeleting(false);
    setUsers((all) => all?.filter((user) => !deleted.has(user.id)) ?? null);
    setChanges((old) => new Map([...old].filter(([id]) => !deleted.has(id))));
    setSelected((old) => new Set([...old].filter((id) => !deleted.has(id))));
    setNotice(deleted.size === 1 ? 'Deleted 1 account.' : `Deleted ${deleted.size} accounts.`);
  }

  /** The names of the people who would become staff, or stop being staff. */
  const namesOf = (isStaff: boolean) =>
    (users ?? [])
      .filter((user) => changes.get(user.id) === isStaff)
      .map(nameOf)
      .join(', ');

  const columns: GridColDef<UserSummary>[] = [
    {
      field: 'name',
      headerName: 'Name',
      flex: 1,
      minWidth: 150,
      hideable: false,
      valueGetter: (_, user) => user.fullName ?? '',
      renderCell: ({ row }) => row.fullName ?? <em>No name</em>,
      sortComparator: compareText,
    },
    { field: 'email', headerName: 'Email', flex: 1.3, minWidth: 190, sortComparator: compareText },
    {
      field: 'role',
      headerName: 'Role',
      width: 100,
      type: 'singleSelect',
      valueOptions: Object.values(ROLE_NAMES),
      valueGetter: (_, user) => ROLE_NAMES[user.role],
    },
    {
      field: 'details',
      headerName: 'Details',
      width: 115,
      type: 'singleSelect',
      valueOptions: ['Complete', 'Missing'],
      valueGetter: (_, user) => (user.hasDetails ? 'Complete' : 'Missing'),
      renderCell: ({ row, value }) => <StatusChip label={value} isDone={row.hasDetails} />,
    },
    {
      field: 'waiver',
      headerName: 'Waiver',
      width: 115,
      type: 'singleSelect',
      valueOptions: ['Signed', 'Not signed'],
      valueGetter: (_, user) => (user.waiverSignedAt ? 'Signed' : 'Not signed'),
      renderCell: ({ row, value }) => <StatusChip label={value} isDone={row.waiverSignedAt !== null} />,
    },
    {
      field: 'isConfirmed',
      headerName: 'Email confirmed',
      width: 140,
      type: 'singleSelect',
      valueOptions: ['Yes', 'No'],
      valueGetter: (_, user) => (user.isConfirmed ? 'Yes' : 'No'),
    },
    {
      field: 'waiverSignedAt',
      headerName: 'Waiver signed',
      width: 130,
      type: 'date',
      valueGetter: (_, user) => (user.waiverSignedAt ? new Date(user.waiverSignedAt) : null),
      valueFormatter: formatDay,
    },
    {
      field: 'createdAt',
      headerName: 'Joined',
      width: 115,
      type: 'date',
      valueGetter: (_, user) => new Date(user.createdAt),
      valueFormatter: formatDay,
    },
    {
      field: 'isStaff',
      headerName: 'Staff',
      width: 80,
      sortable: false,
      filterable: false,
      disableColumnMenu: true,
      // Otherwise the search would also look in this column's true and false.
      getApplyQuickFilterFn: () => null,
      valueGetter: (_, user) => changes.get(user.id) ?? user.role === 'staff',
      renderCell: ({ row, value }) =>
        row.role !== 'admin' &&
        row.isConfirmed && (
          <Switch
            checked={value}
            disabled={isSaving}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => chooseStaff(row, event.target.checked)}
            slotProps={{ input: { 'aria-label': `${nameOf(row)} is staff` } }}
          />
        ),
    },
  ];

  const [filter] = filterModel.items;
  return (
    <section aria-labelledby="users-heading">
      <Typography id="users-heading" variant="h2">
        Users
      </Typography>
      <Hint>Click a person to see everything about them. Staff can create accounts for others.</Hint>
      <Box sx={{ mt: 2 }}>{error && <Message isError>{error}</Message>}</Box>
      {(users || !error) && (
        <>
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', mb: 2 }}>
            {QUICK_FILTERS.map(({ label, field, value, includes }) => {
              const isActive = field ? filter?.field === field && filter.value === value : !filter;
              const count = users?.filter(includes).length;
              return (
                <Chip
                  key={label}
                  label={count === undefined ? label : `${label} (${count})`}
                  color={isActive ? 'primary' : 'default'}
                  variant={isActive ? 'filled' : 'outlined'}
                  aria-pressed={isActive}
                  onClick={() =>
                    setFilterModel((old) => ({
                      ...old,
                      items: field ? [{ id: 'quick', field, operator: 'is', value }] : [],
                    }))
                  }
                />
              );
            })}
          </Stack>
          <Box sx={{ height: 'min(46rem, 85vh)', minHeight: '28rem' }}>
            <DataGrid
              label="Users"
              rows={users ?? []}
              columns={columns}
              loading={!users}
              ignoreDiacritics
              checkboxSelection
              disableRowSelectionOnClick
              disableRowSelectionExcludeModel
              keepNonExistentRowsSelected
              rowSelectionModel={{ type: 'include', ids: new Set(selected) }}
              onRowSelectionModelChange={(model) => setSelected(model.ids as Set<number>)}
              onRowClick={({ row }) => setOpened(row)}
              onCellKeyDown={({ row, field }, event) => {
                if (event.key === 'Enter' && field === 'name') setOpened(row);
              }}
              filterModel={filterModel}
              onFilterModelChange={setFilterModel}
              pageSizeOptions={[25, 50, 100]}
              initialState={{
                pagination: { paginationModel: { pageSize: 50 } },
                sorting: { sortModel: [{ field: 'name', sort: 'asc' }] },
                columns: {
                  columnVisibilityModel: {
                    isConfirmed: false,
                    waiverSignedAt: false,
                    ...(isPhone && { email: false, role: false, details: false, createdAt: false }),
                  },
                },
              }}
              getRowClassName={({ id }) => (changes.has(id as number) ? 'is-changed' : '')}
              hideFooterSelectedRowCount
              showToolbar
              slots={{ toolbar: UsersToolbar }}
              slotProps={{
                toolbar: {
                  selected,
                  onSelectionChange: setSelected,
                  isExporting,
                  onExport: (ids) => void download(ids),
                  onCopyEmails: (ids) => void copyEmails(ids),
                  isZipping,
                  onDownloadWaivers: (ids) => void zipWaivers(ids),
                  onDelete: () => setIsDeleting(true),
                },
              }}
              sx={{
                bgcolor: 'background.paper',
                '& .MuiDataGrid-row': { cursor: 'pointer' },
                '& .is-changed': { bgcolor: 'rgba(255, 165, 0, 0.14)' },
              }}
            />
          </Box>
          {isChanging && (
            // Stays in view, because the changed rows may be scrolled or searched away.
            <Paper elevation={6} sx={{ position: 'sticky', bottom: 16, zIndex: 2, mt: 2, p: 2 }}>
              <Box sx={{ maxHeight: '6rem', overflowY: 'auto', overflowWrap: 'anywhere', mb: 1.5 }}>
                {namesOf(true) && <div>Make staff: {namesOf(true)}</div>}
                {namesOf(false) && <div>Remove from staff: {namesOf(false)}</div>}
              </Box>
              <Stack direction="row" spacing={1.5}>
                <Button variant="contained" loading={isSaving} onClick={() => void save()}>
                  Save changes
                </Button>
                <Button
                  disabled={isSaving}
                  onClick={() => {
                    setChanges(new Map());
                    setError(null);
                  }}
                >
                  Discard
                </Button>
              </Stack>
            </Paper>
          )}
        </>
      )}
      {opened && (
        <UserDialog
          summary={opened}
          onClose={() => setOpened(null)}
          onDeleted={() => forget([opened.id])}
        />
      )}
      {isDeleting && (
        <DeleteUsersDialog
          users={(users ?? []).filter((user) => selected.has(user.id))}
          onClose={() => setIsDeleting(false)}
          onDeleted={forget}
        />
      )}
      <Snackbar
        open={notice !== null}
        autoHideDuration={4000}
        onClose={(_, reason) => reason !== 'clickaway' && setNotice(null)}
        message={notice}
      />
    </section>
  );
}
