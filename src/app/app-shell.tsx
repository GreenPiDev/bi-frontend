import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Contact2,
  FileText,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Layers,
  UserRoundPlus,
  Inbox,
  LifeBuoy,
  Headset,
  LogOut,
  type LucideIcon,
  Mail,
  MessageCircle,
  PanelLeft,
  PenTool,
  Columns3,
  Search,
  Settings,
  Table2,
  Target,
  Truck,
  User,
  Warehouse,
} from 'lucide-react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Link, useLocation } from 'react-router-dom';
import { FloatingWidgetsDock } from '../components/ui/floating-widgets-dock';
import { ChatbotWidget } from '../features/chatbot/chatbot-widget';
import { useMeQuery, useLogoutMutation } from '../features/auth/use-auth';
import { DemoCountdown } from '../features/demo-account/demo-countdown';
import { DemoExpiredModal } from '../features/demo-account/demo-expired-modal';
import { useDemoTrial } from '../features/demo-account/use-demo-trial';
import { hasPermission } from '../features/auth/permissions';
import { MessagingWidget } from '../features/crm/messaging-widget';
import { useIsPageModuleAccessible } from '../features/crm/use-page-access';
import { useUnreadConversationsTotal } from '../features/crm/use-messages';
import { NotificationBell } from '../features/notifications/notification-bell';
import { tr } from '../i18n/tr';

interface NavItem {
  label: string;
  icon: LucideIcon;
  path: string;
  badgeCount?: number;
}

interface AppShellProps {
  children: ReactNode;
  /** PDF export'unun Playwright ile render ettigi sade rapor gorunumu (bkz.
   * dashboard-pdf.service.ts): sadece logo + verilen icerik kalir, navigasyon/
   * kullanici aksiyonlari/chatbot widget'i render edilmez. */
  print?: boolean;
  /** print=true iken varsayilan PiLens logosu yerine gosterilecek logo -
   * teklif PDF'i gibi musteriye giden belgelerde tenant'in kendi sirket logosu
   * (bkz. /settings?tab=crm "Sirket Logosu") kullanilir. Verilmezse/null ise
   * PiLens logosu gosterilmeye devam eder (dashboard PDF export'u gibi). */
  printLogoUrl?: string | null;
  /** print=true iken logonun hemen yaninda gosterilecek baslik (orn. teklif
   * PDF'inde "Fiyat Teklifi") - verilmezse (dashboard/rapor PDF export'u gibi)
   * sadece logo gosterilmeye devam eder. */
  printTitle?: string;
  /** print=true iken header'in sag tarafinda gosterilecek, saga hizali 1-2
   * satirlik meta bilgi (orn. teklif tarihi + teklif numarasi). */
  printMeta?: ReactNode;
  /** print=true iken bu body-ici header'i tamamen gizler - teklif PDF'i artik
   * ayni header'i Playwright'in displayHeaderFooter/headerTemplate mekanizmasiyla
   * HER SAYFADA tekrar ediyor (bkz. quote-pdf.service.ts buildHeaderTemplate),
   * bu yuzden tek seferlik body render'i gereksiz/cift gorunum yaratir. */
  hidePrintHeader?: boolean;
}

// AppShell paylasilan/kalici bir layout degil - her sayfa kendi icinde <AppShell>
// render eder (bkz. App.tsx route tanimlari, Outlet kullanilmiyor). Yani sidebar nav
// oguna tiklanip navigate() cagrildiginda eski sayfa unmount, yenisi mount olur ve
// AppShell'in kendi state'i sifirlanir - fare hala sidebar uzerindeyken bile sidebar
// kapaniyormus gibi gorunur. Acik/kapali durumu React state'inin disinda, modul
// seviyesinde tutup yeni instance'in baslangic degeri olarak kullanmak bu remount'u
// "atlatir": fare gercekten ayrilmadiysa yeni mouseenter/mouseleave hic tetiklenmez,
// deger true olarak kalir.
let persistedSidebarOpen = false;

