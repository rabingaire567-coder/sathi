export interface UserSummary {
  id: string;
  name: string;
  handle: string;
  avatar?: string | null;
  verified?: boolean;
  isFollowing?: boolean;
  isSelf?: boolean;
  followersCount?: number;
  role?: string;
}

export interface FreelancerProfile {
  district?: string;
  specialization?: string;
  experienceYears?: number;
  description?: string;
  hourlyRate?: number;
  skills?: string[];
}

export interface User extends UserSummary {
  bio?: string;
  links?: string;
  verifiedUntil?: string | null;
  role?: 'user' | 'admin' | string;
  district?: string | null;
  cover?: string | null;
  liveUnlocked?: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFreelancer?: boolean;
  freelancerProfile?: FreelancerProfile | null;
  loaderStatus?: 'none' | 'pending' | 'approved' | 'suspended' | string;
  loaderCode?: string | null;
  isMoneyLoader?: boolean;
  monetizationStatus?: string;
  monetizationTier?: string;
  agencyId?: string | null;
  agencyRole?: string | null;
  createdAt?: string;
  email?: string;
  phone?: string;
  deactivatedAt?: string | null;
  deletionScheduledAt?: string | null;
  coins?: number;
  balance?: number;
  privacy?: 'public' | 'private';
  whoCanFollow?: string;
  whoCanMessage?: string;
  whoCanComment?: string;
  activityStatus?: boolean;
  notificationPrefs?: Record<string, boolean>;
  restricted?: boolean;
  restrictedReason?: string | null;
  restrictedAt?: string | null;
}

export interface Badges {
  notifications: number;
  messages: number;
  friendRequests: number;
  unreadConversations: number;
}

export interface PostComment {
  id: string;
  content: string;
  createdAt: string;
  user: UserSummary;
}

export interface Post {
  id: string;
  type: 'post' | 'reel' | 'video' | string;
  content: string;
  image?: string | null;
  visibility?: string;
  hashtags: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount: number;
  savesCount?: number;
  createdAt: string;
  author: UserSummary;
  liked: boolean;
  saved?: boolean;
  comments?: PostComment[];
}

export interface Story {
  id: string;
  image?: string | null;
  video?: string | null;
  text?: string | null;
  createdAt: string;
  author: UserSummary;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group' | 'community' | string;
  title: string;
  avatar?: string | null;
  verified?: boolean;
  handle?: string | null;
  lastMessage: string;
  lastMessageKind?: string;
  lastMessageAt: string;
  lastSenderId?: string | null;
  lastMessageMine?: boolean;
  lastMessageRead?: boolean;
  unread: number;
  online?: boolean;
  membersCount?: number;
}

export interface ChatMessage {
  id: string;
  conversationId?: string;
  content: string;
  kind?: 'text' | 'image' | 'voice' | string;
  mediaUrl?: string | null;
  mediaMime?: string | null;
  duration?: number | null;
  createdAt: string;
  readAt?: string | null;
  mine: boolean;
  senderId?: string;
  sender: UserSummary;
}

export interface NotificationItem {
  id: string;
  type: string;
  text: string;
  link?: string | null;
  read: boolean;
  createdAt: string;
  actor?: UserSummary | null;
}

export interface Gift {
  id: string;
  key: string;
  name: string;
  emoji: string;
  price: number;
  order: number;
  active?: boolean;
}

export interface WalletTransaction {
  id: string;
  type: string;
  title: string;
  amount: number;
  status: string;
  refId?: string | null;
  createdAt: string;
}

export interface Withdrawal {
  id: string;
  amount: number;
  status: string;
  method: string;
  account: string;
  reference?: string | null;
  note?: string;
  reviewedAt?: string | null;
  reviewedBy?: { name: string; handle: string } | null;
  createdAt: string;
}

export interface CoinTransfer {
  id: string;
  coins: number;
  note: string;
  createdAt: string;
  sender: UserSummary;
  receiver: UserSummary;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type: string;
  salary: string;
  description: string;
  requirements?: string;
  active?: boolean;
  viewsCount?: number;
  closedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  applicantsCount: number;
  applied: boolean;
  mine?: boolean;
  myApplicationStatus?: string | null;
  poster: UserSummary;
}

