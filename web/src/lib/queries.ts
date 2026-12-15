import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './api';
import { useAuthStore } from '../store/auth';
import type {
  AdminAuditEntry,
  AdminGift,
  AdminMember,
  AdminOverview,
  AdminVerificationRequest,
  Agency,
  AgencyTask,
  AnalyticsData,
  Badges,
  ChatMessage,
  CoinTransfer,
  Conversation,
  Freelancer,
  FriendRequestItem,
  Gig,
  Gift,
  GigInquiry,
  Group,
  Job,
  JobApplication,
  LoaderOrder,
  LoaderProfile,
  LoaderSettlement,
  MonetizationData,
  MoneyLoader,
  NotificationItem,
  Post,
  PostComment,
  Product,
  MarketOrder,
  Story,
  User,
  UserSummary,
  WalletData,
  WalletTransaction,
  Withdrawal,
  CoinSale,
  CoinsConfig,
  LiveJoinInfo,
  LiveRoomSummary,
  GigOrder,
  VerificationData,
  AdminLiveRoom,
} from './types';

export const qk = {
  me: ['me'] as const,
  feed: (type: string) => ['feed', type] as const,
  reels: ['reels'] as const,
  stories: ['stories'] as const,
  explore: ['explore'] as const,
  post: (id: string) => ['post', id] as const,
  comments: (id: string) => ['comments', id] as const,
  savedPosts: ['saved-posts'] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  messages: (id: string) => ['messages', id] as const,
  notifications: ['notifications'] as const,
  friends: ['friends'] as const,
  friendRequests: ['friend-requests'] as const,
  suggestions: ['suggestions'] as const,
  search: (q: string) => ['search', q] as const,
  user: (handle: string) => ['user', handle] as const,
  groups: (mine: boolean) => ['groups', mine] as const,
  group: (id: string) => ['group', id] as const,
  jobs: ['jobs'] as const,
  job: (id: string) => ['job', id] as const,
  myApplications: ['my-applications'] as const,
  freelancers: ['freelancers'] as const,
  freelancer: (handle: string) => ['freelancer', handle] as const,
  freelancerMe: ['freelancer-me'] as const,
  gigInquiries: ['gig-inquiries'] as const,
  products: ['products'] as const,
  product: (id: string) => ['product', id] as const,
  orders: ['orders'] as const,
  order: (id: string) => ['order', id] as const,
  agencies: ['agencies'] as const,
  agencyMine: ['agency-mine'] as const,
  agency: (id: string) => ['agency', id] as const,
  monetization: ['monetization'] as const,
  analytics: (range: string) => ['analytics', range] as const,
  wallet: ['wallet'] as const,
  withdrawals: ['withdrawals'] as const,
  coinsConfig: ['coins-config'] as const,
  coinLoaders: (q: string) => ['coin-loaders', q] as const,
  coinRequests: ['coin-requests'] as const,
  coinHistory: ['coin-history'] as const,
  loaderMe: ['loader-me'] as const,
  loaderRequests: ['loader-requests'] as const,
  loaderSales: ['loader-sales'] as const,
  loaderOrders: ['loader-orders'] as const,
  loaderSettlements: ['loader-settlements'] as const,
  loaderStockPayment: ['loader-stock-payment'] as const,
  gifts: ['gifts'] as const,
  giftAnalytics: ['gift-analytics'] as const,
  coinTransactions: ['coin-transactions'] as const,
  adminOverview: ['admin-overview'] as const,
  adminWithdrawals: ['admin-withdrawals'] as const,
  adminMonetization: ['admin-monetization'] as const,
  adminAgencies: ['admin-agencies'] as const,
  adminLoaders: (status: string) => ['admin-loaders', status] as const,
  adminLoaderOrders: ['admin-loader-orders'] as const,
  adminLoaderSettlements: ['admin-loader-settlements'] as const,
  adminLoaderSettings: ['admin-loader-settings'] as const,
  adminDisputes: ['admin-disputes'] as const,
  adminAudit: ['admin-audit'] as const,
  adminMembers: (q: string) => ['admin-members', q] as const,
  adminVerifications: ['admin-verifications'] as const,
  adminGifts: ['admin-gifts'] as const,
  coinTransfers: ['coin-transfers'] as const,
  liveRooms: ['live-rooms'] as const,
  liveRoom: (id: string) => ['live-room', id] as const,
  liveEligibility: ['live-eligibility'] as const,
  adminLiveRooms: ['admin-live-rooms'] as const,
  verification: ['verification'] as const,
  gigOrders: ['gig-orders'] as const,
  gigOrder: (id: string) => ['gig-order', id] as const,
};

/* ── Session ─────────────────────────────────────────────────────────── */

