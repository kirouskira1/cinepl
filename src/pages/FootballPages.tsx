import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { api } from '../api/client';
import Navbar from '../components/Navbar';
import { type FootballEvent, FootballMatchCard } from '../components/Carousels';

interface LeagueItem {
  id: number;
  name: string;
  country?: string;
  season?: string;
  badge?: string;
  events?: FootballEvent[];
}

function FootballShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.16),transparent_65%)]"
      />
      <Navbar />
      <main className="relative mx-auto w-full max-w-7xl px-6 pb-24 pt-[calc(6rem+env(safe-area-inset-top))] md:px-12 md:pb-16">
        {children}
      </main>
    </div>
  );
}

function addDays(base: Date, delta: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function FootballPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [liveEvents, setLiveEvents] = useState<FootballEvent[]>([]);
  const [todayLeagues, setTodayLeagues] = useState<LeagueItem[]>([]);
  const [totalToday, setTotalToday] = useState(0);
  const [leagues, setLeagues] = useState<LeagueItem[]>([]);
  const [dateLeagues, setDateLeagues] = useState<LeagueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateLoading, setDateLoading] = useState(false);

  const upcomingDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(new Date(), i + 1)), []);
  const pastDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(new Date(), -(i + 1))), []);

  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam && ['live', 'today', 'upcoming', 'results'].includes(tabParam)
      ? tabParam
      : liveEvents.length > 0
        ? 'live'
        : 'today';

  const daysList = activeTab === 'upcoming' ? upcomingDays : activeTab === 'results' ? pastDays : [];
  const activeDate = daysList.includes(searchParams.get('date') || '')
    ? searchParams.get('date')!
    : daysList[0] || '';

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/football/livescores').catch(() => ({ data: [] })),
      api.get('/football/today').catch(() => ({ data: { leagues: [], total_events: 0 } })),
      api.get('/football/leagues').catch(() => ({ data: [] })),
    ])
      .then(([liveRes, todayRes, leaguesRes]) => {
        const liveArr: FootballEvent[] = Array.isArray(liveRes.data)
          ? liveRes.data
          : liveRes.data?.events || [];
        setLiveEvents(liveArr.filter((e) => e.is_live));
        setTodayLeagues(todayRes.data?.leagues || []);
        setTotalToday(todayRes.data?.total_events ?? 0);
        setLeagues(Array.isArray(leaguesRes.data) ? leaguesRes.data : leaguesRes.data?.leagues || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!activeDate) return;
    setDateLoading(true);
    api
      .get('/football/events/by-date', { params: { date: activeDate } })
      .then(({ data }) => setDateLeagues(data?.leagues || []))
      .catch(() => setDateLeagues([]))
      .finally(() => setDateLoading(false));
  }, [activeDate]);

  const setQuery = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([k, v]) => {
      if (v) next.set(k, v);
      else next.delete(k);
    });
    setSearchParams(next, { replace: true });
  };

  const todayDateStr = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });

  const groups: LeagueItem[] =
    activeTab === 'live'
      ? liveEvents.length
        ? [{ id: 0, name: 'Ao vivo agora', events: liveEvents }]
        : []
      : activeTab === 'today'
        ? todayLeagues
        : dateLeagues;

  return (
    <FootballShell>
      <header className="mb-6 md:mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
          {todayDateStr}
        </p>
        <h1 className="mt-1 text-4xl font-black tracking-tight md:text-5xl">Futebol</h1>
        <p className="mt-2 text-sm text-white/55">
          {totalToday} {totalToday === 1 ? 'jogo' : 'jogos'} hoje
          {liveEvents.length > 0 ? <span className="text-red-300"> · {liveEvents.length} ao vivo</span> : null}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-10">
        <div className="min-w-0">
          <div className="mb-5 space-y-4">
            <div className="inline-flex flex-wrap gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1">
              {[
                { value: 'live', label: 'Ao vivo', count: liveEvents.length },
                { value: 'today', label: 'Hoje', count: totalToday },
                { value: 'upcoming', label: 'Próximos' },
                { value: 'results', label: 'Resultados' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setQuery({ tab: opt.value, date: null })}
                  className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                    activeTab === opt.value
                      ? 'bg-white text-black'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.count != null && opt.count > 0 ? (
                    <span className="text-xs opacity-70">{opt.count}</span>
                  ) : null}
                </button>
              ))}
            </div>

            {daysList.length > 0 ? (
              <div className="hide-scrollbar flex gap-2 overflow-x-auto">
                {daysList.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setQuery({ date: d })}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      activeDate === d
                        ? 'bg-emerald-500 text-black'
                        : 'bg-white/[0.06] text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', {
                      weekday: 'short',
                      day: '2-digit',
                      month: '2-digit',
                    })}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {loading || dateLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="shimmer h-36 rounded-2xl" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
              <p className="text-base font-semibold text-white">
                {activeTab === 'live'
                  ? 'Nenhum jogo ao vivo agora'
                  : activeTab === 'today'
                    ? 'Sem jogos hoje'
                    : 'Nenhum jogo encontrado nesta data'}
              </p>
              <p className="mt-1 text-sm text-white/50">
                Confira a agenda de hoje e os próximos jogos nas abas acima.
              </p>
            </div>
          ) : (
            <motion.div
              key={`${activeTab}-${activeDate}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {groups.map((grp, grpIdx) => (
                <div key={`grp-${grp.id ?? grp.name ?? grpIdx}-${grpIdx}`} className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    {grp.badge ? (
                      <img src={grp.badge} alt={grp.name || 'Liga'} className="h-5 w-5 object-contain" />
                    ) : null}
                    <h2 className="text-sm font-bold text-white">{grp.name}</h2>
                    {grp.events ? (
                      <span className="text-xs text-white/40">
                        {grp.events.length} {grp.events.length === 1 ? 'jogo' : 'jogos'}
                      </span>
                    ) : null}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {(grp.events || []).map((ev, evIdx) => (
                      <FootballMatchCard key={`ev-${ev.id ?? evIdx}-${evIdx}`} event={ev} showLeague={false} />
                    ))}
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-white/45">
              Ligas
            </h2>
            <div className="space-y-2.5">
              {leagues.map((lg, lgIdx) => (
                <Link
                  key={`lg-${lg.id ?? lg.name ?? lgIdx}-${lgIdx}`}
                  to={`/football/leagues/${lg.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-4 py-3 transition hover:border-white/20 hover:bg-white/[0.06]"
                >
                  {lg.badge ? (
                    <img src={lg.badge} alt={lg.name} className="h-8 w-8 shrink-0 object-contain" />
                  ) : (
                    <div className="h-8 w-8 shrink-0 rounded-full bg-white/10" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{lg.name}</p>
                    <p className="truncate text-xs text-white/45">
                      {[lg.country, lg.season].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </FootballShell>
  );
}

export function FootballLeaguePage() {
  const { id } = useParams();
  const [league, setLeague] = useState<LeagueItem | null>(null);
  const [events, setEvents] = useState<FootballEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/football/leagues/${id}/upcoming`).catch(() => ({ data: {} })),
      api.get(`/football/leagues/${id}/results`).catch(() => ({ data: {} })),
    ])
      .then(([upRes, resRes]) => {
        setLeague(upRes.data?.league || resRes.data?.league || { id: Number(id), name: 'Liga' });
        const list = [...(upRes.data?.events || []), ...(resRes.data?.events || [])];
        setEvents(list);
      })
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <FootballShell>
      <Link to="/football" className="mb-6 inline-flex items-center gap-1 text-sm text-white/60 hover:text-white">
        <ChevronLeft className="h-4 w-4" />
        Voltar para Futebol
      </Link>
      <h1 className="mb-6 text-3xl font-black">{league?.name || 'Liga'}</h1>
      {loading ? (
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      ) : events.length === 0 ? (
        <p className="text-white/50">Nenhum jogo disponível nesta liga.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <FootballMatchCard key={ev.id} event={ev} />
          ))}
        </div>
      )}
    </FootballShell>
  );
}

export function FootballMatchPage() {
  const { id } = useParams();
  const [event, setEvent] = useState<FootballEvent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/football/events/${id}`)
      .then(({ data }) => setEvent(data?.event || data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <FootballShell>
      <Link to="/football" className="mb-6 inline-flex items-center gap-1 text-sm text-white/60 hover:text-white">
        <ChevronLeft className="h-4 w-4" />
        Voltar para Futebol
      </Link>
      {loading ? (
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      ) : event ? (
        <FootballMatchCard event={event} large />
      ) : (
        <p className="text-white/50">Partida não encontrada.</p>
      )}
    </FootballShell>
  );
}
