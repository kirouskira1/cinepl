import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api/client';
import { type Profile, type User, useAuthStore } from './store/auth';
import { applyBrandTheme, DEFAULT_BRAND_COLOR } from './utils/theme';
import HomePage from './pages/HomePage';
import DetailPage from './pages/DetailPage';
import { CatalogPage, PlatformPage } from './pages/CatalogPage';
import { MyListPage, SearchPage } from './pages/SearchMyListPages';
import PlayerPage from './pages/PlayerPage';
import LiveTvPage from './pages/LiveTvPage';
import { FootballLeaguePage, FootballMatchPage, FootballPage } from './pages/FootballPages';
import {
  FreeChannelsPage,
  ShortsPage,
} from './pages/SecondaryPages';

function CuratedSession({ children }: { children: React.ReactNode }) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api.post<{
      token: string;
      user: User;
      profiles: Profile[];
    }>('/auth/guest')
      .then(({ data }) => {
        if (!active) return;
        setAuth(data.user, data.token, data.profiles[0] ?? null);
        setReady(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [attempt, setAuth]);

  if (!ready) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black px-6 py-12 text-center text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(20,159,218,0.18),transparent_55%)]" />
        <img
          src="/cinepl-splash.jpeg"
          alt="CinePL"
          loading="eager"
          decoding="async"
          className="relative aspect-square max-h-[min(62vh,42rem)] w-[min(82vw,42rem)] rounded-2xl object-contain shadow-[0_24px_70px_rgba(20,159,218,0.16)]"
        />
        <div className="relative mt-6 flex items-center gap-3 text-sm text-gray-300" aria-live="polite">
          {!failed && <span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-[#149fda]" />}
          <span>{failed ? 'Não foi possível abrir o acervo curado.' : 'Abrindo o CinePL...'}</span>
        </div>
        {failed ? (
          <button
            type="button"
            onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}
            className="relative mt-5 rounded-lg bg-[#149fda] px-5 py-2.5 font-semibold text-white hover:bg-[#2aace3]"
          >
            Tentar novamente
          </button>
        ) : null}
      </div>
    );
  }

  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

const removedPaths = [
  '/login', '/profiles', '/profiles/new', '/profiles/:id/edit', '/profiles/avatars',
  '/adult', '/feed', '/shop', '/account', '/account/access-token', '/suggestions',
  '/plans', '/surprise', '/support',
];

export default function App() {
  useEffect(() => { applyBrandTheme(DEFAULT_BRAND_COLOR); }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <CuratedSession>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/catalog/:type" element={<CatalogPage />} />
          <Route path="/movies/:id" element={<DetailPage kind="movie" />} />
          <Route path="/series/:id" element={<DetailPage kind="series" />} />
          <Route path="/animes/:id" element={<DetailPage kind="anime" />} />
          <Route path="/share/:type/:id" element={<DetailPage kind="share" />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/my-list" element={<MyListPage />} />
          <Route path="/platforms/:id" element={<PlatformPage />} />
          <Route path="/player" element={<PlayerPage />} />
          <Route path="/live" element={<PlayerPage />} />
          <Route path="/iptv/player" element={<PlayerPage />} />
          <Route path="/channels" element={<LiveTvPage />} />
          <Route path="/free-channels" element={<FreeChannelsPage />} />
          <Route path="/shorts" element={<ShortsPage />} />
          <Route path="/shorts/:id" element={<ShortsPage />} />
          <Route path="/football" element={<FootballPage />} />
          <Route path="/football/leagues/:id" element={<FootballLeaguePage />} />
          <Route path="/football/teams/:id" element={<FootballLeaguePage />} />
          <Route path="/football/matches/:id" element={<FootballMatchPage />} />
          {removedPaths.map((path) => (
            <Route key={path} path={path} element={<Navigate to="/" replace />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CuratedSession>
    </BrowserRouter>
  );
}