export function useMe() {
  const token = useAuthStore((state) => state.token);
  return useQuery({
    queryKey: qk.me,
    queryFn: () => api.get<{ user: User; badges: Badges }>('/auth/me'),
    enabled: Boolean(token),
    staleTime: 30_000,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((state) => state.setUser);
  return useMutation({
    mutationFn: (
      body: Partial<Pick<User, 'name' | 'handle' | 'bio' | 'links' | 'avatar' | 'cover' | 'phone' | 'district'>>,
    ) => api.patch<{ user: User }>('/auth/me', body),
    onSuccess: ({ user }) => {
      setUser(user);
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch<{ user: User }>('/auth/me/preferences', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function usePreferences() {
  return useQuery({
    queryKey: ['preferences'],
    queryFn: () =>
      api.get<{
        privacy: string;
        whoCanFollow: string;
        whoCanMessage: string;
        whoCanComment: string;
        activityStatus: boolean;
        notificationPrefs: Record<string, boolean>;
      }>('/auth/me/preferences'),
  });
}

/* ── Posts & stories ─────────────────────────────────────────────────── */

export interface FeedPage {
  posts: Post[];
  total: number;
  page: number;
  hasMore: boolean;
}

export function useInfiniteFeed(type = '', tab = '') {
  return useInfiniteQuery({
    queryKey: qk.feed(`${type || 'all'}:${tab || 'all'}`),
    queryFn: ({ pageParam }) =>
      api.get<FeedPage>('/feed', {
        type: type || undefined,
        tab: tab || undefined,
        page: pageParam,
        limit: 8,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });
}

export function useReels() {
  return useQuery({
    queryKey: qk.reels,
    queryFn: () => api.get<{ posts: Post[] }>('/reels'),
  });
}

export function useStories() {
  return useQuery({
    queryKey: qk.stories,
    queryFn: () => api.get<{ stories: Story[] }>('/stories'),
  });
}

export function useExplore() {
  return useQuery({
    queryKey: qk.explore,
    queryFn: () =>
      api.get<{
        posts: Post[];
        videos: Post[];
        creators: (User & { followersCount: number })[];
        hashtags: { tag: string; count: number }[];
      }>('/explore'),
  });
}

export function usePost(id?: string) {
  return useQuery({
    queryKey: qk.post(id || ''),
    queryFn: () => api.get<{ post: Post }>(`/posts/${id}`),
    enabled: Boolean(id),
  });
}

export function useComments(id?: string) {
  return useQuery({
    queryKey: qk.comments(id || ''),
    queryFn: () => api.get<{ comments: PostComment[] }>(`/posts/${id}/comments`),
    enabled: Boolean(id),
  });
}

export function useSavePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{ saved: boolean; savesCount: number }>(`/posts/${id}/save`),
    onSuccess: (_result, id) => {
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: qk.reels });
      queryClient.invalidateQueries({ queryKey: qk.explore });
      queryClient.invalidateQueries({ queryKey: qk.post(id) });
      queryClient.invalidateQueries({ queryKey: qk.savedPosts });
    },
  });
}

export function useSavedPosts() {
  return useQuery({
    queryKey: qk.savedPosts,
    queryFn: () => api.get<{ posts: Post[]; total: number }>('/posts/saved'),
  });
}

export function useUpload() {
  return useMutation({
    mutationFn: (file: File) => api.upload<{ url: string; kind: string; size: number }>(file),
  });
}

export function useUploadWithProgress() {
  return useMutation({
    mutationFn: ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress?: (percent: number) => void;
    }) => api.upload<{ url: string; kind: string; size: number }>(file, onProgress),
  });
}

export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: string; content: string; image?: string; visibility?: string }) =>
      api.post<{ post: Post }>('/posts', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: qk.reels });
      queryClient.invalidateQueries({ queryKey: qk.explore });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useCreateStory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { image?: string; video?: string; text?: string }) =>
      api.post<{ story: Story }>('/stories', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.stories });
    },
  });
}

export function useDeletePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/posts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

/* ── Messages ────────────────────────────────────────────────────────── */

export function useConversations() {
  return useQuery({
    queryKey: qk.conversations,
    queryFn: () => api.get<{ conversations: Conversation[] }>('/conversations'),
    refetchInterval: 30_000,
  });
}

export function useConversation(id?: string) {
  return useQuery({
    queryKey: qk.conversation(id || ''),
    queryFn: () =>
      api.get<{ conversation: { id: string; type: string; title: string; avatar?: string | null; members: User[] } }>(
        `/conversations/${id}`,
      ),
    enabled: Boolean(id),
  });
}

export function useMessages(id?: string) {
  return useQuery({
    queryKey: qk.messages(id || ''),
    queryFn: () =>
      api.get<{
        conversation: { id: string; type: string; title: string; avatar?: string | null; members: User[] };
        messages: ChatMessage[];
      }>(`/conversations/${id}/messages`),
    enabled: Boolean(id),
    refetchInterval: 12_000,
  });
}

export type SendMessageInput =
  | string
  | {
      content?: string;
      kind?: 'text' | 'image' | 'voice';
      mediaUrl?: string;
      mediaMime?: string;
      duration?: number;
    };

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendMessageInput) => {
      const body = typeof input === 'string' ? { content: input, kind: 'text' } : input;
      return api.post<{ message: ChatMessage }>(`/conversations/${conversationId}/messages`, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.messages(conversationId) });
      queryClient.invalidateQueries({ queryKey: qk.conversations });
    },
  });
}

export function useStartConversation() {
  return useMutation({
    mutationFn: (userId: string) =>
      api.post<{ conversationId: string }>('/conversations', { userId }),
  });
}

/* ── Notifications ───────────────────────────────────────────────────── */

