import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

export function useBackNavigation(fallback = '/') {
  const navigate = useNavigate();
  return useCallback(() => {
    // BrowserRouter starts its own history at index zero, even after an external link.
    const index: unknown = window.history.state?.idx;
    if (typeof index === 'number' && index > 0) void navigate(-1);
    else void navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
