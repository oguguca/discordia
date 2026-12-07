import type { LiveKitRooms } from '../src/modules/voice/livekit';

/** LiveKit em memória para os testes: as salas e quem está nelas, e as salas apagadas. */
export function createFakeLiveKit(): LiveKitRooms & {
  rooms: Map<string, { identity: string; sid: string }[]>;
  deleted: string[];
} {
  const rooms = new Map<string, { identity: string; sid: string }[]>();
  const deleted: string[] = [];
  return {
    rooms,
    deleted,
    async listRooms() {
      return [...rooms.keys()];
    },
    async listParticipants(room) {
      return [...(rooms.get(room) ?? [])];
    },
    async deleteRoom(room) {
      deleted.push(room);
      rooms.delete(room);
    },
  };
}
