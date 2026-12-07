import { useState } from 'react';
import { Button } from '../../components/Button';
import { CreateServerDialog } from './CreateServerDialog';
import { JoinServerDialog } from './JoinServerDialog';

/** Quem ainda não está em nenhum servidor. */
export function EmptyState() {
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);
  const close = () => setDialog(null);

  return (
    <div className="flex h-full items-center justify-center px-10 py-12">
      <div className="max-w-md">
        <h1 className="font-display text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.03em]">
          Você ainda não está em nenhum servidor
        </h1>
        <p className="mt-4 text-chalk-300">
          Crie um para a sua turma ou entre com o convite que alguém te mandou.
        </p>
        <div className="mt-8 flex gap-3">
          <Button onClick={() => setDialog('create')}>Criar servidor</Button>
          <Button variant="quiet" onClick={() => setDialog('join')}>
            Entrar em servidor
          </Button>
        </div>
      </div>
      <CreateServerDialog open={dialog === 'create'} onClose={close} />
      <JoinServerDialog open={dialog === 'join'} onClose={close} />
    </div>
  );
}