export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications,
    queryFn: () => api.get<{ notifications: NotificationItem[]; unread: number }>('/notifications'),
    refetchInterval: 45_000,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ ok: boolean }>('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.notifications });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

/* ── People & friends ────────────────────────────────────────────────── */

export function useSuggestions() {
  return useQuery({
    queryKey: qk.suggestions,
    queryFn: () => api.get<{ users: User[] }>('/users/suggestions'),
  });
}

export function useFriends() {
  return useQuery({
    queryKey: qk.friends,
    queryFn: () => api.get<{ friends: User[] }>('/friends'),
  });
}

export function useFriendRequests() {
  return useQuery({
    queryKey: qk.friendRequests,
    queryFn: () => api.get<{ incoming: FriendRequestItem[]; outgoing: FriendRequestItem[] }>('/friends/requests'),
  });
}

export function useUserSearch(q: string) {
  return useQuery({
    queryKey: ['user-search', q],
    queryFn: () => api.get<{ users: User[] }>('/users/search', { q }),
    enabled: q.trim().length > 0,
  });
}

export function useGlobalSearch(q: string) {
  return useQuery({
    queryKey: qk.search(q),
    queryFn: () =>
      api.get<{ users: User[]; posts: Post[]; groups: Group[]; jobs: Job[] }>('/search', { q }),
    enabled: q.trim().length > 1,
  });
}

export function useProfile(handle?: string) {
  return useQuery({
    queryKey: qk.user(handle || ''),
    queryFn: () =>
      api.get<{
        user: User;
        posts: Post[];
        isFollowing: boolean;
        isFriend: boolean;
        requestPending: boolean;
        requestDirection: 'incoming' | 'outgoing' | null;
        blocked: boolean;
        isSelf: boolean;
        canViewPosts: boolean;
      }>(`/users/${handle}`),
    enabled: Boolean(handle),
  });
}

export function useFollow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      api.post<{ following: boolean }>(`/users/${userId}/follow`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: qk.suggestions });
      queryClient.invalidateQueries({ queryKey: qk.explore });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['follow-list'] });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useFriendAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      action,
      userId,
      requestId,
    }: {
      action: 'request' | 'accept' | 'decline' | 'remove';
      userId?: string;
      requestId?: string;
    }): Promise<{ ok?: boolean; request?: unknown }> => {
      if (action === 'request') return api.post<{ request: unknown }>('/friends/requests', { userId });
      if (action === 'accept') return api.post<{ ok: boolean }>(`/friends/requests/${requestId}/accept`);
      if (action === 'decline') return api.post<{ ok: boolean }>(`/friends/requests/${requestId}/decline`);
      return api.del<{ ok: boolean }>(`/friends/${userId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.friends });
      queryClient.invalidateQueries({ queryKey: qk.friendRequests });
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.suggestions });
    },
  });
}

/* ── Groups ──────────────────────────────────────────────────────────── */

export function useGroups(mine = false) {
  return useQuery({
    queryKey: qk.groups(mine),
    queryFn: () => api.get<{ groups: Group[] }>('/groups', { mine: mine ? 'true' : undefined }),
  });
}

export function useGroup(id?: string) {
  return useQuery({
    queryKey: qk.group(id || ''),
    queryFn: () => api.get<{ group: Group }>(`/groups/${id}`),
    enabled: Boolean(id),
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ joined: boolean }>(`/groups/${id}/join`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['group'] });
    },
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; description: string; cover?: string; privacy?: string }) =>
      api.post<{ group: Group }>('/groups', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
  });
}

/* ── Jobs ────────────────────────────────────────────────────────────── */

export function useJobs(filters: { q?: string; location?: string; type?: string } = {}) {
  return useQuery({
    queryKey: ['jobs', filters.q || '', filters.location || '', filters.type || ''],
    queryFn: () => api.get<{ jobs: Job[] }>('/jobs', filters),
  });
}

export function useJob(id?: string) {
  return useQuery({
    queryKey: qk.job(id || ''),
    queryFn: () => api.get<{ job: Job }>(`/jobs/${id}`),
    enabled: Boolean(id),
  });
}

export function useMyApplications() {
  return useQuery({
    queryKey: qk.myApplications,
    queryFn: () => api.get<{ applications: { id: string; status: string; createdAt: string; job: Job }[] }>('/jobs/mine/applications'),
  });
}

export function useMyPostedJobs() {
  return useQuery({
    queryKey: ['my-posted-jobs'],
    queryFn: () =>
      api.get<{
        jobs: (Job & {
          active: boolean;
          applications: JobApplication[];
        })[];
      }>('/jobs/mine/posted'),
  });
}

export function useApplyJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, coverLetter }: { id: string; coverLetter: string }) =>
      api.post<{ application: unknown }>(`/jobs/${id}/apply`, { coverLetter }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job'] });
      queryClient.invalidateQueries({ queryKey: qk.myApplications });
    },
  });
}

export function useCreateJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<{ job: Job }>('/jobs', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

/* ── Freelancers ─────────────────────────────────────────────────────── */

export function useFreelancers(q = '') {
  return useQuery({
    queryKey: [...qk.freelancers, q],
    queryFn: () => api.get<{ freelancers: Freelancer[] }>('/freelancers', { q }),
  });
}

export function useFreelancer(handle?: string) {
  return useQuery({
    queryKey: qk.freelancer(handle || ''),
    queryFn: () => api.get<{ user: User; profile: Freelancer['profile']; gigs: Gig[] }>(`/freelancers/${handle}`),
    enabled: Boolean(handle),
  });
}

export function useFreelancerMe() {
  return useQuery({
    queryKey: qk.freelancerMe,
    queryFn: () => api.get<{ user: User; profile: Freelancer['profile']; gigs: Gig[] }>('/freelancer/profile'),
  });
}

export function useBecomeFreelancer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.post<{ user: User; profile: Freelancer['profile'] }>('/freelancer/apply', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
      queryClient.invalidateQueries({ queryKey: qk.freelancers });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useUpdateFreelancerProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch<{ user: User; profile: Freelancer['profile'] }>('/freelancer/profile', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useCreateGig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<{ gig: Gig }>('/gigs', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
      queryClient.invalidateQueries({ queryKey: qk.freelancers });
    },
  });
}

export function useDeleteGig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/gigs/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
      queryClient.invalidateQueries({ queryKey: qk.freelancers });
    },
  });
}

export function useUpdateJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      api.patch<{ job: Job }>(`/jobs/${id}`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job'] });
      queryClient.invalidateQueries({ queryKey: ['my-posted-jobs'] });
    },
  });
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      jobId,
      applicationId,
      status,
    }: {
      jobId: string;
      applicationId: string;
      status: string;
    }) =>
      api.patch<{ application: JobApplication }>(
        `/jobs/${jobId}/applications/${applicationId}`,
        { status },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-posted-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job'] });
    },
  });
}

export function useWithdrawApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => api.del<{ ok: boolean }>(`/jobs/${jobId}/apply`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['job'] });
      queryClient.invalidateQueries({ queryKey: qk.myApplications });
    },
  });
}

export function useInquireGig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, message }: { id: string; message?: string }) =>
      api.post<{ conversationId: string; inquiry: { id: string }; messageId: string }>(
        `/gigs/${id}/inquire`,
        { message },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.gigInquiries });
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
    },
  });
}

export function useGigInquiries() {
  return useQuery({
    queryKey: qk.gigInquiries,
    queryFn: () => api.get<{ inquiries: GigInquiry[] }>('/freelancer/inquiries'),
  });
}

export function useDismissInquiry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/freelancer/inquiries/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.gigInquiries });
    },
  });
}

/* ── Marketplace ─────────────────────────────────────────────────────── */

export interface ProductFilters {
  q?: string;
  category?: string;
  condition?: string;
  location?: string;
  minCoins?: number;
  maxCoins?: number;
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc';
  page?: number;
  limit?: number;
  mine?: boolean;
  status?: string;
}

export function useProducts(filters: ProductFilters = {}) {
  return useQuery({
    queryKey: [
      'products',
      filters.q || '',
      filters.category || '',
      filters.condition || '',
      filters.location || '',
      filters.minCoins || 0,
      filters.maxCoins || 0,
      filters.sort || 'newest',
      filters.page || 1,
      filters.mine ? 'mine' : 'all',
      filters.status || '',
    ],
    queryFn: () =>
      api.get<{
        products: Product[];
        total: number;
        page: number;
        hasMore: boolean;
        categories: string[];
      }>('/products', {
        q: filters.q,
        category: filters.category,
        condition: filters.condition,
        location: filters.location,
        minCoins: filters.minCoins,
        maxCoins: filters.maxCoins,
        sort: filters.sort,
        page: filters.page,
        limit: filters.limit,
        mine: filters.mine ? 'true' : undefined,
        status: filters.status,
      }),
  });
}

export function useProduct(id?: string) {
  return useQuery({
    queryKey: qk.product(id || ''),
    queryFn: () =>
      api.get<{ product: Product; purchased: boolean; ordersCount: number; similar: Product[] }>(
        `/products/${id}`,
      ),
    enabled: Boolean(id),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<{ product: Product }>('/products', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api.patch<{ product: Product }>(`/products/${id}`, body),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: qk.product(variables.id) });
      queryClient.setQueryData(qk.product(variables.id), (current: any) =>
        current ? { ...current, product: data.product } : current,
      );
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/products/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useReportProduct() {
  return useMutation({
    mutationFn: ({ id, reason, details }: { id: string; reason: string; details?: string }) =>
      api.post<{ ok: boolean; message: string; duplicate?: boolean }>(`/products/${id}/report`, {
        reason,
        details,
      }),
  });
}

export function useOrders() {
  return useQuery({
    queryKey: qk.orders,
    queryFn: () => api.get<{ purchases: MarketOrder[]; sales: MarketOrder[] }>('/orders'),
  });
}

export function useOrder(id?: string) {
  return useQuery({
    queryKey: qk.order(id || ''),
    queryFn: () => api.get<{ order: MarketOrder }>(`/orders/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      productId: string;
      quantity?: number;
      address?: string;
      note?: string;
      idempotencyKey?: string;
    }) =>
      api.post<{ order: MarketOrder; balance: number; message: string; duplicate?: boolean }>(
        '/orders',
        body,
      ),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: qk.orders });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: qk.product(data.order.productId) });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}

