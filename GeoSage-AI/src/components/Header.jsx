import { Menu, Sun, Moon, Bell, User } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function Header({ onMenuClick, pageTitle, sidebarCollapsed }) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className={`header ${sidebarCollapsed ? 'shifted' : ''}`} role="banner">
      <div className="header-left">
        <button
          className="menu-toggle"
          onClick={onMenuClick}
          aria-label="Toggle menu"
          aria-expanded="false"
        >
          <Menu size={20} />
        </button>
        <h1 className="page-title">{pageTitle}</h1>
      </div>

      <div className="header-right">
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>

        <button className="theme-toggle" aria-label="Notifications">
          <Bell size={20} />
        </button>

        <div className="user-menu" role="button" tabIndex={0} aria-label="User menu">
          <div className="user-avatar">GA</div>
          <span className="user-name">Geo Analyst</span>
          <User size={16} />
        </div>
      </div>
    </header>
  );
}