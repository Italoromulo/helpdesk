import { StrictMode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import { apiClient } from '../api/client.js';

vi.mock('../api/client.js', () => ({
  apiClient: {
    post: vi.fn(),
    setAccessToken: vi.fn(),
    setOnAuthFailure: vi.fn(),
  },
}));

function Consumer() {
  const { user, loading } = useAuth();
  if (loading) return <span>loading</span>;
  return <span>{user ? user.email : 'anon'}</span>;
}

describe('AuthContext StrictMode deduplication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deduplicates concurrent /auth/refresh bootstrap calls under React StrictMode', async () => {
    apiClient.post.mockResolvedValue({
      accessToken: 'tok-123',
      user: { id: 'u-1', email: 'user@test.local', role: 'EMPLOYEE' },
    });

    render(
      <StrictMode>
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      </StrictMode>
    );

    expect(await screen.findByText('user@test.local')).toBeInTheDocument();
    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith('/auth/refresh');
  });
});
