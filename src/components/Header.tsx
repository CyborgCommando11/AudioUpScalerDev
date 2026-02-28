import { Sparkles, Gamepad2 } from 'lucide-react';

export function Header() {
  return (
    <header className="relative overflow-hidden border-b border-white/10 bg-gradient-to-r from-slate-900 via-purple-900/20 to-slate-900">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-purple-500/10 via-transparent to-transparent" />
      <div className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/20 ring-1 ring-purple-500/30">
            <Gamepad2 className="h-5 w-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">
              AI Game Generator
            </h1>
            <p className="text-xs text-slate-400">
              Describe a game, our ML engine builds it
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-purple-500/10 px-3 py-1.5 ring-1 ring-purple-500/20">
          <Sparkles className="h-3.5 w-3.5 text-purple-400" />
          <span className="text-xs font-medium text-purple-300">ML-Powered</span>
        </div>
      </div>
    </header>
  );
}
