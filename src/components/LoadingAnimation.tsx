import { Brain, Cpu, Layers, Zap } from 'lucide-react';
import { useState, useEffect } from 'react';

const STEPS = [
  { icon: Brain, label: 'Analyzing your description...', color: 'text-purple-400' },
  { icon: Cpu, label: 'Running ML classifier...', color: 'text-blue-400' },
  { icon: Layers, label: 'Extracting game parameters...', color: 'text-cyan-400' },
  { icon: Zap, label: 'Generating game code...', color: 'text-green-400' },
];

export function LoadingAnimation() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStep(s => (s + 1) % STEPS.length);
    }, 800);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20">
      <div className="relative mb-6">
        <div className="absolute inset-0 animate-ping rounded-full bg-purple-500/20" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-purple-500/10 ring-2 ring-purple-500/30">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Icon
                key={i}
                className={`absolute h-7 w-7 transition-all duration-300 ${s.color} ${
                  i === step ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                }`}
              />
            );
          })}
        </div>
      </div>

      <div className="mb-4 h-5">
        {STEPS.map((s, i) => (
          <p
            key={i}
            className={`text-sm font-medium transition-all duration-300 ${s.color} ${
              i === step ? 'opacity-100' : 'hidden'
            }`}
          >
            {s.label}
          </p>
        ))}
      </div>

      <div className="flex gap-1.5">
        {STEPS.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 w-8 rounded-full transition-all duration-300 ${
              i <= step ? 'bg-purple-500' : 'bg-slate-700'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
