import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift as GiftIcon, Loader2, Plus, Sparkles } from 'lucide-react';
import { Avatar, Button, CoinIcon, Modal } from './ui';
import { useGifts, useSendGift } from '../lib/queries';
import { cn, formatNumber } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { UserSummary } from '../lib/types';

export function GiftSheet({
  open,
  onClose,
  receiver,
  postId,
}: {
  open: boolean;
  onClose: () => void;
  receiver?: UserSummary | null;
  postId?: string;
}) {
  const user = useAuthStore((state) => state.user);
  const gifts = useGifts();
  const sendGift = useSendGift();
  const [selected, setSelected] = useState<string>('momo');
  const [custom, setCustom] = useState('50');
  const [message, setMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (!open) return;
    setSelected('momo');
    setMessage('');
    setIdempotencyKey(crypto.randomUUID());
  }, [open]);

  const selectedGift = useMemo(
    () => gifts.data?.gifts.find((gift) => gift.key === selected),
    [gifts.data, selected],
  );
  const isCustom = selected === 'custom';
  const price = isCustom ? Math.max(10, Number(custom) || 10) : selectedGift?.price || 0;
  const coins = gifts.data?.coins ?? user?.coins ?? 0;
  const enough = coins >= price;

  const handleSend = async () => {
    if (!receiver) return;
    try {
      await sendGift.mutateAsync({
        ...(isCustom ? { customCoins: price } : { giftKey: selected }),
        receiverId: receiver.id,
        postId,
        message: message.trim() || undefined,
        idempotencyKey,
      });
      toast.success(
        `You sent ${isCustom ? 'a custom gift 🎁' : `${selectedGift?.name} ${selectedGift?.emoji}`} to ${receiver.name.split(' ')[0]}.`,
      );
      setIdempotencyKey(crypto.randomUUID());
      setMessage('');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send a gift"
      description={receiver ? `Support ${receiver.name} with coins. 70% goes to the creator.` : 'Choose a gift.'}
      footer={
        <div className="flex items-center gap-2">
          <Link
            to="/gifts"
            onClick={onClose}
            className="btn btn-soft flex-none px-3 py-2.5 text-[0.78rem]"
          >
            <Plus size={14} /> Recharge
          </Link>
          <Button
            full
            variant="primary"
            loading={sendGift.isPending}
            disabled={!receiver || !enough || price < 10}
            onClick={handleSend}
          >
            <GiftIcon size={16} />
            {enough ? `Send for ${formatNumber(price)} coins` : `Need ${formatNumber(price - coins)} more`}
          </Button>
        </div>
      }
    >
      <div className="mb-3 flex items-center justify-between rounded-2xl border border-white/40 bg-white/25 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <CoinIcon size={24} />
          <div>
            <p className="text-[0.62rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
              Your balance
            </p>
            <p className="font-display text-lg font-bold leading-none">{formatNumber(coins)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[0.62rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
            Gifting
          </p>
          <p className="flex items-center justify-end gap-1 font-display text-lg font-bold leading-none">
            {receiver ? receiver.name.split(' ')[0] : '—'}
            {receiver?.verified && <span className="text-[0.6rem] text-[var(--verified)]">✓</span>}
          </p>
        </div>
      </div>

      {gifts.isLoading ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="skeleton h-24 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {gifts.data?.gifts
            .filter((gift) => gift.key !== 'custom')
            .map((gift) => (
              <button
                key={gift.id}
                onClick={() => setSelected(gift.key)}
                className={cn(
                  'relative flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 transition',
                  selected === gift.key
                    ? 'border-[#2f8b5e]/60 bg-white/70 shadow-[0_10px_24px_-16px_rgba(6,42,29,.8)]'
                    : 'border-white/40 bg-white/25 hover:bg-white/40',
                )}
              >
                <span className="text-[2rem] leading-none drop-shadow-sm">{gift.emoji}</span>
                <span className="text-[0.72rem] font-bold">{gift.name}</span>
                <span className="flex items-center gap-1 text-[0.66rem] font-bold text-[#7a4b00]">
                  <CoinIcon size={12} /> {gift.price}
                </span>
                {selected === gift.key && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#2f8b5e]" />
                )}
              </button>
            ))}
          <button
            onClick={() => setSelected('custom')}
            className={cn(
              'relative col-span-3 flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition',
              isCustom
                ? 'border-[#2f8b5e]/60 bg-white/70'
                : 'border-white/40 bg-white/25 hover:bg-white/40',
            )}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#f7d488] to-[#e0a51c] text-lg">
              🎁
            </span>
            <span className="text-left">
              <span className="block text-[0.8rem] font-bold">Custom gift</span>
              <span className="block text-[0.66rem] text-[var(--ink-muted)]">Minimum 10 coins</span>
            </span>
            {isCustom && (
              <input
                value={custom}
                onChange={(event) => setCustom(event.target.value.replace(/[^0-9]/g, ''))}
                onClick={(event) => event.stopPropagation()}
                inputMode="numeric"
                className="field ml-auto w-24 py-2 text-center font-bold"
                placeholder="50"
              />
            )}
          </button>
        </div>
      )}

      <div className="mt-3">
        <label className="mb-1 block text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
          Add a message (optional)
        </label>
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={200}
          placeholder="You make the best momos in town!"
          className="field"
        />
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl bg-[#0e6b4a]/10 px-3 py-2 text-[0.68rem] font-semibold text-[#145538]">
        <span className="flex items-center gap-1.5">
          <Sparkles size={13} /> Creator receives 70% · platform 30%
        </span>
        <span className="flex items-center gap-1">
          <CoinIcon size={14} /> Coins
        </span>
      </div>
      {!enough && (
        <p className="mt-2 text-center text-[0.7rem] font-semibold text-[#a52c2c]">
          Not enough coins. Buy coins from a money loader to keep supporting creators.
        </p>
      )}
    </Modal>
  );
}
