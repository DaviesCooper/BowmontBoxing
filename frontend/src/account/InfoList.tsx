import Box from '@mui/material/Box';
import type { ReactNode } from 'react';

/** Names and values, side by side. Values that are null are left out. */
export function InfoList({ items }: { items: Record<string, ReactNode> }) {
  return (
    <Box
      component="dl"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '11rem 1fr' },
        columnGap: 2,
        m: 0,
        '& dt': { color: 'text.secondary' },
        '& dd': { m: 0, mb: 1, overflowWrap: 'anywhere' },
      }}
    >
      {Object.entries(items).map(
        ([name, value]) =>
          value !== null && (
            <Box key={name} sx={{ display: 'contents' }}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </Box>
          ),
      )}
    </Box>
  );
}
