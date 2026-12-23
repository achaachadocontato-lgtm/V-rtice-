import { useEffect, useState } from 'react';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { CurrencyProvider } from './contexts/CurrencyContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, AppRoute } from './components/Header';
import { PromoCountdownBar } from './components/PromoCountdownBar';
import { Footer, LegalDocKey } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { LegalModal } from './components/LegalModal';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { TrackingPage } from './pages/TrackingPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import {
  getStoreSettings,
  listApprovedReviews,
  listPublishedProducts,
} from './lib/storeService';
import { DEFAULT_STORE_SETTINGS, Product, Review, StoreSettings } from './types/store';
import { DEMO_SHOWCASE_PRODUCTS } from './data/demoProducts';

function parseRouteFromPath(pathname: string): { route: AppRoute; productId?: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) return { route: 'admin' };
  if (clean === '/colecao' || clean === '/catalogo') return { route: 'catalog' };
  if (clean.startsWith('/produto/')) {
    return { route: 'product', productId: decodeURIComponent(clean.slice('/produto/'.length)) };
  }
  if (clean === '/checkout') return { route: 'checkout' };
  if (clean === '/rastrear') return { route: 'tracking' };
  if (clean === '/conta') return { route: 'account' };
  return { route: 'home' };
}

function routeToPath(route: AppRoute, productId?: string): string {
  switch (route) {
    case 'admin':
      return '/admin';
    case 'catalog':
      return '/colecao';
    case 'product':
      return productId ? `/produto/${encodeURIComponent(productId)}` : '/colecao';
    case 'checkout':
      return '/checkout';
    case 'tracking':
      return '/rastrear';
    case 'account':
      return '/conta';
    case 'home':
    default:
      return '/';
  }
}

function StorefrontApp() {
  const initial = parseRouteFromPath(window.location.pathname);
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(initial.productId);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshStore = async () => {
    setLoading(true);
    try {
      const [s, p, r] = await Promise.all([
        getStoreSettings(),
        listPublishedProducts(),
        listApprovedReviews(),
      ]);
      setSettings(s);
      setProducts(p);
      setReviews(r);
    } catch {
      // Keep clean default state if Firestore still initializing
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshStore();
  }, []);

  // Sync browser back/forward navigation and direct /admin URL visits
  useEffect(() => {
    const onPopState = () => {
      const next = parseRouteFromPath(window.location.pathname);
      setRoute(next.route);
      if (next.productId) setSelectedProductId(next.productId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (
    nextRoute: AppRoute,
    params?: { category?: string; productId?: string }
  ) => {
    if (params?.category !== undefined) setSelectedCategory(params.category);
    else if (nextRoute === 'catalog' && !params) setSelectedCategory('Todas');
    if (params?.productId !== undefined) setSelectedProductId(params.productId);

    const targetPath = routeToPath(nextRoute, params?.productId);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Completely isolated Admin Area shell (NO storefront Header, Footer, CartDrawer, or LegalModal)
  if (route === 'admin') {
    return (
      <AdminPage
        settings={settings}
        onRefreshStore={refreshStore}
        onGoToStorefront={() => navigate('home')}
      />
    );
  }

  const visibleProducts = products.length > 0 ? products : DEMO_SHOWCASE_PRODUCTS;
  const selectedProduct = visibleProducts.find((p) => p.id === selectedProductId);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111111]">
      <Header currentRoute={route} onNavigate={navigate} />
      <PromoCountdownBar settings={settings} onClick={() => navigate('catalog')} />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            products={visibleProducts}
            reviews={reviews}
            settings={settings}
            loading={loading}
            onNavigate={navigate}
            onOpenLegal={setLegalDoc}
          />
        )}
        {route === 'catalog' && (
          <CatalogPage
            products={visibleProducts}
            initialCategory={selectedCategory}
            loading={loading}
            onSelectProduct={(id) => navigate('product', { productId: id })}
          />
        )}
        {route === 'product' && (
          <ProductDetailPage
            product={selectedProduct}
            onBack={() => navigate('catalog')}
            onBuyNow={() => navigate('checkout')}
          />
        )}
        {route === 'checkout' && (
          <CheckoutPage
            settings={settings}
            onOrderCreated={() => navigate('account')}
            onBackToCatalog={() => navigate('catalog')}
          />
        )}
        {route === 'tracking' && <TrackingPage />}
        {route === 'account' && <AccountPage />}
      </main>

      <Footer settings={settings} onNavigate={navigate} onOpenLegal={setLegalDoc} />

      <CartDrawer
        settings={settings}
        onProceedToCheckout={() => navigate('checkout')}
      />
      <LegalModal
        docKey={legalDoc}
        settings={settings}
        onClose={() => setLegalDoc(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CurrencyProvider>
          <CartProvider>
            <StorefrontApp />
          </CartProvider>
        </CurrencyProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
