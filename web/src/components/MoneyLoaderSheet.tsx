import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Phone,
  QrCode,
  Sparkles,
  Star,
  Store,
  Wallet,
} from 'lucide-react';
import { Button, CoinIcon, EmptyState, Field, GlassCard, InfoBanner, Modal } from './ui';
import { ZoomImage } from './ZoomImage';
import {
  useAttachCoinProof,
  useCancelCoinRequest,
  useCoinLoaders,
  useCoinRequests,
  useCoinsConfig,
  useRequestCoins,
  useUpload,
} from '../lib/queries';
import { cn, formatNpr } from '../lib/utils';
import { toast } from '../store/toast';

/**
 * Cash top-up flow. Coins are sold by approved money loaders: the buyer pays the
 * loader in cash, and the loader credits the coins from their own stock.
 */
export function MoneyLoaderSheet({
  open,
  onClose,
  presetCoins,
}: {
  open: boolean;
  onClose: () => void;
  presetCoins?: number;
}) {
  const config = useCoinsConfig();
  const loaders = useCoinLoaders();
  const request = useRequestCoins();
  const requests = useCoinRequests();
  const attachProof = useAttachCoinProof();
  const cancelRequest = useCancelCoinRequest();
  const upload = useUpload();

  const [loaderId, setLoaderId] = useState('');
  const [coins, setCoins] = useState(presetCoins ? String(presetCoins) : '500');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<{
    id: string;
    name: string;
    area: string;
    phone: string;
    amountNpr: number;
    coins: number;
    qr: string;
    paymentNote: string;
    paymentProof: string;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setSent(null);
      setNote('');
      setLoaderId('');
      setCoins(presetCoins ? String(presetCoins) : '500');
    }
  }, [open, presetCoins]);

  // Reopening the sheet resumes the one pending request instead of letting the
  // buyer create a second one before the first is finished.
  useEffect(() => {
    if (!open || sent) return;
    const pending = requests.data?.requests.find((item) => item.status === 'pending');
    if (!pending) return;
    setSent({
      id: pending.id,
      name: pending.loader?.businessName || 'Money loader',
      area: pending.loader?.area || '',
      phone: pending.loader?.phone || '',
      amountNpr: pending.amountNpr,
      coins: pending.coins,
      qr: pending.loader?.paymentQr || '',
      paymentNote: pending.loader?.paymentNote || '',
      paymentProof: pending.paymentProof || '',
    });
  }, [open, sent, requests.data]);

  const list = loaders.data?.loaders || [];
  const selected = list.find((loader) => loader.id === loaderId) || list[0];
  const step = config.data?.step || 100;
  const min = config.data?.minCoins || 100;
  const numericCoins = Number(coins) || 0;
  const amountNpr = selected ? Math.round((numericCoins / 100) * selected.retailRate * 100) / 100 : 0;
  const valid = Boolean(selected) && numericCoins >= min && numericCoins % step === 0;

  const chips = useMemo(() => {
    const base = [100, 500, 1000, 2500];
    if (presetCoins && !base.includes(presetCoins)) base.unshift(presetCoins);
    return [...new Set(base)];
  }, [presetCoins]);

  const submit = async () => {
    if (!selected) return;
    try {
      const result = await request.mutateAsync({
        loaderId: selected.id,
        coins: numericCoins,
        note: note.trim() || undefined,
      });
      setSent({
        id: result.request.id,
        name: result.payTo.name,
        area: result.payTo.area,
        phone: result.payTo.phone,
        amountNpr: result.payTo.amountNpr,
        coins: numericCoins,
        qr: result.payTo.qr,
        paymentNote: result.payTo.paymentNote,
        paymentProof: '',
      });
      toast.success('Request sent. Now scan the QR, pay, and upload your screenshot.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const uploadProof = async (file?: File) => {
    if (!file || !sent) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a screenshot image (JPG, PNG or WEBP).');
      return;
    }
    try {
      const saved = await upload.mutateAsync(file);
      await attachProof.mutateAsync({ id: sent.id, proof: saved.url });
      setSent((current) => (current ? { ...current, paymentProof: saved.url } : current));
      toast.success('Screenshot sent. The loader will check it and send your coins.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const cancelPending = async () => {
    if (!sent) return;
    if (!window.confirm('Cancel this coin request?')) return;
    try {
      await cancelRequest.mutateAsync(sent.id);
      setSent(null);
      toast.success('Request cancelled. You can send a new one.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={sent ? 'Pay your money loader' : 'Buy coins with cash'}
      description={
        sent
          ? 'Scan the QR, pay the exact amount, upload your screenshot, and your loader sends the coins.'
          : 'Choose an approved money loader, scan their QR, pay outside the app, then request the coins.'
      }
      footer={
        sent ? (
          <Button full onClick={onClose}>
            Done
          </Button>
        ) : (
          <Button full loading={request.isPending} disabled={!valid} onClick={submit}>
            <Banknote size={15} /> Request {numericCoins ? `${numericCoins.toLocaleString()} coins` : 'coins'}
          </Button>
        )
      }
    >
      {sent ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#c59a2c]/25 bg-[#f0c14b]/18 p-4 text-center">
            <p className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[#6b4d0b]">Pay outside the app</p>
            <p className="mt-1 font-display text-[1.8rem] font-extrabold text-[#5c420b]">{formatNpr(sent.amountNpr)}</p>
            <p className="mt-0.5 flex items-center justify-center gap-1 text-[0.72rem] font-semibold text-[#6b4d0b]">
              <CoinIcon size={14} /> {sent.coins.toLocaleString()} coins
            </p>
          </div>
          <GlassCard className="p-3.5">
            <p className="flex items-center gap-1.5 font-display text-[0.95rem] font-bold">
              <Store size={15} /> {sent.name}
            </p>
            {sent.area && (
              <p className="mt-1 flex items-center gap-1 text-[0.72rem] text-[var(--ink-soft)]">
                <MapPin size={12} /> {sent.area}
              </p>
            )}
            {sent.phone && (
              <p className="mt-0.5 flex items-center gap-1 text-[0.72rem] text-[var(--ink-soft)]">
                <Phone size={12} /> {sent.phone}
              </p>
            )}
            {sent.qr ? (
              <div className="mt-2 text-center">
                <ZoomImage
                  src={sent.qr}
                  alt={`Payment QR for ${sent.name}`}
                  title={`Pay ${formatNpr(sent.amountNpr)} to ${sent.name}`}
                  className="mx-auto h-48 w-48 rounded-xl"
                  hint
                  hintText="Tap the QR to zoom for scanning or a screenshot"
                />
                <p className="mt-1.5 flex items-center justify-center gap-1 text-[0.64rem] font-semibold text-[var(--ink-soft)]">
                  <QrCode size={12} /> Scan with any bank, eSewa or Khalti app
                </p>
                {sent.paymentNote && (
                  <p className="mt-0.5 text-[0.62rem] text-[var(--ink-muted)]">{sent.paymentNote}</p>
                )}
              </div>
            ) : (
              <p className="mt-2 rounded-xl bg-white/40 px-2 py-2 text-center text-[0.66rem] text-[var(--ink-muted)]">
                This loader has not added a payment QR yet. Pay them at the shop.
              </p>
            )}
          </GlassCard>
          <GlassCard className="p-3.5">
            <p className="flex items-center gap-1.5 font-display text-[0.9rem] font-bold">
              <ImagePlus size={15} /> Payment screenshot
            </p>
            {sent.paymentProof ? (
              <>
                <ZoomImage
                  src={sent.paymentProof}
                  alt="Your payment screenshot"
                  title="Your payment screenshot"
                  className="mx-auto mt-2 h-40 w-40 rounded-xl"
                  imgClassName="h-full w-full object-cover"
                  hint
                  hintText="Tap to check your screenshot"
                  caption="This is the screenshot the loader will check."
                />
                <p className="mt-1.5 flex items-center justify-center gap-1 text-[0.66rem] font-bold text-[#0f6b46]">
                  <CheckCircle2 size={12} /> Screenshot sent — waiting for the loader
                </p>
                <label className="mt-1.5 block cursor-pointer text-center text-[0.64rem] font-bold text-[var(--ink-muted)] underline">
                  Replace screenshot
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void uploadProof(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
              </>
            ) : (
              <>
                <p className="mt-1 text-[0.66rem] leading-snug text-[var(--ink-muted)]">
                  After paying, take a screenshot and upload it here. The loader checks it and then taps Send.
                  Coins can’t be released without the screenshot.
                </p>
                <label
                  className={cn(
                    'btn btn-primary mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5',
                    (upload.isPending || attachProof.isPending) && 'pointer-events-none opacity-60',
                  )}
                >
                  <ImagePlus size={14} />
                  {upload.isPending || attachProof.isPending ? 'Uploading…' : 'Upload payment screenshot'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void uploadProof(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
              </>
            )}
          </GlassCard>
          <InfoBanner tone="info">
            <p className="font-semibold">Only one request can be pending.</p>
            <p className="mt-0.5 text-[0.68rem] opacity-85">
              The loader sends your coins after checking the screenshot. Finish or cancel this request before
              sending another.
            </p>
          </InfoBanner>
          <button
            type="button"
            onClick={() => void cancelPending()}
            className="block w-full text-center text-[0.66rem] font-bold text-[#8f2020] underline"
          >
            Cancel this request
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {loaders.isLoading && <p className="py-4 text-center text-xs text-[var(--ink-muted)]">Finding money loaders…</p>}

          {!loaders.isLoading && !list.length && (
            <EmptyState
              icon={<Store size={22} />}
              title="No money loaders yet"
              description="No approved loader is available right now. Ask a local shop to apply as a Sathi money loader."
            />
          )}

          {list.length > 0 && (
            <div>
              <p className="mb-1.5 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
                Choose a loader
              </p>
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                {list.map((loader) => {
                  const active = selected?.id === loader.id;
                  return (
                    <button
                      key={loader.id}
                      onClick={() => setLoaderId(loader.id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-left transition',
                        active
                          ? 'border-[#2f8b5e]/50 bg-white/55 shadow-sm'
                          : 'border-white/50 bg-white/25 hover:bg-white/40',
                      )}
                    >
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-[#7ac943] to-[#2f8b5e] text-white">
                        <Store size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 truncate text-[0.78rem] font-bold">
                          {loader.businessName}
                          {loader.verified && <BadgeCheck size={12} className="text-[#2a5fa8]" />}
                        </p>
                        <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                          {loader.area || 'Nepal'} · {formatNpr(loader.retailRate)} per 100 coins
                        </p>
                      </div>
                      <span className="flex-none text-right">
                        <span className="flex items-center justify-end gap-0.5 text-[0.7rem] font-extrabold">
                          <Star size={11} className="fill-[#e8bd58] text-[#e8bd58]" />
                          {loader.rating ? loader.rating.toFixed(1) : 'New'}
                        </span>
                        <span className="block text-[0.56rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                          {loader.salesCount} sale{loader.salesCount === 1 ? '' : 's'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selected && (
            <>
              <Field label="Coins" hint={`Minimum ${min}. Steps of ${step}.`}>
                <input
                  type="number"
                  min={min}
                  step={step}
                  value={coins}
                  onChange={(event) => setCoins(event.target.value)}
                  className="field"
                  placeholder={String(min)}
                />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {chips.map((value) => (
                  <button
                    key={value}
                    onClick={() => setCoins(String(value))}
                    className={cn('chip', numericCoins === value && 'chip-active')}
                  >
                    {value.toLocaleString()}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-white/35 px-3 py-2.5">
                <span className="text-[0.7rem] font-semibold text-[var(--ink-soft)]">
                  Pay {selected.businessName}
                </span>
                <span className="font-display text-[1.1rem] font-extrabold text-[#0f6b46]">{formatNpr(amountNpr)}</span>
              </div>

              {selected.paymentQr ? (
                <div className="rounded-2xl border border-[#2f8b5e]/20 bg-white/40 p-3 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-[0.68rem] font-bold text-[#145538]">
                    <QrCode size={13} /> Scan and pay {formatNpr(amountNpr)}
                  </p>
                  <ZoomImage
                    src={selected.paymentQr}
                    alt={`Payment QR for ${selected.businessName}`}
                    title={`Pay ${formatNpr(amountNpr)} to ${selected.businessName}`}
                    className="mx-auto mt-2 h-44 w-44 rounded-xl"
                    hint
                    hintText="Tap the QR to zoom for scanning or a screenshot"
                  />
                  <p className="mt-1.5 text-[0.64rem] text-[var(--ink-muted)]">
                    Pay with any bank, eSewa or Khalti app, then send the request and upload your screenshot.
                    {selected.paymentNote ? ` ${selected.paymentNote}` : ''}
                  </p>
                </div>
              ) : (
                <p className="rounded-xl bg-white/40 px-2 py-2 text-center text-[0.66rem] text-[var(--ink-muted)]">
                  This loader has not added a payment QR yet. Pay them at the shop.
                </p>
              )}

              <Field label="Note for the loader (optional)">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="field"
                  placeholder="e.g. Paid from eSewa 98XXXXXXXX"
                  maxLength={200}
                />
              </Field>

              <p className="flex items-center justify-center gap-1.5 text-[0.64rem] text-[var(--ink-muted)]">
                <Wallet size={12} /> Only one pending request at a time · screenshot required
              </p>
            </>
          )}

          {!loaders.isLoading && list.length > 0 && !valid && (
            <p className="flex items-center gap-1 text-[0.66rem] font-semibold text-[#8f2020]">
              <Sparkles size={12} /> Enter a coin amount in steps of {step} (minimum {min}).
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
