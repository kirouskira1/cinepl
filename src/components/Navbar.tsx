import { Link, useLocation } from 'react-router-dom';
import { Bookmark, Home, LayoutGrid, Search, Tv } from 'lucide-react';
import BackButton from './BackButton';

const links = [
  { label: 'Início', path: '/', icon: Home },
  { label: 'Catálogo', path: '/catalog', icon: LayoutGrid },
  { label: 'Minha Lista', path: '/my-list', icon: Bookmark },
  { label: 'Canais', path: '/channels', icon: Tv },
];

export default function Navbar() {
  const { pathname } = useLocation();

  const isActive = (path: string) =>
    path === '/catalog' ? pathname.startsWith('/catalog') : pathname === path;

  return (
    <>
      <nav className="cine-navbar fixed left-0 right-0 top-0 z-50 border-b-[0.5px] border-white/[0.06] bg-black">
        <div className="relative flex items-center justify-between px-4 py-1.5 sm:px-6 md:px-12">
          <div className="flex items-center gap-2">
            {pathname !== '/' ? <BackButton compact /> : null}
            <Link to="/" aria-label="Ir para o início" className={`flex h-[42px] shrink-0 items-center ${pathname === '/' ? 'w-[160px]' : 'w-[128px]'}`}>
              <img
                src="/logo-cinepl-wide.png"
                alt="CinePL"
                className="h-[42px] w-auto max-w-full object-contain object-left mix-blend-screen"
              />
            </Link>
          </div>

          <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 lg:flex">
            <Link
              to="/search"
              aria-label="Buscar"
              title="Buscar"
              className="mr-1 flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-white/10"
            >
              <Search className="h-5 w-5 text-gray-300" />
            </Link>
            {links.map(({ label, path }) => (
              <Link
                key={path}
                to={path}
                className={`rounded-full px-5 py-2 text-[15px] font-semibold transition-all duration-200 ${
                  isActive(path) ? 'bg-white text-black' : 'bg-white/[0.12] text-white hover:bg-white/20'
                }`}
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="flex items-center lg:hidden">
            <Link
              to="/search"
              aria-label="Buscar"
              className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-white/10"
            >
              <Search className="h-5 w-5 text-gray-300" />
            </Link>
          </div>
        </div>
      </nav>

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/[0.06] bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-around px-2 py-2">
          {links.map(({ label, path, icon: Icon }) => (
            <Link
              key={path}
              to={path}
              className={`flex min-w-16 flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] ${
                isActive(path) ? 'text-white' : 'text-gray-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
