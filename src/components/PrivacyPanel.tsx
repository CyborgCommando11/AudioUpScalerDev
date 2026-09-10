interface PrivacyPanelProps {
  onClose: () => void;
}

export function PrivacyPanel({ onClose }: PrivacyPanelProps) {
  return (
    <article className="panel mx-auto max-w-3xl space-y-6 p-6 sm:p-8">
      <header className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
          Privacy
        </p>
        <h2 className="text-2xl font-bold text-white">What stays on this device</h2>
        <p className="text-sm leading-relaxed text-slate-400">
          AudioUpScaler is local-first. You can preview, queue, and encode without signing in
          and without any environment variables. Nothing here is a lifetime unlock or a
          subscription. Each full download is a separate payment for that file.
        </p>
      </header>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-100">Never leaves this browser</h3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-400">
          <li>Source files you drop or pick from a remembered folder.</li>
          <li>Free preview encodes (15 / 30 / 60 seconds, or the unpaid “Full” 30-second cap).</li>
          <li>The queue, waveforms, meters, and IndexedDB render store.</li>
          <li>Recipes, spatial snapshots, and share URLs — those hashes hold settings JSON only, never audio.</li>
          <li>The “This browser” My Cloud stand-in. That is IndexedDB on this device, not hosted storage.</li>
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-100">Leaves only if you opt in</h3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-400">
          <li>
            <strong className="font-medium text-slate-200">Pay to download</strong> opens Stripe
            Checkout. Stripe never receives audio. The checkout payload is payment metadata:
            queue-use ids and a hash of source bytes plus codec / layout / rate / preset.
          </li>
          <li>
            <strong className="font-medium text-slate-200">Save to my cloud</strong> uploads the
            paid full render you chose — after that file’s purchase, never a preview, never an
            unpaid neighbour in a batch. You pick hosted storage or a project you paste.
          </li>
          <li>
            History <em>metadata</em> (filename, codec, layout) may sync if you connect Supabase.
            That is separate from the audio blob.
          </li>
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-100">What we do not do</h3>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-400">
          <li>No dark patterns: preview stays free, and paying one file does not unlock the batch.</li>
          <li>No audio to Stripe. No x402 or agent-pay.</li>
          <li>No required account to audition a track.</li>
          <li>No hidden analytics pixels in this app shell.</li>
        </ul>
      </section>

      <p className="text-sm leading-relaxed text-slate-500">
        You can keep working offline with no project connected. Disconnect My Cloud or forget a
        remembered folder at any time; local download still works when cloud sync fails.
      </p>

      <button
        type="button"
        onClick={onClose}
        className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
      >
        Back to the mixer
      </button>
    </article>
  );
}
