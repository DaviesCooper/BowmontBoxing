import GroupIcon from '@mui/icons-material/GroupOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAddOutlined';
import Box from '@mui/material/Box';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { canManage } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import { AccountPageFrame, Message } from '../account/AccountParts';
import { InvitePanel } from '../manage/InvitePanel';
import { UsersPanel } from '../manage/UsersPanel';

/** The panels in the sidebar. To add one, add it here. */
const PANELS = [
  { path: 'users', label: 'Users', Icon: GroupIcon, Panel: UsersPanel, isAdminOnly: true },
  { path: 'create-account', label: 'Create account', Icon: PersonAddIcon, Panel: InvitePanel, isAdminOnly: false },
];

/** What staff and admins can do. The server checks their role, whatever this page shows. */
export function ManagePage() {
  const { status, session } = useAccount();
  const { pathname } = useLocation();
  const { account } = session;
  if (status === 'ready' && !account) return <Navigate to="/login" replace />;
  const isComplete = account?.hasDetails && account.hasSignedWaiver;
  if (canManage(account) && !isComplete) return <Navigate to="/account" replace />;

  if (!canManage(account)) {
    return (
      <AccountPageFrame title="Manage">
        <Message isError>Only staff can use this page.</Message>
      </AccountPageFrame>
    );
  }

  const panels = PANELS.filter((panel) => account?.role === 'admin' || !panel.isAdminOnly);
  return (
    <AccountPageFrame title="Manage" width="wide">
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '12rem minmax(0, 1fr)' },
          gap: { xs: 2, md: 4 },
          alignItems: 'start',
        }}
      >
        <Box component="nav" aria-label="Manage" sx={{ position: { md: 'sticky' }, top: '5rem' }}>
          <List disablePadding sx={{ display: { xs: 'flex', md: 'block' } }}>
            {panels.map(({ path, label, Icon }) => (
              <ListItem key={path} disablePadding>
                <ListItemButton
                  component={NavLink}
                  to={`/manage/${path}`}
                  selected={pathname === `/manage/${path}`}
                  sx={{ borderRadius: 1, gap: 1.25, whiteSpace: 'nowrap' }}
                >
                  <Icon fontSize="small" color="primary" />
                  {label}
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Box>
        <Routes>
          {panels.map(({ path, Panel }) => (
            <Route key={path} path={path} element={<Panel />} />
          ))}
          <Route path="*" element={<Navigate to={`/manage/${panels[0].path}`} replace />} />
        </Routes>
      </Box>
    </AccountPageFrame>
  );
}
