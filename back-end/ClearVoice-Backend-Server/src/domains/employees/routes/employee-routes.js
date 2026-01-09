// employee-routes.js
// API endpoints for managing AI Employees (Workforce)
// Base Path: /api/v1/employees

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { requireOrganization } from '../../../shared/middleware/organization.js';

const router = express.Router();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const handleError = (res, error, message = 'An error occurred', statusCode = 500) => {
  console.error(`[EmployeeRoutes] ${message}:`, error);
  return res.status(statusCode).json({ error: message, details: error?.message });
};

// ============================================================================
// EMPLOYEE ROLES (Job Type Catalog)
// ============================================================================

router.get('/roles', authenticateToken, async (req, res) => {
  try {
    const { category, industry, is_management } = req.query;

    let query = supabase
      .from('employee_roles')
      .select('*')
      .eq('is_active', true)
      .order('category')
      .order('role_name');

    if (category) query = query.eq('category', category);
    if (industry) query = query.in('industry', [industry, 'universal']);
    if (is_management !== undefined) query = query.eq('is_management_role', is_management === 'true');

    const { data, error } = await query;

    if (error) return handleError(res, error, 'Failed to fetch employee roles');

    res.json({ roles: data });
  } catch (error) {
    handleError(res, error, 'Error fetching employee roles');
  }
});

// ============================================================================
// AI EMPLOYEES CRUD
// ============================================================================

router.get('/', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;

    const { status, division, manager_id, include_tasks } = req.query;

    let query = supabase
      .from('ai_employees')
      .select(`
        *,
        role:employee_roles(*),
        manager:ai_employees!ai_employees_manager_id_fkey(id, display_name, employee_code),
        subordinates:ai_employees!ai_employees_manager_id_fkey(count)
      `)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (status) query = query.eq('status', status);
    if (division) query = query.eq('division', division);
    if (manager_id === 'null') {
      query = query.is('manager_id', null);
    } else if (manager_id) {
      query = query.eq('manager_id', manager_id);
    }

    const { data: employees, error } = await query;

    if (error) return handleError(res, error, 'Failed to fetch employees');

    let result = employees;

    if (include_tasks === 'true') {
      const employeeIds = employees.map(e => e.id);
      const { data: tasks } = await supabase
        .from('employee_tasks')
        .select('*')
        .in('employee_id', employeeIds)
        .in('status', ['pending', 'in_progress'])
        .order('created_at', { ascending: false });

      const tasksByEmployee = {};
      (tasks || []).forEach(task => {
        if (!tasksByEmployee[task.employee_id]) {
          tasksByEmployee[task.employee_id] = [];
        }
        tasksByEmployee[task.employee_id].push(task);
      });

      result = employees.map(emp => ({
        ...emp,
        current_tasks: tasksByEmployee[emp.id] || []
      }));
    }

    res.json({ employees: result });
  } catch (error) {
    handleError(res, error, 'Error fetching employees');
  }
});

router.get('/hierarchy', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;

    const { data: employees, error } = await supabase
      .from('ai_employees')
      .select(`
        *,
        role:employee_roles(*),
        current_task:employee_tasks(id, task_name, status, progress_percent, progress_message)
      `)
      .eq('organization_id', organizationId)
      .neq('status', 'terminated')
      .order('created_at');

    if (error) return handleError(res, error, 'Failed to fetch employee hierarchy');

    const leaders = employees.filter(e => !e.manager_id);
    const subordinateMap = {};
    
    employees.forEach(emp => {
      if (emp.manager_id) {
        if (!subordinateMap[emp.manager_id]) {
          subordinateMap[emp.manager_id] = [];
        }
        subordinateMap[emp.manager_id].push({
          ...emp,
          current_task: emp.current_task?.find(t => t.status === 'in_progress') || emp.current_task?.[0] || null
        });
      }
    });

    const hierarchy = leaders.map(leader => ({
      ...leader,
      current_task: leader.current_task?.find(t => t.status === 'in_progress') || leader.current_task?.[0] || null,
      direct_reports: subordinateMap[leader.id] || [],
      direct_report_count: (subordinateMap[leader.id] || []).length
    }));

    res.json({ 
      hierarchy,
      total_employees: employees.length,
      total_leaders: leaders.length
    });
  } catch (error) {
    handleError(res, error, 'Error fetching employee hierarchy');
  }
});

