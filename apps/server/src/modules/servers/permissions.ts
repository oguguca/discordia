import type { MemberRole } from '@discordia/shared';

export function canManageServer(role: MemberRole): boolean {
  return role === 'OWNER';
}

export function canManageChannels(role: MemberRole): boolean {
  return role === 'OWNER';
}

export function canEditMessage(userId: string, authorId: string): boolean {
  return userId === authorId;
}
