import { useState } from 'react';
import {
  Crosshair, Diamond, Shield, Footprints, Zap, Palette,
  Settings, Cpu, Sparkles, ChevronDown, ChevronUp, Heart,
} from 'lucide-react';
import type { GameBlueprint, Mechanic } from '../ai/ml-engine';
import { MECHANIC_KEYS, THEME_KEYS, THEME_COLORS } from '../ai/ml-engine';

interface Props {
  blueprint: GameBlueprint;
  onChange: (bp: GameBlueprint) => void;
  mlSuggestions?: Partial<GameBlueprint>;
  onApplySuggestions?: () => void;
}

const MECHANIC_INFO: Record<string, { icon: typeof Crosshair; label: string; desc: string }> = {
  shooting:        { icon: Crosshair, label: 'Shooting', desc: 'Fire bullets at enemies' },
  collecting:      { icon: Diamond, label: 'Collecting', desc: 'Gather coins and gems' },
  dodging:         { icon: Shield, label: 'Dodging', desc: 'Avoid incoming obstacles' },
  platforming:     { icon: Footprints, label: 'Platforming', desc: 'Jump between platforms' },
  chasing:         { icon: Zap, label: 'Chasing', desc: 'Pursue or be pursued' },
  survival:        { icon: Heart, label: 'Survival', desc: 'Stay alive as long as possible' },
  racing:          { icon: Zap, label: 'Racing', desc: 'Move fast, compete for speed' },
  puzzle:          { icon: Settings, label: 'Puzzle', desc: 'Solve challenges' },
  building:        { icon: Settings, label: 'Building', desc: 'Place and construct' },
  'tower-defense': { icon: Shield, label: 'Tower Defense', desc: 'Defend against waves' },
};

const ENEMY_AI_OPTIONS: { value: GameBlueprint['enemyAI']; label: string; desc: string }[] = [
  { value: 'random', label: 'Random', desc: 'Move unpredictably' },
  { value: 'chase', label: 'Chase', desc: 'Pursue the player directly' },
  { value: 'patrol', label: 'Patrol', desc: 'Move in patterns' },
  { value: 'swarm', label: 'Swarm', desc: 'Coordinate as a group' },
  { value: 'sniper', label: 'Sniper', desc: 'Aim then strike' },
];

const POWER_UP_OPTIONS = [
  { id: 'shield', label: 'Shield', color: '#44ddff' },
  { id: 'speed', label: 'Speed Boost', color: '#44ff44' },
  { id: 'multishot', label: 'Multi-Shot', color: '#ff4444' },
  { id: 'magnet', label: 'Magnet', color: '#ff44ff' },
  { id: 'slowmo', label: 'Slow Motion', color: '#ffff44' },
];

type SectionId = 'mechanics' | 'theme' | 'player' | 'enemies' | 'powerups' | 'physics' | 'visuals';