function useOrderAction(action: 'confirm' | 'ship' | 'receive' | 'cancel' | 'dispute') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{ order: MarketOrder; releasedCoins?: number; refundedCoins?: number }>(
        `/orders/${id}/${action}`,
      ),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: qk.orders });
      queryClient.invalidateQueries({ queryKey: qk.order(data.order.id) });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: qk.product(data.order.productId) });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}

export const useConfirmOrder = () => useOrderAction('confirm');
export const useShipOrder = () => useOrderAction('ship');
export const useReceiveOrder = () => useOrderAction('receive');
export const useCancelOrder = () => useOrderAction('cancel');
export const useDisputeOrder = () => useOrderAction('dispute');

/* ── Agency ──────────────────────────────────────────────────────────── */

export function useAgencies(q = '') {
  return useQuery({
    queryKey: [...qk.agencies, q],
    queryFn: () => api.get<{ agencies: Agency[] }>('/agencies', { q }),
  });
}

export function useMyAgency() {
  return useQuery({
    queryKey: qk.agencyMine,
    queryFn: () =>
      api.get<{
        agency: Agency | null;
        tasks: AgencyTask[];
        target: number;
        minimumClaim: number;
        collectedPoints?: number;
        week?: string;
      }>('/agencies/mine'),
  });
}

