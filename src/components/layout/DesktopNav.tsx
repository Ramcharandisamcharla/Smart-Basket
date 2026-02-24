
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { LogIn, LogOut, User, Settings, Package } from 'lucide-react';

interface NavLink {
  name: string;
  path: string;
  icon: React.ReactNode;
}

interface DesktopNavProps {
  navLinks: NavLink[];
  totalItems: number;
}

const DesktopNav = ({ navLinks, totalItems }: DesktopNavProps) => {
  const location = useLocation();
  const { currentUser, logout, isLoading } = useAuth();

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  return (
    <div className="hidden md:grid md:flex-1 md:grid-cols-[1fr_auto_1fr] md:items-center md:ml-8">
      <div />

      <div className="flex items-center space-x-8 justify-self-center">
        {navLinks.map((link) => (
          <Link
            key={link.path}
            to={link.path}
            className={`flex items-center space-x-1 text-sm font-medium transition-colors hover:text-primary ${
              location.pathname === link.path ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            {link.icon}
            <span>{link.name}</span>
            {link.name === 'Cart' && totalItems > 0 && (
              <span className="ml-1 bg-primary text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                {totalItems}
              </span>
            )}
          </Link>
        ))}
      </div>

      <div className="flex items-center space-x-4 justify-self-end">
        {!isLoading && (
          currentUser ? (
            <div className="flex items-center space-x-4 ml-6">
              <span
                className="text-sm text-muted-foreground max-w-[160px] truncate"
                title={currentUser.email ?? undefined}
              >
                {currentUser.email}
              </span>
              <Button asChild variant="ghost" size="sm">
                <Link to="/orders" className="flex items-center space-x-1">
                  <Package size={18} />
                  <span>Orders</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/profile" className="flex items-center space-x-1">
                  <Settings size={18} />
                  <span>Profile</span>
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="flex items-center space-x-1"
              >
                <LogOut size={18} />
                <span>Logout</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Button asChild variant="ghost" size="sm" className="flex items-center space-x-1">
                <Link to="/login">
                  <LogIn size={18} />
                  <span>Login</span>
                </Link>
              </Button>
              <Button asChild size="sm" className="flex items-center space-x-1">
                <Link to="/signup">
                  <User size={18} />
                  <span>Sign Up</span>
                </Link>
              </Button>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default DesktopNav;
