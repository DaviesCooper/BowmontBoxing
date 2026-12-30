import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { FilledBlock } from './waiver';

/** The waiver as a page. What goes in each blank is up to renderBlank: a box to fill in, or the answer. */
export function WaiverDocument<Block extends FilledBlock>({
  title,
  blocks,
  renderBlank,
}: {
  title: string;
  blocks: Block[];
  renderBlank: (block: Exclude<Block, { type: 'text' }>) => ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      role="region"
      aria-label={title}
      sx={{ p: { xs: 2, sm: 3 }, overflowWrap: 'anywhere' }}
    >
      <Typography variant="h3" component="h2" sx={{ mb: 2 }}>
        {title}
      </Typography>
      <Stack spacing={2.5}>
        {blocks.map((block, index) => {
          if (block.type === 'text') {
            return (
              <Typography key={index} sx={{ whiteSpace: 'pre-line' }}>
                {block.text}
              </Typography>
            );
          }
          const blank = renderBlank(block as Exclude<Block, { type: 'text' }>);
          if (block.type !== 'initials') return <div key={index}>{blank}</div>;
          return (
            <Box
              key={index}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 10rem' },
                gap: { xs: 1, sm: 3 },
                alignItems: 'end',
              }}
            >
              <Typography sx={{ whiteSpace: 'pre-line' }}>{block.text}</Typography>
              <Box sx={{ width: '10rem' }}>{blank}</Box>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}
