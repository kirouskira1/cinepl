import { ArrowLeft } from 'lucide-react';
import { useBackNavigation } from '../utils/useBackNavigation';

export default function BackButton({ fallback = '/', compact = false }: { fallback?: string; compact?: boolean }) {
  const goBack = useBackNavigation(fallback);
  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Voltar"
      title="Voltar"
      className={`cine-back-button inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${compact ? 'w-10 p-2' : 'px-3 py-2'}`}
    >
      <ArrowLeft size={20} aria-hidden="true" />
      <span className={compact ? 'sr-only' : ''}>Voltar</span>
    </button>
  );
}
