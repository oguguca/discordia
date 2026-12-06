import { MicOff, MonitorUp, Volume2 } from 'lucide-react';

/** Cena decorativa: um canal de voz com a turma. É o que o app faz de melhor. */
const friends = [
  { name: 'Bia', color: 'bg-rose-400', speaking: true },
  { name: 'Gus', color: 'bg-sky-400', muted: true },
  { name: 'Léo', color: 'bg-mint-400', sharing: true },
  { name: 'Nanda', color: 'bg-marigold-400' },
];

export function VoiceRoomScene() {
  return (
    <div aria-hidden className="w-full max-w-72">
      <div className="flex items-center gap-2 text-chalk-300">
        <Volume2 size={18} strokeWidth={2.2} />
        <span className="font-medium">resenha</span>
      </div>
      <ul className="mt-3 space-y-2.5 border-l border-night-600 pl-4">
        {friends.map((f) => (
          <li key={f.name} className="flex items-center gap-3">
            <span
              className={`grid size-8 place-items-center rounded-full text-sm font-semibold text-night-950 ${f.color} ${f.speaking ? 'speaking-ring' : ''}`}
            >
              {f.name[0]}
            </span>
            <span className={f.speaking ? 'text-chalk-100' : 'text-chalk-300'}>{f.name}</span>
            {f.muted && <MicOff size={15} className="text-coral-400" />}
            {f.sharing && (
              <span className="ml-auto flex items-center gap-1 rounded bg-coral-400/15 px-1.5 py-0.5 text-xs font-semibold text-coral-400">
                <MonitorUp size={13} />
                ao vivo
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
