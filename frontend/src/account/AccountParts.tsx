import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { FormEventHandler, ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import '../pages/AccountPages.css';
import { PROVIDER_NAMES, type SsoProvider } from './accountApi';
import { useAccount } from './AccountContext';

/** The frame of every account page. Without a backend it says so instead of showing the page. */
export function AccountPageFrame({
  title,
  width = 'form',
  children,
}: {
  title: string;
  /** A document is wider than a form, and wide is the whole page. */
  width?: 'form' | 'document' | 'wide';
  children: ReactNode;
}) {
  const { status } = useAccount();
  return (
    <section
      className={`account-page account-page--${width}`}
      aria-labelledby="account-heading"
    >
      <h1 id="account-heading" className="section__heading">
        {title}
      </h1>
      {status === 'ready' && children}
      {status === 'loading' && <Hint>Loading…</Hint>}
      {status === 'unavailable' && (
        <Message isError>Accounts aren’t available right now. Try again in a few minutes.</Message>
      )}
    </section>
  );
}

export function Message({ isError = false, children }: { isError?: boolean; children: ReactNode }) {
  return (
    <Alert severity={isError ? 'error' : 'info'} role={isError ? 'alert' : 'status'} sx={{ mb: 2 }}>
      {children}
    </Alert>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <Typography sx={{ color: 'text.secondary' }}>{children}</Typography>;
}

export function Form({ onSubmit, children }: { onSubmit: FormEventHandler<HTMLFormElement>; children: ReactNode }) {
  return (
    <Stack component="form" spacing={2} onSubmit={onSubmit}>
      {children}
    </Stack>
  );
}

export function SubmitButton({ isBusy, children }: { isBusy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" variant="contained" size="large" loading={isBusy}>
      {children}
    </Button>
  );
}

/** The links under a form. */
export function PageLinks({ links }: { links: Record<string, string> }) {
  return (
    <Stack spacing={0.75} sx={{ mt: 3, alignItems: 'flex-start' }}>
      {Object.entries(links).map(([text, to]) => (
        <Link key={to} component={RouterLink} to={to}>
          {text}
        </Link>
      ))}
    </Stack>
  );
}

interface FieldProps {
  label: string;
  name: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  /** What the browser adds to its message if the pattern does not match. */
  title?: string;
}

/** A text box. Every one here is required, so none is marked as such. */
export function Field({ hint, minLength, maxLength, pattern, title, ...field }: FieldProps) {
  return (
    <TextField
      required
      helperText={hint}
      slotProps={{
        htmlInput: { minLength, maxLength, pattern, title },
        inputLabel: { required: false },
      }}
      {...field}
    />
  );
}

interface SelectFieldProps {
  label: string;
  name: string;
  /** The text of each option, by its value. */
  options: Record<string, string>;
  defaultValue: string;
}

export function SelectField({ options, ...field }: SelectFieldProps) {
  return (
    <TextField select required slotProps={{ inputLabel: { required: false } }} {...field}>
      {Object.entries(options).map(([value, text]) => (
        <MenuItem key={value} value={value}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
}

/**
 * Links, not fetches: the browser itself goes to the provider and comes back.
 * "Sign in with" is the one wording that both Google's and Microsoft's rules allow.
 */
export function SsoButtons({
  providers,
  isConnecting = false,
}: {
  providers: SsoProvider[];
  isConnecting?: boolean;
}) {
  return (
    <div className="sso-buttons">
      {providers.map((provider) => (
        <a
          key={provider}
          className={`sso-button sso-button--${provider}`}
          href={`/api/auth/sso/${provider}/start${isConnecting ? '?connect=1' : ''}`}
        >
          <span className="sso-button__content">
            <span className="sso-button__logo" aria-hidden="true" />
            Sign in with {PROVIDER_NAMES[provider]}
          </span>
        </a>
      ))}
    </div>
  );
}