router.get('/:id', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { id } = req.params;

    const { data: employee, error } = await supabase
      .from('ai_employees')
      .select(`
        *,
        role:employee_roles(*),
        manager:ai_employees!ai_employees_manager_id_fkey(id, display_name, employee_code)
      `)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (error) return handleError(res, error, 'Failed to fetch employee', 404);

    const { data: subordinates } = await supabase
      .from('ai_employees')
      .select('id, display_name, employee_code, status, division')
      .eq('manager_id', id);

    const { data: recentTasks } = await supabase
      .from('employee_tasks')
      .select('*')
      .eq('employee_id', id)
      .order('created_at', { ascending: false })
      .limit(10);

    res.json({ 
      employee: {
        ...employee,
        subordinates: subordinates || [],
        recent_tasks: recentTasks || []
      }
    });
  } catch (error) {
    handleError(res, error, 'Error fetching employee');
  }
});

router.post('/', authenticateToken, requireOrganization, requirePermission('organizations:manage'), async (req, res) => {
  try {
    const organizationId = req.organization.id;

    const {
      display_name,
      role_id,
      custom_title,
      division,
      manager_id,
      worker_type = 'ai_agent',
      phone_number,
      avatar_url,
      ai_agent_config,
      metadata
    } = req.body;

    if (!display_name) {
      return res.status(400).json({ error: 'Display name is required' });
    }

    const { count } = await supabase
      .from('ai_employees')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId);

    const employeeCode = `${worker_type === 'ai_agent' ? 'AI' : 'HM'}-${String((count || 0) + 1).padStart(4, '0')}`;

    const { data: employee, error } = await supabase
      .from('ai_employees')
      .insert({
        organization_id: organizationId,
        employee_code: employeeCode,
        display_name,
        role_id,
        custom_title,
        division,
        manager_id,
        worker_type,
        phone_number,
        avatar_url,
        ai_agent_config: ai_agent_config || {},
        metadata: metadata || {},
        status: 'active'
      })
      .select(`
        *,
        role:employee_roles(*)
      `)
      .single();

    if (error) return handleError(res, error, 'Failed to create employee');

    console.log(`[EmployeeRoutes] Created employee ${employeeCode} for org ${organizationId}`);

    res.status(201).json({ employee });
  } catch (error) {
    handleError(res, error, 'Error creating employee');
  }
});

router.patch('/:id', authenticateToken, requireOrganization, requirePermission('organizations:manage'), async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { id } = req.params;

    const allowedFields = [
      'display_name', 'role_id', 'custom_title', 'division', 'manager_id',
      'phone_number', 'status', 'status_message', 'avatar_url', 'ai_agent_config', 'metadata'
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });
    updates.updated_at = new Date().toISOString();

    if (updates.status === 'terminated') {
      updates.terminated_at = new Date().toISOString();
    }

    const { data: employee, error } = await supabase
      .from('ai_employees')
      .update(updates)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select(`
        *,
        role:employee_roles(*)
      `)
      .single();

    if (error) return handleError(res, error, 'Failed to update employee');

    res.json({ employee });
  } catch (error) {
    handleError(res, error, 'Error updating employee');
  }
});

router.delete('/:id', authenticateToken, requireOrganization, requirePermission('organizations:manage'), async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { id } = req.params;
    const { permanent } = req.query;

    if (permanent === 'true') {
      const { error } = await supabase
        .from('ai_employees')
        .delete()
        .eq('id', id)
        .eq('organization_id', organizationId);

      if (error) return handleError(res, error, 'Failed to delete employee');
    } else {
      const { error } = await supabase
        .from('ai_employees')
        .update({ 
          status: 'terminated', 
          terminated_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .eq('organization_id', organizationId);

      if (error) return handleError(res, error, 'Failed to terminate employee');
    }

    res.json({ success: true });
  } catch (error) {
    handleError(res, error, 'Error deleting employee');
  }
});

// ============================================================================
// EMPLOYEE TASKS
// ============================================================================

router.get('/:id/tasks', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { id } = req.params;
    const { status, limit = 20 } = req.query;

    let query = supabase
      .from('employee_tasks')
      .select('*')
      .eq('employee_id', id)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(parseInt(limit));

    if (status) query = query.eq('status', status);

    const { data: tasks, error } = await query;

    if (error) return handleError(res, error, 'Failed to fetch tasks');

    res.json({ tasks });
  } catch (error) {
    handleError(res, error, 'Error fetching employee tasks');
  }
});

router.post('/:id/tasks', authenticateToken, requireOrganization, requirePermission('organizations:manage'), async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { id: employeeId } = req.params;
    const userId = req.user?.id;

    const {
      task_name,
      task_description,
      task_type,
      priority = 'normal',
      due_at,
      metadata
    } = req.body;

    if (!task_name) {
      return res.status(400).json({ error: 'Task name is required' });
    }

    const { data: task, error } = await supabase
      .from('employee_tasks')
      .insert({
        organization_id: organizationId,
        employee_id: employeeId,
        task_name,
        task_description,
        task_type,
        priority,
        due_at,
        assigned_by: userId,
        status: 'pending',
        progress_percent: 0,
        metadata: metadata || {}
      })
      .select()
      .single();

    if (error) return handleError(res, error, 'Failed to create task');

    res.status(201).json({ task });
  } catch (error) {
    handleError(res, error, 'Error creating task');
  }
});

