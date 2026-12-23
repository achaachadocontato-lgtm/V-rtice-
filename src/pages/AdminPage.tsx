import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Truck,
  Shirt,
  Settings,
  ShieldAlert,
  Lock,
  LogOut,
  FileBarChart2,
  ArrowLeft,
  Bell,
} from 'lucide-react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  listAllProductCostsAdmin,
  listAllProductsAdmin,
  listAuditLogsAdmin,
  listCouponsAdmin,
  listCustomersAdmin,
  listSuppliersAdmin,
} from '../lib/storeService';
import {
  AuditLog,
  Coupon,
  Order,
  Product,
  ProductCost,
  StoreSettings,
  Supplier,
  SupportRequest,
  UserProfile,
} from '../types/store';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminPendingPurchaseTab } from './admin/AdminPendingPurchaseTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminSuppliersTab } from './admin/AdminSuppliersTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminReportsTab } from './admin/AdminReportsTab';

type AdminTab =
  | 'dashboard'
  | 'pending'
  | 'orders'
  | 'reports'
  | 'products'
  | 'suppliers'
  | 'settings';

interface AdminPageProps {
  settings: StoreSettings;
  onRefreshStore: () => Promise<void>;
  onGoToStorefront: () => void;
}

export function AdminPage({ settings, onRefreshStore, onGoToStorefront }: AdminPageProps) {
  const { user, authReady, isAdmin, role, signInWithGoogle, logout, getIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [loading, setLoading] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [serverAdminStatus, setServerAdminStatus] = useState<'idle' | 'checking' | 'verified' | 'denied'>('idle');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productCosts, setProductCosts] = useState<Record<string, ProductCost>>({});
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [newOrderAlert, setNewOrderAlert] = useState<string | null>(null);
  const initialOrdersLoadedRef = useRef(false);
  const seenOrderIdsRef = useRef<Set<string>>(new Set());

  const loadStaticAdminData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [p, pc, s, c, cu, al] = await Promise.all([
        listAllProductsAdmin(),
        listAllProductCostsAdmin(),
        listSuppliersAdmin(),
        listCouponsAdmin(),
        listCustomersAdmin(),
        listAuditLogsAdmin(),
      ]);
      setProducts(p);
      const costMap: Record<string, ProductCost> = {};
      for (const item of pc) costMap[item.productId] = item;
      setProductCosts(costMap);
      setSuppliers(s);
      setCoupons(c);
      setCustomers(cu);
      setAuditLogs(al);
    } finally {
      setLoading(false);
    }
  };

  // Cryptographically confirm admin session on Express backend before unlocking workspace
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setServerAdminStatus('idle');
      return;
    }
    let cancelled = false;
    setServerAdminStatus('checking');
    const verifyOnServer = async () => {
      try {
        const token = await getIdToken();
        if (!token) {
          if (!cancelled) setServerAdminStatus('denied');
          return;
        }
        const res = await fetch('/api/admin/session', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!cancelled) {
          setServerAdminStatus(res.ok ? 'verified' : 'denied');
        }
      } catch {
        if (!cancelled) setServerAdminStatus('denied');
      }
    };
    void verifyOnServer();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin, getIdToken]);

  const adminAuthorized = authReady && isAdmin && serverAdminStatus === 'verified';

  // Initial catalog/supplier/customer/log fetch when admin is authenticated & server-verified
  useEffect(() => {
    if (adminAuthorized) {
      void loadStaticAdminData();
    }
  }, [adminAuthorized]);

  // Real-time Firestore listener for ORDERS (strictly gated on server-verified admin)
  useEffect(() => {
    if (!adminAuthorized) {
      setOrders([]);
      initialOrdersLoadedRef.current = false;
      seenOrderIdsRef.current.clear();
      return;
    }

    const q = query(collection(db, 'orders'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as Order);
        // Sort newest first safely
        list.sort((a, b) => {
          const at =
            a.createdAt && typeof (a.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          const bt =
            b.createdAt && typeof (b.createdAt as { toMillis?: () => number }).toMillis === 'function'
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          return bt - at;
        });

        if (initialOrdersLoadedRef.current) {
          for (const ord of list) {
            if (!seenOrderIdsRef.current.has(ord.id)) {
              setNewOrderAlert(`Novo pedido recebido em tempo real: ${ord.orderCode} (${ord.customer.fullName})`);
              break;
            }
          }
        } else {
          initialOrdersLoadedRef.current = true;
        }

        seenOrderIdsRef.current = new Set(list.map((o) => o.id));
        setOrders(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return unsubscribe;
  }, [adminAuthorized]);

  // Real-time Firestore listener for SUPPORT REQUESTS
  useEffect(() => {
    if (!adminAuthorized) {
      setSupportRequests([]);
      return;
    }

    const q = query(collection(db, 'supportRequests'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setSupportRequests(snapshot.docs.map((d) => d.data() as SupportRequest));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'supportRequests');
      }
    );

    return unsubscribe;
  }, [adminAuthorized]);

  const handleAdminSignIn = async () => {
    setLoginBusy(true);
    setLoginError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Não foi possível concluir a autenticação.'
      );
    } finally {
      setLoginBusy(false);
    }
  };

  // --- Shell 1: Auth checking ---
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#111111] text-zinc-300 flex items-center justify-center px-6">
        <p className="text-xs tracking-[0.2em] uppercase">Verificando credenciais...</p>
      </div>
    );
  }

  // --- Shell 2: Exclusive Admin Login Screen (/admin) ---
  if (!user) {
    return (
      <div className="min-h-screen bg-[#111111] flex flex-col justify-between px-6 py-10">
        <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
          <span className="font-serif text-xl tracking-[0.24em] text-white">VÉRTICE</span>
          <button
            type="button"
            onClick={onGoToStorefront}
            className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ir para a loja</span>
          </button>
        </div>

        <div className="max-w-md w-full mx-auto bg-[#1A1A1A] border border-zinc-800 p-8 sm:p-10 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[#C9A96E] text-xs uppercase tracking-[0.18em]">
              <Lock className="w-3.5 h-3.5" />
              <span>Área administrativa</span>
            </div>
            <h1 className="font-serif text-3xl text-white">Acesso exclusivo</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Esta interface é restrita ao proprietário autorizado da loja. Todas as operações são
              validadas no servidor e pelas regras de segurança do Cloud Firestore.
            </p>
          </div>

          {loginError && (
            <p className="text-xs text-red-300 bg-red-950/60 border border-red-900 p-3">
              {loginError}
            </p>
          )}

          <button
            type="button"
            disabled={loginBusy}
            onClick={() => void handleAdminSignIn()}
            className="w-full py-3.5 bg-[#C9A96E] text-[#111111] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#d8bc86] transition-colors cursor-pointer disabled:opacity-50"
          >
            {loginBusy ? 'Autenticando...' : 'Entrar com conta Google autorizada'}
          </button>

          <div className="pt-4 border-t border-zinc-800 text-[11px] text-zinc-500 space-y-1">
            <p>Função exigida: <span className="font-mono text-zinc-300">admin</span> (e-mail verificado)</p>
            <p>Contas de clientes (<span className="font-mono">customer</span>) têm acesso bloqueado.</p>
          </div>
        </div>

        <p className="text-center text-[11px] text-zinc-600">
          Painel administrativo isolado · VÉRTICE Moda Masculina
        </p>
      </div>
    );
  }

  // --- Shell 3: Strict Access Denied for Customers or failed server verification ---
  if (!isAdmin || serverAdminStatus === 'denied') {
    return (
      <div className="min-h-screen bg-[#111111] flex items-center justify-center px-6">
        <div className="max-w-md w-full bg-[#1A1A1A] border border-zinc-800 p-8 text-center space-y-5">
          <ShieldAlert className="w-10 h-10 text-red-400 mx-auto stroke-[1.5]" />
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.18em] text-red-400">Acesso negado (403)</p>
            <h1 className="font-serif text-3xl text-white">Permissão insuficiente</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              A conta <strong className="font-mono text-zinc-200">{user.email}</strong> está
              autenticada com função <strong className="font-mono text-zinc-200">{role}</strong> e
              não possui permissão validada no servidor para acessar o painel administrativo.
            </p>
          </div>
          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToStorefront}
              className="w-full py-3 bg-white text-[#111111] text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Voltar para a loja
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full py-3 border border-zinc-700 text-zinc-300 text-xs uppercase tracking-wider hover:border-zinc-500 cursor-pointer"
            >
              Sair e trocar de conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Shell 3b: Wait for cryptographic backend check before showing admin UI ---
  if (serverAdminStatus !== 'verified') {
    return (
      <div className="min-h-screen bg-[#111111] text-zinc-300 flex items-center justify-center px-6">
        <p className="text-xs tracking-[0.2em] uppercase">Validando sessão administrativa no servidor...</p>
      </div>
    );
  }

  // --- Shell 4: Authorized Full-Screen Admin Workspace ---
  const pendingPurchaseCount = orders.filter(
    (o) =>
      o.paymentStatus === 'paid' &&
      (!o.supplierPurchaseConfirmed ||
        ['pagamento_aprovado', 'aguardando_compra_fornecedor'].includes(o.status))
  ).length;

  const navItems: Array<{
    key: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'dashboard', label: 'Visão geral', icon: LayoutDashboard },
    { key: 'pending', label: `Pendentes de compra (${pendingPurchaseCount})`, icon: ShoppingCart },
    { key: 'orders', label: `Pedidos (${orders.length})`, icon: Package },
    { key: 'reports', label: 'Relatórios financeiros', icon: FileBarChart2 },
    { key: 'products', label: 'Produtos & Estoque', icon: Shirt },
    { key: 'suppliers', label: 'Fornecedores', icon: Truck },
    { key: 'settings', label: 'Pagamentos & Config.', icon: Settings },
  ];

  const handleRefreshAll = async () => {
    await Promise.all([loadStaticAdminData(), onRefreshStore()]);
  };

  return (
    <div className="min-h-screen bg-[#F4F4F2] text-[#111111] flex flex-col">
      {/* Dedicated Admin Top Bar (NO storefront navigation or cart) */}
      <header className="h-14 bg-[#111111] text-white border-b border-zinc-800 px-6 flex items-center justify-between gap-4 sticky top-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-serif text-lg tracking-[0.22em] whitespace-nowrap">VÉRTICE</span>
          <span className="text-zinc-600 hidden sm:inline">·</span>
          <span className="text-xs text-[#C9A96E] truncate hidden sm:inline">
            Painel administrativo
          </span>
        </div>

        <div className="flex items-center gap-4 shrink-0 text-xs">
          <span className="text-zinc-400 hidden md:inline font-mono">{user.email}</span>
          <button
            type="button"
            onClick={onGoToStorefront}
            className="text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Ver loja
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-zinc-700 text-zinc-200 hover:border-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {newOrderAlert && (
        <div className="bg-amber-50 border-b border-amber-300 px-6 py-2.5 flex items-center justify-between gap-4 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 shrink-0" />
            <span className="font-medium">{newOrderAlert}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setNewOrderAlert(null);
              }}
              className="underline font-medium cursor-pointer"
            >
              Ver pedido
            </button>
            <button
              type="button"
              onClick={() => setNewOrderAlert(null)}
              className="text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              Dispensar
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-8 flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-64 shrink-0">
          <nav className="bg-white border border-[#E4E4E0] p-3 space-y-1 lg:sticky lg:top-20">
            <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9A7B3C]">
              Administração
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white'
                      : 'text-zinc-600 hover:bg-[#F2F2EF] hover:text-[#111111]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          {loading && orders.length === 0 && products.length === 0 ? (
            <div className="bg-white border border-[#E4E4E0] p-16 text-center text-sm text-zinc-500">
              Carregando dados em tempo real...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <AdminDashboardTab
                  orders={orders}
                  products={products}
                  productCosts={productCosts}
                  onGoToPendingPurchase={() => setActiveTab('pending')}
                />
              )}
              {activeTab === 'pending' && (
                <AdminPendingPurchaseTab
                  orders={orders}
                  productCosts={productCosts}
                  adminUid={user.uid}
                  onRefresh={handleRefreshAll}
                />
              )}
              {activeTab === 'orders' && (
                <AdminOrdersTab
                  orders={orders}
                  adminUid={user.uid}
                  onRefresh={handleRefreshAll}
                />
              )}
              {activeTab === 'reports' && (
                <AdminReportsTab orders={orders} productCosts={productCosts} />
              )}
              {activeTab === 'products' && (
                <AdminProductsTab
                  products={products}
                  productCosts={productCosts}
                  suppliers={suppliers}
                  settings={settings}
                  adminUid={user.uid}
                  onRefresh={handleRefreshAll}
                />
              )}
              {activeTab === 'suppliers' && (
                <AdminSuppliersTab
                  suppliers={suppliers}
                  adminUid={user.uid}
                  onRefresh={handleRefreshAll}
                />
              )}
              {activeTab === 'settings' && (
                <AdminSettingsTab
                  settings={settings}
                  coupons={coupons}
                  customers={customers}
                  supportRequests={supportRequests}
                  auditLogs={auditLogs}
                  adminUid={user.uid}
                  onRefresh={handleRefreshAll}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
