import { useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Archive,
  Camera,
  CheckCircle2,
  Coins,
  MapPin,
  Package,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  SearchInput,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import {
  useCreateProduct,
  useDeleteProduct,
  useOrders,
  useProducts,
  useUpdateProduct,
  useUpload,
} from '../lib/queries';
import type { MarketOrder, Product } from '../lib/types';
import { cn, formatNpr, mediaUrl, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

type MarketTab = 'browse' | 'sell' | 'orders';
type SortKey = 'newest' | 'price_asc' | 'price_desc';

const categories = [
  'All',
  'Electronics',
  'Fashion',
  'Books',
  'Accessories',
  'Home & Living',
  'Sports',
  'Other',
];

const conditions = ['All', 'New', 'Like new', 'Used'];

const sortLabels: Record<SortKey, string> = {
  newest: 'Newest first',
  price_asc: 'Coins: low to high',
  price_desc: 'Coins: high to low',
};

function coinsLabel(value: number) {
  return `${value.toLocaleString()} coins`;
}

const orderTone: Record<string, string> = {
  pending: 'status-pending',
  confirmed: 'status-active',
  shipped: 'status-active',
  delivered: 'status-completed',
  cancelled: 'status-muted',
  refunded: 'status-muted',
  disputed: 'status-rejected',
};

export default function Marketplace() {
  const location = useLocation();
  const [tab, setTab] = useState<MarketTab>(
    location.pathname.endsWith('/orders') ? 'orders' : 'browse',
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [condition, setCondition] = useState('All');
  const [sort, setSort] = useState<SortKey>('newest');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const products = useProducts({
    q: query,
    category: category === 'All' ? undefined : category,
    condition: condition === 'All' ? undefined : condition,
    sort,
    limit: 40,
  });
  const mine = useProducts({ mine: true, limit: 40 });
  const orders = useOrders();

  const list = useMemo(() => products.data?.products || [], [products.data]);
  const myList = mine.data?.products || [];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Marketplace"
        subtitle="Buy and sell across Nepal. Every order is paid in coins and held safely."
        action={
          <Button size="sm" variant="cream" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> Sell an item
          </Button>
        }
      />

      <GlassCard strong className="p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search phones, books, gear and more" />
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          {categories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={cn('chip flex-none', category === item && 'chip-active')}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {conditions.map((item) => (
            <button
              key={item}
              onClick={() => setCondition(item)}
              className={cn('chip flex-none', condition === item && 'chip-active')}
            >
              {item}
            </button>
          ))}
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="field ml-auto h-8 w-auto flex-none py-0 text-[0.7rem]"
            aria-label="Sort listings"
          >
            {(Object.keys(sortLabels) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {sortLabels[key]}
              </option>
            ))}
          </select>
        </div>
        <Tabs
          className="mt-3"
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'browse', label: 'Browse', badge: products.data?.total ?? list.length },
            { key: 'sell', label: 'My listings', badge: myList.length },
            { key: 'orders', label: 'Orders' },
          ]}
        />
      </GlassCard>

      {tab === 'browse' && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {products.isLoading &&
              Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="glass card overflow-hidden p-0">
                  <div className="skeleton aspect-square w-full" />
                  <div className="space-y-2 p-2.5">
                    <div className="skeleton h-3 w-3/4" />
                    <div className="skeleton h-3 w-1/2" />
                  </div>
                </div>
              ))}

            {!products.isLoading && !list.length && (
              <div className="col-span-full">
                <EmptyState
                  icon={<Store size={24} />}
                  title="Nothing here yet"
                  description="Try a different category or be the first to list something for sale."
                  action={
                    <Button size="sm" onClick={() => setCreateOpen(true)}>
                      <Plus size={13} /> List an item
                    </Button>
                  }
                />
              </div>
            )}

            {list.map((product) => (
              <Link
                key={product.id}
                to={`/marketplace/${product.id}`}
                className="glass card group overflow-hidden p-0 transition hover:-translate-y-0.5 hover:bg-white/45"
              >
                <div className="relative aspect-square overflow-hidden bg-[#0b2318]/6">
                  {product.image ? (
                    <img
                      src={mediaUrl(product.image)}
                      alt={product.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
                      <Package size={30} />
                    </span>
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-[#0b2318]/65 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wide text-white backdrop-blur">
                    {product.condition}
                  </span>
                  {product.mine ? (
                    <span className="absolute right-2 top-2 rounded-full bg-[#f0c14b] px-2 py-0.5 text-[0.58rem] font-extrabold uppercase text-[#4c3510]">
                      Yours
                    </span>
                  ) : product.status !== 'active' ? (
                    <span className="absolute right-2 top-2 rounded-full bg-[#0b2318]/75 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase text-white backdrop-blur">
                      {product.status}
                    </span>
                  ) : null}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 min-h-[2.3em] text-[0.8rem] font-bold leading-snug">
                    {product.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1 font-display text-[0.98rem] font-extrabold text-[#0f6b46]">
                    <Coins size={14} /> {coinsLabel(product.priceCoins)}
                  </p>
                  <p className="text-[0.62rem] text-[var(--ink-muted)]">
                    ≈ {formatNpr(product.priceNpr ?? product.price)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[0.62rem] text-[var(--ink-muted)]">
                    <MapPin size={10} /> {product.location || 'Nepal'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5 border-t border-white/40 pt-1.5">
                    <Avatar src={product.seller.avatar} name={product.seller.name} size="xs" verified={product.seller.verified} />
                    <span className="truncate text-[0.62rem] font-semibold">{product.seller.name}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {products.data?.hasMore && (
            <p className="mt-3 text-center text-[0.7rem] text-[var(--ink-muted)]">
              Showing the newest {list.length} of {products.data.total} listings.
            </p>
          )}

          <InfoBanner tone="info" className="mt-4">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> Pay in coins. Your money is held in escrow until you receive the item.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              The seller is paid only after you confirm delivery. If something goes wrong, open a dispute
              before the seller is paid.
            </p>
          </InfoBanner>
        </>
      )}

      {tab === 'sell' && (
        <div className="mt-3 space-y-2">
          {mine.isLoading && (
            <GlassCard className="p-4">
              <div className="skeleton h-3 w-40" />
            </GlassCard>
          )}
          {!mine.isLoading && !myList.length && (
            <EmptyState
              icon={<Tag size={24} />}
              title="No listings yet"
              description="Turn things you no longer use into coins. Listing is free."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus size={13} /> Create your first listing
                </Button>
              }
            />
          )}
          {myList.map((product) => (
            <GlassCard key={product.id} className="flex items-center gap-2.5 p-2.5">
              {product.image ? (
                <img src={mediaUrl(product.image)} alt="" className="h-14 w-14 flex-none rounded-xl object-cover" />
              ) : (
                <span className="flex h-14 w-14 flex-none items-center justify-center rounded-xl bg-white/40">
                  <Package size={20} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <Link to={`/marketplace/${product.id}`} className="block truncate text-[0.84rem] font-bold hover:underline">
                  {product.title}
                </Link>
                <p className="text-[0.68rem] text-[var(--ink-muted)]">
                  {product.category} · {product.condition} · {product.stock} in stock · {timeAgo(product.createdAt)}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[0.76rem] font-extrabold text-[#0f6b46]">
                  <Coins size={12} /> {coinsLabel(product.priceCoins)}
                </p>
              </div>
              <span
                className={cn(
                  'status-pill',
                  product.status === 'active'
                    ? 'status-active'
                    : product.status === 'sold'
                      ? 'status-completed'
                      : 'status-muted',
                )}
              >
                {product.status}
              </span>
              <button
                onClick={() => setEditing(product)}
                aria-label={`Edit ${product.title}`}
                className="icon-btn h-8 w-8 flex-none bg-white/40 text-[var(--ink-muted)] hover:text-[#0f6b46]"
              >
                <Pencil size={14} />
              </button>
              <DeleteProduct product={product} />
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-3">
            <h2 className="section-title mb-2 text-[1rem]">Purchases</h2>
            {!orders.data?.purchases.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                You have not bought anything yet.
              </p>
            )}
            <div className="space-y-1.5">
              {orders.data?.purchases.map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <h2 className="section-title mb-2 text-[1rem]">Sales</h2>
            {!orders.data?.sales.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                No sales yet. Share your listing to reach more people.
              </p>
            )}
            <div className="space-y-1.5">
              {orders.data?.sales.map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
            </div>
          </GlassCard>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <Wallet size={14} /> Coins stay in escrow until the buyer confirms delivery.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Sellers confirm and ship from this list. Buyers confirm delivery to release the coins.
            </p>
          </InfoBanner>
        </div>
      )}

      <CreateProductModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <EditProductModal product={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function OrderRow({ order }: { order: MarketOrder }) {
  return (
    <Link
      to={`/marketplace/orders/${order.id}`}
      className="flex items-center gap-2 rounded-xl bg-white/30 px-2 py-2 transition hover:bg-white/45"
    >
      <ShoppingBag size={16} className="flex-none text-[#0f6b46]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.8rem] font-semibold">{order.productTitle || order.product?.title}</p>
        <p className="text-[0.64rem] text-[var(--ink-muted)]">
          {order.role === 'seller' && order.buyer ? `${order.buyer.name} · ` : ''}
          {order.amountCoins.toLocaleString()} coins · {timeAgo(order.createdAt)}
        </p>
      </div>
      <span className={cn('status-pill capitalize', orderTone[order.status] || 'status-muted')}>
        {order.status}
      </span>
    </Link>
  );
}

function DeleteProduct({ product }: { product: Product }) {
  const remove = useDeleteProduct();

  const confirmRemove = async () => {
    try {
      await remove.mutateAsync(product.id);
      toast.success('Listing removed.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <button
      onClick={confirmRemove}
      disabled={remove.isPending}
      aria-label={`Remove ${product.title}`}
      className="icon-btn h-8 w-8 flex-none bg-white/40 text-[var(--ink-muted)] hover:text-[#a52c2c] disabled:opacity-50"
    >
      <Trash2 size={14} />
    </button>
  );
}

function CreateProductModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateProduct();
  const upload = useUpload();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    priceCoins: '',
    stock: '1',
    category: 'Electronics',
    condition: 'Used',
    location: 'Kathmandu',
    image: '',
  });

  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const coins = Number(form.priceCoins) || 0;

  const submit = async () => {
    try {
      await create.mutateAsync({
        ...form,
        priceCoins: coins,
        stock: Number(form.stock) || 0,
        image: form.image || undefined,
      });
      toast.success('Listing published.');
      setForm({
        title: '',
        description: '',
        priceCoins: '',
        stock: '1',
        category: 'Electronics',
        condition: 'Used',
        location: 'Kathmandu',
        image: '',
      });
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sell an item"
      description="A clear photo and honest description sell fastest. Buyers pay in coins."
      size="lg"
      footer={
        <Button
          full
          loading={create.isPending}
          disabled={
            form.title.trim().length < 3 ||
            form.description.trim().length < 5 ||
            coins < 1 ||
            Number(form.stock) < 1
          }
          onClick={submit}
        >
          <Plus size={15} /> Publish listing
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <p className="field-label">Photo</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#0b2318]/20 bg-white/25 p-3 text-left transition hover:bg-white/40"
          >
            {form.image ? (
              <img src={mediaUrl(form.image)} alt="" className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/40">
                <Camera size={22} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[0.8rem] font-bold">
                {upload.isPending ? 'Uploading…' : form.image ? 'Change photo' : 'Add a photo'}
              </span>
              <span className="block text-[0.66rem] text-[var(--ink-muted)]">
                JPG, PNG or WEBP · max 8MB. Natural light works best.
              </span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              try {
                const result = await upload.mutateAsync(file);
                set('image', result.url);
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
          />
        </div>

        <Field label="Item title" className="sm:col-span-2">
          <input
            value={form.title}
            onChange={(event) => set('title', event.target.value)}
            className="field"
            placeholder="iPhone 13, 128GB, excellent condition"
            maxLength={120}
          />
        </Field>

        <Field label="Price in coins" hint={coins > 0 ? `Buyers pay ${coinsLabel(coins)} ≈ ${formatNpr(coins * 1.2)}` : '1 coin ≈ NPR 1.20'}>
          <input
            type="number"
            min={1}
            value={form.priceCoins}
            onChange={(event) => set('priceCoins', event.target.value)}
            className="field"
            placeholder="42000"
          />
        </Field>

        <Field label="Stock" hint="How many identical items you have.">
          <input
            type="number"
            min={1}
            max={999}
            value={form.stock}
            onChange={(event) => set('stock', event.target.value)}
            className="field"
            placeholder="1"
          />
        </Field>

        <Field label="Location">
          <input
            value={form.location}
            onChange={(event) => set('location', event.target.value)}
            className="field"
            placeholder="Kathmandu"
            maxLength={80}
          />
        </Field>

        <Field label="Category">
          <select value={form.category} onChange={(event) => set('category', event.target.value)} className="field">
            {categories.filter((item) => item !== 'All').map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Condition">
          <select value={form.condition} onChange={(event) => set('condition', event.target.value)} className="field">
            {conditions.filter((item) => item !== 'All').map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Description" className="sm:col-span-2" hint="Mention age, flaws, accessories and reason for selling.">
          <textarea
            value={form.description}
            onChange={(event) => set('description', event.target.value)}
            className="field min-h-[110px] resize-none"
            placeholder="Bought in 2023, battery health 89%, includes box and charger. Minor scratch on the back."
            maxLength={2000}
          />
        </Field>
      </div>
    </Modal>
  );
}

function EditProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const update = useUpdateProduct();
  const [priceCoins, setPriceCoins] = useState('');
  const [stock, setStock] = useState('');
  const [status, setStatus] = useState('active');

  const opened = useRef<string | null>(null);
  if (product && opened.current !== product.id) {
    opened.current = product.id;
    setPriceCoins(String(product.priceCoins));
    setStock(String(product.stock));
    setStatus(product.status);
  }

  const save = async () => {
    if (!product) return;
    try {
      await update.mutateAsync({
        id: product.id,
        body: { priceCoins: Number(priceCoins) || 1, stock: Number(stock) || 0, status },
      });
      toast.success('Listing updated.');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Manage listing"
      description={product?.title}
      footer={
        <Button full loading={update.isPending} onClick={save}>
          <CheckCircle2 size={15} /> Save changes
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Price in coins" hint={Number(priceCoins) > 0 ? `≈ ${formatNpr(Number(priceCoins) * 1.2)}` : undefined}>
          <input
            type="number"
            min={1}
            value={priceCoins}
            onChange={(event) => setPriceCoins(event.target.value)}
            className="field"
          />
        </Field>
        <Field label="Stock">
          <input
            type="number"
            min={0}
            max={999}
            value={stock}
            onChange={(event) => setStock(event.target.value)}
            className="field"
          />
        </Field>
        <Field label="Status" className="sm:col-span-2">
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="field">
            <option value="active">Active — visible to buyers</option>
            <option value="sold">Sold out</option>
            <option value="archived">Archived — hidden from buyers</option>
          </select>
        </Field>
      </div>
      <InfoBanner tone="warn" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <Archive size={14} /> Listings with order history cannot be deleted. Archive them instead.
        </span>
      </InfoBanner>
    </Modal>
  );
}
