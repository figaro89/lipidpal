import { accessToken, signOut } from './supabase';
import { lang, t } from './i18n';

import { API_URL } from './config';

export { API_URL };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const token = await accessToken();
  if (!token) throw new ApiError(401, t.apiSignIn);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'accept-language': lang },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
    });
  } catch {
    throw new ApiError(0, t.apiOffline);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  // The server no longer accepts this session (expired, or the account was deleted): back to the sign-in screen.
  if (res.status === 401) {
    await signOut();
    throw new ApiError(401, t.apiExpired);
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? t.apiError(res.status));
  return data as T;
}

// Shapes returned by the server.
export interface Ring {
  value: number;
  reference: number;
  goal: 'reach' | 'stay_below';
}
export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  earned: boolean;
}
export interface Lab {
  taken_on: string;
  ldl: number | null;
  hdl: number | null;
  total: number | null;
  triglycerides: number | null;
  unit: string;
  note: string | null;
}
export interface Plan {
  id: number;
  title: string;
  content: string;
  created_at: string;
}
export interface Home {
  today: string;
  streak: number;
  best_streak: number;
  rings: { meals: number; fiber_g: Ring; sat_fat_g: Ring; sterols_g: Ring };
  badges: Badge[];
  labs: Lab[];
  plan: Plan | null;
  checkins: string[];
  pending_proposals: number;
  quiz: { answered: number; correct: number | null };
  cost: { month: number; limit: number };
}
export interface Meal {
  id: number;
  eaten_at: string;
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  items: { food: string; quantity?: string; estimated: boolean }[];
  notes: string | null;
  fiber_g: number | null;
  sat_fat_g: number | null;
  sterols_g: number | null;
}
export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}
export interface Study {
  title: string;
  url: string;
  published: string | null;
  journal: string | null;
  pub_types: string[];
  abstract: string;
}
export interface Review {
  url: string;
  title: string;
  published: string | null;
  study_type: string;
  ldl_effect: string | null;
  verdict: 'changes_plan' | 'supports_current' | 'watch';
  note: string | null;
}
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
}
export interface QuizResult {
  correct: boolean;
  answer: number;
  explanation: string;
  source: { name: string; url?: string };
  stats: { answered: number; correct: number | null };
}
export interface ShoppingItem {
  id: number;
  aisle: string;
  item: string;
  quantity: string | null;
  checked: number;
}
export interface Proposal {
  id: number;
  summary: string;
  rationale: string;
  sources: string[];
}

export interface Me {
  user_id: string;
  email: string | null;
  since: string | null;
  personal: boolean;
  cost: { month: number; limit: number };
  /** Owner only: everyone's AI spending this month against the global cap. */
  budget?: { month_total: number; limit: number; level: 'none' | 'warning' | 'paused' };
}

export const api = {
  me: () => request<Me>('/api/me'),
  deleteAccount: () => request<{ deleted: true }>('/api/account', { method: 'DELETE', timeoutMs: 30_000 }),
  home: () => request<Home>('/api/home'),
  meals: (days = 14) => request<{ meals: Meal[] }>(`/api/meals?days=${days}`),
  messages: () => request<{ messages: ChatMessage[] }>('/api/messages?limit=60'),
  clearMessages: () => request<{ ok: true }>('/api/messages', { method: 'DELETE' }),
  chat: (text: string, image?: { base64: string; mediaType: string }) =>
    request<{ reply: string }>('/api/chat', { method: 'POST', body: { text, image_base64: image?.base64, media_type: image?.mediaType }, timeoutMs: 180_000 }),
  news: () => request<{ studies: Study[]; reviews: Review[]; sites: { name: string; url: string }[] }>('/api/news', { timeoutMs: 75_000 }),
  quiz: (count = 5) => request<{ questions: QuizQuestion[]; stats: { answered: number; correct: number | null } }>(`/api/quiz?count=${count}`),
  answer: (id: string, choice: number) => request<QuizResult>('/api/quiz/answer', { method: 'POST', body: { id, choice } }),
  shopping: () => request<{ items: ShoppingItem[] }>('/api/shopping'),
  generateShopping: () => request<{ reply: string; items: ShoppingItem[] }>('/api/shopping/generate', { method: 'POST', timeoutMs: 180_000 }),
  checkItem: (id: number, checked: boolean) => request<{ ok: true }>(`/api/shopping/${id}`, { method: 'POST', body: { checked } }),
  proposals: () => request<{ proposals: Proposal[] }>('/api/proposals'),
  decide: (id: number, approve: boolean) => request<{ message: string }>(`/api/proposals/${id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', timeoutMs: 180_000 }),
};
