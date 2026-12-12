import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  CircleHelp,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Button,
  GlassCard,
  InfoBanner,
  PageHeader,
  Tabs,
} from '../components/ui';
import { Logo } from '../components/ui';
import { cn } from '../lib/utils';
import { toast } from '../store/toast';

type HelpTab = 'help' | 'privacy' | 'terms' | 'about';

const faqs = [
  {
    q: 'How do I get verified on Sathi?',
    a: 'Open Settings → Verification and send a request. The Sathi team reviews your profile and activates the blue check if approved. Verification is free and can be removed if you break the community guidelines.',
  },
  {
    q: 'How do I buy coins?',
    a: 'Open Earnings or Gifts and tap Buy coins. Choose an approved money loader, tap the QR to zoom, pay the exact amount outside the app, then send the request and upload your payment screenshot. The loader checks the screenshot and taps Send to credit your coins instantly. Only one request can be pending at a time, so finish or cancel it before starting another. Sathi never takes card or wallet details.',
  },
  {
    q: 'When do withdrawals arrive?',
    a: 'Withdrawals are reviewed by a human to prevent fraud. Most requests are approved within 24 hours and sent to the bank account or wallet number you enter. If a request is rejected, the amount is refunded instantly.',
  },
  {
    q: 'How do gifts and coins work?',
    a: 'Coins are bought with cash from an approved money loader and used to send gifts. 70% of the gift value goes to the creator and 30% supports the platform. Coins never expire.',
  },
  {
    q: 'How do I become a freelancer?',
    a: 'Open Settings → Freelancer studio, add your skills, rate and description, then publish a gig. Buyers message you, you agree on scope and price, and you get paid directly.',
  },
  {
    q: 'How do agencies work?',
    a: 'An agency is a creator team. Members complete weekly tasks to earn points for the team. At 2,800 points the owner can claim the shared wallet at 1 point = NPR 1.',
  },
  {
    q: 'What should I do if someone harasses me?',
    a: 'Block and report the account from their profile menu. You can also restrict who can message or comment in Settings → Privacy & safety. Our trust and safety team reviews every report.',
  },
  {
    q: 'Can I delete my account?',
    a: 'Yes. Contact support from this page and we will verify your identity before deleting your account and personal data. Some records may be retained where required by law.',
  },
];