export function useAgency(id?: string) {
  return useQuery({
    queryKey: qk.agency(id || ''),
    queryFn: () => api.get<{ agency: Agency }>(`/agencies/${id}`),
    enabled: Boolean(id),
  });
}

export function useApplyAgency() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; description: string; logo?: string }) =>
      api.post<{ agency: Agency }>('/agencies/apply', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: qk.agencies });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useJoinAgency() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ joined: boolean; pending?: boolean }>(`/agencies/${id}/join`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencies });
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
    },
  });
}

export function useApproveAgencyMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ agencyId, memberId }: { agencyId: string; memberId: string }) =>
      api.post<{ ok: boolean }>(`/agencies/${agencyId}/members/${memberId}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: ['agency'] });
    },
  });
}

export function useRejectAgencyMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ agencyId, memberId }: { agencyId: string; memberId: string }) =>
      api.post<{ ok: boolean }>(`/agencies/${agencyId}/members/${memberId}/reject`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: ['agency'] });
    },
  });
}

export function useUpdateAgencyRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ agencyId, memberId, role }: { agencyId: string; memberId: string; role: 'member' | 'manager' }) =>
      api.patch<{ ok: boolean; role: string }>(`/agencies/${agencyId}/members/${memberId}/role`, { role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: ['agency'] });
    },
  });
}

export function useRemoveAgencyMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ agencyId, memberId }: { agencyId: string; memberId: string }) =>
      api.del<{ ok: boolean }>(`/agencies/${agencyId}/members/${memberId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: ['agency'] });
    },
  });
}

export function useLeaveAgency() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ ok: boolean }>('/agencies/mine/leave'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: qk.agencies });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useDisbandAgency() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.del<{ ok: boolean }>('/agencies/mine'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: qk.agencies });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useClaimAgencyTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskKey: string) =>
      api.post<{ points: number; awarded: number }>(`/agencies/mine/tasks/${taskKey}/claim`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
    },
  });
}

export function useClaimAgencyWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (idempotencyKey?: string) =>
      api.post<{ claimed: number; replayed?: boolean }>('/agencies/mine/wallet/claim', { idempotencyKey }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.agencyMine });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

/* ── Monetization & analytics ────────────────────────────────────────── */

export function useMonetization() {
  return useQuery({
    queryKey: qk.monetization,
    queryFn: () => api.get<MonetizationData>('/monetization'),
  });
}

export function useApplyMonetization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (note: string) => api.post<{ application: unknown }>('/monetization/apply', { note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.monetization });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useCancelMonetization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean; status: string }>(`/monetization/applications/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.monetization });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useAnalytics(range = '7', custom?: { from: string; to: string }, scope: 'self' | 'agency' = 'self') {
  return useQuery({
    queryKey: [...qk.analytics(range), custom?.from || '', custom?.to || '', scope],
    queryFn: () =>
      api.get<AnalyticsData>('/analytics', {
        range,
        from: custom?.from,
        to: custom?.to,
        scope: scope === 'agency' ? 'agency' : undefined,
      }),
  });
}

/* ── Wallet & payments ───────────────────────────────────────────────── */

export function useWallet() {
  return useQuery({
    queryKey: qk.wallet,
    queryFn: () => api.get<WalletData>('/wallet'),
  });
}

export function useWithdrawalList() {
  return useQuery({
    queryKey: qk.withdrawals,
    queryFn: () => api.get<{ withdrawals: Withdrawal[] }>('/wallet/withdrawals'),
  });
}

export function useWithdraw() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      amount: number;
      method: 'bank' | 'wallet';
      account: string;
      idempotencyKey?: string;
    }) => api.post<{ withdrawal: Withdrawal; duplicate?: boolean }>('/wallet/withdraw', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.withdrawals });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useCoinTransfers() {
  return useQuery({
    queryKey: qk.coinTransfers,
    queryFn: () => api.get<{ sent: CoinTransfer[]; received: CoinTransfer[]; coins: number }>('/coins/transfers'),
  });
}

export function useTransferCoins() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      recipient: string;
      coins: number;
      note?: string;
      idempotencyKey?: string;
    }) =>
      api.post<{ coins: number; transfer: CoinTransfer; duplicate?: boolean }>('/coins/transfer', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.coinTransfers });
      queryClient.invalidateQueries({ queryKey: qk.coinTransactions });
      queryClient.invalidateQueries({ queryKey: qk.gifts });
    },
  });
}

/* ── Money loaders & coins ───────────────────────────────────────────── */

export function useCoinsConfig() {
  return useQuery({
    queryKey: qk.coinsConfig,
    queryFn: () => api.get<CoinsConfig>('/coins/config'),
    staleTime: 5 * 60_000,
  });
}

export function useCoinLoaders(q = '') {
  return useQuery({
    queryKey: qk.coinLoaders(q),
    queryFn: () => api.get<{ loaders: MoneyLoader[] }>('/coins/loaders', { q }),
  });
}

export function useCoinRequests() {
  return useQuery({
    queryKey: qk.coinRequests,
    queryFn: () => api.get<{ requests: CoinSale[] }>('/coins/requests'),
    refetchInterval: 15_000,
  });
}

export function useCoinHistory() {
  return useQuery({
    queryKey: qk.coinHistory,
    queryFn: () =>
      api.get<{ purchases: CoinSale[]; transactions: { id: string; amount: number; type: string; note: string; createdAt: string }[] }>(
        '/coins/history',
      ),
  });
}

export function useRequestCoins() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { loaderId: string; coins: number; note?: string }) =>
      api.post<{
        request: CoinSale;
        payTo: {
          name: string;
          area: string;
          phone: string;
          amountNpr: number;
          qr: string;
          paymentNote: string;
        };
      }>('/coins/request', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.coinRequests });
      queryClient.invalidateQueries({ queryKey: qk.coinHistory });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}

export function useAttachCoinProof() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, proof }: { id: string; proof: string }) =>
      api.post<{ request: CoinSale }>(`/coins/requests/${id}/payment-proof`, { proof }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.coinRequests });
      queryClient.invalidateQueries({ queryKey: qk.coinHistory });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}

export function useRateCoinSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rating, note }: { id: string; rating: number; note?: string }) =>
      api.post<{ ok: boolean }>(`/coins/requests/${id}/rating`, { rating, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.coinHistory });
      queryClient.invalidateQueries({ queryKey: qk.coinLoaders('') });
    },
  });
}

export function useCancelCoinRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/coins/requests/${id}/cancel`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.coinRequests });
      queryClient.invalidateQueries({ queryKey: qk.coinHistory });
    },
  });
}

