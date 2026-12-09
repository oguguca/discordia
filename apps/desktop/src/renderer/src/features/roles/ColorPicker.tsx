import { roleColor } from '@discordia/shared';
import { Check } from 'lucide-react';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { Field } from '../../components/Field';
import { ROLE_PALETTE } from './palette';
import { legibleOnDark } from './roleColor';

interface Props {
  /** Texto do campo hex; vazio quer dizer "sem cor". */
  value: string;
  onChange(value: string): void;
  /** Nome mostrado na prévia, já com a cor que os nomes vão ter. */
  sample: string;
  /** Erro vindo de quem salva; a checagem ao sair do campo também mostra. */
  error?: string;
}

/** A cor digitada em `#RRGGBB`, já em minúsculas; `null` para vazio ou inválido. */
export function parseHex(value: string): string | null {
  const parsed = roleColor.safeParse(value.trim());
  return parsed.success ? parsed.data : null;
}

/** Mensagem de cor inválida, a mesma do contrato da API. */
export function hexError(value: string): string | undefined {
  if (value.trim() === '') return undefined;
  const parsed = roleColor.safeParse(value.trim());
  return parsed.success ? undefined : parsed.error.issues[0]?.message;
}

/** Escolha de cor do cargo: "Sem cor", a paleta (um radiogroup) e o campo hex. */
export function ColorPicker({ value, onChange, sample, error }: Props) {
  const labelId = useId();
  const [blurred, setBlurred] = useState(false);
  const swatches = useRef<(HTMLButtonElement | null)[]>([]);
  const color = parseHex(value);
  const checked = ROLE_PALETTE.findIndex((c) => c.hex === color);
  const shownError = (blurred ? hexError(value) : undefined) ?? error;

  function onPaletteKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const from = checked === -1 ? 0 : checked;
    const next = (from + step + ROLE_PALETTE.length) % ROLE_PALETTE.length;
    const entry = ROLE_PALETTE[next];
    if (!entry) return;
    onChange(entry.hex);
    swatches.current[next]?.focus();
  }

  return (
    <div>
      <p id={labelId} className="text-sm font-medium text-chalk-300">
        Cor
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={value.trim() === ''}
          onClick={() => onChange('')}
          className="rounded-md border border-night-400 px-3 py-1.5 text-sm text-chalk-100 transition-colors hover:bg-night-700 aria-pressed:border-marigold-400 aria-pressed:bg-night-700"
        >
          Sem cor
        </button>
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          onKeyDown={onPaletteKeyDown}
          className="flex flex-wrap gap-1.5"
        >
          {ROLE_PALETTE.map((entry, index) => {
            const isChecked = index === checked;
            return (
              <button
                key={entry.hex}
                ref={(el) => {
                  swatches.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isChecked}
                aria-label={entry.name}
                title={entry.name}
                tabIndex={isChecked || (checked === -1 && index === 0) ? 0 : -1}
                onClick={() => onChange(entry.hex)}
                className="grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-night-800 aria-checked:ring-2 aria-checked:ring-chalk-100"
                style={{ backgroundColor: entry.hex }}
              >
                {isChecked && <Check size={14} aria-hidden className="text-night-950" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <div className="w-36">
          <Field
            label="Hex"
            value={value}
            onChange={(e) => onChange(e.currentTarget.value)}
            onBlur={() => setBlurred(true)}
            placeholder="#RRGGBB"
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            error={shownError}
          />
        </div>
        <p className="mt-8 min-w-0 truncate text-sm text-chalk-300">
          Prévia:{' '}
          <span
            className="font-semibold"
            style={color ? { color: legibleOnDark(color) } : undefined}
          >
            {sample}
          </span>
        </p>
      </div>
    </div>
  );
}
