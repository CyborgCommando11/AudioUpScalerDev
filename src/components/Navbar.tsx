import { Gamepad2, Sparkles, LayoutGrid, FlaskConical, Home } from 'lucide-react';

interface NavbarProps {
  currentPage: string;
  onNavigate: (path: string) => void;
}

const NAV_ITEMS = [
  { page: 'home', label: 'Home', icon: Home, path: '#/' },
  { page: 'generate', label: 'Generate', icon: Sparkles, path: '#/generate' },
  { page: 'gallery', label: 'Gallery', icon: LayoutGrid, path: '#/gallery' },
  { page: 'lab', label: 'AI Lab', icon: FlaskConical, path: '#/lab' },
];

export function Navbar({ currentPage, onNavigate }: NavbarProps) {
  return (
    <nav className="sticky top-0 z-50 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/50">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <button
          onClick={() => onNavigate('#/')}
          className="flex items-center gap-2 text-lg font-bold hover:opacity-80 transition-opacity"
        >
          <Gamepad2 className="w-6 h-6 text-purple-400" />
          <span className="bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent">
            GameForge AI
          </span>
        </button>

        <div className="flex items-center gap-1">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = currentPage === item.page;
            return (
              <button
                key={item.page}
                onClick={() => onNavigate(item.path)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
