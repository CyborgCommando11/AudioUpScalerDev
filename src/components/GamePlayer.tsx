import { useRef, useEffect, useState } from "react";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  ExternalLink,
  Code2,
  Copy,
  Check,
} from "lucide-react";
import { api } from "../hooks/useApi";
import type { Game } from "../types/game";

interface Props {
  game: Game;
  onBack: () => void;
}

export function GamePlayer({ game, onBack }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument;
      if (doc) {
        doc.open();
        doc.write(game.html);
        doc.close();
      }
    }
  }, [game]);

  const toggleFullscreen = () => {
    if (!fullscreen) {
      iframeRef.current?.parentElement?.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
    setFullscreen(!fullscreen);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(game.html);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-slate-400 hover:text-slate-200 transition-colors text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to generator
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCode(!showCode)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              showCode
                ? "bg-violet-600/20 text-violet-400 border border-violet-500/30"
                : "bg-slate-800/50 text-slate-400 border border-slate-700/30 hover:text-slate-200"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            {showCode ? "Hide Code" : "View Code"}
          </button>
          <a
            href={api.playUrl(game.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/50 text-slate-400 border border-slate-700/30 hover:text-slate-200 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in Tab
          </a>
          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/50 text-slate-400 border border-slate-700/30 hover:text-slate-200 transition-all"
          >
            {fullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Game Info */}
      <div className="bg-slate-900/60 border border-slate-800/60 rounded-xl p-4 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">{game.title}</h2>
            <p className="text-sm text-slate-400 mt-0.5">{game.description}</p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-blue-600/10 text-blue-400 text-xs font-medium border border-blue-500/20">
            {game.style}
          </span>
        </div>
      </div>

      {/* Game Frame */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800/60 bg-slate-900 shadow-2xl shadow-black/30">
        <iframe
          ref={iframeRef}
          title={game.title}
          className="w-full border-0"
          style={{ height: "600px" }}
          sandbox="allow-scripts allow-same-origin"
        />
      </div>

      {/* Code View */}
      {showCode && (
        <div className="mt-4 bg-slate-900/80 border border-slate-800/60 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-800/50 border-b border-slate-700/30">
            <span className="text-xs font-medium text-slate-400">
              Generated HTML Source
            </span>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-700/50 text-slate-300 hover:text-white transition-all"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-green-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy HTML
                </>
              )}
            </button>
          </div>
          <pre className="p-4 text-xs text-slate-300 overflow-auto max-h-96 leading-relaxed">
            <code>{game.html}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
