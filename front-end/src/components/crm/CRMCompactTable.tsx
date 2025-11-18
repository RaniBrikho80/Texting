import { useState } from 'react';
import { motion } from 'framer-motion';
import { Phone, MessageSquare } from 'lucide-react';
import { CRMClient, STATUS_COLORS, ClientStatus } from '../../types/crm';

interface CRMCompactTableProps {
  clients: CRMClient[];
  onClientClick: (client: CRMClient) => void;
}

export function CRMCompactTable({ clients, onClientClick }: CRMCompactTableProps) {
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  const formatCurrency = (value: number | null | undefined) => {
    if (!value) return '-';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 
               overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.4)]"
    >
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-800/50 border-b border-slate-700/40">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                Client Name
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                Status
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                MRR
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                Contact Person
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                Next Action
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client, index) => {
              const statusColors = STATUS_COLORS[client.status as ClientStatus] || STATUS_COLORS.Lead;
              const isHovered = hoveredRow === client.id;

              return (
                <motion.tr
                  key={client.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: index * 0.02 }}
                  onMouseEnter={() => setHoveredRow(client.id)}
                  onMouseLeave={() => setHoveredRow(null)}
                  onClick={() => onClientClick(client)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onClientClick(client);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="border-b border-slate-700/30 relative cursor-pointer group
                           focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:ring-inset"
                >
                  <td className="px-6 py-4">
                    <div className="text-left">
                      <div className="font-semibold text-white group-hover:text-blue-300 
                                    transition-colors duration-200">
                        {client.client_name}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 font-mono">
                        {client.client_id}
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <span className={`inline-flex px-3 py-1.5 rounded-full text-xs font-medium 
                                    ${statusColors.bg} ${statusColors.text} border ${statusColors.border}
                                    shadow-sm`}>
                      {client.status}
                    </span>
                  </td>

                  <td className="px-6 py-4">
                    <div className="text-emerald-400 font-semibold">
                      {formatCurrency(client.mrr)}
                    </div>
                  </td>

                  <td className="px-6 py-4">
                    <div className="text-slate-200">
                      {client.contact_person || '-'}
                    </div>
                    {client.email && (
                      <div className="text-xs text-slate-400 mt-1">
                        {client.email}
                      </div>
                    )}
                  </td>

                  <td className="px-6 py-4">
                    <div className="text-slate-200 max-w-xs truncate">
                      {client.next_action_required}
                    </div>
                    {client.action_owner && (
                      <div className="text-xs text-slate-400 mt-1">
                        Owner: {client.action_owner}
                      </div>
                    )}
                  </td>

                  <td className="px-6 py-4 relative">
                    <motion.div
                      className="absolute inset-0 -z-10 bg-gradient-to-r from-blue-500/5 to-indigo-500/5
                               pointer-events-none rounded-lg"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: isHovered ? 1 : 0 }}
                      transition={{ duration: 0.2 }}
                    />
                    <motion.div
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ 
                        opacity: isHovered ? 1 : 0,
                        x: isHovered ? 0 : 20 
                      }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-2"
                    >
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          // TODO: Implement call action
                        }}
                        className="p-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 
                                 rounded-lg border border-blue-400/30 hover:border-blue-400/50
                                 transition-all duration-200 shadow-lg shadow-blue-500/10"
                        title="Call Client"
                        disabled={!client.phone}
                      >
                        <Phone className="w-4 h-4" />
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          // TODO: Implement SMS action
                        }}
                        className="p-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 
                                 rounded-lg border border-emerald-400/30 hover:border-emerald-400/50
                                 transition-all duration-200 shadow-lg shadow-emerald-500/10"
                        title="Send SMS"
                        disabled={!client.phone}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </motion.button>
                    </motion.div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {clients.length === 0 && (
        <div className="text-center py-20 text-slate-400">
          <p className="text-lg">No clients found</p>
          <p className="text-sm mt-2">Try adjusting your filters or add a new client</p>
        </div>
      )}
    </motion.div>
  );
}
