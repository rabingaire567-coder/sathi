import { useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Archive,
  Camera,
  CheckCircle2,
  Coins,
  FileText,
  FileUp,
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
  Toggle,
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
  'Study Notes & PDFs',
  'Digital Products',
  'Templates & Designs',
  'Accessories',
  'Home & Living',
  'Sports',
  'Other',
];

const COIN_NPR_RATE = 3.4;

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
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-[#0b2318]/65 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wide text-white backdrop-blur">
                    {product.digital ? (
                      <>
                        <FileText size={10} /> Digital
                      </>
                    ) : (
                      product.condition
                    )}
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
                    <MapPin size={10} /> {product.location || (product.digital ? 'Instant download' : 'Nepal')}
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
              <ShieldCheck size={14} /> Pay in coins. Your coins are held in escrow until you receive the item.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Digital products such as PDFs, study notes and templates unlock for download as soon as payment
              is held, and the seller is paid when you confirm. If something goes wrong, open a dispute before
              confirming.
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
                  {product.category} · {product.digital ? 'Digital download' : product.condition} ·{' '}
                  {product.digital ? `${product.stock} copies left` : `${product.stock} in stock`} ·{' '}
                  {timeAgo(product.createdAt)}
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

const emptyProductForm = {
  title: '',
  description: '',
  priceCoins: '',
  stock: '1',
  category: 'Electronics',
  condition: 'Used',
  location: 'Kathmandu',
  image: '',
  digital: false,
  fileUrl: '',
  fileName: '',
  fileSize: 0,
  fileMime: '',
};

function CreateProductModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateProduct();
  const upload = useUpload();
  const fileRef = useRef<HTMLInputElement>(null);
  const digitalFileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(emptyProductForm);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const coins = Number(form.priceCoins) || 0;
  const digital = form.digital;

  const handleImage = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Photo must be smaller than 8MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const result = await upload.mutateAsync(file);
      set('image', result.url);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDigitalFile = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 200 * 1024 * 1024) {
      toast.error('Digital files can be up to 200MB.');
      return;
    }
    setUploadingFile(true);
    try {
      const result = await upload.mutateAsync(file);
      setForm((current) => ({
        ...current,
        fileUrl: result.url,
        fileName: file.name.slice(0, 160),
        fileSize: result.size || file.size,
        fileMime: file.type || 'application/octet-stream',
      }));
      toast.success('Digital file uploaded.');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploadingFile(false);
    }
  };

  const close = () => {
    if (create.isPending) return;
    onClose();
  };

  const submit = async () => {
    try {
      await create.mutateAsync({
        title: form.title,
        description: form.description,
        priceCoins: coins,
        stock: digital ? Number(form.stock) || 999 : Number(form.stock),
        category: form.category,
        condition: digital ? 'New' : form.condition,
        location: digital ? 'Instant download' : form.location,
        image: form.image || undefined,
        digital,
        ...(digital
          ? {
              fileUrl: form.fileUrl,
              fileName: form.fileName,
              fileSize: form.fileSize,
              fileMime: form.fileMime,
            }
          : {}),
      });
      toast.success(digital ? 'Digital product published.' : 'Listing published.');
      setForm(emptyProductForm);
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={digital ? 'Sell a digital product' : 'Sell an item'}
      description={
        digital
          ? 'Upload a PDF, study notes, template or other file. Buyers pay in coins and download it instantly.'
          : 'A clear photo and honest description sell fastest. Buyers pay in coins.'
      }
      size="lg"
      footer={
        <Button
          full
          loading={create.isPending}
          disabled={
            form.title.trim().length < 3 ||
            form.description.trim().length < 5 ||
            coins < 1 ||
            (digital ? !form.fileUrl : Number(form.stock) < 1)
          }
          onClick={submit}
        >
          <Plus size={15} /> {digital ? 'Publish digital product' : 'Publish listing'}
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0b2318]/6 px-3 py-2.5 sm:col-span-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8 text-[#0f6b46]">
              <FileText size={17} />
            </span>
            <div className="min-w-0">
              <p className="text-[0.8rem] font-bold">Digital product</p>
              <p className="text-[0.64rem] leading-snug text-[var(--ink-muted)]">
                PDFs, study notes, templates, designs — delivered as an instant download.
              </p>
            </div>
          </div>
          <Toggle
            checked={form.digital}
            onChange={(checked) =>
              setForm((current) => ({
                ...current,
                digital: checked,
                stock: checked && current.stock === '1' ? '999' : current.stock,
                category:
                  checked && !['Study Notes & PDFs', 'Digital Products', 'Templates & Designs'].includes(current.category)
                    ? 'Digital Products'
                    : current.category,
                ...(checked ? {} : { fileUrl: '', fileName: '', fileSize: 0, fileMime: '' }),
              }))
            }
            label="Digital product"
          />
        </div>

        {digital && (
          <div className="sm:col-span-2">
            <p className="field-label">Digital file</p>
            <button
              type="button"
              onClick={() => digitalFileRef.current?.click()}
              disabled={uploadingFile}
              className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#0b2318]/20 bg-white/25 p-3 text-left transition hover:bg-white/40 disabled:opacity-60"
            >
              {form.fileUrl ? (
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-[#2f8b5e]/15 text-[#1f6b4a]">
                  <FileText size={22} />
                </span>
              ) : (
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-white/50">
                  {uploadingFile ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2f8b5e] border-t-transparent" />
                  ) : (
                    <FileUp size={20} />
                  )}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8rem] font-bold">
                  {uploadingFile
                    ? 'Uploading file…'
                    : form.fileName || 'Choose a PDF, ZIP, slides or document'}
                </span>
                <span className="block text-[0.66rem] text-[var(--ink-muted)]">
                  {form.fileUrl
                    ? `${(form.fileSize / (1024 * 1024)).toFixed(2)} MB · ready to sell · tap to replace`
                    : 'Up to 200MB. Buyers only receive this file after paying in coins.'}
                </span>
              </span>
            </button>
            <input
              ref={digitalFileRef}
              type="file"
              accept=".pdf,.zip,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,application/pdf,application/zip,application/msword,application/vnd.openxmlformats-officedocument.*,text/plain,text/csv"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void handleDigitalFile(file);
              }}
            />
          </div>
        )}

        <div className="sm:col-span-2">
          <p className="field-label">{digital ? 'Cover image (optional)' : 'Photo'}</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploadingImage}
            className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#0b2318]/20 bg-white/25 p-3 text-left transition hover:bg-white/40 disabled:opacity-60"
          >
            {form.image ? (
              <img src={mediaUrl(form.image)} alt="" className="h-16 w-16 rounded-xl object-cover" />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-white/40">
                {uploadingImage ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2f8b5e] border-t-transparent" />
                ) : (
                  <Camera size={22} />
                )}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[0.8rem] font-bold">
                {uploadingImage ? 'Uploading…' : form.image ? 'Change photo' : 'Add a photo'}
              </span>
              <span className="block text-[0.66rem] text-[var(--ink-muted)]">
                JPG, PNG or WEBP · max 8MB. {digital ? 'Helps buyers see what is inside.' : 'Natural light works best.'}
              </span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void handleImage(file);
            }}
          />
        </div>

        <Field label={digital ? 'Product title' : 'Item title'} className="sm:col-span-2">
          <input
            value={form.title}
            onChange={(event) => set('title', event.target.value)}
            className="field"
            placeholder={
              digital
                ? 'Class 12 Physics notes (PDF, 120 pages)'
                : 'iPhone 13, 128GB, excellent condition'
            }
            maxLength={120}
          />
        </Field>

        <Field
          label="Price in coins"
          hint={coins > 0 ? `Buyers pay ${coinsLabel(coins)} ≈ ${formatNpr(coins * COIN_NPR_RATE)}` : '1 coin ≈ NPR 3.40'}
        >
          <input
            type="number"
            min={1}
            value={form.priceCoins}
            onChange={(event) => set('priceCoins', event.target.value)}
            className="field"
            placeholder="42000"
          />
        </Field>

        <Field
          label={digital ? 'Copies available' : 'Stock'}
          hint={digital ? '999 works as unlimited copies for a digital file.' : 'How many identical items you have.'}
        >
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

        {digital ? (
          <div className="flex items-center gap-2 rounded-2xl bg-[#2f8b5e]/10 px-3 py-2.5 text-[0.7rem] leading-snug text-[#134b36] sm:col-span-2">
            <ShieldCheck size={15} className="flex-none" />
            <span>
              Delivered instantly: buyers can download the file right after paying, and their coins stay in
              escrow until they confirm receipt.
            </span>
          </div>
        ) : (
          <Field label="Location" className="sm:col-span-2">
            <input
              value={form.location}
              onChange={(event) => set('location', event.target.value)}
              className="field"
              placeholder="Kathmandu"
              maxLength={80}
            />
          </Field>
        )}

        <Field label="Category">
          <select value={form.category} onChange={(event) => set('category', event.target.value)} className="field">
            {categories.filter((item) => item !== 'All').map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </Field>

        {!digital && (
          <Field label="Condition">
            <select value={form.condition} onChange={(event) => set('condition', event.target.value)} className="field">
              {conditions.filter((item) => item !== 'All').map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field
          label="Description"
          className="sm:col-span-2"
          hint={
            digital
              ? 'Tell buyers exactly what is included, the file format and page count.'
              : 'Mention age, flaws, accessories and reason for selling.'
          }
        >
          <textarea
            value={form.description}
            onChange={(event) => set('description', event.target.value)}
            className="field min-h-[110px] resize-none"
            placeholder={
              digital
                ? 'Complete handwritten-style notes for Class 12 Physics, 120 pages, PDF format. Covers all chapters with solved numericals.'
                : 'Bought in 2023, battery health 89%, includes box and charger. Minor scratch on the back.'
            }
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
        <Field label="Price in coins" hint={Number(priceCoins) > 0 ? `≈ ${formatNpr(Number(priceCoins) * COIN_NPR_RATE)}` : undefined}>
          <input
            type="number"
            min={1}
            value={priceCoins}
            onChange={(event) => setPriceCoins(event.target.value)}
            className="field"
          />
        </Field>
        <Field label={product?.digital ? 'Copies available' : 'Stock'}>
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