export interface JobApplication {
  id: string;
  status: string;
  coverLetter: string;
  createdAt: string;
  updatedAt?: string;
  reviewedAt?: string | null;
  user: UserSummary;
}

export interface Gig {
  id: string;
  userId: string;
  title: string;
  description: string;
  price: number;
  priceCoins?: number;
  priceNpr?: number;
  deliveryDays: number;
  skills: string;
  media?: string | null;
  status: string;
  viewsCount?: number;
  ordersCount?: number;
  createdAt: string;
  updatedAt?: string;
  mine?: boolean;
}

export interface GigOrder {
  id: string;
  gigId: string;
  buyerId: string;
  sellerId: string;
  coins: number;
  feeCoins: number;
  sellerCoins: number;
  priceNpr: number;
  status: 'in_progress' | 'delivered' | 'completed' | 'cancelled' | 'disputed' | 'refunded' | string;
  note: string;
  deliveryNote: string;
  role: 'buyer' | 'seller' | 'viewer';
  canDeliver: boolean;
  canComplete: boolean;
  canCancel: boolean;
  canDispute: boolean;
  createdAt: string;
  updatedAt?: string;
  deliveredAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  refundedAt?: string | null;
  gig?: {
    id: string;
    title: string;
    description: string;
    deliveryDays: number;
    media?: string | null;
    skills?: string;
    priceCoins: number;
  } | null;
  buyer?: UserSummary;
  seller?: UserSummary;
}

export interface GigInquiry {
  id: string;
  message: string;
  conversationId?: string | null;
  createdAt: string;
  gig: { id: string; title: string; price: number; priceCoins?: number };
  buyer: User;
}

