import { type ChannelView, DEAFENED_ATTRIBUTE, type PublicUser } from '@discordia/shared';
import { useIsSpeaking, useRemoteParticipant } from '@livekit/components-react';
import { type Participant, ParticipantEvent, type Room, Track } from 'livekit-client';
import { HeadphoneOff, MicOff } from 'lucide-react';
import { Avatar } from '../../components/Avatar';
import { useSession } from '../auth/sessionStore';
import { useMembers } from '../servers/queries';
import { useVoiceStates } from './queries';
import { useVoiceSession } from './voiceSession';
import { voiceUsersOf } from './voiceStates';

/** Eventos que mudam os ícones de alguém (o "falando" tem o seu próprio hook). */
const INDICATOR_EVENTS = [
  ParticipantEvent.TrackPublished,
  ParticipantEvent.TrackUnpublished,
  ParticipantEvent.TrackMuted,
  ParticipantEvent.TrackUnmuted,
  ParticipantEvent.AttributesChanged,
];

/** Quem está no canal de voz, logo abaixo da linha dele na lista de canais. */
export function VoiceParticipants({ channel }: { channel: ChannelView }) {
  const states = useVoiceStates(channel.serverId);
  const members = useMembers(channel.serverId);
  const voice = useVoiceSession();
  const { user } = useSession();
  const userIds = voiceUsersOf(states.data, channel.id);
  if (userIds.length === 0) return null;

  // só no canal em que o usuário está dá para saber quem fala, quem mutou e quem ensurdeceu
  const room = voice.channel?.id === channel.id ? voice.room : null;

  return (
    <ul aria-label={`Quem está em ${channel.name}`} className="mt-0.5 mb-1 ml-7 space-y-0.5">
      {userIds.map((id) => {
        const person = members.data?.find((m) => m.user.id === id)?.user ?? {
          id,
          displayName: 'Usuário',
          avatarUrl: null,
          bannerUrl: null,
        };
        if (!room) return <ParticipantRow key={id} user={person} />;
        if (id === user?.id) {
          return (
            <LocalParticipantRow
              key={id}
              user={person}
              room={room}
              muted={voice.controls.micMuted}
              deafened={voice.controls.deafened}
            />
          );
        }
        return <RemoteParticipantRow key={id} user={person} />;
      })}
    </ul>
  );
}

function LocalParticipantRow({
  user,
  room,
  muted,
  deafened,
}: {
  user: PublicUser;
  room: Room;
  muted: boolean;
  deafened: boolean;
}) {
  const speaking = useIsSpeaking(room.localParticipant);
  return <ParticipantRow user={user} speaking={speaking} muted={muted} deafened={deafened} />;
}

function RemoteParticipantRow({ user }: { user: PublicUser }) {
  const participant = useRemoteParticipant(user.id, { updateOnlyOn: INDICATOR_EVENTS });
  // na lista da API, mas ainda não na sala (ou já saiu dela)
  if (!participant) return <ParticipantRow user={user} />;
  return <RemoteIndicators user={user} participant={participant} />;
}

function RemoteIndicators({ user, participant }: { user: PublicUser; participant: Participant }) {
  const speaking = useIsSpeaking(participant);
  const mic = participant.getTrackPublication(Track.Source.Microphone);
  return (
    <ParticipantRow
      user={user}
      speaking={speaking}
      muted={!mic || mic.isMuted}
      deafened={participant.attributes[DEAFENED_ATTRIBUTE] === '1'}
    />
  );
}

function ParticipantRow({
  user,
  speaking = false,
  muted = false,
  deafened = false,
}: {
  user: PublicUser;
  speaking?: boolean;
  muted?: boolean;
  deafened?: boolean;
}) {
  return (
    <li className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-chalk-300">
      <span className={`inline-flex rounded-full ${speaking ? 'speaking-ring' : ''}`}>
        <Avatar user={user} size={20} />
      </span>
      <span className="min-w-0 flex-1 truncate">{user.displayName}</span>
      {muted && (
        <span title="Microfone desligado" className="shrink-0 text-chalk-500">
          <MicOff size={14} aria-hidden />
          <span className="sr-only">(mutado)</span>
        </span>
      )}
      {deafened && (
        <span title="Áudio desligado" className="shrink-0 text-chalk-500">
          <HeadphoneOff size={14} aria-hidden />
          <span className="sr-only">(ensurdecido)</span>
        </span>
      )}
    </li>
  );
}
