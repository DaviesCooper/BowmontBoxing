import { NavLink } from 'react-router-dom';
import { canManage } from '../account/accountApi';
import { useAccount } from '../account/AccountContext';
import './Header.css';

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'nav-link is-active' : 'nav-link';

export function Header() {
  const { status, session } = useAccount();
  const links = [
    { to: '/about', label: 'About' },
    { to: '/coaches', label: 'Coaches' },
    { to: '/schedule', label: 'Schedule' },
    { to: '/pricing', label: 'Pricing' },
    { to: '/faq', label: 'FAQ' },
    { to: '/contact', label: 'Contact' },
    ...(canManage(session.account) ? [{ to: '/manage', label: 'Manage' }] : []),
    // Hidden until the server answers, so the static version of the site never shows it.
    ...(status === 'ready'
      ? [session.account ? { to: '/account', label: 'Account' } : { to: '/login', label: 'Sign in' }]
      : []),
  ];

  return (
    <header className="site-header">
      <div className="site-header__bar">
        <NavLink className="site-header__logo-link" to="/" end>
          <img
            className="site-header__logo"
            src="/logo/Logo.png"
            alt="Bowmont Boxing Club. Est. 1983."
            width={200}
            height={72}
            decoding="async"
            fetchPriority="high"
          />
        </NavLink>
        <nav className="site-header__nav" aria-label="Primary">
          <ul className="nav-links">
            {links.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} className={navClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
