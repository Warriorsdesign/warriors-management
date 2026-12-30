import useSWR from 'swr';
import { ApiClientError, apiFetch, revalidateResource, toQueryString } from '@/lib/api/client';
import type {
  StudentListItemDTO, StudentListResponse, StudentSortOption, StudentDetailDTO, CreateStudentInput, CreateStudentResult,
  UpdateStudentInput, RecordStudentPaymentInput, PaymentMutationResult, MutationApprovalResult,
} from '@/lib/api/types';
import type { InstallmentStatus, StudentStatus } from '@/lib/types/enums';

const KEY = '/api/students';

export interface UseStudentsParams {
  search?: string;
  formationId?: string[];
  classId?: string[];
  status?: StudentStatus[];
  centerId?: string[];
  paymentStatus?: InstallmentStatus | '';
  sort?: StudentSortOption;
  page?: number;
  pageSize?: number;
}

export function useStudents(params: UseStudentsParams | null) {
  const key = params
    ? `${KEY}${toQueryString({
        search: params.search,
        formationId: params.formationId,
        classId: params.classId,
        status: params.status,
        centerId: params.centerId,
        paymentStatus: params.paymentStatus || undefined,
        sort: params.sort && params.sort !== 'newest' ? params.sort : undefined,
        page: params.page,
        pageSize: params.pageSize,
      })}`
    : null;
  const { data, error, isLoading } = useSWR<StudentListResponse>(key);
  return { data: data?.data ?? [], meta: data?.meta, error, isLoading };
}

export async function exportStudentsExcel(params: Omit<UseStudentsParams, 'page' | 'pageSize'>): Promise<void> {
  const query = toQueryString({
    search: params.search,
    formationId: params.formationId,
    classId: params.classId,
    status: params.status,
    centerId: params.centerId,
    paymentStatus: params.paymentStatus || undefined,
    sort: params.sort && params.sort !== 'newest' ? params.sort : undefined,
  });
  const res = await fetch(`${KEY}/export${query}`, { credentials: 'include' });
  if (!res.ok) {
    let message = "Impossible d'exporter la liste des étudiants.";
    let code: string | undefined;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
      if (body?.code) code = body.code;
    } catch {
      // réponse non-JSON
    }
    throw new ApiClientError(res.status, message, code);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] ?? 'etudiants.xlsx';
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function useStudent(id: string | undefined | null) {
  const { data, error, isLoading, mutate } = useSWR<StudentDetailDTO>(id ? `${KEY}/${id}` : null);
  return { student: data, error, isLoading, mutate };
}

export async function createStudent(input: CreateStudentInput) {
  const result = await apiFetch<CreateStudentResult>(KEY, { method: 'POST', body: JSON.stringify(input) });
  await revalidateResource(KEY);
  return result;
}

export async function updateStudent(id: string, input: UpdateStudentInput) {
  const student = await apiFetch<StudentListItemDTO>(`${KEY}/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
  await revalidateResource(KEY);
  return student;
}

export async function deleteStudent(id: string, reason?: string) {
  const result = await apiFetch<MutationApprovalResult>(`${KEY}/${id}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
  await revalidateResource(KEY);
  await revalidateResource('/api/notifications');
  await revalidateResource('/api/approvals');
  await revalidateResource('/api/archives');
  return result;
}

export async function changeStudentClass(id: string, classId: string) {
  const student = await apiFetch<StudentListItemDTO>(`${KEY}/${id}/class`, {
    method: 'PATCH',
    body: JSON.stringify({ classId }),
  });
  await revalidateResource(KEY);
  return student;
}

export async function changeStudentStatus(id: string, status: StudentStatus, motif?: string, reason?: string) {
  const student = await apiFetch<StudentListItemDTO & MutationApprovalResult>(`${KEY}/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, motif, reason }),
  });
  await revalidateResource(KEY);
  await revalidateResource('/api/notifications');
  await revalidateResource('/api/approvals');
  return student;
}

export async function changeStudentLevel(id: string, levelId: string) {
  const student = await apiFetch<StudentListItemDTO>(`${KEY}/${id}/level`, {
    method: 'PATCH',
    body: JSON.stringify({ levelId }),
  });
  await revalidateResource(KEY);
  return student;
}

export async function recordStudentPayment(id: string, input: RecordStudentPaymentInput) {
  const result = await apiFetch<PaymentMutationResult>(`${KEY}/${id}/payments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  await revalidateResource(KEY);
  await revalidateResource('/api/payments');
  return result;
}