export function useLoaderMe() {
  return useQuery({
    queryKey: qk.loaderMe,
    queryFn: () =>
      api.get<{
        status: string;
        loaderCode?: string | null;
        profile: LoaderProfile | null;
        pendingRequests: number;
        pendingStockRequests: number;
        stats: { rating: number | null; ratingCount: number; salesCount: number };
      }>('/loader/me'),
  });
}

export function useUpdateLoaderProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { paymentQr?: string; paymentNote?: string }) =>
      api.patch<{ profile: LoaderProfile }>('/loader/profile', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: qk.coinLoaders('') });
    },
  });
}

export function useLoaderStockPayment(enabled = true) {
  return useQuery({
    queryKey: qk.loaderStockPayment,
    queryFn: () =>
      api.get<{
        qr: string;
        note: string;
        minCoins: number;
        maxCoins: number;
        wholesaleRate: number;
      }>('/loader/stock-payment'),
    enabled,
  });
}

export function useRequestLoaderStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { coins: number; note?: string; paymentProof: string }) =>
      api.post<{ order: LoaderOrder }>('/loader/orders', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderOrders });
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: ['admin-loader-orders'] });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
    },
  });
}

export function useCancelLoaderStock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/loader/orders/${id}/cancel`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderOrders });
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: ['admin-loader-orders'] });
    },
  });
}

export function useApplyLoader() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { businessName: string; phone: string; area?: string }) =>
      api.post<{ status: string; profile: LoaderProfile }>('/loader/apply', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useLoaderRequests(enabled = true) {
  return useQuery({
    queryKey: qk.loaderRequests,
    queryFn: () => api.get<{ requests: CoinSale[] }>('/loader/requests'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useSellCoins() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { buyer: string; coins: number; note?: string }) =>
      api.post<{ sale: CoinSale; buyer: UserSummary }>('/loader/sell', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: qk.loaderRequests });
      queryClient.invalidateQueries({ queryKey: qk.loaderSales });
      queryClient.invalidateQueries({ queryKey: qk.loaderOrders });
      queryClient.invalidateQueries({ queryKey: qk.coinHistory });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useCompleteSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/loader/sales/${id}/complete`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: qk.loaderRequests });
      queryClient.invalidateQueries({ queryKey: qk.loaderSales });
    },
  });
}

