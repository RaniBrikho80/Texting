import { KpiData, QueueStatusData, ScheduleItem, LeadSummary, NotificationItem, QualityMetricData, DateRange } from '../types';

// Utility for random delays
const delay = (min: number = 400, max: number = 800) => 
  new Promise(resolve => setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min));

// Deterministic random number generator using date seed
const seededRandom = (seed: string) => {
  const x = Math.sin(seed.split('').reduce((a, b) => a + b.charCodeAt(0), 0)) * 10000;
  return x - Math.floor(x);
};

// Generate consistent mock data based on date
const generateDailyData = (date: string, baseValue: number, variance: number = 0.2) => {
  const seed = `${date}-${baseValue}`;
  const random = seededRandom(seed);
  return Math.floor(baseValue + (random - 0.5) * baseValue * variance);
};

const dashboardMockApi = {
  async kpiToday(dateRange: DateRange = 'ytd'): Promise<KpiData> {
    await delay();
    
    const today = new Date().toDateString();
    const baseDate = dateRange === 'today' ? today : `${dateRange}-avg`;
    
    return {
      todayCalls: generateDailyData(baseDate, 127, 0.3),
      todayCallsTrend: seededRandom(`${baseDate}-calls-trend`) > 0.5 ? 
        Math.floor(seededRandom(`${baseDate}-calls-trend-val`) * 15) + 5 : 
        -(Math.floor(seededRandom(`${baseDate}-calls-trend-val`) * 10) + 2),
      
      answerRate: Math.floor(85 + seededRandom(`${baseDate}-answer`) * 12),
      answerRateTrend: seededRandom(`${baseDate}-answer-trend`) > 0.6 ? 
        Math.floor(seededRandom(`${baseDate}-answer-trend-val`) * 8) + 2 : 
        -(Math.floor(seededRandom(`${baseDate}-answer-trend-val`) * 5) + 1),
      
      avgHandleTime: Math.floor(180 + seededRandom(`${baseDate}-handle`) * 120), // 3-5 minutes
      avgHandleTimeTrend: seededRandom(`${baseDate}-handle-trend`) > 0.5 ? 
        Math.floor(seededRandom(`${baseDate}-handle-trend-val`) * 20) + 5 : 
        -(Math.floor(seededRandom(`${baseDate}-handle-trend-val`) * 15) + 3),
      
      missedCalls: generateDailyData(baseDate, 8, 0.5),
      missedCallsTrend: seededRandom(`${baseDate}-missed-trend`) > 0.3 ? 
        Math.floor(seededRandom(`${baseDate}-missed-trend-val`) * 5) + 1 : 
        -(Math.floor(seededRandom(`${baseDate}-missed-trend-val`) * 8) + 2)
    };
  },

  async queueStatus(): Promise<QueueStatusData> {
    await delay();
    
    const seed = new Date().toTimeString();
    return {
      waiting: Math.floor(seededRandom(`${seed}-waiting`) * 12),
      longestWait: Math.floor(seededRandom(`${seed}-longest`) * 300) + 60, // 1-5 minutes
      agentsAvailable: Math.floor(seededRandom(`${seed}-available`) * 5) + 2,
      totalAgents: 8
    };
  },

  async scheduleToday(): Promise<ScheduleItem[]> {
    await delay();
    
    const names = ['John Smith', 'Sarah Johnson', 'Michael Brown', 'Emily Davis', 'Robert Wilson', 'Jennifer Martinez', 'David Thompson', 'Lisa Anderson'];
    const sources = ['Website', 'Referral', 'Cold Call', 'LinkedIn', 'Google Ads'];
    
    const today = new Date();
    const items: ScheduleItem[] = [];
    
    for (let i = 0; i < Math.floor(seededRandom(`schedule-${today.toDateString()}`) * 8) + 3; i++) {
      const hour = 9 + Math.floor(seededRandom(`schedule-hour-${i}`) * 8);
      const minute = Math.floor(seededRandom(`schedule-min-${i}`) * 4) * 15;
      const time = new Date(today);
      time.setHours(hour, minute, 0, 0);
      
      items.push({
        id: `schedule-${i}`,
        type: seededRandom(`schedule-type-${i}`) > 0.7 ? 'meeting' : 'callback',
        title: seededRandom(`schedule-type-${i}`) > 0.7 ? 'Demo Meeting' : 'Follow-up Call',
        leadName: names[Math.floor(seededRandom(`schedule-name-${i}`) * names.length)],
        time: time.toISOString(),
        priority: seededRandom(`schedule-priority-${i}`) > 0.7 ? 'high' : 
                 seededRandom(`schedule-priority-${i}`) > 0.4 ? 'medium' : 'low'
      });
    }
    
    return items.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
  },

  async recentLeads(): Promise<LeadSummary[]> {
    await delay();
    
    const names = ['Alex Cooper', 'Morgan Taylor', 'Jordan Davis', 'Casey Wilson', 'Riley Johnson', 'Jamie Thompson', 'Quinn Anderson', 'Blake Martinez'];
    const sources = ['Website', 'Referral', 'Cold Call', 'LinkedIn', 'Google Ads', 'Partner'];
    const statuses: LeadSummary['status'][] = ['new', 'contacted', 'qualified', 'converted', 'lost'];
    
    const leads: LeadSummary[] = [];
    
    for (let i = 0; i < 5; i++) {
      const addedTime = new Date();
      addedTime.setHours(addedTime.getHours() - Math.floor(seededRandom(`lead-time-${i}`) * 12));
      
      leads.push({
        id: `lead-${i}`,
        name: names[Math.floor(seededRandom(`lead-name-${i}`) * names.length)],
        source: sources[Math.floor(seededRandom(`lead-source-${i}`) * sources.length)],
        status: statuses[Math.floor(seededRandom(`lead-status-${i}`) * statuses.length)],
        addedAt: addedTime.toISOString()
      });
    }
    
    return leads;
  },

  async notifications(): Promise<NotificationItem[]> {
    await delay();
    
    const notifications: NotificationItem[] = [
      {
        id: 'notif-1',
        type: 'system',
        severity: 'info',
        title: 'System Update',
        message: 'AI voice models updated with improved clarity',
        timestamp: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
        read: false,
        dismissible: true
      },
      {
        id: 'notif-2',
        type: 'qa',
        severity: 'warning',
        title: 'Quality Alert',
        message: 'Call quality score below threshold on extension 1024',
        timestamp: new Date(Date.now() - 7200000).toISOString(), // 2 hours ago
        read: false,
        dismissible: true
      },
      {
        id: 'notif-3',
        type: 'alert',
        severity: 'success',
        title: 'Campaign Complete',
        message: 'Q1 Lead Outreach campaign completed with 94% success rate',
        timestamp: new Date(Date.now() - 14400000).toISOString(), // 4 hours ago
        read: true,
        dismissible: true
      },
      {
        id: 'notif-4',
        type: 'system',
        severity: 'error',
        title: 'API Rate Limit',
        message: 'Approaching daily API rate limit (85% used)',
        timestamp: new Date(Date.now() - 21600000).toISOString(), // 6 hours ago
        read: false,
        dismissible: false
      }
    ];
    
    return notifications;
  },

  async qualityMetrics(dateRange: DateRange = 'today'): Promise<QualityMetricData> {
    await delay();
    
    const days = dateRange === 'today' ? 1 : dateRange === '7days' ? 7 : 30;
    const data: QualityMetricData = {
      csat: [],
      firstCallResolution: [],
      transfersPerCall: []
    };
    
    for (let i = 0; i < days; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      data.csat.push({
        date: dateStr,
        value: 82 + seededRandom(`csat-${dateStr}`) * 16 // 82-98%
      });
      
      data.firstCallResolution.push({
        date: dateStr,
        value: 75 + seededRandom(`fcr-${dateStr}`) * 20 // 75-95%
      });
      
      data.transfersPerCall.push({
        date: dateStr,
        value: 0.15 + seededRandom(`transfers-${dateStr}`) * 0.25 // 0.15-0.4
      });
    }
    
    return {
      csat: data.csat.reverse(),
      firstCallResolution: data.firstCallResolution.reverse(),
      transfersPerCall: data.transfersPerCall.reverse()
    };
  },

  // Existing endpoints (maintained for compatibility)
  async activeCall() {
    await delay();
    return null; // No active call by default
  },

  async phoneStatus() {
    await delay();
    return {
      registered: true,
      extension: '1001',
      status: 'available'
    };
  },

  async transferHistory() {
    await delay();
    return []; // Empty transfer history by default
  }
};

export default dashboardMockApi;