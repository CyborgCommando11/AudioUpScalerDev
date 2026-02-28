import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Gamepad2, Loader2, Sparkles, WandSparkles } from 'lucide-react';

type GameSource = 'ai' | 'fallback';

interface GameSummary {
  id: string;
  title: string;
  description: string;
  controls: string[];
  genre: string;
  source: GameSource;
  createdAt: string;
  url: string;
  promptPreview: string;
}

const genres = [
  { value: 'arcade', label: 'Arcade' },
  { value: 'platformer', label: 'Platformer' },
  { value: 'puzzle', label: 'Puzzle' },
  { value: 'shooter', label: 'Shooter' },
  { value: 'racing', label: 'Racing' },
];

const defaultPrompt =
  'Create a neon cyberpunk game where the player dodges drones and collects energy cells.';

function App() {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [genre, setGenre] = useState('arcade');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [generatedGame, setGeneratedGame] = useState<GameSummary | null>(null);
  const [history, setHistory] = useState<GameSummary[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);

  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '');

  const buildUrl = useMemo(
    () => (path: string) => {
      if (/^https?:\/\//i.test(path)) {
        return path;
      }

      return `${apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    },
    [apiBaseUrl]
  );

  const loadHistory = async () => {
    try {
      const response = await fetch(buildUrl('/api/games'));
      if (!response.ok) {
        throw new Error(`Failed to load history (${response.status})`);
      }

      const data = (await response.json()) as { games?: GameSummary[] };
      setHistory(Array.isArray(data.games) ? data.games : []);
    } catch (loadError) {
      console.error(loadError);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    void loadHistory();
    // buildUrl changes only if VITE_API_BASE_URL changes, which is static at runtime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateGame = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt.trim() || isGenerating) {
      return;
    }

    setIsGenerating(true);
    setError('');

    try {
      const response = await fetch(buildUrl('/api/generate-game'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          genre,
        }),
      });

      if (!response.ok) {
        const maybeError = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(maybeError.error ?? `Generation failed (${response.status})`);
      }

      const game = (await response.json()) as GameSummary;
      setGeneratedGame(game);
      await loadHistory();
    } catch (submitError) {
      console.error(submitError);
      setError(submitError instanceof Error ? submitError.message : 'Failed to generate game');
    } finally {
      setIsGenerating(false);
    }
  };

  const activeGame = generatedGame ?? history[0] ?? null;
  const activeGameUrl = activeGame ? buildUrl(activeGame.url) : '';
  const activeGameShareUrl = activeGame ? `${window.location.origin}${activeGame.url}` : '';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-8 md:py-10">
        <header className="rounded-2xl border border-slate-800 bg-gradient-to-r from-indigo-600/20 via-sky-500/10 to-violet-600/20 p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <Gamepad2 className="h-8 w-8 text-sky-300" />
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">AI Web JS Game Studio</h1>
          </div>
          <p className="mt-3 max-w-3xl text-slate-200/90">
            Enter a game idea, and the server uses AI to generate a playable JavaScript browser game.
            Every generated game gets its own hosted page URL you can open or share.
          </p>
        </header>

        <main className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
            <div className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <WandSparkles className="h-5 w-5 text-violet-300" />
              Generate a new game
            </div>

            <form onSubmit={handleGenerateGame} className="space-y-4">
              <div>
                <label htmlFor="prompt" className="mb-2 block text-sm font-medium text-slate-200">
                  Game prompt
                </label>
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={6}
                  maxLength={1200}
                  placeholder="Describe your game idea..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none ring-sky-400 transition focus:ring-2"
                />
                <p className="mt-1 text-xs text-slate-400">{prompt.length}/1200 characters</p>
              </div>

              <div>
                <label htmlFor="genre" className="mb-2 block text-sm font-medium text-slate-200">
                  Genre
                </label>
                <select
                  id="genre"
                  value={genre}
                  onChange={(event) => setGenre(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none ring-sky-400 transition focus:ring-2"
                >
                  {genres.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={isGenerating || !prompt.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-3 text-sm font-semibold text-white transition hover:from-sky-400 hover:to-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating game...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate game with AI
                  </>
                )}
              </button>
            </form>

            {error ? (
              <p className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
                {error}
              </p>
            ) : null}
          </section>

          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">Playable preview</h2>
                  <p className="text-sm text-slate-400">
                    {activeGame
                      ? `${activeGame.title} (${activeGame.genre})`
                      : 'Generate a game to see it here'}
                  </p>
                </div>
                {activeGame ? (
                  <a
                    href={activeGameUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-sky-300 hover:text-sky-200"
                  >
                    Open page
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>

              {activeGame ? (
                <>
                  <iframe
                    title={activeGame.title}
                    src={activeGameUrl}
                    className="h-[500px] w-full rounded-xl border border-slate-700 bg-black"
                    loading="lazy"
                    sandbox="allow-scripts allow-same-origin"
                  />
                  <div className="mt-4 grid gap-2 text-sm text-slate-300">
                    <p>
                      <span className="font-semibold text-slate-100">Description:</span>{' '}
                      {activeGame.description}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-100">Controls:</span>{' '}
                      {activeGame.controls.join(' • ')}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-100">Hosted URL:</span>{' '}
                      <a
                        href={activeGameUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-300 underline decoration-sky-400/60 underline-offset-4"
                      >
                        {activeGameShareUrl}
                      </a>
                    </p>
                    <p className="text-xs uppercase tracking-wide text-slate-400">
                      Generator source: {activeGame.source === 'ai' ? 'LLM AI model' : 'local fallback'} •{' '}
                      {new Date(activeGame.createdAt).toLocaleString()}
                    </p>
                  </div>
                </>
              ) : (
                <div className="grid h-[500px] place-items-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 text-center text-slate-400">
                  <p>Generated game preview will appear here.</p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <h3 className="mb-3 text-base font-semibold text-slate-100">Recent generated games</h3>
              {isLoadingHistory ? (
                <p className="text-sm text-slate-400">Loading history...</p>
              ) : history.length > 0 ? (
                <ul className="space-y-3">
                  {history.map((game) => (
                    <li
                      key={game.id}
                      className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-100">{game.title}</p>
                          <p className="text-xs text-slate-400">
                            {game.genre} • {new Date(game.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGeneratedGame(game)}
                          className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-300 hover:text-sky-200"
                        >
                          Load preview
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-slate-300/80">{game.promptPreview}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400">No generated games yet.</p>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
