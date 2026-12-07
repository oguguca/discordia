import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { getApiUrl } from '../../lib/api';

/** Mostra em qual servidor o app vai entrar, com atalho para trocar. */
export function ServerFooter() {
  const apiUrl = useQuery({ queryKey: ['config', 'apiUrl'], queryFn: getApiUrl });
  const host = apiUrl.data ? new URL(apiUrl.data).host : '…';
  return (
    <p className="mt-10 text-sm text-chalk-500">
      Conectando a <span className="text-chalk-300">{host}</span>{' '}
      <Link
        to="/settings"
        className="text-chalk-300 underline underline-offset-2 hover:text-chalk-100"
      >
        Alterar…
      </Link>
    </p>
  );
}
