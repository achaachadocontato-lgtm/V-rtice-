import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AuditLog,
  Coupon,
  CustomerAddress,
  DEFAULT_STORE_SETTINGS,
  Order,
  OrderHistoryEvent,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductCost,
  Review,
  StoreSettings,
  Supplier,
  SupportRequest,
  TrackingSummary,
  UserProfile,
} from '../types/store';

export async function logAudit(params: {
  actorUid: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  level?: 'info' | 'warning' | 'error';
}): Promise<void> {
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.actorUid,
      action: params.action.slice(0, 100),
      entityType: params.entityType.slice(0, 60),
      entityId: params.entityId.slice(0, 128),
      details: params.details.slice(0, 1500),
      level: params.level ?? 'info',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not block primary UX if audit log write fails
  }
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return DEFAULT_STORE_SETTINGS;
    return { ...DEFAULT_STORE_SETTINGS, ...(snap.data() as StoreSettings) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreSettings(settings: StoreSettings, actorUid: string): Promise<void> {
  const path = 'settings/store';
  try {
    const payload: Record<string, unknown> = {
      storeName: settings.storeName.trim().slice(0, 100),
      legalName: (settings.legalName ?? '').trim().slice(0, 160),
      cnpj: (settings.cnpj ?? '').trim().slice(0, 20),
      supportEmail: (settings.supportEmail ?? '').trim().slice(0, 160),
      supportPhone: (settings.supportPhone ?? '').trim().slice(0, 30),
      businessAddress: (settings.businessAddress ?? '').trim().slice(0, 280),
      internalHandlingBusinessDays: Math.max(0, Math.min(30, Number(settings.internalHandlingBusinessDays))),
      safetyMarginDays: Math.max(0, Math.min(60, Number(settings.safetyMarginDays))),
      maxAllowedDeliveryDays: Math.max(1, Math.min(180, Number(settings.maxAllowedDeliveryDays))),
      flatShippingFee: Math.max(0, Number(settings.flatShippingFee)),
      freeShippingThreshold: Math.max(0, Number(settings.freeShippingThreshold)),
      defaultPaymentFeePercent: Math.max(0, Math.min(50, Number(settings.defaultPaymentFeePercent ?? 2.5))),
      defaultOperationalCost: Math.max(0, Number(settings.defaultOperationalCost ?? 0)),
      promoBannerEnabled: Boolean(settings.promoBannerEnabled),
      promoBannerLabel: (settings.promoBannerLabel ?? '').trim().slice(0, 160),
      promoBannerEndsAt: (settings.promoBannerEndsAt ?? '').trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'settings', 'store'), payload);
    await logAudit({
      actorUid,
      action: 'update_settings',
      entityType: 'settings',
      entityId: 'store',
      details: `Configurações atualizadas (margem de segurança: ${payload.safetyMarginDays}d, limite: ${payload.maxAllowedDeliveryDays}d).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Products ---
export async function listPublishedProducts(maxItems = 60): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('published', '==', true), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllProductsAdmin(maxItems = 100): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllProductCostsAdmin(maxItems = 100): Promise<ProductCost[]> {
  const path = 'productCosts';
  try {
    const q = query(collection(db, path), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProductCost);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductWithCost(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  cost: Omit<ProductCost, 'updatedAt' | 'lastPriceUpdateAt'>,
  isNew: boolean,
  actorUid: string
): Promise<void> {
  const path = `products/${product.id}`;
  try {
    const batch = writeBatch(db);
    const prodRef = doc(db, 'products', product.id);
    const costRef = doc(db, 'productCosts', product.id);

    const cleanProduct: Record<string, unknown> = {
      id: product.id,
      slug: product.slug,
      name: product.name.trim().slice(0, 160),
      category: product.category,
      description: product.description.trim().slice(0, 4000),
      images: product.images.filter(Boolean).slice(0, 8),
      sizes: product.sizes.filter(Boolean).slice(0, 15),
      colors: product.colors.filter(Boolean).slice(0, 15),
      salePrice: Number(product.salePrice),
      available: Boolean(product.available),
      published: Boolean(product.published),
      featured: Boolean(product.featured),
      isNew: Boolean(product.isNew),
      isBestSeller: Boolean(product.isBestSeller),
      supplierAuthorized: Boolean(product.supplierAuthorized),
      supplierStatus: product.supplierStatus,
      deliveryCalc: product.deliveryCalc,
      careAndReturns: (product.careAndReturns ?? '').trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    };
    if (product.compareAtPrice && product.compareAtPrice > product.salePrice) {
      cleanProduct.compareAtPrice = Number(product.compareAtPrice);
    }

    if (isNew) {
      cleanProduct.createdAt = serverTimestamp();
      batch.set(prodRef, cleanProduct);
    } else {
      batch.update(prodRef, cleanProduct);
    }

    batch.set(costRef, {
      productId: product.id,
      supplierId: cost.supplierId,
      supplierName: cost.supplierName.trim().slice(0, 140),
      supplierUrl: cost.supplierUrl.trim().slice(0, 600),
      purchaseCost: Number(cost.purchaseCost),
      supplierShippingCost: Number(cost.supplierShippingCost),
      estimatedTaxes: Number(cost.estimatedTaxes),
      paymentFeePercent: Number(cost.paymentFeePercent),
      operationalCost: Number(cost.operationalCost),
      desiredMarginPercent: Number(cost.desiredMarginPercent),
      calculatedMinPrice: Number(cost.calculatedMinPrice),
      estimatedProfit: Number(cost.estimatedProfit),
      notes: (cost.notes ?? '').trim().slice(0, 1000),
      lastPriceUpdateAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await logAudit({
      actorUid,
      action: isNew ? 'create_product' : 'update_product',
      entityType: 'product',
      entityId: product.id,
      details: `${product.name} (${product.published ? 'publicado' : 'pausado/rascunho'}) - R$ ${product.salePrice.toFixed(2)}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductAdmin(productId: string, actorUid: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'productCosts', productId));
    await batch.commit();
    await logAudit({
      actorUid,
      action: 'delete_product',
      entityType: 'product',
      entityId: productId,
      details: `Produto removido do catálogo.`,
      level: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Suppliers ---
export async function listSuppliersAdmin(maxItems = 100): Promise<Supplier[]> {
  const path = 'suppliers';
  try {
    const q = query(collection(db, path), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Supplier);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSupplierAdmin(
  supplier: Omit<Supplier, 'updatedAt' | 'lastVerifiedAt'>,
  actorUid: string
): Promise<void> {
  const path = `suppliers/${supplier.id}`;
  try {
    await setDoc(doc(db, 'suppliers', supplier.id), {
      id: supplier.id,
      name: supplier.name.trim().slice(0, 140),
      platform: supplier.platform,
      storeUrl: (supplier.storeUrl ?? '').trim().slice(0, 500),
      authorized: Boolean(supplier.authorized),
      status: supplier.status,
      defaultProcessingDays: Number(supplier.defaultProcessingDays),
      defaultShippingMinDays: Number(supplier.defaultShippingMinDays),
      defaultShippingMaxDays: Number(supplier.defaultShippingMaxDays),
      shippingMethod: (supplier.shippingMethod ?? '').trim().slice(0, 120),
      notes: (supplier.notes ?? '').trim().slice(0, 1000),
      lastVerifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit({
      actorUid,
      action: 'save_supplier',
      entityType: 'supplier',
      entityId: supplier.id,
      details: `${supplier.name} (${supplier.platform}) - autorizado: ${supplier.authorized}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSupplierAdmin(supplierId: string, actorUid: string): Promise<void> {
  const path = `suppliers/${supplierId}`;
  try {
    await deleteDoc(doc(db, 'suppliers', supplierId));
    await logAudit({
      actorUid,
      action: 'delete_supplier',
      entityType: 'supplier',
      entityId: supplierId,
      details: `Fornecedor removido.`,
      level: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Coupons ---
export async function getCouponByCode(code: string): Promise<Coupon | null> {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
  if (!cleanCode) return null;
  const path = `coupons/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'coupons', cleanCode));
    if (!snap.exists()) return null;
    return snap.data() as Coupon;
  } catch (error) {
    // Permission denied means inactive coupon or not found
    return null;
  }
}

export async function listCouponsAdmin(): Promise<Coupon[]> {
  const path = 'coupons';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as Coupon);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCouponAdmin(
  coupon: Omit<Coupon, 'updatedAt'>,
  actorUid: string
): Promise<void> {
  const code = coupon.code.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
  const path = `coupons/${code}`;
  try {
    const payload: Record<string, unknown> = {
      code,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      minOrderValue: Number(coupon.minOrderValue),
      usedCount: Number(coupon.usedCount ?? 0),
      active: Boolean(coupon.active),
      updatedAt: serverTimestamp(),
    };
    if (coupon.maxUses && coupon.maxUses > 0) payload.maxUses = Number(coupon.maxUses);
    await setDoc(doc(db, 'coupons', code), payload);
    await logAudit({
      actorUid,
      action: 'save_coupon',
      entityType: 'coupon',
      entityId: code,
      details: `Cupom ${code} salvo (${coupon.discountType}: ${coupon.discountValue}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCouponAdmin(code: string, actorUid: string): Promise<void> {
  const path = `coupons/${code}`;
  try {
    await deleteDoc(doc(db, 'coupons', code));
    await logAudit({
      actorUid,
      action: 'delete_coupon',
      entityType: 'coupon',
      entityId: code,
      details: `Cupom ${code} excluído.`,
      level: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Customer Profile & Addresses ---
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserProfile(
  uid: string,
  data: { fullName: string; cpf?: string; phone?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: data.fullName.trim().slice(0, 140),
      cpf: (data.cpf ?? '').trim().slice(0, 14),
      phone: (data.phone ?? '').trim().slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCustomerAddresses(uid: string): Promise<CustomerAddress[]> {
  const path = `users/${uid}/addresses`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'addresses'), limit(20)));
    return snap.docs.map((d) => d.data() as CustomerAddress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomerAddress(
  uid: string,
  address: Omit<CustomerAddress, 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/addresses/${address.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'addresses', address.id), {
      id: address.id,
      label: (address.label ?? 'Principal').trim().slice(0, 60),
      cep: address.cep.trim().slice(0, 10),
      street: address.street.trim().slice(0, 180),
      number: address.number.trim().slice(0, 20),
      complement: (address.complement ?? '').trim().slice(0, 120),
      neighborhood: address.neighborhood.trim().slice(0, 100),
      city: address.city.trim().slice(0, 100),
      state: address.state.trim().toUpperCase().slice(0, 2),
      isDefault: Boolean(address.isDefault),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomerAddress(uid: string, addressId: string): Promise<void> {
  const path = `users/${uid}/addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCustomersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- Orders ---
export async function createOrderAtomic(
  order: Omit<Order, 'createdAt' | 'updatedAt' | 'trackingCode' | 'supplierPurchaseConfirmed' | 'estimatedProfit'>
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const orderPayload: Record<string, unknown> = {
      id: order.id,
      orderCode: order.orderCode,
      lookupKey: order.lookupKey,
      customerUid: order.customerUid,
      customer: order.customer,
      shippingAddress: order.shippingAddress,
      items: order.items,
      subtotal: Number(order.subtotal),
      discount: Number(order.discount),
      shippingFee: Number(order.shippingFee),
      total: Number(order.total),
      paymentMethod: order.paymentMethod,
      paymentStatus: 'pending',
      status: 'aguardando_pagamento',
      estimatedMinDays: Number(order.estimatedMinDays),
      estimatedMaxDays: Number(order.estimatedMaxDays),
      estimatedMinDate: order.estimatedMinDate,
      estimatedMaxDate: order.estimatedMaxDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (order.couponCode) orderPayload.couponCode = order.couponCode;
    if (order.paymentProviderId) orderPayload.paymentProviderId = order.paymentProviderId;
    if (order.installments) orderPayload.installments = order.installments;
    if (order.currency) orderPayload.currency = order.currency;
    if (order.foreignAmount && order.foreignAmount > 0) orderPayload.foreignAmount = Number(order.foreignAmount);
    if (order.fxRateUsed && order.fxRateUsed > 0) orderPayload.fxRateUsed = Number(order.fxRateUsed);
    if (order.shippingCountry) orderPayload.shippingCountry = order.shippingCountry.trim().toUpperCase().slice(0, 4);

    batch.set(doc(db, 'orders', order.id), orderPayload);

    // Non-PII public tracking summary
    const totalItemCount = order.items.reduce((acc, i) => acc + i.quantity, 0);
    batch.set(doc(db, 'tracking', order.lookupKey), {
      orderCode: order.orderCode,
      status: 'aguardando_pagamento',
      paymentStatus: 'pending',
      estimatedMinDate: order.estimatedMinDate,
      estimatedMaxDate: order.estimatedMaxDate,
      itemCount: totalItemCount,
      updatedAt: serverTimestamp(),
    });

    // Initial history event
    const eventId = `ev_${Date.now()}`;
    batch.set(doc(db, 'orders', order.id, 'history', eventId), {
      id: eventId,
      status: 'aguardando_pagamento',
      note: 'Pedido registrado. Aguardando confirmação real do pagamento pelo provedor.',
      actorUid: order.customerUid,
      actorRole: 'customer',
      isInternal: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCustomerOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('customerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(150)));
    return snap.docs.map((d) => d.data() as Order);
  } catch {
    // Fallback without orderBy if index still building
    try {
      const snap = await getDocs(query(collection(db, path), limit(150)));
      return snap.docs.map((d) => d.data() as Order);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function listOrderHistory(orderId: string, isAdmin: boolean): Promise<OrderHistoryEvent[]> {
  const path = `orders/${orderId}/history`;
  try {
    const q = isAdmin
      ? query(collection(db, 'orders', orderId, 'history'), limit(50))
      : query(
          collection(db, 'orders', orderId, 'history'),
          where('isInternal', '==', false),
          limit(50)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OrderHistoryEvent);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderAdmin(
  order: Order,
  updates: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    paymentProviderId?: string;
    trackingCode?: string;
    shippingCarrier?: string;
    supplierPurchaseConfirmed?: boolean;
    supplierOrderNumber?: string;
    estimatedProfit?: number;
  },
  note: string,
  actorUid: string,
  isInternal = false
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const nextStatus = updates.status ?? order.status;
    const nextPaymentStatus = updates.paymentStatus ?? order.paymentStatus;
    const orderUpdate: Record<string, unknown> = {
      status: nextStatus,
      paymentStatus: nextPaymentStatus,
      updatedAt: serverTimestamp(),
    };
    if (updates.paymentProviderId !== undefined) orderUpdate.paymentProviderId = updates.paymentProviderId;
    if (updates.trackingCode !== undefined) orderUpdate.trackingCode = updates.trackingCode.trim().slice(0, 80);
    if (updates.shippingCarrier !== undefined) orderUpdate.shippingCarrier = updates.shippingCarrier.trim().slice(0, 80);
    if (updates.supplierPurchaseConfirmed !== undefined) {
      orderUpdate.supplierPurchaseConfirmed = updates.supplierPurchaseConfirmed;
    }
    if (updates.supplierOrderNumber !== undefined) {
      orderUpdate.supplierOrderNumber = updates.supplierOrderNumber.trim().slice(0, 100);
    }
    if (updates.estimatedProfit !== undefined) orderUpdate.estimatedProfit = Number(updates.estimatedProfit);

    batch.update(doc(db, 'orders', order.id), orderUpdate);

    // Sync public non-PII tracking summary
    const trackingUpdate: Record<string, unknown> = {
      orderCode: order.orderCode,
      status: nextStatus,
      paymentStatus: nextPaymentStatus,
      estimatedMinDate: order.estimatedMinDate,
      estimatedMaxDate: order.estimatedMaxDate,
      itemCount: order.items.reduce((acc, i) => acc + i.quantity, 0),
      updatedAt: serverTimestamp(),
    };
    if (updates.trackingCode ?? order.trackingCode) {
      trackingUpdate.trackingCode = (updates.trackingCode ?? order.trackingCode ?? '').trim().slice(0, 80);
    }
    if (updates.shippingCarrier ?? order.shippingCarrier) {
      trackingUpdate.shippingCarrier = (updates.shippingCarrier ?? order.shippingCarrier ?? '').trim().slice(0, 80);
    }
    batch.set(doc(db, 'tracking', order.lookupKey), trackingUpdate);

    // Immutable history log
    const evId = `ev_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    batch.set(doc(db, 'orders', order.id, 'history', evId), {
      id: evId,
      status: nextStatus,
      note: note.trim().slice(0, 600),
      actorUid,
      actorRole: 'admin',
      isInternal,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    await logAudit({
      actorUid,
      action: 'update_order',
      entityType: 'order',
      entityId: order.orderCode,
      details: note,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelPendingOrderByCustomer(order: Order, uid: string): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'cancelado',
      paymentStatus: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    const evId = `ev_${Date.now()}`;
    await setDoc(doc(db, 'orders', order.id, 'history', evId), {
      id: evId,
      status: 'cancelado',
      note: 'Pedido pendente cancelado pelo cliente.',
      actorUid: uid,
      actorRole: 'customer',
      isInternal: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupTrackingByKey(lookupKey: string): Promise<TrackingSummary | null> {
  if (!/^[a-f0-9]{64}$/.test(lookupKey)) return null;
  const path = `tracking/${lookupKey}`;
  try {
    const snap = await getDoc(doc(db, 'tracking', lookupKey));
    return snap.exists() ? (snap.data() as TrackingSummary) : null;
  } catch {
    return null;
  }
}

// --- Support Requests ---
export async function createSupportRequest(
  req: Omit<SupportRequest, 'status' | 'createdAt' | 'updatedAt' | 'adminResponse'>
): Promise<void> {
  const path = `supportRequests/${req.id}`;
  try {
    await setDoc(doc(db, 'supportRequests', req.id), {
      id: req.id,
      orderId: req.orderId,
      orderCode: req.orderCode,
      customerUid: req.customerUid,
      type: req.type,
      reason: req.reason.trim().slice(0, 1500),
      status: 'aberta',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCustomerSupportRequests(uid: string): Promise<SupportRequest[]> {
  const path = 'supportRequests';
  try {
    const q = query(collection(db, path), where('customerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SupportRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllSupportRequestsAdmin(): Promise<SupportRequest[]> {
  const path = 'supportRequests';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as SupportRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateSupportRequestAdmin(
  reqId: string,
  status: SupportRequest['status'],
  adminResponse: string,
  actorUid: string
): Promise<void> {
  const path = `supportRequests/${reqId}`;
  try {
    await updateDoc(doc(db, 'supportRequests', reqId), {
      status,
      adminResponse: adminResponse.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
    await logAudit({
      actorUid,
      action: 'update_support_request',
      entityType: 'supportRequest',
      entityId: reqId,
      details: `Solicitação atualizada para ${status}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Reviews (starts empty, only real verified approved reviews) ---
export async function listApprovedReviews(productId?: string): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = productId
      ? query(
          collection(db, path),
          where('approved', '==', true),
          where('productId', '==', productId),
          limit(30)
        )
      : query(collection(db, path), where('approved', '==', true), limit(12));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Review);
  } catch {
    return [];
  }
}

export async function listAuditLogsAdmin(): Promise<AuditLog[]> {
  const path = 'auditLogs';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch {
    try {
      const snap = await getDocs(query(collection(db, path), limit(100)));
      return snap.docs.map((d) => d.data() as AuditLog);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}
