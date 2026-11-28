import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Heart,
  ImagePlus,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import { resolveVenueToLocation } from '../../data/campusLocations';
import type {
  AuthUser,
  MarketplaceCategory,
  MarketplaceItem,
} from '../../types/campus';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState } from '../../components/ui/Primitives';

interface MarketplacePageProps {
  user: AuthUser;
  onOpenSellerChat: (groupId: string) => void;
  onSyncOverview: () => Promise<void>;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
}

const CATEGORIES: Array<'All' | MarketplaceCategory> = [
  'All',
  'Textbooks',
  'Electronics',
  'Lab Equipment',
  'Stationery',
  'Hostel Essentials',
  'Furniture',
  'Other',
];

type SortOption = 'recent' | 'price-asc' | 'price-desc';
type ViewTab = 'browse' | 'wishlist' | 'my-listings';

export function MarketplacePage({
  user,
  onOpenSellerChat,
  onSyncOverview,
  onNavigateToLocation,
}: MarketplacePageProps) {
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [activeTab, setActiveTab] = useState<ViewTab>('browse');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MarketplaceCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState<number>(0); // 0 = any
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  // Modals & busy states
  const [selectedItem, setSelectedItem] = useState<MarketplaceItem | null>(null);
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [busyWishlistId, setBusyWishlistId] = useState<string | null>(null);
  const [busyContactId, setBusyContactId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  // Create listing form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MarketplaceCategory>('Textbooks');
  const [priceInput, setPriceInput] = useState('');
  const [condition, setCondition] = useState<MarketplaceItem['condition']>('Good');
  const [sellerContact, setSellerContact] = useState(user.email);
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageName, setImageName] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadMarketplace = useCallback(async () => {
    setError(null);
    try {
      const res = await apiClient.getMarketplace();
      setItems(res.items);
      setWishlistIds(res.wishlistIds);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load marketplace listings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMarketplace();
  }, [loadMarketplace]);

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const myListingsCount = useMemo(
    () => items.filter((item) => item.sellerId === user.id).length,
    [items, user.id]
  );

  const selectedSellerProfile = useMemo(() => {
    if (!selectedSellerId) return null;
    const sellerItems = items.filter(
      (i) => i.sellerId === selectedSellerId && (i.status !== 'Flagged' || i.sellerId === user.id)
    );
    if (sellerItems.length === 0) return null;
    const primary = sellerItems[0];
    const pickupLoc =
      resolveVenueToLocation(`${primary.sellerContact} ${primary.description}`) ??
      resolveVenueToLocation(primary.sellerDept);
    return {
      sellerId: primary.sellerId,
      sellerName: primary.sellerName,
      sellerDept: primary.sellerDept,
      sellerContact: primary.sellerContact,
      listings: sellerItems,
      pickupLocation: pickupLoc,
    };
  }, [items, selectedSellerId, user.id]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (item.status === 'Flagged' && item.sellerId !== user.id) return false;
      if (activeTab === 'wishlist' && !wishlistSet.has(item.id)) return false;
      if (activeTab === 'my-listings' && item.sellerId !== user.id) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (maxPrice > 0 && item.priceInr > maxPrice) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return a.priceInr - b.priceInr;
      if (sortBy === 'price-desc') return b.priceInr - a.priceInr;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [items, activeTab, wishlistSet, user.id, selectedCategory, maxPrice, searchQuery, sortBy]);

  const handleToggleWishlist = async (itemId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setBusyWishlistId(itemId);
    setNotice(null);
    try {
      const res = await apiClient.toggleWishlist(itemId);
      setWishlistIds(res.wishlistIds);
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Could not update wishlist.');
    } finally {
      setBusyWishlistId(null);
    }
  };

  const handleContactSeller = async (item: MarketplaceItem) => {
    if (item.sellerId === user.id) {
      setNotice('This is your own listing.');
      return;
    }
    setBusyContactId(item.id);
    setNotice(null);
    try {
      const res = await apiClient.startSellerChat({
        itemId: item.id,
        sellerId: item.sellerId,
        sellerName: item.sellerName,
        itemTitle: item.title,
      });
      setSelectedItem(null);
      await onSyncOverview();
      onOpenSellerChat(res.groupId);
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to start chat with seller.');
    } finally {
      setBusyContactId(null);
    }
  };

  const handleDeleteListing = async (itemId: string) => {
    setBusyDeleteId(itemId);
    setNotice(null);
    try {
      await apiClient.deleteMarketplaceItem(itemId);
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      setWishlistIds((prev) => prev.filter((id) => id !== itemId));
      if (selectedItem?.id === itemId) setSelectedItem(null);
      setNotice('Listing removed from Campus Marketplace.');
      await onSyncOverview();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to remove listing.');
    } finally {
      setBusyDeleteId(null);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFormError('Image must be 3 MB or smaller.');
      return;
    }
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const numericPrice = Number(priceInput);
    if (title.trim().length < 4) {
      setFormError('Product name must be at least 4 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Please provide a clear description (at least 10 characters).');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 1 || numericPrice > 100000) {
      setFormError('Enter a valid price between ₹1 and ₹1,00,000.');
      return;
    }
    if (sellerContact.trim().length < 5) {
      setFormError('Please enter valid campus contact details.');
      return;
    }

    setCreating(true);
    try {
      const res = await apiClient.createMarketplaceItem({
        title: title.trim(),
        description: description.trim(),
        category,
        priceInr: Math.round(numericPrice),
        condition,
        sellerContact: sellerContact.trim(),
        imageUrl: imageDataUrl || undefined,
      });
      setItems((prev) => [res.item, ...prev]);
      setSellModalOpen(false);
      setTitle('');
      setDescription('');
      setPriceInput('');
      setCondition('Good');
      setImageDataUrl('');
      setImageName('');
      setActiveTab('browse');
      setSelectedCategory('All');
      setNotice(`Listed "${res.item.title}" in Campus Marketplace.`);
      await onSyncOverview();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create listing.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Storefront Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              ITER Peer-to-Peer Exchange · Verified Campus Students
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              Student Marketplace
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Buy and sell textbooks, lab kits, electronics, and hostel essentials directly with ITER peers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search textbooks, kits, lamps..."
                aria-label="Search marketplace items"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setSellModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Sell Item</span>
            </button>
          </div>
        </div>

        {/* Storefront View Switcher + Sort & Price Filters */}
        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('browse')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'browse'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browse All</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({items.filter((i) => i.status !== 'Flagged' || i.sellerId === user.id).length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wishlist')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'wishlist'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wishlist</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({wishlistIds.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my-listings')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'my-listings'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Listings</span>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({myListingsCount})
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <label htmlFor="mkt-price-filter" className="sr-only">
                Maximum price filter
              </label>
              <select
                id="mkt-price-filter"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
              >
                <option value={0}>Any Price</option>
                <option value={500}>Under ₹500</option>
                <option value={1000}>Under ₹1,000</option>
                <option value={2000}>Under ₹2,000</option>
                <option value={5000}>Under ₹5,000</option>
              </select>
            </div>
            <div>
              <label htmlFor="mkt-sort" className="sr-only">
                Sort products
              </label>
              <select
                id="mkt-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
              >
                <option value="recent">Sort: Most Recent</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Category Navigation Bar */}
      <nav aria-label="Marketplace categories" className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </nav>

      {/* Feedback & Errors */}
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-navy-900"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-electric-600 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-500 hover:text-navy-900"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="overflow-hidden rounded-xl border border-slate-200 bg-white animate-pulse">
              <div className="aspect-[4/3] w-full bg-slate-200" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-5 w-20 rounded bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title={
              activeTab === 'wishlist'
                ? 'Your wishlist is empty'
                : activeTab === 'my-listings'
                  ? 'You have not listed any items yet'
                  : 'No marketplace items match your filters'
            }
            description={
              activeTab === 'wishlist'
                ? 'Tap the heart icon on any campus listing to save it for later comparison.'
                : activeTab === 'my-listings'
                  ? 'List old semester textbooks, calculators, or hostel items for fellow ITER students.'
                  : 'Try clearing your search query, price ceiling, or category selection.'
            }
            actionLabel={activeTab === 'my-listings' ? 'List an Item' : 'Reset Filters'}
            onAction={() => {
              if (activeTab === 'my-listings') {
                setSellModalOpen(true);
              } else {
                setActiveTab('browse');
                setSelectedCategory('All');
                setSearchQuery('');
                setMaxPrice(0);
              }
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isSaved = wishlistSet.has(item.id);
            const isOwner = item.sellerId === user.id;
            return (
              <article
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <SafeImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackLabel={item.category}
                    fallbackSubtext={item.condition}
                  />
                  <button
                    type="button"
                    disabled={busyWishlistId === item.id}
                    onClick={(e) => void handleToggleWishlist(item.id, e)}
                    aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                    className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg border shadow-xs transition-colors ${
                      isSaved
                        ? 'border-red-200 bg-white text-red-600'
                        : 'border-white/70 bg-white/90 text-slate-600 hover:text-red-600'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isSaved ? 'fill-red-600' : ''}`} />
                  </button>
                  <div className="absolute bottom-2.5 left-3 rounded-md bg-navy-900/85 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs">
                    {item.condition}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                    <span>{item.category}</span>
                    <span className="tabular-nums">{item.listedAt}</span>
                  </div>

                  <h2 className="mt-1.5 line-clamp-2 font-display text-sm font-semibold text-navy-900 group-hover:text-electric-600 transition-colors">
                    {item.title}
                  </h2>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>

                  <div className="mt-auto pt-4">
                    <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="font-mono text-lg font-bold text-navy-900 tabular-nums">
                        ₹{item.priceInr.toLocaleString('en-IN')}
                      </span>
                      {isOwner ? (
                        <span className="truncate text-xs font-medium text-slate-500">
                          Your Listing
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSellerId(item.sellerId);
                          }}
                          className="truncate text-xs font-medium text-slate-600 hover:text-electric-600 hover:underline transition-colors"
                          title="View seller profile"
                        >
                          {item.sellerName} · {item.sellerDept}
                        </button>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedItem(item);
                        }}
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors"
                      >
                        View Details
                      </button>
                      {!isOwner ? (
                        <button
                          type="button"
                          disabled={busyContactId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleContactSeller(item);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{busyContactId === item.id ? 'Opening...' : 'Message'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyDeleteId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteListing(item.id);
                          }}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors disabled:opacity-60"
                          aria-label="Delete listing"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Detail Modal */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mkt-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] w-full bg-slate-100">
              <SafeImage
                src={selectedItem.imageUrl}
                alt={selectedItem.title}
                className="h-full w-full object-cover"
                fallbackLabel={selectedItem.category}
              />
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                aria-label="Close item details"
                className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg bg-white/95 text-navy-900 shadow-sm hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {selectedItem.category} · {selectedItem.condition} · Listed {selectedItem.listedAt}
                  </p>
                  <h2
                    id="mkt-detail-title"
                    className="mt-1 font-display text-xl font-bold text-navy-900"
                  >
                    {selectedItem.title}
                  </h2>
                </div>
                <p className="font-mono text-2xl font-bold text-navy-900 tabular-nums">
                  ₹{selectedItem.priceInr.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Item Description
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {selectedItem.description}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Seller Profile</p>
                  <button
                    type="button"
                    onClick={() => {
                      const sid = selectedItem.sellerId;
                      setSelectedItem(null);
                      setSelectedSellerId(sid);
                    }}
                    className="mt-0.5 inline-flex items-center gap-1.5 text-left text-sm font-semibold text-navy-900 hover:text-electric-600 transition-colors"
                  >
                    <span>{selectedItem.sellerName}</span>
                    <UserCheck className="h-3.5 w-3.5 text-electric-600 shrink-0" />
                  </button>
                  <p className="text-xs text-slate-600">
                    {selectedItem.sellerDept} · Verified ITER Student
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Campus Contact & Pickup</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-navy-900 break-all">
                    <Mail className="h-3.5 w-3.5 text-electric-600 shrink-0" />
                    <span>{selectedItem.sellerContact}</span>
                  </p>
                  {onNavigateToLocation &&
                    (() => {
                      const pickupLoc = resolveVenueToLocation(
                        `${selectedItem.sellerContact} ${selectedItem.description}`
                      );
                      if (!pickupLoc) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedItem(null);
                            onNavigateToLocation(pickupLoc.id, `Pickup: ${selectedItem.title}`);
                          }}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-electric-600 hover:text-blue-700"
                        >
                          <Navigation className="h-3 w-3" />
                          <span>Locate {pickupLoc.shortCode} on Map</span>
                        </button>
                      );
                    })()}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={busyWishlistId === selectedItem.id}
                  onClick={() => void handleToggleWishlist(selectedItem.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors ${
                    wishlistSet.has(selectedItem.id)
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-navy-900 hover:bg-slate-50'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${wishlistSet.has(selectedItem.id) ? 'fill-red-600' : ''}`}
                  />
                  <span>
                    {wishlistSet.has(selectedItem.id) ? 'Saved in Wishlist' : 'Save to Wishlist'}
                  </span>
                </button>

                <div className="flex items-center gap-2.5">
                  {selectedItem.sellerId === user.id ? (
                    <button
                      type="button"
                      disabled={busyDeleteId === selectedItem.id}
                      onClick={() => void handleDeleteListing(selectedItem.id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>{busyDeleteId === selectedItem.id ? 'Removing...' : 'Delete Listing'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyContactId === selectedItem.id}
                      onClick={() => void handleContactSeller(selectedItem)}
                      className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>
                        {busyContactId === selectedItem.id
                          ? 'Opening Seller Chat...'
                          : 'Message Seller in Groups'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seller Profile Modal */}
      {selectedSellerProfile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-profile-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSelectedSellerId(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified ITER Student Seller</span>
                </p>
                <h2
                  id="seller-profile-heading"
                  className="mt-1 font-display text-lg font-bold text-navy-900"
                >
                  {selectedSellerProfile.sellerName}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedSellerProfile.sellerDept} ·{' '}
                  <span className="font-mono tabular-nums">
                    {selectedSellerProfile.listings.length} active listing
                    {selectedSellerProfile.listings.length === 1 ? '' : 's'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSellerId(null)}
                aria-label="Close seller profile"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 text-navy-900">
                  <Mail className="h-3.5 w-3.5 text-electric-600 shrink-0" />
                  <span className="font-medium break-all">{selectedSellerProfile.sellerContact}</span>
                </div>
                {selectedSellerProfile.pickupLocation && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>Campus Area: {selectedSellerProfile.pickupLocation.name}</span>
                    </span>
                    {onNavigateToLocation && (
                      <button
                        type="button"
                        onClick={() => {
                          const loc = selectedSellerProfile.pickupLocation!;
                          setSelectedSellerId(null);
                          onNavigateToLocation(loc.id, `Seller: ${selectedSellerProfile.sellerName}`);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-electric-600 hover:text-blue-700 whitespace-nowrap"
                      >
                        <Navigation className="h-3 w-3" />
                        <span>View on Map</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Active Listings by {selectedSellerProfile.sellerName.split(' ')[0]}
                </h3>
                <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedSellerProfile.listings.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedSellerId(null);
                        setSelectedItem(item);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-navy-900">{item.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.category} · {item.condition} · {item.listedAt}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-navy-900 tabular-nums shrink-0">
                        ₹{item.priceInr.toLocaleString('en-IN')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedSellerId(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                {selectedSellerProfile.sellerId !== user.id && (
                  <button
                    type="button"
                    disabled={busyContactId === selectedSellerProfile.listings[0].id}
                    onClick={() => {
                      const target = selectedSellerProfile.listings[0];
                      setSelectedSellerId(null);
                      void handleContactSeller(target);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Message Seller</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sell Item Modal */}
      {sellModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sell-item-heading"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => setSellModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 id="sell-item-heading" className="font-display text-lg font-bold text-navy-900">
                  Create Marketplace Listing
                </h2>
                <p className="text-xs text-slate-500">
                  Visible immediately to verified students across ITER, SOA University.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSellModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateListing} className="space-y-4 p-6">
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="sell-title" className="block text-xs font-semibold text-navy-900">
                  Product Name
                </label>
                <input
                  id="sell-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Operating System Concepts 10th Ed + Lab Notes"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="sell-category" className="block text-xs font-semibold text-navy-900">
                    Category
                  </label>
                  <select
                    id="sell-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MarketplaceCategory)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sell-price" className="block text-xs font-semibold text-navy-900">
                    Price (₹ INR)
                  </label>
                  <input
                    id="sell-price"
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="750"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-navy-900 tabular-nums focus:border-electric-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="sell-condition" className="block text-xs font-semibold text-navy-900">
                    Condition
                  </label>
                  <select
                    id="sell-condition"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as MarketplaceItem['condition'])}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    <option value="Like New">Like New</option>
                    <option value="Good">Good</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sell-desc" className="block text-xs font-semibold text-navy-900">
                  Description
                </label>
                <textarea
                  id="sell-desc"
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Include edition, accessories included, usage duration, and preferred campus pickup spot..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="sell-contact" className="block text-xs font-semibold text-navy-900">
                  Seller Contact Details
                </label>
                <input
                  id="sell-contact"
                  type="text"
                  required
                  value={sellerContact}
                  onChange={(e) => setSellerContact(e.target.value)}
                  placeholder="College email or Hostel Block / pickup info"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-navy-900">
                  Product Photo (Optional, max 3 MB)
                </span>
                <div className="mt-1.5 flex items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                    <ImagePlus className="h-4 w-4 text-electric-600" />
                    <span>{imageName ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                  {imageName && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                      <span className="truncate">{imageName}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl('');
                          setImageName('');
                        }}
                        className="text-red-600 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
                {imageDataUrl && (
                  <div className="mt-3 h-36 w-52 overflow-hidden rounded-lg border border-slate-200">
                    <img
                      src={imageDataUrl}
                      alt="Listing preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSellModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  <span>{creating ? 'Publishing...' : 'Publish Listing'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
