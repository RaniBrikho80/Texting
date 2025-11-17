// CRM Client Types

export interface CRMClient {
  id: string;
  organization_id: string;
  client_id: string;
  client_name: string;
  contact_person?: string | null;
  email?: string | null;
  phone?: string | null;
  contract_value?: number | null;
  mrr?: number | null;
  status: ClientStatus;
  current_phase: string;
  next_action_required: string;
  action_owner?: string | null;
  priority?: ClientPriority | null;
  due_date?: string | null;
  last_contact_date?: string | null;
  days_since_contact?: number | null;
  revenue_status?: RevenueStatus | null;
  blockers_issues?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type ClientStatus =
  | 'Lead'
  | 'Contract Signed'
  | 'Onboarding'
  | 'Setup in Progress'
  | 'Testing'
  | 'Live/Running'
  | 'On Hold'
  | 'Churned';

export type ClientPriority = 'High' | 'Medium' | 'Low';

export type RevenueStatus =
  | 'Not Yet Paying'
  | 'Pending First Payment'
  | 'Paying - Active'
  | 'Payment Issue'
  | 'Churned';

export interface CRMMetrics {
  total_clients: number;
  total_mrr: number;
  clients_onboarding: number;
  clients_testing: number;
  high_priority_clients: number;
  clients_on_hold: number;
  total_contract_value: number;
}

export interface CRMFilterOptions {
  statuses: string[];
  priorities: string[];
  action_owners: string[];
  revenue_statuses: string[];
}

export interface CRMFilters {
  status?: string;
  priority?: string;
  action_owner?: string;
  revenue_status?: string;
  search?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

// Status color mapping for conditional formatting
export const STATUS_COLORS: Record<ClientStatus, { bg: string; text: string; border: string }> = {
  'Lead': {
    bg: 'bg-yellow-500/20',
    text: 'text-yellow-300',
    border: 'border-yellow-400/50'
  },
  'Contract Signed': {
    bg: 'bg-green-500/20',
    text: 'text-green-300',
    border: 'border-green-400/50'
  },
  'Onboarding': {
    bg: 'bg-blue-500/20',
    text: 'text-blue-300',
    border: 'border-blue-400/50'
  },
  'Setup in Progress': {
    bg: 'bg-cyan-500/20',
    text: 'text-cyan-300',
    border: 'border-cyan-400/50'
  },
  'Testing': {
    bg: 'bg-pink-500/20',
    text: 'text-pink-300',
    border: 'border-pink-400/50'
  },
  'Live/Running': {
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-300',
    border: 'border-emerald-400/50'
  },
  'On Hold': {
    bg: 'bg-red-500/20',
    text: 'text-red-300',
    border: 'border-red-400/50'
  },
  'Churned': {
    bg: 'bg-slate-500/20',
    text: 'text-slate-400',
    border: 'border-slate-500/50'
  }
};
