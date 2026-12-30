import useSWR from 'swr';
import { apiFetch, revalidateResource, toQueryString } from '@/lib/api/client';
import type { AdminNotificationDTO, ApprovalRequestDTO, ArchivedItemDTO } from '@/lib/api/types';

export function useNotifications(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<{
    data: AdminNotificationDTO[];
    unreadCount: number;
    pendingApprovalsCount: number;
  }>(enabled ? '/api/notifications' : null, {
    refreshInterval: 30000,
    revalidateOnFocus: true,
  });

  return {
    notifications: data?.data ?? [],
    unreadCount: data?.unreadCount ?? 0,
    pendingApprovalsCount: data?.pendingApprovalsCount ?? 0,
    error,
    isLoading,
    mutate,
  };
}

export async function markNotificationRead(id: string) {
  await apiFetch('/api/notifications', { method: 'PATCH', body: JSON.stringify({ id }) });
  await revalidateResource('/api/notifications');
}

export async function markAllNotificationsRead() {
  await apiFetch('/api/notifications', { method: 'PATCH', body: JSON.stringify({ markAll: true }) });
  await revalidateResource('/api/notifications');
}

export function useApprovals(status?: 'pending' | 'approved' | 'rejected') {
  const key = `/api/approvals${toQueryString({ status })}`;
  const { data, error, isLoading, mutate } = useSWR<{
    data: ApprovalRequestDTO[];
    counts: { pending: number; approved: number; rejected: number };
  }>(key);

  return {
    requests: data?.data ?? [],
    counts: data?.counts ?? { pending: 0, approved: 0, rejected: 0 },
    error,
    isLoading,
    mutate,
  };
}

async function revalidateAfterApproval() {
  await Promise.all([
    revalidateResource('/api/approvals'),
    revalidateResource('/api/notifications'),
    revalidateResource('/api/archives'),
    revalidateResource('/api/students'),
    revalidateResource('/api/payments'),
    revalidateResource('/api/expenses'),
    revalidateResource('/api/classes'),
    revalidateResource('/api/formations'),
    revalidateResource('/api/users'),
    revalidateResource('/api/dashboard'),
  ]);
}

export async function approveRequest(id: string, reviewNote?: string) {
  const res = await apiFetch(`/api/approvals/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote }),
  });
  await revalidateAfterApproval();
  return res;
}

export async function rejectRequest(id: string, reviewNote?: string) {
  const res = await apiFetch(`/api/approvals/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote }),
  });
  await revalidateAfterApproval();
  return res;
}

export function useArchives(params?: { type?: ArchivedItemDTO['resourceType'] | ''; search?: string }) {
  const key = `/api/archives${toQueryString({ type: params?.type || undefined, search: params?.search })}`;
  const { data, error, isLoading, mutate } = useSWR<{
    data: ArchivedItemDTO[];
    counts: Record<ArchivedItemDTO['resourceType'], number>;
  }>(key);

  return {
    items: data?.data ?? [],
    counts: data?.counts ?? { student: 0, payment: 0, expense: 0, class: 0, formation: 0, user: 0 },
    error,
    isLoading,
    mutate,
  };
}

export async function restoreArchived(resourceType: ArchivedItemDTO['resourceType'], resourceId: string) {
  const res = await apiFetch('/api/archives/restore', {
    method: 'POST',
    body: JSON.stringify({ resourceType, resourceId }),
  });
  await revalidateAfterApproval();
  return res;
}
