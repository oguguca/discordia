import { Navigate, useParams } from 'react-router';
import { useServer } from './queries';

/** `/servers/:serverId`: abre o primeiro canal de texto do servidor. */
export function ServerIndex() {
  const { serverId = '' } = useParams();
  const server = useServer(serverId);

  if (!server.data) return null;
  const first = server.data.channels.find((c) => c.type === 'TEXT');
  if (first) return <Navigate to={`/servers/${serverId}/channels/${first.id}`} replace />;

  return (
    <div className="flex h-full items-center justify-center p-10">
      <p className="max-w-sm text-center text-chalk-300">
        Este servidor ainda não tem canais de texto.
      </p>
    </div>
  );
}
