import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import type { SignedWaiver } from './waiver';
import { WaiverDocument } from './WaiverDocument';
import { WaiverDownload } from './WaiverDownload';

/** A signed waiver: who signed it, when, and the exact wording they agreed to. */
export function SignedWaiverView({ waiver }: { waiver: SignedWaiver }) {
  const signedAt = new Date(waiver.signedAt).toLocaleString('en-CA', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return (
    <>
      <Alert severity={waiver.isValid ? 'success' : 'warning'} variant="outlined">
        Signed by <strong>{waiver.signedName}</strong>
        {waiver.signedBy === 'guardian' && `, parent or guardian of ${waiver.memberName},`} on {signedAt}
        {!waiver.isValid && <div>This one no longer counts, so a new signature is needed.</div>}
      </Alert>
      <Accordion variant="outlined" disableGutters sx={{ mt: 1.5 }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>Read the signed waiver</AccordionSummary>
        <AccordionDetails>
          <WaiverDocument
            title={waiver.title}
            blocks={waiver.blocks}
            renderBlank={(block) => {
              const label = block.type === 'initials' ? 'Initials' : block.label;
              return (
                <>
                  <Box sx={{ color: 'text.secondary', fontSize: '1rem' }}>{label}</Box>
                  <Box sx={{ borderBottom: '1px solid', minHeight: '1.75rem' }}>
                    {block.type === 'field' ? (
                      block.value
                    ) : (
                      <Box
                        component="img"
                        src={block.value}
                        alt={`${label} of ${waiver.signedName}`}
                        sx={{ display: 'block', maxWidth: '100%', maxHeight: '10rem' }}
                      />
                    )}
                  </Box>
                </>
              );
            }}
          />
        </AccordionDetails>
      </Accordion>
      <WaiverDownload id={waiver.id} label="Download PDF" />
    </>
  );
}
