import React, { useEffect, useState } from 'react';
import { LogOut, MapPin, Package, Plus, Trash2, User as UserIcon, RotateCcw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { sanitizeId } from '../lib/calculations';
import {
  formatDateUK,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS_EN,
  PAYMENT_STATUS_LABELS_EN,
} from '../lib/i18n';
import {
  cancelPendingOrderByCustomer,
  createSupportRequest,
  deleteCustomerAddress,
  listCustomerAddresses,
  listCustomerOrders,
  listCustomerSupportRequests,
  listOrderHistory,
  saveCustomerAddress,
  updateUserProfile,
} from '../lib/storeService';
import {
  CustomerAddress,
  Order,
  OrderHistoryEvent,
  OrderStatus,
  SupportRequest,
} from '../types/store';

export function AccountPage() {
  const { user, profile, authReady, signInWithGoogle, logout, refreshProfile } = useAuth();
  const { formatPrice, formatExactCurrency } = useCurrency();
  const [tab, setTab] = useState<'orders' | 'profile' | 'addresses' | 'requests'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [selectedOrderHistory, setSelectedOrderHistory] = useState<{
    orderId: string;
    events: OrderHistoryEvent[];
  } | null>(null);

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [profileFeedback, setProfileFeedback] = useState('');

  // UK Address form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrPostcode, setAddrPostcode] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNumber, setAddrNumber] = useState('');
  const [addrComp, setAddrComp] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrCounty, setAddrCounty] = useState('LDN');

  // Support request form
  const [reqOrderId, setReqOrderId] = useState('');
  const [reqType, setReqType] = useState<SupportRequest['type']>('troca');
  const [reqReason, setReqReason] = useState('');
  const [reqFeedback, setReqFeedback] = useState('');

  const loadData = async () => {
    if (!user) return;
    const [o, a, r] = await Promise.all([
      listCustomerOrders(user.uid),
      listCustomerAddresses(user.uid),
      listCustomerSupportRequests(user.uid),
    ]);
    setOrders(o);
    setAddresses(a);
    setRequests(r);
  };

  useEffect(() => {
    if (user) {
      void loadData();
    }
  }, [user]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setPhone(profile.phone || '');
    }
  }, [profile]);

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-20 text-center text-sm text-zinc-500">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-6 py-20 text-center">
        <p className="text-xs tracking-[0.2em] uppercase text-[#9A7B3C] mb-3">My Account</p>
        <h1 className="font-serif text-4xl text-[#111111] mb-4">Sign in to your account</h1>
        <p className="text-sm text-zinc-600 mb-8 leading-relaxed">
          Track your UK orders, view courier tracking codes, manage saved addresses, and request
          returns or refunds.
        </p>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="w-full py-3.5 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile(user.uid, { fullName, phone });
    await refreshProfile();
    setProfileFeedback('Details updated.');
    setTimeout(() => setProfileFeedback(''), 3000);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `addr_${sanitizeId(Date.now().toString())}`;
    await saveCustomerAddress(user.uid, {
      id,
      label: addrLabel,
      cep: addrPostcode.trim().toUpperCase().slice(0, 10),
      street: addrStreet.trim(),
      number: addrNumber.trim(),
      complement: addrComp.trim(),
      neighborhood: 'UK',
      city: addrCity.trim(),
      // Firestore rule expects 2-char region code
      state: (addrCounty.trim().toUpperCase().slice(0, 2) || 'UK').padEnd(2, 'K'),
      isDefault: addresses.length === 0,
    });
    setAddrPostcode('');
    setAddrStreet('');
    setAddrNumber('');
    setAddrComp('');
    setAddrCity('');
    await loadData();
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const order = orders.find((o) => o.id === reqOrderId);
    if (!order || !reqReason.trim()) return;
    await createSupportRequest({
      id: `req_${Date.now()}`,
      orderId: order.id,
      orderCode: order.orderCode,
      customerUid: user.uid,
      type: reqType,
      reason: reqReason.trim(),
    });
    setReqReason('');
    setReqOrderId('');
    setReqFeedback('Request submitted. Our team will respond here shortly.');
    await loadData();
    setTimeout(() => setReqFeedback(''), 4000);
  };

  const toggleOrderHistory = async (orderId: string) => {
    if (selectedOrderHistory?.orderId === orderId) {
      setSelectedOrderHistory(null);
      return;
    }
    const events = await listOrderHistory(orderId, false);
    setSelectedOrderHistory({ orderId, events });
  };

  const supportTypeLabel = (type: SupportRequest['type']) => {
    if (type === 'troca') return 'Exchange';
    if (type === 'devolucao') return 'Return';
    if (type === 'reembolso') return 'Refund';
    return 'Cancellation';
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E4E4E0] mb-8">
        <div>
          <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-1">My Account</p>
          <h1 className="font-serif text-4xl text-[#111111]">
            {profile?.fullName || user.displayName || 'Account'}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#E4E4E0] text-xs text-zinc-600 hover:border-[#111111] hover:text-[#111111] cursor-pointer self-start"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-8 border-b border-[#E4E4E0] pb-4">
        {[
          { key: 'orders', label: 'My Orders', icon: Package },
          { key: 'requests', label: 'Returns & Refunds', icon: RotateCcw },
          { key: 'addresses', label: 'Addresses', icon: MapPin },
          { key: 'profile', label: 'Personal Details', icon: UserIcon },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium cursor-pointer border transition-colors ${
                tab === item.key
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-zinc-600 border-[#E4E4E0] hover:border-[#111111]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Orders Tab */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E4E4E0] p-12 text-center text-sm text-zinc-500">
              You haven&apos;t placed any orders yet.
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="bg-white border border-[#E4E4E0] p-6 space-y-4">
                <div className="flex flex-wrap justify-between gap-3 pb-4 border-b border-[#F2F2EF]">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#111111]">
                      {order.orderCode}
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                      {ORDER_STATUS_LABELS_EN[order.status]} · Payment:{' '}
                      {PAYMENT_STATUS_LABELS_EN[order.paymentStatus]} ({PAYMENT_METHOD_LABELS_EN[order.paymentMethod]})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono tabular-nums font-medium text-[#111111]">
                      {order.currency && order.currency !== 'BRL' && order.foreignAmount
                        ? formatExactCurrency(order.foreignAmount, order.currency)
                        : formatPrice(order.total)}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                      Est. delivery: {formatDateUK(order.estimatedMinDate)} – {formatDateUK(order.estimatedMaxDate)}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-zinc-600 space-y-1">
                  {order.items.map((it, i) => (
                    <p key={i}>
                      {it.quantity}x {it.productName} ({it.size} · {it.color}) —{' '}
                      <span className="font-mono tabular-nums">{formatPrice(it.unitPrice * it.quantity, order.currency || 'GBP')}</span>
                    </p>
                  ))}
                  {order.trackingCode && (
                    <p className="pt-2 text-[#111111]">
                      Tracking number:{' '}
                      <strong className="font-mono">{order.trackingCode}</strong>{' '}
                      {order.shippingCarrier ? `(${order.shippingCarrier})` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void toggleOrderHistory(order.id)}
                    className="px-3.5 py-1.5 border border-[#E4E4E0] text-xs hover:border-[#111111] cursor-pointer"
                  >
                    {selectedOrderHistory?.orderId === order.id ? 'Hide updates' : 'View updates'}
                  </button>
                  {order.status === 'aguardando_pagamento' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await cancelPendingOrderByCustomer(order, user.uid);
                        await loadData();
                      }}
                      className="px-3.5 py-1.5 border border-red-200 text-red-700 text-xs hover:bg-red-50 cursor-pointer"
                    >
                      Cancel unpaid order
                    </button>
                  )}
                </div>

                {selectedOrderHistory?.orderId === order.id && (
                  <div className="border-t border-[#F2F2EF] pt-4 space-y-2">
                    {selectedOrderHistory.events.map((ev) => (
                      <div key={ev.id} className="text-xs text-zinc-600">
                        <span className="font-medium text-[#111111]">
                          {ORDER_STATUS_LABELS_EN[ev.status as OrderStatus] || ev.status}
                        </span>{' '}
                        — {ev.note}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Support Requests Tab */}
      {tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleCreateRequest} className="lg:col-span-5 bg-white border border-[#E4E4E0] p-6 space-y-4 h-fit">
            <h2 className="font-serif text-2xl text-[#111111]">New Request</h2>
            <div>
              <label className="block text-xs text-zinc-600 mb-1.5">Order</label>
              <select
                required
                value={reqOrderId}
                onChange={(e) => setReqOrderId(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
              >
                <option value="">Select an order</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} — {formatPrice(o.total, o.currency || 'GBP')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1.5">Request Type</label>
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value as SupportRequest['type'])}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white"
              >
                <option value="troca">Size / Colour Exchange</option>
                <option value="devolucao">Return (14-Day Cancellation Right)</option>
                <option value="reembolso">Refund</option>
                <option value="cancelamento">Cancellation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1.5">Details</label>
              <textarea
                required
                rows={4}
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Tell us how we can help..."
                className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
              />
            </div>
            {reqFeedback && <p className="text-xs text-emerald-800">{reqFeedback}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider cursor-pointer"
            >
              Submit Request
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {requests.length === 0 ? (
              <div className="bg-white border border-[#E4E4E0] p-10 text-center text-sm text-zinc-500">
                No return or refund requests yet.
              </div>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="bg-white border border-[#E4E4E0] p-5 text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="font-mono text-xs text-[#111111]">{r.orderCode}</span>
                    <span className="text-xs text-zinc-500">
                      {supportTypeLabel(r.type)} · {r.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-zinc-700">{r.reason}</p>
                  {r.adminResponse && (
                    <p className="text-xs text-emerald-900 bg-emerald-50 p-3 border border-emerald-200">
                      Store reply: {r.adminResponse}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Addresses Tab */}
      {tab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleSaveAddress} className="lg:col-span-5 bg-white border border-[#E4E4E0] p-6 space-y-3 h-fit">
            <h2 className="font-serif text-2xl text-[#111111] mb-2">Add UK Address</h2>
            <input required placeholder="Label (e.g. Home)" value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            <input required placeholder="Postcode (e.g. SW1A 1AA)" value={addrPostcode} onChange={(e) => setAddrPostcode(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono uppercase" />
            <input required placeholder="Street / Address Line 1" value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="House / Flat No." value={addrNumber} onChange={(e) => setAddrNumber(e.target.value)} className="px-3 py-2 border border-[#E4E4E0] text-sm" />
              <input placeholder="Flat / Building" value={addrComp} onChange={(e) => setAddrComp(e.target.value)} className="px-3 py-2 border border-[#E4E4E0] text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input required placeholder="Town / City" value={addrCity} onChange={(e) => setAddrCity(e.target.value)} className="col-span-2 px-3 py-2 border border-[#E4E4E0] text-sm" />
              <input required maxLength={2} placeholder="UK" value={addrCounty} onChange={(e) => setAddrCounty(e.target.value.toUpperCase())} className="px-3 py-2 border border-[#E4E4E0] text-sm font-mono uppercase" />
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              <span>Save Address</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {addresses.length === 0 ? (
              <div className="bg-white border border-[#E4E4E0] p-10 text-center text-sm text-zinc-500">
                No saved addresses yet.
              </div>
            ) : (
              addresses.map((addr) => (
                <div key={addr.id} className="bg-white border border-[#E4E4E0] p-5 flex justify-between gap-4">
                  <div className="text-sm text-zinc-700 space-y-0.5">
                    <p className="font-medium text-[#111111]">{addr.label || 'Address'}</p>
                    <p>
                      {addr.number} {addr.street} {addr.complement ? `· ${addr.complement}` : ''}
                    </p>
                    <p>
                      {addr.city}, {addr.state}
                    </p>
                    <p className="font-mono text-xs text-zinc-500">{addr.cep}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCustomerAddress(user.uid, addr.id);
                      await loadData();
                    }}
                    aria-label="Delete address"
                    className="text-zinc-400 hover:text-red-700 self-start cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Profile Tab */}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="max-w-lg bg-white border border-[#E4E4E0] p-6 space-y-4">
          <h2 className="font-serif text-2xl text-[#111111]">Personal Details</h2>
          <div>
            <label className="block text-xs text-zinc-600 mb-1.5">Full name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>
          <div>
            <label className="block text-xs text-zinc-600 mb-1.5">Mobile / Telephone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+44 7700 900000" className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
          </div>
          {profileFeedback && <p className="text-xs text-emerald-800">{profileFeedback}</p>}
          <button type="submit" className="px-6 py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider cursor-pointer">
            Save Details
          </button>
        </form>
      )}
    </div>
  );
}
