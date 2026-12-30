import { ApiConfig } from '../../Configuration/ApiConfig.js';
import type { Email } from '../../Email/EmailClient.js';

const { SITE_URL } = ApiConfig.ServerConfig;
const { INVITE_LINK_HOURS, PASSWORD_LINK_HOURS } = ApiConfig.AccountConfig;

/**
 * A link that carries a secret. It goes after the #, which browsers do not send
 * to servers, so it stays out of logs.
 */
function link(page: string, token: string, extra = ''): string {
  return `${SITE_URL}/${page}#token=${token}${extra}`;
}

/** The set-password page asks for a name if the account has none yet. */
function passwordLink(token: string, needsName: boolean): string {
  return link('set-password', token, needsName ? '&name=1' : '');
}

export function signUpEmail(to: string, token: string): Email {
  return {
    to,
    subject: 'Finish creating your Bowmont Boxing Club account',
    text: `Choose a password to finish creating your account:

${passwordLink(token, true)}

The link works once, for ${PASSWORD_LINK_HOURS} hours. If you didn't ask for this, ignore this email.`,
  };
}

export function alreadyRegisteredEmail(to: string, token: string): Email {
  return {
    to,
    subject: 'You already have a Bowmont Boxing Club account',
    text: `Someone, probably you, tried to create an account with this email, but you already have one. Sign in here:

${SITE_URL}/login

Or choose a new password:

${passwordLink(token, false)}

The link works once, for ${PASSWORD_LINK_HOURS} hours. If this wasn't you, ignore this email. Your account hasn't changed.`,
  };
}

export function resetPasswordEmail(to: string, token: string, needsName: boolean): Email {
  return {
    to,
    subject: 'Choose a new password for Bowmont Boxing Club',
    text: `Choose a new password:

${passwordLink(token, needsName)}

The link works once, for ${PASSWORD_LINK_HOURS} hours. If you didn't ask for this, ignore this email. Your password hasn't changed.`,
  };
}

export function inviteEmail(to: string, token: string): Email {
  return {
    to,
    subject: 'Your Bowmont Boxing Club account',
    text: `Bowmont Boxing Club has set up an account for you. Choose a password to start using it:

${passwordLink(token, false)}

The link works once, for ${INVITE_LINK_HOURS / 24} days. After that, ask for a new one with "Forgot password" on the sign-in page.`,
  };
}

export function confirmMicrosoftEmail(to: string, token: string): Email {
  return {
    to,
    subject: 'Confirm your email for Bowmont Boxing Club',
    text: `Someone signed in to Bowmont Boxing Club with a Microsoft account that uses this email. If that was you, confirm it here:

${link('confirm-email', token)}

The link works once, for ${PASSWORD_LINK_HOURS} hours. If this wasn't you, don't open the link: it would give that person an account under your email.`,
  };
}