export interface Freelancer extends User {
  profile?: FreelancerProfile | null;
  gigs: Gig[];
  startingCoins?: number | null;
  startingPrice?: number | null;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  priceNpr?: number;
  priceCoins: number;
  digital?: boolean;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  fileMime?: string | null;
  canDownload?: boolean;
  stock: number;
  soldCount?: number;
  viewsCount?: number;
  category: string;
  condition: string;
  image?: string | null;
  location?: string | null;
  status: string;
  sellerId: string;
  seller: UserSummary;
  mine?: boolean;
  soldAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'disputed'
  | 'refunded';

export interface MarketOrder {
  id: string;
  productId: string;
  buyerId: string;
  sellerId: string | null;
  status: OrderStatus;
  quantity: number;
  amountCoins: number;
  sellerCoins: number;
  feeCoins: number;
  unitCoins: number;
  productTitle: string;
  address: string;
  note: string;
  role: 'buyer' | 'seller' | 'viewer';
  digital?: boolean;
  canDownload?: boolean;
  fileName?: string | null;
  canConfirm: boolean;
  canShip: boolean;
  canReceive: boolean;
  canCancel: boolean;
  canDispute: boolean;
  createdAt: string;
  updatedAt: string;
  confirmedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  refundedAt?: string | null;
  escrowReleasedAt?: string | null;
  product?: Product | null;
  buyer?: UserSummary;
}

export interface AgencyMember {
  id: string;
  status: string;
  role: string;
  joinedAt?: string;
  user: UserSummary;
}

export interface Agency {
  id: string;
  name: string;
  description: string;
  logo?: string | null;
  verified: boolean;
  points: number;
  membersCount: number;
  ownerId?: string;
  isOwner?: boolean;
  myRole?: string | null;
  myStatus?: string | null;
  canManageMembers?: boolean;
  canClaimWallet?: boolean;
  claimedAt?: string | null;
  owner?: UserSummary;
  members?: AgencyMember[];
  pendingMembers?: AgencyMember[];
  recentClaims?: { id: string; points: number; amount: number; createdAt: string }[];
  wallet?: { points: number; npr: number };
}

export interface AgencyTask {
  key: string;
  label: string;
  description: string;
  target: number;
  progress: number;
  claimed: boolean;
  claimable: boolean;
  points: number;
}

export interface CoinPackage {
  id: string;
  label: string;
  coins: number;
}

export interface CoinsConfig {
  currency: string;
  gateway: null;
  provider: string;
  minCoins: number;
  step: number;
  defaultRetailRate: number;
  defaultWholesaleRate: number;
  packages: CoinPackage[];
}

export interface MoneyLoader {
  id: string;
  loaderCode?: string | null;
  name: string;
  handle: string;
  avatar?: string | null;
  verified?: boolean;
  businessName: string;
  phone: string;
  area: string;
  retailRate: number;
  paymentQr: string;
  paymentNote: string;
  rating: number | null;
  ratingCount: number;
  salesCount: number;
}

export interface LoaderProfile {
  id: string;
  userId: string;
  businessName: string;
  phone: string;
  area: string;
  wholesaleRate: number;
  retailRate: number;
  stockCoins: number;
  soldCoins: number;
  earnedNpr: number;
  paymentQr: string;
  paymentNote: string;
  createdAt?: string;
}

export interface CoinSale {
  id: string;
  loaderId: string;
  buyerId: string;
  coins: number;
  amountNpr: number;
  status: 'pending' | 'completed' | 'cancelled' | string;
  note: string;
  paymentProof?: string;
  rating?: number | null;
  ratingNote?: string;
  ratedAt?: string | null;
  createdAt: string;
  buyer?: UserSummary;
  loader?: {
    id: string;
    name: string;
    handle: string;
    avatar?: string | null;
    businessName: string;
    phone?: string;
    area?: string;
    retailRate?: number;
    paymentQr?: string;
    paymentNote?: string;
  };
}

export interface LoaderOrder {
  id: string;
  loaderId: string;
  coins: number;
  amountNpr: number;
  status: string;
  note: string;
  paymentProof?: string;
  createdAt: string;
  loader?: UserSummary;
}

export interface LoaderSettlement {
  id: string;
  loaderId: string;
  direction: 'owner_to_loader' | 'loader_to_owner' | string;
  amountNpr: number;
  note: string;
  createdAt: string;
  loader?: UserSummary;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  cover?: string | null;
  privacy: string;
  membersCount: number;
  joined: boolean;
  owner: UserSummary;
  isOwner?: boolean;
  members?: (UserSummary & { role: string })[];
}

export interface FriendRequestItem {
  id: string;
  createdAt: string;
  user: UserSummary;
}

export interface MonetizationTier {
  key: string;
  name: string;
  requirements: { key: string; label: string; target: number; current: number; met: boolean }[];
  unlocks: string[];
  met: boolean;
}

export interface MonetizationData {
  status: string;
  tier: string;
  eligible: boolean;
  verified: boolean;
  highestTier: string | null;
  nextTier?: MonetizationTier | null;
  benefits?: string[];
  accountAgeDays: number;
  tiers: MonetizationTier[];
  applications: {
    id: string;
    tier: string;
    status: string;
    note: string;
    decisionNote?: string;
    reviewedAt?: string | null;
    reviewedBy?: { id: string; name: string; handle: string } | null;
    createdAt: string;
  }[];
  activeApplication?: MonetizationData['applications'][number] | null;
  canApply?: boolean;
  cooldownUntil?: string | null;
  cooldownDays?: number;
  programme?: { revenueSharePercent: number; payoutCurrency: string; minimumWithdrawal: number };
  verificationRequired: boolean;
}

export interface AnalyticsData {
  range: string;
  from: string;
  to: string;
  days: number;
  scope?: 'self' | 'agency';
  scopeName?: string | null;
  metrics: {
    postViews: number;
    profileViews: number;
    likes: number;
    shares: number;
    comments: number;
    uniqueViewers: number;
    followersGained?: number;
    earningsCoins?: number;
    engagementRate?: number;
    postsPublished?: number;
    avgViewsPerPost?: number;
  };
  estimates?: { profileViews: boolean; uniqueViewers: boolean };
  deltas?: { views: number; likes: number; followers: number };
  bestDay?: { date: string; label: string; views: number } | null;
  series: {
    date: string;
    label: string;
    views: number;
    likes: number;
    profileViews: number;
    followers: number;
    newFollowers?: number;
    posts?: number;
  }[];
  topPosts: {
    id: string;
    type: string;
    content: string;
    image?: string | null;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    createdAt: string;
  }[];
  contentTypes: { name: string; value: number; percent?: number }[];
  audience: { district: string; percent: number; followers?: number }[];
  followers: number;
  following: number;
  postsCount: number;
}

export interface WalletData {
  balance: number;
  coins: number;
  minimumWithdrawal: number;
  loaderStatus?: string;
  loaderCode?: string | null;
  sources: Record<string, number>;
  lifetimeEarned?: number;
  pendingWithdrawals?: number;
  pendingWithdrawalCount?: number;
  transactions: WalletTransaction[];
  withdrawals?: Withdrawal[];
}

export interface AdminOverview {
  users: number;
  posts: number;
  revenue: number;
  paymentsCount: number;
  loaderOrdersCount: number;
  coinsSold: number;
  pendingLoaders: number;
  pendingWithdrawals: number;
  pendingWithdrawalNpr?: number;
  pendingMonetization: number;
  agencies: number;
  activeProducts: number;
  openReports?: number;
  disputedOrders?: number;
  giftCoins?: number;
  giftCount?: number;
  coinTransfers?: number;
  revenueByKind: Record<string, number>;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  amountCoins?: number | null;
  amountNpr?: number | null;
  note: string;
  meta: string;
  createdAt: string;
  actor: { id: string; name: string; handle: string } | null;
  target: { id: string; name: string; handle: string; avatar?: string | null } | null;
}

export interface AdminMember {
  id: string;
  name: string;
  handle: string;
  avatar?: string | null;
  email: string;
  phone?: string;
  role: string;
  verified: boolean;
  verifiedUntil?: string | null;
  coins: number;
  balance: number;
  bio?: string;
  district?: string | null;
  followersCount?: number;
  postsCount?: number;
  restricted?: boolean;
  restrictedReason?: string | null;
  liveUnlocked?: boolean;
  monetizationStatus?: string;
  monetizationTier?: string;
  deactivatedAt?: string | null;
  deletionScheduledAt?: string | null;
  createdAt: string;
}

export interface AdminVerificationRequest {
  id: string;
  userId: string;
  plan: string;
  planLabel: string;
  coins: number;
  paymentRef: string;
  paymentProof: string;
  citizenshipImage: string;
  note: string;
  decisionNote: string;
  status: string;
  createdAt: string;
  requestedAt: string;
  reviewedAt?: string | null;
  expiresAt?: string | null;
  refundedAt?: string | null;
  reviewedBy?: { id: string; name: string; handle: string } | null;
  user: {
    id: string;
    name: string;
    handle: string;
    avatar?: string | null;
    email?: string;
    phone?: string | null;
    bio?: string;
    verified: boolean;
    verifiedUntil?: string | null;
    followersCount: number;
    postsCount: number;
    coins?: number;
    createdAt: string;
  };
}

export interface VerificationPaymentInfo {
  qr: string;
  esewaId: string;
  note: string;
}

export interface VerificationRequestItem {
  id: string;
  plan: string;
  coins: number;
  paymentRef: string;
  paymentProof: string;
  citizenshipImage: string;
  note?: string;
  decisionNote?: string;
  status: string;
  createdAt: string;
  reviewedAt?: string | null;
  expiresAt?: string | null;
  refundedAt?: string | null;
}

export interface VerificationData {
  verified: boolean;
  verifiedUntil?: string | null;
  coins: number;
  plans: { key: 'monthly' | 'annual'; label: string; coins: number; days: number }[];
  payment: VerificationPaymentInfo;
  pending: VerificationRequestItem | null;
  requests: VerificationRequestItem[];
}

export interface AdminLiveRoom {
  id: string;
  title: string;
  status: string;
  startedAt: string;
  endedAt?: string | null;
  peakViewers: number;
  viewerCount: number;
  host: UserSummary & { email?: string };
}

export interface AdminGift extends Gift {
  active: boolean;
  _count?: { transactions: number };
}

export interface LiveRoomSummary {
  id: string;
  title: string;
  status: string;
  startedAt: string;
  endedAt?: string | null;
  viewerCount: number;
  isHost: boolean;
  host: UserSummary;
}

export interface LiveJoinInfo {
  token: string;
  url: string;
  isHost: boolean;
}
