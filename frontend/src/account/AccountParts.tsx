import type { InputHTMLAttributes, ReactNode } from 'react';
import '../pages/AccountPages.css';
import { PROVIDER_NAMES, type SsoProvider } from './accountApi';
import { useAccount } from './AccountContext';

/** The frame of every account page. Without a backend it says so instead of showing the page. */
export function AccountPageFrame({ title, children }: { title: string; children: ReactNode }) {
  const { status } = useAccount();
  return (
    <section className="account-page" aria-labelledby="account-heading">
      <h1 id="account-heading" className="section__heading">
        {title}
      </h1>
      {status === 'ready' && children}
      {status === 'loading' && <p className="account-page__hint">Loading…</p>}
      {status === 'unavailable' && (
        <Message isError>Accounts aren’t available right now. Try again in a few minutes.</Message>
      )}
    </section>
  );
}

export function Message({ isError = false, children }: { isError?: boolean; children: ReactNode }) {
  return (
    <p
      className={`account-page__message${isError ? ' account-page__message--error' : ''}`}
      role={isError ? 'alert' : 'status'}
    >
      {children}
    </p>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function Field({ label, hint, ...input }: FieldProps) {
  return (
    <label className="account-form__field">
      <span>{label}</span>
      <input required {...input} />
      {hint && <small>{hint}</small>}
    </label>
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
