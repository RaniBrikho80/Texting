import jwt from 'jsonwebtoken';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export function initializeStaffNotificationSocket(io) {
  const staffNamespace = io.of('/staff-notifications');

  staffNamespace.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'clearvoice-secret-key');
      socket.userId = decoded.id || decoded.sub;
      socket.userEmail = decoded.email;

      const { data: masterAdmin } = await supabaseAdmin
        .from('master_admins')
        .select('id')
        .eq('user_id', socket.userId)
        .single();

      const { data: promptEngineer } = await supabaseAdmin
        .from('prompt_engineers')
        .select('id')
        .eq('user_id', socket.userId)
        .single();

      if (!masterAdmin && !promptEngineer) {
        return next(new Error('Access denied - staff only'));
      }

      socket.isStaff = true;
      socket.isMasterAdmin = !!masterAdmin;
      socket.isPromptEngineer = !!promptEngineer;

      next();
    } catch (error) {
      console.error('[StaffNotificationSocket] Authentication error:', error);
      next(new Error('Invalid token'));
    }
  });

  staffNamespace.on('connection', (socket) => {
    console.log(`[StaffNotificationSocket] Staff connected: ${socket.userId} (admin: ${socket.isMasterAdmin}, PE: ${socket.isPromptEngineer})`);

    socket.on('disconnect', () => {
      console.log(`[StaffNotificationSocket] Staff disconnected: ${socket.userId}`);
    });
  });

  console.log('[StaffNotificationSocket] Staff notification socket handler initialized');
  return staffNamespace;
}
