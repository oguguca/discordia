import type { MessagePage, MessageView } from '@discordia/shared';
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryClient';
import { addMessage, type MessagePages, removeMessage, replaceMessage } from './messageCache';

// ---------- aplicar respostas e eventos no cache (usado também pelo useRealtimeSync)

export function applyNewMessage(client: QueryClient, message: MessageView): void {
  client.setQueryData<MessagePages>(qk.messages(message.channelId), (d) =>
    d ? addMessage(d, message) : d,
  );
}

export function applyEditedMessage(client: QueryClient, message: MessageView): void {
  client.setQueryData<MessagePages>(qk.messages(message.channelId), (d) =>
    d ? replaceMessage(d, message) : d,
  );
}

export function applyDeletedMessage(client: QueryClient, channelId: string, messageId: string) {
  client.setQueryData<MessagePages>(qk.messages(channelId), (d) =>
    d ? removeMessage(d, messageId) : d,
  );
}

// ---------- queries

/** Histórico do canal, 50 por página; a próxima página começa antes da mais antiga já vista. */
export function useMessages(channelId: string) {
  return useInfiniteQuery({
    queryKey: qk.messages(channelId),
    queryFn: ({ pageParam }) =>
      api.request<MessagePage>(
        `/channels/${channelId}/messages` +
          (pageParam ? `?before=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages.at(-1)?.id : undefined),
  });
}

// ---------- mutações

export function useSendMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId, content }: { channelId: string; content: string }) =>
      api.request<MessageView>(`/channels/${channelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      }),
    onSuccess: (message) => applyNewMessage(client, message),
  });
}

export function useEditMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
      api.request<MessageView>(`/messages/${messageId}`, {
        method: 'PATCH',
        body: JSON.stringify({ content }),
      }),
    onSuccess: (message) => applyEditedMessage(client, message),
  });
}

export function useDeleteMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId }: { channelId: string; messageId: string }) =>
      api.request<void>(`/messages/${messageId}`, { method: 'DELETE' }),
    onSuccess: (_, { channelId, messageId }) => applyDeletedMessage(client, channelId, messageId),
  });
}