export function AppShell({
  children,
  print = false,
  printLogoUrl,
  printTitle,
  printMeta,
  hidePrintHeader = false,
}: AppShellProps) {
  const meQuery = useMeQuery();
  const logoutMutation = useLogoutMutation();
  const demoTrial = useDemoTrial(meQuery.data);
  const [sidebarOpen, setSidebarOpenState] = useState(persistedSidebarOpen);
  const setSidebarOpen = (value: boolean) => {
    persistedSidebarOpen = value;
    setSidebarOpenState(value);
  };
  const [navSearch, setNavSearch] = useState('');
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const [hoveredNavItem, setHoveredNavItem] = useState<{ label: string; top: number } | null>(null);

  // Sidebar listesi tasan icerikle scroll olabiliyor - kullanicinin bunu fark
  // etmesi icin en ustteyken altta asagi, en alttayken ustte yukari oku gosteriyoruz.
  const [navScrollState, setNavScrollState] = useState({
    canScrollUp: false,
    canScrollDown: false,
  });
  useEffect(() => {
    const list = navListRef.current;
    if (!list) {
      return;
    }
    function recomputeScrollState() {
      if (!list) {
        return;
      }
      setNavScrollState({
        canScrollUp: list.scrollTop > 1,
        canScrollDown: list.scrollTop + list.clientHeight < list.scrollHeight - 1,
      });
    }
    recomputeScrollState();
    list.addEventListener('scroll', recomputeScrollState);
    const resizeObserver = new ResizeObserver(recomputeScrollState);
    resizeObserver.observe(list);
    window.addEventListener('resize', recomputeScrollState);
    return () => {
      list.removeEventListener('scroll', recomputeScrollState);
      resizeObserver.disconnect();
      window.removeEventListener('resize', recomputeScrollState);
    };
  }, [sidebarOpen, navSearch, meQuery.data]);

  function scrollNavToTop() {
    navListRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function scrollNavToBottom() {
    const list = navListRef.current;
    if (!list) {
      return;
    }
    list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }

  function toggleSidebar() {
    if (sidebarOpen) {
      setNavSearch('');
    }
    setSidebarOpen(!sidebarOpen);
  }

  // Nav icindeki bos bir alana (link/input olmayan bir yer) tiklaninca sidebar
  // acilip kapansin - link/input tiklamalari kendi davranisini (navigate/yazma)
  // yapmaya devam eder, bu handler sadece onlarin disinda kalan bosluklar icin
  // devreye girer.
  function handleNavAreaClick(event: ReactMouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input')) {
      return;
    }
    if (sidebarOpen) {
      setNavSearch('');
    }
    setSidebarOpen(!sidebarOpen);
  }

  // Bos alanin uzerindeyken kullaniciya "tiklarsan acilir/kapanir" hissini veren
  // kucuk bir ok gostergesi - sidebarin kendi arka plan rengini degistirmiyoruz,
  // sadece hafif bir yer degistirme (nudge) animasyonu + sag kenarda bir ok.
  const [emptyAreaHovered, setEmptyAreaHovered] = useState(false);
  function handleNavMouseOver(event: ReactMouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    setEmptyAreaHovered(!target.closest('a, button, input'));
  }

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (navRef.current?.contains(target) || toggleButtonRef.current?.contains(target)) {
        return;
      }
      persistedSidebarOpen = false;
      setSidebarOpenState(false);
      setNavSearch('');
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [sidebarOpen]);

  const permissions = meQuery.data?.permissions;
  const canView = (pageKey: string) => hasPermission(permissions, pageKey, 'VIEW');
  /* G1: kullaniciya kapali menuler burada tamamen listeden cikarilir - disabled
   * gosterip yine de gorunur birakmak yerine, yetkisi/modul erisimi olmayan
   * kullanici o ogenin varligini hic gormemeli (bkz. CLAUDE.md A2.3.1). Sayfa gorunurlugu
   * artik rol ismine degil (OWNER/ADMIN) Permission sistemine gore belirlenir. Modul
   * erisimi de artik sayfaya ozel kod yerine, sureper adminin yonettigi sayfa-modul
   * eslemesinden (bkz. features/crm/use-page-access.ts) genel bir sekilde okunur. */
  const pageModuleAccess: Record<string, boolean> = {
    dashboards: useIsPageModuleAccessible('dashboards'),
    datasets: useIsPageModuleAccessible('datasets'),
    accounts: useIsPageModuleAccessible('accounts'),
    contacts: useIsPageModuleAccessible('contacts'),
    calendar: useIsPageModuleAccessible('calendar'),
    interactions: useIsPageModuleAccessible('interactions'),
    opportunities: useIsPageModuleAccessible('opportunities'),
    'product-lists': useIsPageModuleAccessible('product-lists'),
    products: useIsPageModuleAccessible('products'),
    quotes: useIsPageModuleAccessible('quotes'),
    'post-sale-cases': useIsPageModuleAccessible('post-sale-cases'),
    surveys: useIsPageModuleAccessible('surveys'),
    projects: useIsPageModuleAccessible('projects'),
    'sales-orders': useIsPageModuleAccessible('sales-orders'),
    'purchase-orders': useIsPageModuleAccessible('purchase-orders'),
    stock: useIsPageModuleAccessible('stock'),
    warehouses: useIsPageModuleAccessible('warehouses'),
    'drawing-library': useIsPageModuleAccessible('drawing-library'),
    'drawing-templates': useIsPageModuleAccessible('drawing-templates'),
    messages: useIsPageModuleAccessible('messages'),
    reports: useIsPageModuleAccessible('reports'),
    kanban: useIsPageModuleAccessible('kanban'),
    settings: useIsPageModuleAccessible('settings'),
  };
  /* Superadmin (isPlatformAdmin) icin route guard (protected-route.tsx) zaten tum
   * tenant-scoped sayfalari (ve /anasayfa'yi) engelleyip /platform-admin'e yonlendiriyor -
   * sadece /profile acikca allowPlatformAdmin ile istisna. Sidebar bu tutarsizligi
   * yansitmamasi icin, superadmin'de canAccessPage her zaman false doner; Home ve
   * tum pageModuleAccess'e bagli ogeler boylece otomatik gizlenir, sadece Profil ve
   * asagidaki platform-admin baglantilari gorunur kalir. */
  const isPlatformAdmin = !!meQuery.data?.isPlatformAdmin;
  const canAccessPage = (pageKey: string) =>
    !isPlatformAdmin && canView(pageKey) && pageModuleAccess[pageKey];
  const canAccessMessages = canAccessPage('messages');
  const unreadConversationsTotal = useUnreadConversationsTotal(canAccessMessages);

  const navItems: NavItem[] = [
    ...(!isPlatformAdmin ? [{ label: tr.shell.nav.home, icon: Home, path: '/anasayfa' }] : []),
    ...(canAccessPage('accounts')
      ? [{ label: tr.shell.nav.accounts, icon: Building2, path: '/firmalar' }]
      : []),
    ...(canAccessPage('contacts')
      ? [{ label: tr.shell.nav.contacts, icon: Contact2, path: '/kisiler' }]
      : []),
    ...(canAccessPage('interactions')
      ? [{ label: tr.shell.nav.interactions, icon: MessageCircle, path: '/gorusmeler' }]
      : []),
    ...(canAccessPage('calendar')
      ? [{ label: tr.shell.nav.calendar, icon: CalendarDays, path: '/ajanda' }]
      : []),
    ...(canAccessMessages
      ? [
          {
            label: tr.shell.nav.messages,
            icon: Mail,
            path: '/mesajlar',
            badgeCount: unreadConversationsTotal,
          },
        ]
      : []),
    ...(canAccessPage('projects')
      ? [{ label: tr.shell.nav.projects, icon: Briefcase, path: '/projeler' }]
      : []),
    ...(canAccessPage('quotes')
      ? [{ label: tr.shell.nav.quotes, icon: FileText, path: '/teklifler' }]
      : []),
    ...(canAccessPage('purchase-orders') || canAccessPage('sales-orders')
      ? [{ label: tr.shell.nav.orders, icon: Truck, path: '/siparisler' }]
      : []),
    ...(canAccessPage('post-sale-cases') || canAccessPage('surveys')
      ? [{ label: tr.shell.nav.postSaleSupport, icon: HeartHandshake, path: '/satis-sonrasi' }]
      : []),
    ...(canAccessPage('opportunities')
      ? [{ label: tr.shell.nav.opportunities, icon: Target, path: '/firsatlar' }]
      : []),
    ...(canAccessPage('stock') ||
    canAccessPage('product-lists') ||
    canAccessPage('products') ||
    canAccessPage('warehouses')
      ? [{ label: tr.shell.nav.inventory, icon: Warehouse, path: '/envanter' }]
      : []),
    ...(canAccessPage('reports')
      ? [{ label: tr.shell.nav.reports, icon: BarChart3, path: '/raporlar' }]
      : []),
    ...(canAccessPage('kanban')
      ? [{ label: tr.shell.nav.kanban, icon: Columns3, path: '/kanban' }]
      : []),
    ...(canAccessPage('drawing-library') || canAccessPage('drawing-templates')
      ? [{ label: tr.shell.nav.drawingSettings, icon: PenTool, path: '/cizim-ayarlari' }]
      : []),
    ...(canAccessPage('datasets') || canAccessPage('spreadsheets')
      ? [{ label: tr.shell.nav.datasets, icon: Table2, path: '/datasets' }]
      : []),
    ...(canAccessPage('dashboards')
      ? [{ label: tr.shell.nav.dashboards, icon: LayoutDashboard, path: '/dashboards' }]
      : []),
    ...(!isPlatformAdmin
      ? [{ label: tr.shell.nav.support, icon: LifeBuoy, path: '/teknik-destek' }]
      : []),
    { label: tr.shell.nav.profile, icon: User, path: '/profile' },
    ...(canAccessPage('settings')
      ? [{ label: tr.shell.nav.settings, icon: Settings, path: '/settings' }]
      : []),
    ...(meQuery.data?.isPlatformAdmin
      ? [
          { label: tr.shell.nav.platformAdmin, icon: Building2, path: '/platform-admin' },
          {
            label: tr.shell.nav.platformAdminPageModules,
            icon: Layers,
            path: '/platform-admin/sayfa-modulleri',
          },
          {
            label: tr.shell.nav.platformAdminDemoUsers,
            icon: UserRoundPlus,
            path: '/platform-admin/demo-kullanicilari',
          },
          {
            label: tr.shell.nav.platformAdminContactSubmissions,
            icon: Inbox,
            path: '/platform-admin/iletisim-talepleri',
          },
          {
            label: tr.shell.nav.platformAdminSupport,
            icon: Headset,
            path: '/platform-admin/destek-talepleri',
          },
        ]
      : []),
  ];

  const normalizedSearch = navSearch.trim().toLocaleLowerCase('tr');
  const visibleNavItems = normalizedSearch
    ? navItems.filter((item) => item.label.toLocaleLowerCase('tr').includes(normalizedSearch))
    : navItems;

  if (print) {
    return (
      <div className="print-mode min-h-screen bg-white">
        {!hidePrintHeader && (
          <header
            className={clsx(
              'flex h-16 items-center justify-between bg-white px-5',
              printTitle ? 'border-b-2' : 'border-b border-gray-200',
            )}
            style={printTitle ? { borderColor: '#8bc34a' } : undefined}
          >
            <div className="flex items-center gap-3">
              <img
                src={printLogoUrl || '/pilens-logo.png'}
                alt={tr.common.appName}
                className="h-11 w-auto object-contain"
              />
              {printTitle && (
                <span className="text-xl font-bold" style={{ color: '#8bc34a' }}>
                  {printTitle}
                </span>
              )}
            </div>
            {printMeta && (
              <div className="text-right text-sm font-bold text-app-text">{printMeta}</div>
            )}
          </header>
        )}
        <main>
          <div
            className={clsx(
              'px-6 pb-6 md:px-8 md:pb-8',
              hidePrintHeader ? 'pt-0' : printTitle ? 'pt-3' : 'pt-6 md:pt-8',
            )}
          >
            {children}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-app-bg">
      <header className="fixed inset-x-0 top-0 z-[100] flex h-16 items-center border-b border-app-border bg-app-surface">
        <button
          ref={toggleButtonRef}
          type="button"
          onClick={toggleSidebar}
          className={clsx(
            'flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center border-b transition-colors duration-200',
            sidebarOpen
              ? 'border-app-border bg-app-surface text-app-brand-dark hover:bg-app-bg-muted'
              : 'border-white/20 bg-app-brand text-white hover:bg-app-brand-dark',
          )}
          aria-label={sidebarOpen ? tr.shell.collapseSidebar : tr.shell.expandSidebar}
        >
          <PanelLeft size={20} />
        </button>
        <div className="flex flex-1 items-center justify-between pr-5">
          <Link to="/anasayfa" className="cursor-pointer">
            <img src="/pilens-logo.png" alt={tr.common.appName} className="h-11 w-auto" />
          </Link>
          <div className="flex items-center gap-4">
            {!demoTrial.expired && <NotificationBell />}
            {meQuery.data && (
              <Link
                to="/profile?tab=general"
                className="group hidden cursor-pointer items-center gap-2 sm:flex"
              >
                {meQuery.data.avatarUrl ? (
                  <img
                    src={meQuery.data.avatarUrl}
                    alt={tr.profile.avatarSection.alt}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-app-bg-muted text-xs font-bold text-app-muted">
                    {meQuery.data.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-sm font-semibold text-app-brand group-hover:underline">
                  {tr.shell.welcome(meQuery.data.name)}
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-danger hover:bg-app-bg-muted"
              aria-label={tr.shell.logout}
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>
        {demoTrial.remainingMs !== null && !demoTrial.expired && (
          <div className="pointer-events-none absolute left-1/2 -translate-x-1/2">
            <DemoCountdown remainingMs={demoTrial.remainingMs} />
          </div>
        )}
      </header>

      {/* Mobilde sidebar acikken icerigin ustune koyulan yari saydam arka plan -
       * tiklaninca disardan kapatma mantigi zaten navRef disi mousedown dinleyicisiyle
       * calisiyor, bu sadece gorsel karartma + dokunma hedefi sagliyor. */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[85] bg-black/40 md:hidden"
          onClick={() => {
            setSidebarOpen(false);
            setNavSearch('');
          }}
        />
      )}

      <nav
        ref={navRef}
        onClick={handleNavAreaClick}
        onMouseOver={handleNavMouseOver}
        onMouseLeave={() => setEmptyAreaHovered(false)}
        className={clsx(
          'fixed top-16 bottom-0 left-0 z-[90] flex w-60 flex-col overflow-hidden border-r border-app-brand-dark bg-app-brand transition-transform duration-200 md:transition-[width] md:translate-x-0',
          sidebarOpen ? 'translate-x-0 md:w-60' : '-translate-x-full md:w-16',
        )}
      >
        <div className="px-3 pt-3 pb-2">
          <label className="relative flex items-center">
            <Search
              size={16}
              className="pointer-events-none absolute left-2.5 shrink-0 text-white"
            />
            <input
              type="text"
              value={navSearch}
              onChange={(event) => setNavSearch(event.target.value)}
              placeholder={tr.shell.searchPlaceholder}
              aria-label={tr.shell.searchPlaceholder}
              className={clsx(
                'h-9 rounded-lg border border-white/20 bg-white/10 pl-8 pr-2 text-sm text-white outline-none transition-[width,opacity] duration-200 placeholder:text-white/50 focus:border-white/60',
                sidebarOpen ? 'w-full opacity-100' : 'w-9 opacity-0',
              )}
            />
          </label>
        </div>
        <ul ref={navListRef} className="scrollbar-hidden flex flex-col overflow-y-auto pb-3">
          {visibleNavItems.length === 0 && (
            <li className="px-5 py-3 text-xs text-white whitespace-nowrap">
              {tr.shell.searchNoResults}
            </li>
          )}
          {visibleNavItems.map(({ label, icon: Icon, path, badgeCount }) => {
            const isActive = location.pathname.startsWith(path);
            const unreadCount = badgeCount ?? 0;
            const hasUnread = unreadCount > 0;
            return (
              <li
                key={label}
                onMouseEnter={(event) => {
                  if (!sidebarOpen) {
                    setHoveredNavItem({
                      label,
                      top: event.currentTarget.getBoundingClientRect().top + 20,
                    });
                  }
                }}
                onMouseLeave={() => setHoveredNavItem(null)}
              >
                <Link
                  to={path}
                  className={clsx(
                    'flex h-10 w-full cursor-pointer items-center whitespace-nowrap text-white transition-colors duration-200',
                    !isActive && 'hover:bg-white/15',
                    !isActive && hasUnread && 'text-red-300',
                  )}
                >
                  <span
                    className={clsx(
                      'inline-flex h-9 items-center gap-3 overflow-hidden rounded-lg transition-colors duration-200',
                      sidebarOpen ? 'mr-2 ml-2 flex-1' : 'mx-auto w-10 shrink-0',
                      isActive && 'bg-white text-app-brand',
                    )}
                  >
                    <span
                      className={clsx(
                        'relative inline-flex shrink-0 items-center justify-center',
                        sidebarOpen ? 'w-14' : 'w-10',
                      )}
                    >
                      <Icon size={20} />
                      {hasUnread && (
                        <span
                          className="absolute top-1 right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-app-danger px-1 text-[10px] font-bold text-white"
                          aria-label={tr.crm.messages.unreadCountAria(unreadCount)}
                        >
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </span>
                    <span className="pr-3 text-sm font-semibold">{label}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Liste tasarsa bile kullaniciya fark ettirmek icin: en ustteyken altta
         * asagi, en alttayken ustte yukari oku. Tiklayinca animasyonlu scroll. */}
        <div
          aria-hidden={!navScrollState.canScrollUp}
          className={clsx(
            'pointer-events-none absolute top-14 right-0 left-0 z-10 flex justify-center transition-opacity duration-200',
            navScrollState.canScrollUp ? 'opacity-100' : 'opacity-0',
          )}
        >
          <button
            type="button"
            tabIndex={navScrollState.canScrollUp ? 0 : -1}
            onClick={scrollNavToTop}
            className={clsx(
              'flex h-7 w-7 items-center justify-center rounded-full bg-sky-100 text-app-brand-dark shadow-md hover:bg-sky-200',
              navScrollState.canScrollUp ? 'pointer-events-auto' : 'pointer-events-none',
            )}
            aria-label={tr.shell.scrollNavUp}
          >
            <ChevronUp size={16} />
          </button>
        </div>
        <div
          aria-hidden={!navScrollState.canScrollDown}
          className={clsx(
            'pointer-events-none absolute right-0 bottom-2 left-0 z-10 flex justify-center transition-opacity duration-200',
            navScrollState.canScrollDown ? 'opacity-100' : 'opacity-0',
          )}
        >
          <button
            type="button"
            tabIndex={navScrollState.canScrollDown ? 0 : -1}
            onClick={scrollNavToBottom}
            className={clsx(
              'flex h-7 w-7 items-center justify-center rounded-full bg-sky-100 text-app-brand-dark shadow-md hover:bg-sky-200',
              navScrollState.canScrollDown ? 'pointer-events-auto' : 'pointer-events-none',
            )}
            aria-label={tr.shell.scrollNavDown}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </nav>

      {!sidebarOpen && hoveredNavItem && (
        <span
          style={{ top: hoveredNavItem.top }}
          className="pointer-events-none fixed left-16 z-[100] ml-2 -translate-y-1/2 rounded-md bg-app-brand-dark px-3 py-2 text-base font-semibold whitespace-nowrap text-white shadow-lg"
        >
          {hoveredNavItem.label}
        </span>
      )}

      {/* Bos alan hover gostergesi: tiklarsan sidebar acilir/kapanir hissini veren,
       * arka fonsuz lacivert bir ok - sidebar ve ok yerinden oynamaz, ok oldugu
       * yerde belirip animasyonlu sekilde kaybolur (sadece opaklik gecisi). */}
      <div
        aria-hidden="true"
        className={clsx(
          'pointer-events-none fixed top-1/2 z-[95] hidden -translate-y-1/2 items-center justify-center text-app-brand-dark transition-opacity duration-200 md:flex',
          sidebarOpen ? 'left-60' : 'left-16',
          emptyAreaHovered ? 'opacity-100' : 'opacity-0',
        )}
      >
        {sidebarOpen ? (
          <ChevronLeft size={22} strokeWidth={2.5} />
        ) : (
          <ChevronRight size={22} strokeWidth={2.5} />
        )}
      </div>

      <main className="pt-16 md:pl-16">
        {/* Suresi dolan demo kullanicisi login olabilir ama sayfa icerigi hic render
         * edilmez (backend zaten DEMO_EXPIRED donuyor) - sadece uzatma modal'i. */}
        <div className="p-6 pb-24 md:p-8 md:pb-24">{demoTrial.expired ? null : children}</div>
      </main>

      {demoTrial.expired && meQuery.data ? (
        <DemoExpiredModal user={meQuery.data} onLogout={() => logoutMutation.mutate()} />
      ) : (
        <FloatingWidgetsDock>
          <ChatbotWidget />
          {canAccessPage('messages') && <MessagingWidget />}
        </FloatingWidgetsDock>
      )}
    </div>
  );
}