export function useCancelSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/loader/sales/${id}/cancel`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.loaderMe });
      queryClient.invalidateQueries({ queryKey: qk.loaderRequests });
      queryClient.invalidateQueries({ queryKey: qk.loaderSales });
      queryClient.invalidateQueries({ queryKey: qk.coinRequests });
    },
  });
}

export function useLoaderSales(enabled = true) {
  return useQuery({
    queryKey: qk.loaderSales,
    queryFn: () => api.get<{ sales: CoinSale[] }>('/loader/sales'),
    enabled,
  });
}

export function useLoaderOrders(enabled = true) {
  return useQuery({
    queryKey: qk.loaderOrders,
    queryFn: () => api.get<{ orders: LoaderOrder[] }>('/loader/orders'),
    enabled,
  });
}

export function useLoaderSettlements(enabled = true) {
  return useQuery({
    queryKey: qk.loaderSettlements,
    queryFn: () => api.get<{ settlements: LoaderSettlement[] }>('/loader/settlements'),
    enabled,
  });
}

export function useVerification() {
  return useQuery({
    queryKey: qk.verification,
    queryFn: () => api.get<VerificationData>('/verification/status'),
  });
}

export function useSubmitVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      plan: 'monthly' | 'annual';
      paymentRef: string;
      paymentProof: string;
      citizenshipImage: string;
      note?: string;
    }) =>
      api.post<{ request: VerificationData['requests'][number]; coins: number }>(
        '/verification/request',
        body,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.verification });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
    },
  });
}

export function useDeactivateAccount() {
  const clear = useAuthStore((state) => state.logout);
  return useMutation({
    mutationFn: (password: string) =>
      api.post<{ ok: boolean; message: string }>('/auth/me/deactivate', { password }),
    onSuccess: () => clear(),
  });
}

export function useDeleteAccount() {
  const clear = useAuthStore((state) => state.logout);
  return useMutation({
    mutationFn: ({ password, reason }: { password: string; reason?: string }) =>
      api.post<{ ok: boolean; message: string; scheduledFor: string }>('/auth/me/delete', {
        password,
        reason,
      }),
    onSuccess: () => clear(),
  });
}

/* ── Gifts ───────────────────────────────────────────────────────────── */

export function useGifts() {
  return useQuery({
    queryKey: qk.gifts,
    queryFn: () => api.get<{ gifts: Gift[]; coins: number }>('/gifts'),
  });
}

export function useSendGift() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      giftId?: string;
      giftKey?: string;
      receiverId: string;
      postId?: string;
      customCoins?: number;
      message?: string;
      idempotencyKey?: string;
    }) =>
      api.post<{
        coins: number;
        gift: { name: string; emoji: string; price: number };
        creatorShare: number;
        duplicate?: boolean;
      }>('/gifts/send', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.gifts });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.giftAnalytics });
      queryClient.invalidateQueries({ queryKey: qk.coinTransactions });
    },
  });
}

export function useGiftAnalytics() {
  return useQuery({
    queryKey: qk.giftAnalytics,
    queryFn: () =>
      api.get<{
        totalReceivedCoins: number;
        totalSentCoins: number;
        totalReceivedNpr?: number;
        receivedCount: number;
        sentCount: number;
        topSupporters: { id: string; name: string; handle: string; avatar?: string; coins: number; count: number }[];
        giftBreakdown: { name: string; emoji: string; coins: number; count: number }[];
        recent: {
          id: string;
          coins: number;
          message?: string;
          createdAt: string;
          gift: Gift;
          sender: UserSummary;
        }[];
      }>('/gifts/analytics'),
  });
}

export function useCoinTransactions() {
  return useQuery({
    queryKey: qk.coinTransactions,
    queryFn: () =>
      api.get<{ transactions: { id: string; amount: number; type: string; note: string; createdAt: string }[]; coins: number }>(
        '/coins/transactions',
      ),
  });
}

/* ── Admin ───────────────────────────────────────────────────────────── */

export function useAdminOverview() {
  return useQuery({
    queryKey: qk.adminOverview,
    queryFn: () => api.get<AdminOverview>('/admin/overview'),
  });
}

export function useAdminWithdrawals() {
  return useQuery({
    queryKey: qk.adminWithdrawals,
    queryFn: () => api.get<{ withdrawals: (Withdrawal & { user: User })[] }>('/admin/withdrawals'),
  });
}

export function useAdminMonetization() {
  return useQuery({
    queryKey: qk.adminMonetization,
    queryFn: () =>
      api.get<{ applications: (MonetizationData['applications'][number] & { user: User })[] }>('/admin/monetization'),
  });
}

export function useAdminAgencies() {
  return useQuery({
    queryKey: qk.adminAgencies,
    queryFn: () => api.get<{ agencies: (Agency & { owner: User })[] }>('/admin/agencies'),
  });
}

export function useAdminLoaders(status = '') {
  return useQuery({
    queryKey: qk.adminLoaders(status),
    queryFn: () =>
      api.get<{
        loaders: {
          id: string;
          name: string;
          handle: string;
          avatar?: string | null;
          email: string;
          status: string;
          loaderCode?: string | null;
          profile: LoaderProfile;
        }[];
      }>('/admin/loaders', { status }),
  });
}

export function useAdminLoaderOrders() {
  return useQuery({
    queryKey: qk.adminLoaderOrders,
    queryFn: () => api.get<{ orders: LoaderOrder[] }>('/admin/loader-orders'),
  });
}

export function useAdminLoaderSettings() {
  return useQuery({
    queryKey: qk.adminLoaderSettings,
    queryFn: () => api.get<{ qr: string; note: string }>('/admin/loader-settings'),
  });
}

export function useAdminLoaderSettlements() {
  return useQuery({
    queryKey: qk.adminLoaderSettlements,
    queryFn: () => api.get<{ settlements: LoaderSettlement[] }>('/admin/loader-settlements'),
  });
}

export interface AdminProductReport {
  id: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  resolvedAt?: string | null;
  product: {
    id: string;
    title: string;
    image?: string | null;
    status: string;
    seller: { id: string; name: string; handle: string };
  };
  reporter: { id: string; name: string; handle: string };
}

export interface AdminDispute {
  id: string;
  status: string;
  amountCoins: number;
  quantity: number;
  productTitle: string;
  createdAt: string;
  buyer: { id: string; name: string; handle: string };
  seller: { id: string; name: string; handle: string } | null;
}

export function useAdminProductReports(status = 'open') {
  return useQuery({
    queryKey: ['admin-product-reports', status],
    queryFn: () => api.get<{ reports: AdminProductReport[] }>('/admin/product-reports', { status }),
  });
}

export function useAdminDisputes() {
  return useQuery({
    queryKey: qk.adminDisputes,
    queryFn: () =>
      api.get<{
        disputes: AdminDispute[];
        gigDisputes?: {
          id: string;
          status: string;
          coins: number;
          note: string;
          deliveryNote: string;
          gigTitle: string;
          createdAt: string;
          deliveredAt?: string | null;
          buyer: { id: string; name: string; handle: string };
          seller: { id: string; name: string; handle: string };
        }[];
      }>('/admin/disputes'),
  });
}

export function useAdminAudit(limit = 100) {
  return useQuery({
    queryKey: [...qk.adminAudit, limit],
    queryFn: () => api.get<{ entries: AdminAuditEntry[] }>('/admin/audit', { limit }),
  });
}

export function useAdminMembers(q: string) {
  return useQuery({
    queryKey: qk.adminMembers(q),
    queryFn: () => api.get<{ members: AdminMember[] }>('/admin/members', { q }),
  });
}

export function useAdminVerifications() {
  return useQuery({
    queryKey: qk.adminVerifications,
    queryFn: () =>
      api.get<{ requests: AdminVerificationRequest[] }>('/admin/verifications'),
  });
}

export function useAdminGifts() {
  return useQuery({
    queryKey: qk.adminGifts,
    queryFn: () => api.get<{ gifts: AdminGift[] }>('/admin/gifts'),
  });
}

export function useAdminAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      body,
      method = 'patch',
    }: {
      path: string;
      body?: Record<string, unknown>;
      method?: 'patch' | 'post' | 'delete';
    }) =>
      method === 'patch'
        ? api.patch<{ ok?: boolean }>(path, body)
        : method === 'post'
          ? api.post<{ ok?: boolean }>(path, body)
          : api.del<{ ok?: boolean }>(path, body),
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) => String(query.queryKey[0] || '').startsWith('admin'),
      });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.notifications });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: qk.orders });
      queryClient.invalidateQueries({ queryKey: qk.gifts });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.coinTransactions });
      queryClient.invalidateQueries({ queryKey: qk.withdrawals });
    },
  });
}

/* ── Misc ────────────────────────────────────────────────────────────── */

export function useWalletTransactions() {
  return useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => api.get<{ transactions: WalletTransaction[] }>('/wallet/transactions'),
  });
}

/* ── Live ────────────────────────────────────────────────────────────── */

export function useLiveRooms() {
  return useQuery({
    queryKey: qk.liveRooms,
    queryFn: () => api.get<{ rooms: LiveRoomSummary[]; livekitConfigured: boolean }>('/live/rooms'),
    refetchInterval: 15_000,
  });
}

export function useLiveRoom(id: string) {
  return useQuery({
    queryKey: qk.liveRoom(id),
    queryFn: () => api.get<{ room: LiveRoomSummary; livekitConfigured: boolean }>(`/live/rooms/${id}`),
    refetchInterval: 20_000,
    retry: 0,
  });
}

export function useStartLive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (title: string) =>
      api.post<{ room: LiveRoomSummary } & LiveJoinInfo>('/live/rooms', { title }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.liveRooms });
    },
  });
}

export function useJoinLive() {
  return useMutation({
    mutationFn: (id: string) => api.post<LiveJoinInfo>(`/live/rooms/${id}/join`),
  });
}

export interface AdminPlatformSettings {
  supportHours: string;
  supportPhone: string;
  supportEmail: string;
  esewaId: string;
  verificationQr: string;
  verificationNote: string;
}

export function useAdminPlatformSettings() {
  return useQuery({
    queryKey: ['admin-platform-settings'],
    queryFn: () => api.get<AdminPlatformSettings>('/admin/platform-settings'),
  });
}

export function useAdminLiveRooms() {
  return useQuery({
    queryKey: qk.adminLiveRooms,
    queryFn: () => api.get<{ rooms: AdminLiveRoom[] }>('/admin/live-rooms'),
    refetchInterval: 15_000,
  });
}

export function useLiveEligibility() {
  return useQuery({
    queryKey: qk.liveEligibility,
    queryFn: () =>
      api.get<{
        allowed: boolean;
        tier: string;
        tierName: string;
        liveUnlocked: boolean;
        reason: string;
        livekitConfigured: boolean;
      }>('/live/eligibility'),
  });
}

export function useGigOrders() {
  return useQuery({
    queryKey: qk.gigOrders,
    queryFn: () => api.get<{ purchases: GigOrder[]; sales: GigOrder[] }>('/gig-orders'),
  });
}

export function useGigOrderAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      action,
      body,
    }: {
      id: string;
      action: 'deliver' | 'complete' | 'cancel' | 'dispute';
      body?: Record<string, unknown>;
    }) => api.post<{ order?: GigOrder; releasedCoins?: number; refundedCoins?: number }>(`/gig-orders/${id}/${action}`, body || {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.gigOrders });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.coinTransactions });
      queryClient.invalidateQueries({ queryKey: qk.freelancerMe });
    },
  });
}

export function useCreateGigOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ gigId, note }: { gigId: string; note?: string }) =>
      api.post<{ order: GigOrder; balance: number; message?: string }>(`/gigs/${gigId}/orders`, {
        note: note || '',
        idempotencyKey: `gig-${gigId}-${Date.now()}`,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.gigOrders });
      queryClient.invalidateQueries({ queryKey: qk.me });
      queryClient.invalidateQueries({ queryKey: qk.wallet });
      queryClient.invalidateQueries({ queryKey: qk.coinTransactions });
    },
  });
}

export function useEndLive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: boolean }>(`/live/rooms/${id}/end`),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: qk.liveRooms });
      queryClient.invalidateQueries({ queryKey: qk.liveRoom(id) });
    },
  });
}
