import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthPage } from '../components/auth/AuthPage';
import { SettingsView } from '../components/settings/SettingsView';
import { AppProvider } from '../store/useAppStore';

describe('AuthPage and SettingsView security refactoring', () => {
  beforeEach(() => {
    window.location.hash = '#/settings';
  });

  it('does not render auth forms, Supabase credential inputs, or Gemini API key inputs in SettingsView', async () => {
    render(
      <AppProvider>
        <SettingsView />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    });

    expect(screen.queryByPlaceholderText('https://your-project.supabase.co')).not.toBeInTheDocument();
    expect(screen.queryByText(/Supabase Project URL/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Supabase Anon Key/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Switch Back to Local IndexedDB/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gemini API Key/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('AIza...')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sign In$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sign Up$/i })).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Account/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /App Icon/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Notifications/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Log out/i })).toBeInTheDocument();
  });

  it('renders standalone AuthPage with Sign In, Sign Up, and Forgot Password flows', async () => {
    window.location.hash = '#/login';
    render(
      <AppProvider>
        <AuthPage />
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sign Up' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Sign Up' }));
    expect(screen.getByRole('heading', { name: /Create your account/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Re-enter your password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Sign In' }));
    fireEvent.click(screen.getByRole('button', { name: /Forgot password\?/i }));
    expect(screen.getByRole('heading', { name: /Reset your password/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send Reset Link/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continue with Google/i })).not.toBeInTheDocument();
  });
});
