export interface DNCEntry {
  id: string;
  organization_id: string;
  phone_number: string;
  source: 'manual' | 'opt_out' | 'bounce' | 'complaint' | 'system';
  conversation_id?: string;
  reason?: string;
  added_by_user_id?: string;
  added_by_user_email?: string;
  created_at: string;
  updated_at: string;
}

export interface DNCListResponse {
  entries: DNCEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface AddToDNCRequest {
  conversation_id: string;
  reason?: string;
}
