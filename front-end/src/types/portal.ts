// Portal-specific types
export interface Lead {
  id: string;
  organizationName: string;
  contactName: string;
  email: string;
  phone: string;
  stage: LeadStage;
  lastContact: string;
  value: number;
  priority: 'high' | 'medium' | 'low';
  source: string;
  assignedTo: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  notes: string;
}

export type LeadStage = 'lead' | 'qualified' | 'proposal' | 'contract' | 'onboarded' | 'live';

export interface SMSMessage {
  id: string;
  message_body: string;
  timestamp: string;
  direction: 'inbound' | 'outbound';
  status: 'pending' | 'sent' | 'delivered' | 'failed';
  from_number: string;
  to_number: string;
  sent_by?: string;
}

interface SMSThread {
  leadId: string;
  messages: SMSMessage[];
  unreadCount: number;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  type: 'call' | 'email' | 'meeting' | 'follow-up' | 'other';
  leadId?: string;
  assignedTo?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SMSTemplate {
  id: string;
  name: string;
  description?: string;
  template_body: string;
  category: string;
  is_active: boolean;
  usage_count: number;
  variables: string[];
  created_at: string;
  updated_at: string;
}