import Chip from '@mui/material/Chip';

/** Green if it is done, orange if it is not. */
export function StatusChip({ label, isDone }: { label: string; isDone: boolean }) {
  return (
    <Chip
      label={label}
      color={isDone ? 'success' : 'warning'}
      size="small"
      variant="outlined"
      sx={{ color: 'text.primary' }}
    />
  );
}
