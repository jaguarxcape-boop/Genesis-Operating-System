jsx = '''
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  DollarSign,
  Users,
  Wallet,
  Receipt,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useCashierStore } from '../../../store/cashierStore';
import { API_BASE_URL } from '../../../api/config';
import { useTitle } from '../../../hooks/useTitle';
import StudentFinanceDrawer from './components/StudentFinanceDrawer';
import '../AdminFinance.css';

export default function FinanceHub() {
  useTitle('Finance Hub');
  const navigate = useNavigate();
  const { accessToken } = useAuthStore();
  const { activeSession, fetchActiveSession } = useCashierStore();

  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef(null);

  const [metrics, setMetrics] = useState({
    todayCollections: 0,
    transactionsToday: 0,
    activeDebtors: 0,
    totalOutstanding: 0,
  });
  const [metricsLoading, setMetricsLoading] = useState(true);

  const [recentPayments, setRecentPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);

  const [cashierEnabled, setCashierEnabled] = useState(false);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('');

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const debounceRef = useRef(null);

  const authHeaders = () => ({ Authorization: `Bearer ${accessToken}` });