export default function Help() {
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<HelpTab>('help');
  const [open, setOpen] = useState<string | null>(faqs[0].q);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (location.hash === '#privacy') setTab('privacy');
    else if (location.hash === '#terms') setTab('terms');
    else if (location.hash === '#about') setTab('about');
  }, [location.hash]);

  const send = () => {
    if (!message.trim()) return;
    toast.success('Message sent. Our support team replies within one business day.');
    setMessage('');
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Help & about"
        subtitle="Answers, policies and a real human when you need one."
        back
        onBack={() => navigate(-1)}
      />

      <Tabs
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'help', label: 'Help centre', icon: <CircleHelp size={13} /> },
          { key: 'privacy', label: 'Privacy' },
          { key: 'terms', label: 'Terms' },
          { key: 'about', label: 'About' },
        ]}
      />

      {tab === 'help' && (
        <div className="mt-3 space-y-3">
          <GlassCard strong className="p-4">
            <div className="flex items-start gap-2.5">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#2f8b5e]/15 text-[#1f6b4a]">
                <Sparkles size={18} />
              </span>
              <div>
                <p className="text-[0.9rem] font-bold">Welcome to Sathi support</p>
                <p className="mt-0.5 text-[0.7rem] leading-snug text-[var(--ink-muted)]">
                  Most questions are answered below. If you are stuck, send us a message and a real person will reply.
                </p>
              </div>
            </div>
          </GlassCard>

          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { icon: Mail, label: 'Email', value: 'support@sathi.app' },
              { icon: Phone, label: 'Phone', value: '+977 1 4000 000' },
              { icon: MessageCircle, label: 'Hours', value: 'Sun–Fri · 9am–6pm' },
            ].map((item) => (
              <GlassCard key={item.label} className="p-3">
                <item.icon size={15} className="text-[#0f6b46]" />
                <p className="mt-1 text-[0.62rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">{item.label}</p>
                <p className="text-[0.76rem] font-semibold">{item.value}</p>
              </GlassCard>
            ))}
          </div>

          <GlassCard className="p-2">
            {faqs.map((faq) => {
              const isOpen = open === faq.q;
              return (
                <div key={faq.q} className="border-b border-white/35 last:border-0">
                  <button
                    onClick={() => setOpen(isOpen ? null : faq.q)}
                    className="flex w-full items-center gap-2 px-2 py-3 text-left"
                  >
                    <span className="flex-1 text-[0.82rem] font-bold">{faq.q}</span>
                    <ChevronDown size={16} className={cn('flex-none text-[var(--ink-muted)] transition', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <p className="px-2 pb-3 text-[0.74rem] leading-relaxed text-[var(--ink-soft)]">{faq.a}</p>
                  )}
                </div>
              );
            })}
          </GlassCard>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.02rem]">Contact support</h2>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value.slice(0, 1000))}
              className="field min-h-[100px] resize-none"
              placeholder="Tell us what happened, what you expected, and any transaction ID…"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[0.64rem] text-[var(--ink-muted)]">{message.length}/1000</span>
              <Button size="sm" disabled={!message.trim()} onClick={send}>
                <Mail size={14} /> Send message
              </Button>
            </div>
          </GlassCard>

          <InfoBanner tone="warn">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> Sathi staff will never ask for your password or PIN.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Report anyone who does. Real support only replies from @sathi.app addresses.
            </p>
          </InfoBanner>
        </div>
      )}

      {tab === 'privacy' && (
        <div className="mt-3 space-y-3">
          <GlassCard strong className="p-4">
            <h2 className="section-title text-[1.1rem]">Privacy policy</h2>
            <p className="mt-1 text-[0.66rem] text-[var(--ink-muted)]">Last updated 29 November 2026</p>
            <div className="mt-3 space-y-3 text-[0.78rem] leading-relaxed text-[var(--ink-soft)]">
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">1. What we collect</h3>
                <p className="mt-1">
                  Account details (name, handle, email, hashed password), profile content you choose to share,
                  posts, messages, payments and withdrawal records, and basic device and usage data needed to run the service.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">2. How we use it</h3>
                <p className="mt-1">
                  To provide the feed, messaging, creator tools and payments; to process coin purchases and withdrawals; to prevent
                  fraud and abuse; to pay creators; and to improve Sathi. We do not sell your personal data.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">3. Payments</h3>
                <p className="mt-1">
                  Sathi does not process card or wallet payments. Coins are bought with cash from approved money loaders.
                  Sathi stores only the transaction amount, status, loader reference and the payout name and account you
                  provide. We never store your bank password, wallet PIN or OTP.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">4. Sharing</h3>
                <p className="mt-1">
                  Public content is visible to others according to your privacy settings. We share data with service
                  providers only as needed to run Sathi, or where required by law.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">5. Your choices</h3>
                <p className="mt-1">
                  You can edit or delete your content, change privacy and notification settings, remove your payout
                  details, and request account deletion by contacting support.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">6. Contact</h3>
                <p className="mt-1">
                  Questions about privacy? Email privacy@sathi.app. We respond within seven days.
                </p>
              </section>
            </div>
          </GlassCard>
          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> This is a demo policy for the Sathi build.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Replace it with a lawyer-reviewed policy before publishing to the Play Store.
            </p>
          </InfoBanner>
        </div>
      )}

      {tab === 'terms' && (
        <div className="mt-3">
          <GlassCard strong className="p-4">
            <h2 className="section-title text-[1.1rem]">Terms of service</h2>
            <p className="mt-1 text-[0.66rem] text-[var(--ink-muted)]">Last updated 29 November 2026</p>
            <div className="mt-3 space-y-3 text-[0.78rem] leading-relaxed text-[var(--ink-soft)]">
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">1. Using Sathi</h3>
                <p className="mt-1">
                  You must be at least 13 years old (or the minimum age in your country) and provide accurate
                  information. You are responsible for activity on your account.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">2. Content</h3>
                <p className="mt-1">
                  You keep ownership of what you create. You grant Sathi a licence to host, display and distribute
                  your content on the platform. Do not post illegal, hateful, violent or infringing content.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">3. Payments and fees</h3>
                <p className="mt-1">
                  Coins are bought with cash from approved money loaders. Marketplace orders and gigs are settled
                  directly between members. Sathi earns from coin stock sold to loaders at the wholesale rate.
                  Withdrawals require admin approval.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">4. Creator programme</h3>
                <p className="mt-1">
                  Monetization is invite or application based. Fake engagement, impersonation and payment fraud lead
                  to removal from the programme and may lead to account suspension.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">5. Termination</h3>
                <p className="mt-1">
                  You can stop using Sathi at any time. We may suspend accounts that break these terms or harm other
                  people. Outstanding legitimate balances will be handled in good faith.
                </p>
              </section>
              <section>
                <h3 className="font-display text-[0.92rem] font-bold text-[var(--ink)]">6. Demo notice</h3>
                <p className="mt-1">
                  This build is a demonstration. No real money moves through Sathi; coin and cash flows are simulated.
                </p>
              </section>
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'about' && (
        <div className="mt-3 space-y-3">
          <GlassCard strong className="p-5 text-center">
            <Logo className="mx-auto text-[2.4rem]" />
            <p className="mt-2 font-display text-[1.1rem] font-extrabold">Sathi for Nepal</p>
            <p className="mx-auto mt-1 max-w-sm text-[0.76rem] leading-relaxed text-[var(--ink-muted)]">
              A social and creator-economy app built for Nepali creators, freelancers, sellers and communities.
              Create, connect, hire and earn — all in one place.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {['Made in Kathmandu', 'Cash coin loaders', 'Creator-first', 'v1.0.0'].map((tag) => (
                <span key={tag} className="chip chip-cream px-2.5 py-1 text-[0.64rem]">
                  {tag}
                </span>
              ))}
            </div>
          </GlassCard>

          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { icon: Users, title: 'Community', text: 'Friends, groups and real conversations.' },
              { icon: Sparkles, title: 'Creators', text: 'Analytics, gifts, monetization and agencies.' },
              { icon: ShieldCheck, title: 'Trust', text: 'Human payout review and cash-first coins.' },
            ].map((item) => (
              <GlassCard key={item.title} className="p-3">
                <item.icon size={16} className="text-[#0f6b46]" />
                <p className="mt-1 text-[0.8rem] font-bold">{item.title}</p>
                <p className="mt-0.5 text-[0.66rem] leading-snug text-[var(--ink-muted)]">{item.text}</p>
              </GlassCard>
            ))}
          </div>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.02rem]">Credits</h2>
            <p className="text-[0.74rem] leading-relaxed text-[var(--ink-soft)]">
              Designed and built as a full-stack reference implementation of the Sathi concept: React, Express,
              Prisma, Socket.IO and a cash-based coin loader network, packaged for Android with Capacitor.
            </p>
            <p className="mt-2 text-[0.68rem] text-[var(--ink-muted)]">
              © {new Date().getFullYear()} Sathi. All rights reserved.
            </p>
          </GlassCard>
        </div>
      )}

      <Link to="/settings" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to settings
      </Link>
    </div>
  );
}