export default function GameCustomizer({ blueprint: bp, onChange, mlSuggestions, onApplySuggestions }: Props) {
  const [openSections, setOpenSections] = useState<Set<SectionId>>(
    new Set(['mechanics', 'theme'])
  );

  const toggle = (id: SectionId) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  };

  const update = (partial: Partial<GameBlueprint>) => {
    onChange({ ...bp, ...partial });
  };

  const toggleMechanic = (m: Mechanic) => {
    const has = bp.mechanics.includes(m);
    const next = has ? bp.mechanics.filter(x => x !== m) : [...bp.mechanics, m];
    if (next.length === 0) return;
    update({ mechanics: next as Mechanic[] });
  };

  const togglePowerUp = (id: string) => {
    const has = bp.powerUpTypes.includes(id);
    update({ powerUpTypes: has ? bp.powerUpTypes.filter(x => x !== id) : [...bp.powerUpTypes, id] });
  };

  return (
    <div className="space-y-3">
      {/* ML Suggestions Banner */}
      {mlSuggestions && Object.keys(mlSuggestions).length > 0 && (
        <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-purple-300 text-sm">
            <Sparkles className="w-4 h-4" />
            <span>ML suggests adjustments based on your preferences</span>
          </div>
          {onApplySuggestions && (
            <button
              onClick={onApplySuggestions}
              className="px-3 py-1 text-xs font-medium bg-purple-500/20 text-purple-300 rounded-lg hover:bg-purple-500/30 transition"
            >
              Apply
            </button>
          )}
        </div>
      )}

      {/* Mechanics */}
      <Section title="Game Mechanics" icon={Crosshair} id="mechanics" open={openSections.has('mechanics')} onToggle={toggle}>
        <p className="text-xs text-gray-500 mb-3">Select one or more mechanics to combine into your game</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {MECHANIC_KEYS.map((m) => {
            const info = MECHANIC_INFO[m];
            if (!info) return null;
            const active = bp.mechanics.includes(m);
            return (
              <button
                key={m}
                onClick={() => toggleMechanic(m)}
                className={`flex items-center gap-2 p-2.5 rounded-xl text-left text-sm transition-all border ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                    : 'bg-white/[0.02] border-white/5 text-gray-400 hover:border-white/10 hover:text-gray-300'
                }`}
              >
                <info.icon className="w-4 h-4 shrink-0" />
                <div>
                  <div className="font-medium text-xs">{info.label}</div>
                  <div className="text-[10px] opacity-60 leading-tight">{info.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </Section>

      {/* Theme */}
      <Section title="Theme & Colors" icon={Palette} id="theme" open={openSections.has('theme')} onToggle={toggle}>
        <div className="grid grid-cols-5 gap-2 mb-4">
          {THEME_KEYS.map((t) => {
            const colors = THEME_COLORS[t];
            const active = bp.theme === t;
            return (
              <button
                key={t}
                onClick={() => update({
                  theme: t,
                  colorPrimary: colors.primary,
                  colorSecondary: colors.secondary,
                  colorAccent: colors.accent,
                  colorBg: colors.bg,
                })}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl text-xs transition-all border ${
                  active ? 'border-white/20 bg-white/5' : 'border-transparent hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex gap-0.5">
                  <div className="w-3 h-3 rounded-full" style={{ background: colors.primary }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: colors.secondary }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: colors.accent }} />
                </div>
                <span className={`capitalize ${active ? 'text-white' : 'text-gray-500'}`}>{t}</span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-4 gap-3">
          <ColorInput label="Primary" value={bp.colorPrimary} onChange={v => update({ colorPrimary: v })} />
          <ColorInput label="Secondary" value={bp.colorSecondary} onChange={v => update({ colorSecondary: v })} />
          <ColorInput label="Accent" value={bp.colorAccent} onChange={v => update({ colorAccent: v })} />
          <ColorInput label="Background" value={bp.colorBg} onChange={v => update({ colorBg: v })} />
        </div>
      </Section>

      {/* Player */}
      <Section title="Player" icon={Footprints} id="player" open={openSections.has('player')} onToggle={toggle}>
        <div className="grid grid-cols-2 gap-4">
          <Slider label="Speed" value={bp.playerSpeed} min={1} max={10} step={0.5}
            onChange={v => update({ playerSpeed: v })} />
          <Slider label="Size" value={bp.playerSize} min={10} max={50} step={2}
            onChange={v => update({ playerSize: v })} />
          <Slider label="Starting Lives" value={bp.startingLives} min={1} max={9} step={1}
            onChange={v => update({ startingLives: v })} />
          <Slider label="Score Multiplier" value={bp.scoreMultiplier} min={1} max={5} step={0.5}
            onChange={v => update({ scoreMultiplier: v })} />
        </div>
      </Section>

      {/* Enemies */}
      <Section title="Enemy AI" icon={Cpu} id="enemies" open={openSections.has('enemies')} onToggle={toggle}>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <Slider label="Enemy Count" value={bp.enemyCount} min={1} max={20} step={1}
            onChange={v => update({ enemyCount: v })} />
          <Slider label="Enemy Speed" value={bp.enemySpeed} min={0.5} max={10} step={0.5}
            onChange={v => update({ enemySpeed: v })} />
          <Slider label="Difficulty Ramp" value={bp.difficultyRamp} min={0.1} max={3} step={0.1}
            onChange={v => update({ difficultyRamp: v })} />
        </div>
        <p className="text-xs text-gray-500 mb-2">AI Behavior</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {ENEMY_AI_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => update({ enemyAI: opt.value })}
              className={`p-2 rounded-xl text-center text-xs transition-all border ${
                bp.enemyAI === opt.value
                  ? 'bg-red-500/15 border-red-500/30 text-red-300'
                  : 'bg-white/[0.02] border-white/5 text-gray-400 hover:border-white/10'
              }`}
            >
              <div className="font-medium">{opt.label}</div>
              <div className="text-[10px] opacity-50 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>
      </Section>

      {/* Power-ups */}
      <Section title="Power-Ups" icon={Zap} id="powerups" open={openSections.has('powerups')} onToggle={toggle}>
        <div className="flex items-center gap-3 mb-3">
          <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
            <input type="checkbox" checked={bp.hasPowerUps}
              onChange={e => update({ hasPowerUps: e.target.checked })}
              className="rounded bg-gray-800 border-gray-600" />
            Enable power-ups
          </label>
        </div>
        {bp.hasPowerUps && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {POWER_UP_OPTIONS.map(pu => {
              const active = bp.powerUpTypes.includes(pu.id);
              return (
                <button
                  key={pu.id}
                  onClick={() => togglePowerUp(pu.id)}
                  className={`flex flex-col items-center gap-1 p-2.5 rounded-xl text-xs transition-all border ${
                    active
                      ? 'border-white/20 bg-white/5 text-white'
                      : 'border-white/5 bg-white/[0.02] text-gray-500 hover:text-gray-300'
                  }`}
                >
                  <div className="w-4 h-4 rounded-full" style={{ background: active ? pu.color : '#333' }} />
                  <span>{pu.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Section>

      {/* Physics & Visuals */}
      <Section title="Physics & Visuals" icon={Settings} id="physics" open={openSections.has('physics')} onToggle={toggle}>
        <div className="grid grid-cols-2 gap-4">
          <Slider label="Gravity" value={bp.gravity} min={0} max={2} step={0.1}
            onChange={v => update({ gravity: v })} />
          <Slider label="Friction" value={bp.friction} min={0.8} max={1} step={0.01}
            onChange={v => update({ friction: v })} />
          <Slider label="Particle Density" value={bp.particleDensity} min={0} max={1} step={0.1}
            onChange={v => update({ particleDensity: v })} />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
              <input type="checkbox" checked={bp.hasParticles}
                onChange={e => update({ hasParticles: e.target.checked })}
                className="rounded bg-gray-800 border-gray-600" />
              Particles
            </label>
          </div>
        </div>
      </Section>
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────

function Section({ title, icon: Icon, id, open, onToggle, children }: {
  title: string; icon: typeof Settings; id: SectionId;
  open: boolean; onToggle: (id: SectionId) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-white/5 rounded-xl overflow-hidden bg-gray-900/30">
      <button
        onClick={() => onToggle(id)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <Icon className="w-4 h-4 text-cyan-400" />
          {title}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-gray-400">{label}</span>
        <span className="text-xs text-cyan-400 code-font">{value}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5
          [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-cyan-400
          [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:cursor-pointer
          [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(79,195,247,0.4)]"
      />
    </div>
  );
}

function ColorInput({ label, value, onChange }: {
  label: string; value: string; onChange: (v: string) => void;
}) {
  return (
    <div>
      <span className="text-xs text-gray-400 block mb-1">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color" value={value} onChange={e => onChange(e.target.value)}
          className="w-8 h-8 rounded-lg border border-white/10 cursor-pointer bg-transparent"
        />
        <span className="text-xs text-gray-500 code-font">{value}</span>
      </div>
    </div>
  );
}
