import { createTheme } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';

const display = { fontFamily: "'Bebas Neue', sans-serif", fontWeight: 400, letterSpacing: '0.05em' };

/** Material UI in the club's colours and fonts. The same values are in index.css. */
export const theme = createTheme({
  palette: {
    primary: { main: '#8b1e1e', dark: '#5c1414', contrastText: '#fff' },
    secondary: { main: '#ffa500', dark: '#cc8400', contrastText: '#0d0606' },
    background: { default: '#f4ede4', paper: '#fffcf8' },
    text: { primary: '#0d0606', secondary: 'rgba(13, 6, 6, 0.66)' },
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: "'Newsreader', Georgia, serif",
    // The only bold weight of the font that the site loads.
    fontWeightMedium: 600,
    fontWeightBold: 600,
    body1: { fontSize: '1.0625rem' },
    body2: { fontSize: '1rem' },
    h2: { ...display, fontSize: '1.75rem' },
    h3: { ...display, fontSize: '1.3rem' },
    button: { ...display, fontSize: '1.05rem', letterSpacing: '0.08em', lineHeight: 1.5 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiTextField: { defaultProps: { fullWidth: true } },
  },
});
