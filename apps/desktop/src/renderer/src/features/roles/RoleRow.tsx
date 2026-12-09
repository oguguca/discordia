import type { RoleView } from '@discordia/shared';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import type { DragEvent } from 'react';
import { IconButton } from '../../components/IconButton';

export type Direction = 'up' | 'down';

interface RoleRowProps {
  role: RoleView;
  count: number;
  selected: boolean;
  first: boolean;
  last: boolean;
  dropTarget: boolean;
  onSelect(): void;
  onMove(direction: Direction): void;
  onDragStart(e: DragEvent<HTMLLIElement>): void;
  onDragOver(e: DragEvent<HTMLLIElement>): void;
  onDrop(e: DragEvent<HTMLLIElement>): void;
  onDragEnd(): void;
}

/** Uma linha da lista de cargos: alça de arrastar, cor, nome, nº de pessoas, subir e descer. */
export function RoleRow({
  role,
  count,
  selected,
  first,
  last,
  dropTarget,
  onSelect,
  onMove,
  ...drag
}: RoleRowProps) {
  return (
    <li
      data-role={role.id}
      draggable
      {...drag}
      className={`flex items-center gap-1 rounded-md pl-1 transition-colors ${
        selected ? 'bg-night-700' : 'hover:bg-night-700/60'
      } ${dropTarget ? 'outline-2 outline-marigold-400' : ''}`}
    >
      <span aria-hidden title="Arraste para mudar a ordem" className="cursor-grab text-chalk-500">
        <GripVertical size={16} />
      </span>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm"
      >
        <ColorDot color={role.color} />
        <span className="min-w-0 flex-1 truncate">{role.name}</span>
        <PeopleCount count={count} />
      </button>
      <IconButton
        label={`Subir ${role.name}`}
        data-move="up"
        disabled={first}
        onClick={() => onMove('up')}
        className="disabled:pointer-events-none disabled:opacity-30"
      >
        <ChevronUp size={16} aria-hidden />
      </IconButton>
      <IconButton
        label={`Descer ${role.name}`}
        data-move="down"
        disabled={last}
        onClick={() => onMove('down')}
        className="disabled:pointer-events-none disabled:opacity-30"
      >
        <ChevronDown size={16} aria-hidden />
      </IconButton>
    </li>
  );
}

/** Bolinha da cor do cargo; sem cor, só o contorno. */
export function ColorDot({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden
      className="size-3 shrink-0 rounded-full border border-night-400"
      style={color ? { backgroundColor: color, borderColor: color } : undefined}
    />
  );
}

function PeopleCount({ count }: { count: number }) {
  return (
    <span className="shrink-0 text-xs text-chalk-500 tabular-nums">
      {count}
      <span className="sr-only">{count === 1 ? ' pessoa' : ' pessoas'}</span>
    </span>
  );
}