router.patch('/tasks/:taskId', authenticateToken, requireOrganization, requirePermission('organizations:manage'), async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { taskId } = req.params;

    const allowedFields = [
      'task_name', 'task_description', 'task_type', 'status', 
      'progress_percent', 'progress_message', 'priority', 'due_at',
      'result_summary', 'result_data', 'metadata'
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });
    updates.updated_at = new Date().toISOString();

    if (updates.status === 'in_progress' && !req.body.started_at) {
      updates.started_at = new Date().toISOString();
    }
    if (updates.status === 'completed') {
      updates.completed_at = new Date().toISOString();
      updates.progress_percent = 100;
    }

    const { data: task, error } = await supabase
      .from('employee_tasks')
      .update(updates)
      .eq('id', taskId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) return handleError(res, error, 'Failed to update task');

    res.json({ task });
  } catch (error) {
    handleError(res, error, 'Error updating task');
  }
});

// ============================================================================
// TASK ACTIONS (Action Log)
// ============================================================================

router.get('/tasks/:taskId/actions', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { taskId } = req.params;

    const { data: task } = await supabase
      .from('employee_tasks')
      .select('id')
      .eq('id', taskId)
      .eq('organization_id', organizationId)
      .single();
    
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const { data: actions, error } = await supabase
      .from('employee_task_actions')
      .select(`
        *,
        delegated_to:ai_employees!employee_task_actions_delegated_to_employee_id_fkey(id, display_name, employee_code)
      `)
      .eq('task_id', taskId)
      .order('sequence_number', { ascending: true });

    if (error) return handleError(res, error, 'Failed to fetch task actions');

    res.json({ actions });
  } catch (error) {
    handleError(res, error, 'Error fetching task actions');
  }
});

router.post('/tasks/:taskId/actions', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;
    const { taskId } = req.params;

    const { data: task } = await supabase
      .from('employee_tasks')
      .select('id')
      .eq('id', taskId)
      .eq('organization_id', organizationId)
      .single();
    
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const { data: lastAction } = await supabase
      .from('employee_task_actions')
      .select('sequence_number')
      .eq('task_id', taskId)
      .order('sequence_number', { ascending: false })
      .limit(1)
      .single();

    const nextSequence = (lastAction?.sequence_number || 0) + 1;

    const {
      employee_id,
      action_type,
      action_name,
      action_description,
      status = 'completed',
      input_data,
      output_data,
      call_id,
      message_id,
      delegated_to_employee_id
    } = req.body;

    const { data: action, error } = await supabase
      .from('employee_task_actions')
      .insert({
        task_id: taskId,
        employee_id,
        action_type,
        action_name,
        action_description,
        sequence_number: nextSequence,
        status,
        input_data: input_data || {},
        output_data: output_data || {},
        call_id,
        message_id,
        delegated_to_employee_id,
        started_at: new Date().toISOString(),
        completed_at: status === 'completed' ? new Date().toISOString() : null
      })
      .select()
      .single();

    if (error) return handleError(res, error, 'Failed to create task action');

    res.status(201).json({ action });
  } catch (error) {
    handleError(res, error, 'Error creating task action');
  }
});

// ============================================================================
// STATISTICS
// ============================================================================

router.get('/stats/overview', authenticateToken, requireOrganization, async (req, res) => {
  try {
    const organizationId = req.organization.id;

    const [
      { count: totalEmployees },
      { count: activeEmployees },
      { count: managersCount },
      { count: pendingTasks },
      { count: completedTasks }
    ] = await Promise.all([
      supabase.from('ai_employees').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId),
      supabase.from('ai_employees').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId).eq('status', 'active'),
      supabase.from('ai_employees').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId).is('manager_id', null),
      supabase.from('employee_tasks').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId).in('status', ['pending', 'in_progress']),
      supabase.from('employee_tasks').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId).eq('status', 'completed')
    ]);

    res.json({
      stats: {
        total_employees: totalEmployees || 0,
        active_employees: activeEmployees || 0,
        leaders: managersCount || 0,
        pending_tasks: pendingTasks || 0,
        completed_tasks: completedTasks || 0
      }
    });
  } catch (error) {
    handleError(res, error, 'Error fetching employee stats');
  }
});

export default router;
