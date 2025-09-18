import React, { useState, useEffect } from 'react';
import { Cable as Cannabis, Search, Filter, RefreshCcw, Loader2, AlertCircle, CheckCircle2, Clock, TrendingUp, DollarSign, Package, Truck, Calendar, ChevronDown, ChevronUp, BarChart3, Users, ShoppingCart, X, Check, Zap, ExternalLink } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { motion } from 'framer-motion';

interface Product {
  id: string;
  name: string;
  category: string;
  thcContent: string;
  cbdContent: string;
  price: number;
  stock: number;
  imageUrl: string;
  popularity: number;
}

interface Order {
  id: string;
  customerName: string;
  orderDate: string;
  status: 'pending' | 'processing' | 'completed' | 'cancelled';
  total: number;
  items: number;
  deliveryMethod: 'pickup' | 'delivery';
}

interface SalesData {
  day: string;
  sales: number;
}

interface IntegrationRequestFormData {
  phoneNumber: string;
  consentChecked: boolean;
}

export function DutchieConnect() {
  const { organization } = useOrganization();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [salesData, setSalesData] = useState<SalesData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'analytics'>('products');
  const [isConnected, setIsConnected] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [formData, setFormData] = useState<IntegrationRequestFormData>({
    phoneNumber: '',
    consentChecked: false
  });
  const [formErrors, setFormErrors] = useState<{phoneNumber?: string}>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Simulate API call with timeout
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Mock connection status
      setIsConnected(false);
      
      // Only load mock data if connected
      if (isConnected) {
        // Mock products data
        const mockProducts: Product[] = [
          {
            id: '1',
            name: 'Blue Dream',
            category: 'Flower',
            thcContent: '18%',
            cbdContent: '0.5%',
            price: 45.99,
            stock: 28,
            imageUrl: 'https://images.unsplash.com/photo-1603909223429-69bb7101f420?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 95
          },
          {
            id: '2',
            name: 'Sour Diesel',
            category: 'Flower',
            thcContent: '22%',
            cbdContent: '0.2%',
            price: 49.99,
            stock: 15,
            imageUrl: 'https://images.unsplash.com/photo-1603386329225-868f9b1ee6c9?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 88
          },
          {
            id: '3',
            name: 'Girl Scout Cookies',
            category: 'Flower',
            thcContent: '24%',
            cbdContent: '0.1%',
            price: 52.99,
            stock: 10,
            imageUrl: 'https://images.unsplash.com/photo-1603210119709-26103b48e9a4?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 92
          },
          {
            id: '4',
            name: 'OG Kush Vape Cartridge',
            category: 'Vape',
            thcContent: '85%',
            cbdContent: '0%',
            price: 39.99,
            stock: 42,
            imageUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 78
          },
          {
            id: '5',
            name: 'CBD Tincture',
            category: 'Tincture',
            thcContent: '0.3%',
            cbdContent: '1500mg',
            price: 65.99,
            stock: 35,
            imageUrl: 'https://images.unsplash.com/photo-1590114065464-e0d4c5c1a9b3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 72
          },
          {
            id: '6',
            name: 'Indica Gummies',
            category: 'Edible',
            thcContent: '10mg/piece',
            cbdContent: '0mg',
            price: 24.99,
            stock: 50,
            imageUrl: 'https://images.unsplash.com/photo-1621363542567-9a4d9d2c0b4e?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
            popularity: 85
          }
        ];
        
        // Mock orders data
        const mockOrders: Order[] = [
          {
            id: 'ORD-1234',
            customerName: 'John Smith',
            orderDate: '2025-06-15T14:30:00Z',
            status: 'completed',
            total: 89.97,
            items: 3,
            deliveryMethod: 'pickup'
          },
          {
            id: 'ORD-1235',
            customerName: 'Sarah Johnson',
            orderDate: '2025-06-15T16:45:00Z',
            status: 'processing',
            total: 124.50,
            items: 5,
            deliveryMethod: 'delivery'
          },
          {
            id: 'ORD-1236',
            customerName: 'Michael Brown',
            orderDate: '2025-06-15T17:20:00Z',
            status: 'pending',
            total: 52.99,
            items: 1,
            deliveryMethod: 'pickup'
          },
          {
            id: 'ORD-1237',
            customerName: 'Emily Davis',
            orderDate: '2025-06-15T18:10:00Z',
            status: 'processing',
            total: 78.45,
            items: 2,
            deliveryMethod: 'delivery'
          },
          {
            id: 'ORD-1238',
            customerName: 'Robert Wilson',
            orderDate: '2025-06-15T19:05:00Z',
            status: 'pending',
            total: 45.99,
            items: 1,
            deliveryMethod: 'pickup'
          }
        ];
        
        // Mock sales data
        const mockSalesData: SalesData[] = [
          { day: 'Mon', sales: 1250 },
          { day: 'Tue', sales: 1420 },
          { day: 'Wed', sales: 1650 },
          { day: 'Thu', sales: 1820 },
          { day: 'Fri', sales: 2100 },
          { day: 'Sat', sales: 2450 },
          { day: 'Sun', sales: 1950 }
        ];
        
        setProducts(mockProducts);
        setOrders(mockOrders);
        setSalesData(mockSalesData);
      }
    } catch (error) {
      console.error('Error fetching Dutchie Connect data:', error);
      setError('Failed to load Dutchie Connect data');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate form
    const errors: {phoneNumber?: string} = {};
    if (!formData.phoneNumber.trim()) {
      errors.phoneNumber = 'Phone number is required';
    } else if (!/^\d{10}$/.test(formData.phoneNumber.replace(/\D/g, ''))) {
      errors.phoneNumber = 'Please enter a valid 10-digit phone number';
    }
    
    if (!formData.consentChecked) {
      errors.phoneNumber = 'You must agree to share Dutchie inventory with ClearVoice AI';
    }
    
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Show success message
      setShowRequestModal(false);
      setShowSuccessToast(true);
      
      // Reset form
      setFormData({
        phoneNumber: '',
        consentChecked: false
      });
      
      // Hide success toast after 5 seconds
      setTimeout(() => {
        setShowSuccessToast(false);
      }, 5000);
    } catch (error) {
      console.error('Error submitting integration request:', error);
      setError('Failed to submit integration request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || product.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const categories = ['all', ...Array.from(new Set(products.map(product => product.category)))];
  
  const getStatusColor = (status: Order['status']) => {
    switch (status) {
      case 'pending': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'processing': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'completed': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[500px] w-full">
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <motion.div 
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="w-20 h-20 bg-gradient-to-br from-green-100 to-green-200 
                     rounded-2xl flex items-center justify-center mx-auto mb-4
                     shadow-[0_8px_24px_rgba(22,163,74,0.15)]"
          >
            <Loader2 className="w-10 h-10 text-green-600 animate-spin" />
          </motion.div>
          <p className="text-gray-600 font-medium text-lg">Loading Dutchie Connect data...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="space-y-8"
    >
      {/* Hero Card */}
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="bg-gradient-to-br from-white via-green-50/10 to-emerald-50/20 
                 rounded-xl border border-gray-200/80 overflow-hidden 
                 shadow-[0_10px_30px_rgba(22,163,74,0.08)]
                 hover:shadow-[0_15px_40px_rgba(22,163,74,0.12)]
                 transition-all duration-300"
      >
        <div className="p-8 md:p-10">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-6">
              <div>
                <video
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/Dutchie_Connect_Video.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvRHV0Y2hpZV9Db25uZWN0X1ZpZGVvLm1wNCIsImlhdCI6MTc1MTk0NTQ5OCwiZXhwIjoxOTA5NjI1NDk4fQ.XpIq9BlcnnR7tZABpkPY9SgzYaOw7SRKkPumY-K5-So"
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-[480px] h-[270px] object-cover rounded-lg shadow-inner"
                />
              </div>
            </div>
            
            <motion.div 
              animate={{ boxShadow: ['0 0 0 rgba(239, 68, 68, 0.2)', '0 0 15px rgba(239, 68, 68, 0.4)', '0 0 0 rgba(239, 68, 68, 0.2)'] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="flex items-center gap-3 px-5 py-2.5 bg-red-50/80 backdrop-blur-sm border border-red-200/80 rounded-full"
            >
              <motion.div 
                animate={{ opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="w-3 h-3 bg-red-500 rounded-full"
              ></motion.div>
              <span className="text-red-700 font-medium">Not Connected</span>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Benefits Section */}
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white/80 backdrop-blur-sm rounded-xl border border-gray-200/80 overflow-hidden 
                 shadow-[0_10px_30px_rgba(0,0,0,0.05)]
                 hover:shadow-[0_15px_40px_rgba(0,0,0,0.08)]
                 transition-all duration-300"
      >
        <div className="p-8 md:p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-8">Benefits of Dutchie Connect</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <motion.div 
              whileHover={{ y: -5, transition: { duration: 0.2 } }}
              className="bg-white/40 backdrop-blur-sm p-8 rounded-xl border border-green-100/60
                       shadow-[0_10px_30px_rgba(22,163,74,0.06)]
                       hover:shadow-[0_15px_40px_rgba(22,163,74,0.1)]
                       transition-all duration-300"
            >
              <motion.div 
                whileHover={{ scale: 1.1, transition: { duration: 0.2 } }}
                className="w-14 h-14 bg-gradient-to-br from-green-100 to-green-200 
                         rounded-xl flex items-center justify-center mb-5
                         shadow-[0_5px_15px_rgba(22,163,74,0.15)]"
              >
                <Package className="w-7 h-7 text-green-600" />
              </motion.div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Real-time Inventory Sync</h3>
              <p className="text-gray-700 leading-relaxed">Real-time inventory sync so AI promotes in-stock items only</p>
            </motion.div>
            
            <motion.div 
              whileHover={{ y: -5, transition: { duration: 0.2 } }}
              className="bg-white/40 backdrop-blur-sm p-8 rounded-xl border border-blue-100/60
                       shadow-[0_10px_30px_rgba(59,130,246,0.06)]
                       hover:shadow-[0_15px_40px_rgba(59,130,246,0.1)]
                       transition-all duration-300"
            >
              <motion.div 
                whileHover={{ scale: 1.1, transition: { duration: 0.2 } }}
                className="w-14 h-14 bg-gradient-to-br from-blue-100 to-blue-200 
                         rounded-xl flex items-center justify-center mb-5
                         shadow-[0_5px_15px_rgba(59,130,246,0.15)]"
              >
                <ShoppingCart className="w-7 h-7 text-blue-600" />
              </motion.div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Order Notifications</h3>
              <p className="text-gray-700 leading-relaxed">Auto-calls/texts when orders are ready—reduces pickup wait</p>
            </motion.div>
            
            <motion.div 
              whileHover={{ y: -5, transition: { duration: 0.2 } }}
              className="bg-white/40 backdrop-blur-sm p-8 rounded-xl border border-purple-100/60
                       shadow-[0_10px_30px_rgba(147,51,234,0.06)]
                       hover:shadow-[0_15px_40px_rgba(147,51,234,0.1)]
                       transition-all duration-300"
            >
              <motion.div 
                whileHover={{ scale: 1.1, transition: { duration: 0.2 } }}
                className="w-14 h-14 bg-gradient-to-br from-purple-100 to-purple-200 
                         rounded-xl flex items-center justify-center mb-5
                         shadow-[0_5px_15px_rgba(147,51,234,0.15)]"
              >
                <TrendingUp className="w-7 h-7 text-purple-600" />
              </motion.div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Targeted Promotions</h3>
              <p className="text-gray-700 leading-relaxed">Targeted promotions aligned with Dutchie</p>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {/* Get Connected Card */}
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="bg-gradient-to-br from-white via-blue-50/10 to-indigo-50/20 
                 rounded-xl border border-blue-200/50 overflow-hidden 
                 shadow-[0_10px_30px_rgba(59,130,246,0.08)]
                 hover:shadow-[0_15px_40px_rgba(59,130,246,0.12)]
                 transition-all duration-300"
      >
        <div className="p-8 md:p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Get Connected</h2>
          
          <div className="flex flex-col md:flex-row items-center gap-8 bg-blue-50/70 backdrop-blur-sm p-8 rounded-xl border border-blue-100/80 mb-6">
            <div className="flex-1">
              <div className="flex items-start gap-4">
                <div className="mt-1">
                  <motion.div 
                    animate={{ 
                      y: [0, -5, 0],
                      rotate: [0, 5, 0, -5, 0]
                    }}
                    transition={{ 
                      duration: 5,
                      repeat: Infinity,
                      repeatType: "loop"
                    }}
                    className="w-16 h-16 bg-gradient-to-br from-blue-400/20 to-indigo-400/20 
                             rounded-xl flex items-center justify-center
                             shadow-[0_5px_15px_rgba(59,130,246,0.15)]"
                  >
                    <Cannabis className="w-8 h-8 text-blue-600" />
                  </motion.div>
                </div>
                <div>
                  <p className="text-gray-700 text-lg mb-4 leading-relaxed">
                    Dutchie requires whitelisting for voice-agent integrations. Contact us, and we'll handle setup for you.
                  </p>
                  
                  <motion.button
                    whileHover={{ 
                      scale: 1.03,
                      boxShadow: "0 10px 25px rgba(59, 130, 246, 0.3)"
                    }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setShowRequestModal(true)}
                    className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                             text-white rounded-lg shadow-lg hover:shadow-xl
                             transition-all duration-300 flex items-center gap-2"
                  >
                    <Zap className="w-5 h-5" />
                    Request Integration
                  </motion.button>
                </div>
              </div>
            </div>
            
          </div>
        </div>
      </motion.div>

      {/* Help Section */}
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white/80 backdrop-blur-sm rounded-xl border border-gray-200/80 overflow-hidden 
                 shadow-[0_10px_30px_rgba(0,0,0,0.05)]
                 hover:shadow-[0_15px_40px_rgba(0,0,0,0.08)]
                 transition-all duration-300"
      >
        <div className="p-8 md:p-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Need Help?</h2>
          
          <div className="flex items-center gap-4 bg-gray-50/80 p-6 rounded-xl border border-gray-100/80">
            <motion.a 
              href="#"
              whileHover={{ 
                scale: 1.02,
                color: "#4f46e5",
                transition: { duration: 0.2 }
              }}
              className="text-blue-600 hover:text-indigo-600 font-medium text-lg flex items-center gap-3 
                       transition-all duration-300"
            >
              <ExternalLink className="w-5 h-5" />
              View Dutchie Connect FAQ
            </motion.a>
          </div>
        </div>
      </motion.div>

      {/* Request Integration Modal */}
      {showRequestModal && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4"
        >
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-2xl max-w-md w-full border border-gray-200/50"
          >
            <div className="p-6 border-b border-gray-200/80">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img 
                    src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/dutchie_logo.png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvZHV0Y2hpZV9sb2dvLnBuZyIsImlhdCI6MTc1MTk0MzQwOCwiZXhwIjoxOTA5NjIzNDA4fQ.cGXMR-Se5svEucGnj1191DHDgzqT4kJettcQ69IHJyU" 
                    alt="Dutchie Logo" 
                    className="w-12 h-12 object-contain drop-shadow-md"
                  />
                  <h2 className="text-2xl font-bold bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">Request Integration</h2>
                </div>
                <button
                  onClick={() => setShowRequestModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-2 rounded-full hover:bg-gray-100/80"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <form onSubmit={handleRequestIntegration} className="p-8 space-y-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Store Name
                </label>
                <input
                  type="text"
                  value="Demo Dispensary"
                  readOnly
                  className="w-full px-4 py-3 bg-gray-100/80 border border-gray-200/80 rounded-xl text-gray-700 cursor-not-allowed font-medium"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Store ID
                </label>
                <input
                  type="text"
                  value="123456"
                  readOnly
                  className="w-full px-4 py-3 bg-gray-100/80 border border-gray-200/80 rounded-xl text-gray-700 cursor-not-allowed font-medium"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Contact Email
                </label>
                <input
                  type="email"
                  value="demo@dispensary.com"
                  readOnly
                  className="w-full px-4 py-3 bg-gray-100/80 border border-gray-200/80 rounded-xl text-gray-700 cursor-not-allowed font-medium"
                />
              </div>
              
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={formData.phoneNumber}
                  onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})}
                  placeholder="(555) 123-4567"
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 ${
                    formErrors.phoneNumber ? 'border-red-300 bg-red-50' : 'border-gray-200'
                  }`}
                  required
                />
                {formErrors.phoneNumber && (
                  <p className="mt-1 text-sm text-red-600">{formErrors.phoneNumber}</p>
                )}
              </div>
              
              <div className="flex items-start gap-3 bg-blue-50/50 p-4 rounded-xl border border-blue-100/50">
                <input
                  type="checkbox"
                  id="consent"
                  checked={formData.consentChecked}
                  onChange={(e) => setFormData({...formData, consentChecked: e.target.checked})}
                  className="mt-1 h-5 w-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  required
                />
                <label htmlFor="consent" className="text-sm font-medium text-gray-700">
                  I agree to share Dutchie inventory with ClearVoice AI
                </label>
              </div>
              
              <div className="flex justify-end gap-3 pt-6">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="px-5 py-3 text-gray-700 bg-gray-100/80 hover:bg-gray-200/80 rounded-xl transition-all duration-300 font-medium"
                >
                  Cancel
                </button>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl 
                           shadow-lg hover:shadow-xl transition-all duration-300 
                           flex items-center gap-2 disabled:opacity-50 font-medium"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5" />
                      Submit Request
                    </>
                  )}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}

      {/* Success Toast */}
      {showSuccessToast && (
        <motion.div 
          initial={{ opacity: 0, x: 100 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 100 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="fixed bottom-6 right-6 bg-gradient-to-r from-green-50 to-emerald-50/80 
                   backdrop-blur-sm border border-green-200/80 text-green-800 
                   rounded-xl shadow-xl p-5 flex items-center gap-4 max-w-md"
        >
          <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-6 h-6 text-green-600" />
          </div>
          <p className="font-medium">Request sent! We'll be in touch within 1 business day</p>
          <motion.button 
            whileHover={{ scale: 1.1, rotate: 90 }}
            onClick={() => setShowSuccessToast(false)}
            className="ml-auto text-green-600 hover:text-green-800 p-1 rounded-full hover:bg-green-100/50"
          >
            <X className="w-5 h-5" />
          </motion.button>
        </motion.div>
      )}

      {/* Error Message */}
      {error && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="flex items-center gap-4 p-6 bg-gradient-to-r from-red-50 to-red-100/50 
                   text-red-700 rounded-xl border border-red-200/80 shadow-lg"
        >
          <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-6 h-6 text-red-600" />
          </div>
          <p className="text-base font-medium">{error}</p>
          <motion.button
            whileHover={{ scale: 1.1, rotate: 90 }}
            onClick={() => setError(null)}
            className="ml-auto p-2 hover:bg-red-200/50 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </motion.button>
        </motion.div>
      )}
    </motion.div>
  );
}