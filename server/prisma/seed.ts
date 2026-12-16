import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

const now = Date.now();
const minutesAgo = (minutes: number) => new Date(now - minutes * 60 * 1000);
const hoursAgo = (hours: number) => new Date(now - hours * 60 * 60 * 1000);
const daysAgo = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000);
const daysFromNow = (days: number) => new Date(now + days * 24 * 60 * 60 * 1000);

function weekStart(date = new Date()): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

async function main() {
  // Free hosts run the seed on every start. Only populate an empty database so
  // a restart never wipes the data testers created.
  if (process.env.SEED_ONLY_IF_EMPTY === '1') {
    const existing = await prisma.user.count();
    if (existing > 0) {
      console.log(`Database already has ${existing} users; skipping the starter seed.`);
      return;
    }
  }

  console.log('Resetting Sathi starter data...');

  await prisma.loaderSettlement.deleteMany();
  await prisma.coinSale.deleteMany();
  await prisma.loaderOrder.deleteMany();
  await prisma.loaderProfile.deleteMany();
  await prisma.adminAudit.deleteMany();
  await prisma.coinTransfer.deleteMany();
  await prisma.giftTransaction.deleteMany();
  await prisma.coinTransaction.deleteMany();
  await prisma.walletTransaction.deleteMany();
  await prisma.withdrawal.deleteMany();
  await prisma.order.deleteMany();
  await prisma.productReport.deleteMany();
  await prisma.product.deleteMany();
  await prisma.gig.deleteMany();
  await prisma.jobApplication.deleteMany();
  await prisma.job.deleteMany();
  await prisma.agencyTaskClaim.deleteMany();
  await prisma.agencyWalletClaim.deleteMany();
  await prisma.agencyMember.deleteMany();
  await prisma.agency.deleteMany();
  await prisma.monetizationApplication.deleteMany();
  await prisma.block.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.groupMember.deleteMany();
  await prisma.group.deleteMany();
  await prisma.story.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.like.deleteMany();
  await prisma.post.deleteMany();
  await prisma.friendRequest.deleteMany();
  await prisma.follow.deleteMany();
  await prisma.user.deleteMany();
  await prisma.gift.deleteMany();

  // Generate unique starter passwords so a fresh database never ships with a
  // password printed in this repository. Set SEED_PASSWORD / SEED_ADMIN_PASSWORD
  // when you need predictable credentials for local development.
  const starterPassword =
    process.env.SEED_PASSWORD || crypto.randomBytes(12).toString('base64url');
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
  const passwordHash = await bcrypt.hash(starterPassword, 10);
  const adminHash = await bcrypt.hash(adminPassword, 10);

  const userData = [
    {
      key: 'rabin',
      name: 'Rabin Gaire',
      handle: 'rabingaire',
      email: 'rabin@sathi.app',
      bio: 'Nepali creator · Travel, food & stories from the Himalayas. Building Sathi for creators.',
      avatar: '/media/avatars/rabin.svg',
      verified: true,
      verifiedUntil: daysFromNow(365),
      followersCount: 100000,
      followingCount: 128,
      postsCount: 20,
      coins: 1000,
      balance: 2500,
      district: 'Kathmandu',
      loaderStatus: 'approved',
      loaderCode: 'RABIN01',
      isFreelancer: true,
      monetizationStatus: 'active',
      monetizationTier: 'professional',
      createdAt: daysAgo(420),
      freelancerProfile: {
        district: 'Kathmandu',
        specialization: 'Video Editor',
        experienceYears: 3,
        description:
          'Cinematic travel films, creator vlogs and social-first edits. I have edited 120+ videos for Nepali creators and brands.',
        hourlyRate: 100,
        skills: ['Premiere Pro', 'After Effects', 'Color grading', 'Sound design'],
      },
    },
    {
      key: 'kismat',
      name: 'Kismat Oli',
      handle: 'kismat',
      email: 'kismat@sathi.app',
      bio: 'Rider, storyteller, and chai enthusiast. Kathmandu → everywhere.',
      avatar: '/media/avatars/kismat.svg',
      followersCount: 8600,
      followingCount: 120,
      postsCount: 42,
      coins: 320,
      balance: 780,
      district: 'Kathmandu',
      createdAt: daysAgo(300),
    },
    {
      key: 'nirajan',
      name: 'Nirajan Oli',
      handle: 'nirajan',
      email: 'nirajan@sathi.app',
      bio: 'AI developer. Building useful things with machines and momos.',
      avatar: '/media/avatars/nirajan.svg',
      followersCount: 5400,
      followingCount: 88,
      postsCount: 31,
      coins: 450,
      balance: 1250,
      district: 'Lalitpur',
      isFreelancer: true,
      createdAt: daysAgo(280),
      freelancerProfile: {
        district: 'Lalitpur',
        specialization: 'AI Developer',
        experienceYears: 4,
        description:
          'I build LLM-powered assistants, recommendation engines and data dashboards for growing businesses.',
        hourlyRate: 100,
        skills: ['Python', 'LangChain', 'OpenAI', 'Data engineering'],
      },
    },
    {
      key: 'narayan',
      name: 'Narayan Shrestha',
      handle: 'narayan',
      email: 'narayan@sathi.app',
      bio: 'Photographer chasing light in the Kathmandu Valley.',
      avatar: '/media/avatars/narayan.svg',
      followersCount: 3200,
      followingCount: 210,
      postsCount: 56,
      coins: 120,
      balance: 340,
      district: 'Bhaktapur',
      createdAt: daysAgo(240),
    },
    {
      key: 'prince',
      name: 'Prince Adhikari',
      handle: 'prince',
      email: 'prince@sathi.app',
      bio: 'Web developer & product designer. I make the internet feel local.',
      avatar: '/media/avatars/prince.svg',
      followersCount: 7100,
      followingCount: 145,
      postsCount: 38,
      coins: 600,
      balance: 2100,
      district: 'Pokhara',
      isFreelancer: true,
      createdAt: daysAgo(260),
      freelancerProfile: {
        district: 'Pokhara',
        specialization: 'Web Developer',
        experienceYears: 5,
        description:
          'Full-stack websites, landing pages and design systems for Nepali startups and agencies.',
        hourlyRate: 100,
        skills: ['React', 'Next.js', 'UI/UX', 'Tailwind'],
      },
    },
    {
      key: 'tej',
      name: 'Tej Bhandari',
      handle: 'tej',
      email: 'tej@sathi.app',
      bio: 'Futsal, fitness and freelance life. Pokhara raised.',
      avatar: '/media/avatars/tej.svg',
      followersCount: 1800,
      followingCount: 300,
      postsCount: 22,
      coins: 90,
      balance: 150,
      district: 'Pokhara',
      createdAt: daysAgo(180),
    },
    {
      key: 'chandra',
      name: 'Chandra Rai',
      handle: 'chandra',
      email: 'chandra@sathi.app',
      bio: 'Running Himalayan Media — a creator agency from Kathmandu.',
      avatar: '/media/avatars/chandra.svg',
      followersCount: 9400,
      followingCount: 240,
      postsCount: 64,
      coins: 780,
      balance: 5400,
      district: 'Kathmandu',
      createdAt: daysAgo(390),
    },
    {
      key: 'sita',
      name: 'Sita Sharma',
      handle: 'sita',
      email: 'sita@sathi.app',
      bio: 'Brand designer for Nepali founders. Logos, identity, and stories that stick.',
      avatar: '/media/avatars/sita.svg',
      followersCount: 4300,
      followingCount: 190,
      postsCount: 29,
      coins: 260,
      balance: 3200,
      district: 'Lalitpur',
      isFreelancer: true,
      createdAt: daysAgo(220),
      freelancerProfile: {
        district: 'Lalitpur',
        specialization: 'Brand Designer',
        experienceYears: 6,
        description:
          'I help Nepali startups look as good as their ideas. Brand strategy, identity systems and social kits.',
        hourlyRate: 1500,
        skills: ['Brand identity', 'Illustration', 'Figma', 'Packaging'],
      },
    },
    {
      key: 'anisha',
      name: 'Anisha Karki',
      handle: 'anisha',
      email: 'anisha@sathi.app',
      bio: 'Yoga teacher in Pokhara. Slow mornings, strong coffee.',
      avatar: '/media/avatars/anisha.svg',
      followersCount: 6100,
      followingCount: 130,
      postsCount: 47,
      coins: 540,
      balance: 890,
      district: 'Pokhara',
      createdAt: daysAgo(200),
    },
    {
      key: 'maya',
      name: 'Maya Gurung',
      handle: 'maya',
      email: 'maya@sathi.app',
      bio: 'Product photographer & ceramic artist. Bhaktapur.',
      avatar: '/media/avatars/maya.svg',
      followersCount: 2900,
      followingCount: 175,
      postsCount: 33,
      coins: 180,
      balance: 640,
      district: 'Bhaktapur',
      isFreelancer: true,
      createdAt: daysAgo(170),
      freelancerProfile: {
        district: 'Bhaktapur',
        specialization: 'Product Photographer',
        experienceYears: 4,
        description:
          'Clean, warm product photography for small Nepali brands. Studio and on-location shoots available.',
        hourlyRate: 1200,
        skills: ['Product photography', 'Lighting', 'Retouching', 'Set design'],
      },
    },
    {
      key: 'bishal',
      name: 'Bishal Thapa',
      handle: 'bishal',
      email: 'bishal@sathi.app',
      bio: 'Flutter developer. Shipping mobile apps from Chitwan to the world.',
      avatar: '/media/avatars/bishal.svg',
      followersCount: 3800,
      followingCount: 110,
      postsCount: 25,
      coins: 220,
      balance: 4100,
      district: 'Chitwan',
      isFreelancer: true,
      createdAt: daysAgo(150),
      freelancerProfile: {
        district: 'Chitwan',
        specialization: 'Flutter Developer',
        experienceYears: 4,
        description:
          'Cross-platform mobile apps with clean architecture, delightful motion and reliable delivery.',
        hourlyRate: 2000,
        skills: ['Flutter', 'Dart', 'Firebase', 'REST APIs'],
      },
    },
    {
      key: 'demo',
      name: 'Sathi Support',
      handle: 'demo',
      email: 'admin@sathi.app',
      bio: 'Official Sathi support. We are here to help you build, create and earn. 💚',
      avatar: '/media/avatars/demo.svg',
      role: 'admin',
      verified: true,
      followersCount: 12000,
      followingCount: 4,
      postsCount: 3,
      coins: 0,
      balance: 0,
      district: 'Kathmandu',
      createdAt: daysAgo(500),
    },
  ];

  const users: Record<string, any> = {};
  for (const data of userData) {
    const { key, freelancerProfile, ...rest } = data as any;
    users[key] = await prisma.user.create({
      data: {
        ...rest,
        passwordHash: key === 'demo' ? adminHash : passwordHash,
        freelancerProfile: freelancerProfile ? JSON.stringify(freelancerProfile) : null,
        notificationPrefs: JSON.stringify({
          likes: true,
          comments: true,
          follows: true,
          gifts: true,
          messages: true,
          jobs: true,
          product: false,
        }),
      },
    });
  }

  const rabin = users.rabin;

  await prisma.loaderProfile.create({
    data: {
      userId: rabin.id,
      businessName: 'Rabin Digital Store',
      phone: '9800000000',
      area: 'Kathmandu',
      wholesaleRate: 100,
      retailRate: 120,
      stockCoins: 5000,
      soldCoins: 1700,
      earnedNpr: 300,
    },
  });

  // ─── Follows (Rabin's audience) ──────────────────────────────────────────
  const followerKeys = ['kismat', 'nirajan', 'narayan', 'prince', 'tej', 'chandra', 'sita', 'anisha', 'maya', 'bishal'];
  for (const key of followerKeys) {
    await prisma.follow.create({
      data: { followerId: users[key].id, followingId: rabin.id, createdAt: daysAgo(30) },
    });
  }
  await prisma.follow.create({
    data: { followerId: users.kismat.id, followingId: users.nirajan.id, createdAt: daysAgo(20) },
  });
  await prisma.follow.create({
    data: { followerId: users.prince.id, followingId: users.nirajan.id, createdAt: daysAgo(18) },
  });
  // Rabin follows the creators he works with, so the Following feed and profile
  // counters look real.
  const followedKeys = ['kismat', 'nirajan', 'prince', 'tej', 'sita', 'anisha', 'maya', 'chandra'];
  for (const key of followedKeys) {
    await prisma.follow.create({
      data: { followerId: rabin.id, followingId: users[key].id, createdAt: daysAgo(90) },
    });
  }

  // ─── Friend requests / friends ───────────────────────────────────────────
  const friendKeys = ['kismat', 'nirajan', 'prince', 'tej', 'narayan', 'chandra'];
  for (const key of friendKeys) {
    await prisma.friendRequest.create({
      data: {
        fromId: users[key].id,
        toId: rabin.id,
        status: 'accepted',
        createdAt: daysAgo(60),
      },
    });
  }
  await prisma.friendRequest.create({
    data: { fromId: users.sita.id, toId: rabin.id, status: 'pending', createdAt: hoursAgo(5) },
  });
  await prisma.friendRequest.create({
    data: { fromId: users.anisha.id, toId: rabin.id, status: 'pending', createdAt: daysAgo(1) },
  });
  await prisma.friendRequest.create({
    data: { fromId: rabin.id, toId: users.maya.id, status: 'pending', createdAt: daysAgo(2) },
  });

  // ─── Posts ───────────────────────────────────────────────────────────────
  type PostSeed = {
    author: string;
    type: 'post' | 'reel' | 'video';
    content: string;
    image?: string;
    minutes?: number;
    days?: number;
    likes: number;
    comments: number;
    shares: number;
    views: number;
  };

  const postSeeds: PostSeed[] = [
    {
      author: 'rabin',
      type: 'post',
      content:
        'Sunrise over the Annapurna range. Some mornings don’t need a filter. 🏔️ #Nepal #Travel #Sathi',
      image: '/media/seed/mountains.jpg',
      minutes: 130,
      likes: 1240,
      comments: 86,
      shares: 24,
      views: 18600,
    },
    {
      author: 'rabin',
      type: 'reel',
      content: 'POV: momo o’clock in Kathmandu 🥟 #Momo #Foodie #Kathmandu',
      image: '/media/seed/momo.jpg',
      minutes: 300,
      likes: 890,
      comments: 64,
      shares: 41,
      views: 42300,
    },
    {
      author: 'kismat',
      type: 'post',
      content: 'Weekend ride to Nagarkot. The view never gets old. 🏍️ #Nepal #Ride #Weekend',
      image: '/media/seed/himalaya.jpg',
      minutes: 420,
      likes: 322,
      comments: 18,
      shares: 7,
      views: 4200,
    },
    {
      author: 'rabin',
      type: 'post',
      content:
        'A quiet morning in Patan. Coffee, notebooks, and a city waking up. ☕ #Kathmandu #SlowLiving',
      image: '/media/seed/coffee.jpg',
      days: 1,
      likes: 764,
      comments: 32,
      shares: 11,
      views: 9800,
    },
    {
      author: 'nirajan',
      type: 'reel',
      content: 'Momo speedrun with the boys 😂🥟 #Momo #Reels',
      image: '/media/seed/momo.jpg',
      days: 1,
      likes: 512,
      comments: 44,
      shares: 19,
      views: 18700,
    },
    {
      author: 'rabin',
      type: 'video',
      content:
        'Trekking to Khopra Ridge — 4 days above the clouds. Full vlog is up! 🎥 #Trekking #Nepal',
      image: '/media/seed/trekking.jpg',
      days: 2,
      likes: 2100,
      comments: 128,
      shares: 96,
      views: 86400,
    },
    {
      author: 'rabin',
      type: 'reel',
      content: 'Kathmandu after rain hits different. 🌧️ #Kathmandu #Reels #Nepal',
      image: '/media/seed/kathmandu.jpg',
      days: 2,
      likes: 1530,
      comments: 73,
      shares: 52,
      views: 38100,
    },
    {
      author: 'sita',
      type: 'post',
      content:
        'New gig live: I design brand identities for Nepali startups. 🎨 #Design #Freelance #Nepal',
      image: '/media/seed/coding.jpg',
      days: 2,
      likes: 184,
      comments: 21,
      shares: 5,
      views: 2600,
    },
    {
      author: 'rabin',
      type: 'post',
      content:
        'Building Sathi with my team. Big things coming for Nepali creators. 🇳🇵 #BuildInPublic #Sathi',
      image: '/media/seed/team.jpg',
      days: 3,
      likes: 980,
      comments: 58,
      shares: 17,
      views: 14200,
    },
    {
      author: 'rabin',
      type: 'post',
      content: 'Dinner with the people who make it all worth it. 🍛 #Family #Nepal',
      image: '/media/seed/food.jpg',
      days: 3,
      likes: 1120,
      comments: 39,
      shares: 8,
      views: 8900,
    },
    {
      author: 'prince',
      type: 'post',
      content: '5 books that changed how I think about money. 📚 #Books #Growth',
      image: '/media/seed/books.jpg',
      days: 3,
      likes: 233,
      comments: 19,
      shares: 12,
      views: 3400,
    },
    {
      author: 'rabin',
      type: 'reel',
      content: '3 hidden cafes in Lalitpur you need to visit ☕ #Lalitpur #Cafe #Reels',
      image: '/media/seed/coffee.jpg',
      days: 4,
      likes: 645,
      comments: 28,
      shares: 16,
      views: 21400,
    },
    {
      author: 'anisha',
      type: 'reel',
      content: 'Morning routine in Pokhara — lake, yoga, chiya. 🧘‍♀️ #Pokhara #Morning',
      image: '/media/seed/himalaya.jpg',
      days: 4,
      likes: 410,
      comments: 25,
      shares: 9,
      views: 15600,
    },
    {
      author: 'rabin',
      type: 'video',
      content: 'How I edit my travel films — full workflow. 🎬 #Filmmaking #Creator',
      image: '/media/seed/camera.jpg',
      days: 5,
      likes: 780,
      comments: 61,
      shares: 34,
      views: 45800,
    },
    {
      author: 'maya',
      type: 'post',
      content: 'Handmade ceramics from Bhaktapur. Supporting local art. 🏺 #Handmade #Nepal',
      image: '/media/seed/store.jpg',
      days: 5,
      likes: 176,
      comments: 12,
      shares: 3,
      views: 2100,
    },
    {
      author: 'rabin',
      type: 'post',
      content: 'Snowfall at 3,000m. Sound on. ❄️ #Himalaya #Winter',
      image: '/media/seed/snownight.jpg',
      days: 6,
      likes: 1870,
      comments: 102,
      shares: 77,
      views: 52100,
    },
    {
      author: 'bishal',
      type: 'post',
      content:
        'Just shipped my first Flutter app for a client in Australia. 🌏 #Flutter #Freelance',
      image: '/media/seed/laptop.jpg',
      days: 6,
      likes: 298,
      comments: 27,
      shares: 8,
      views: 4600,
    },
    {
      author: 'rabin',
      type: 'reel',
      content: 'The streets of Bhaktapur at golden hour. 🧡 #Bhaktapur #Culture',
      image: '/media/seed/kathmandu.jpg',
      days: 6,
      likes: 1330,
      comments: 66,
      shares: 38,
      views: 34900,
    },
    {
      author: 'tej',
      type: 'post',
      content: 'Sunday futsal. Legs are gone, vibes are immaculate. ⚽ #Futsal #Sunday',
      image: '/media/seed/gym.jpg',
      days: 7,
      likes: 145,
      comments: 9,
      shares: 2,
      views: 1800,
    },
    {
      author: 'demo',
      type: 'post',
      content: 'Welcome to Sathi! Read our community guidelines and say hello. 👋 #Sathi #Community',
      image: '/media/seed/kathmandu.jpg',
      days: 20,
      likes: 2100,
      comments: 140,
      shares: 80,
      views: 66000,
    },
    {
      author: 'demo',
      type: 'post',
      content:
        'The Sathi creator program is now open. Verify your profile, unlock monetization and start earning. 💚 #Creators #Sathi',
      image: '/media/seed/team.jpg',
      days: 15,
      likes: 1540,
      comments: 92,
      shares: 61,
      views: 43000,
    },
    {
      author: 'demo',
      type: 'post',
      content: 'Need help? Message the support team any time. We are one tap away. 🛟 #Support',
      image: '/media/seed/coding.jpg',
      days: 10,
      likes: 860,
      comments: 44,
      shares: 25,
      views: 22000,
    },
  ];

  const posts: any[] = [];
  for (const seed of postSeeds) {
    const createdAt = seed.minutes ? minutesAgo(seed.minutes) : daysAgo(seed.days || 1);
    const hashtags = (seed.content.match(/#[\p{L}\p{N}_]+/gu) || []).map((tag) => tag.slice(1).toLowerCase()).join(',');
    posts.push(
      await prisma.post.create({
        data: {
          authorId: users[seed.author].id,
          type: seed.type,
          content: seed.content,
          image: seed.image,
          hashtags,
          likesCount: seed.likes,
          commentsCount: seed.comments,
          sharesCount: seed.shares,
          viewsCount: seed.views,
          createdAt,
        },
      }),
    );
  }
  const rabinPosts = posts.filter((post) => post.authorId === rabin.id);

  // Comments on the first post
  await prisma.comment.createMany({
    data: [
      {
        userId: users.kismat.id,
        postId: posts[0].id,
        content: 'This is unreal. Which trail is this? 😍',
        createdAt: minutesAgo(110),
      },
      {
        userId: users.sita.id,
        postId: posts[0].id,
        content: 'The light! Please make a print of this.',
        createdAt: minutesAgo(95),
      },
      {
        userId: users.nirajan.id,
        postId: posts[0].id,
        content: 'Annapurna never misses. 🙌',
        createdAt: minutesAgo(80),
      },
    ],
  });
  await prisma.like.createMany({
    data: [
      { userId: rabin.id, postId: posts[2].id, createdAt: minutesAgo(200) },
      { userId: rabin.id, postId: posts[4].id, createdAt: minutesAgo(260) },
      { userId: rabin.id, postId: posts[7].id, createdAt: daysAgo(1) },
      { userId: rabin.id, postId: posts[10].id, createdAt: daysAgo(2) },
      { userId: rabin.id, postId: posts[12].id, createdAt: daysAgo(3) },
      { userId: users.kismat.id, postId: posts[0].id, createdAt: minutesAgo(100) },
      { userId: users.sita.id, postId: posts[0].id, createdAt: minutesAgo(90) },
    ],
  });

  // ─── Stories ─────────────────────────────────────────────────────────────
  const storySeeds = [
    { author: 'rabin', image: '/media/seed/mountains.jpg', text: 'Sunrise club ☀️' },
    { author: 'kismat', image: '/media/seed/himalaya.jpg', text: 'Nagarkot bound' },
    { author: 'sita', image: '/media/seed/coding.jpg', text: 'Studio day' },
    { author: 'nirajan', image: '/media/seed/momo.jpg', text: 'Fuel' },
    { author: 'anisha', image: '/media/seed/himalaya.jpg', text: 'Pokhara mornings' },
  ];
  for (const [index, story] of storySeeds.entries()) {
    await prisma.story.create({
      data: {
        authorId: users[story.author].id,
        image: story.image,
        text: story.text,
        createdAt: hoursAgo(index + 1),
        expiresAt: daysFromNow(1),
      },
    });
  }

  // ─── Groups ──────────────────────────────────────────────────────────────
  const groupSeeds = [
    {
      name: 'Nepal Creators',
      description: 'A home for Nepali creators to share work, opportunities and honest feedback.',
      cover: '/media/seed/team.jpg',
      members: 1240,
    },
    {
      name: 'Kathmandu Photographers',
      description: 'Weekly photo walks, gear talk and golden-hour meetups in the valley.',
      cover: '/media/seed/kathmandu.jpg',
      members: 860,
    },
    {
      name: 'Sathi Developers',
      description: 'Builders shaping Nepal’s digital future. Ship, learn, repeat.',
      cover: '/media/seed/coding.jpg',
      members: 430,
    },
    {
      name: 'Trekking Nepal',
      description: 'Routes, permits and trail conditions from the Himalayas.',
      cover: '/media/seed/trekking.jpg',
      members: 2310,
    },
    {
      name: 'Momo Lovers',
      description: 'No agenda. Just momos. 🥟',
      cover: '/media/seed/momo.jpg',
      members: 3120,
    },
  ];
  const groups: any[] = [];
  for (const [index, group] of groupSeeds.entries()) {
    const created = await prisma.group.create({
      data: {
        name: group.name,
        description: group.description,
        cover: group.cover,
        ownerId: index % 2 === 0 ? rabin.id : users.chandra.id,
        membersCount: group.members,
        createdAt: daysAgo(40 - index * 3),
      },
    });
    groups.push(created);
    if (index < 3) {
      await prisma.groupMember.create({
        data: { groupId: created.id, userId: rabin.id, role: index === 0 ? 'owner' : 'member' },
      });
    }
  }

  // ─── Jobs ────────────────────────────────────────────────────────────────
  const jobSeeds = [
    {
      title: 'Site Welder',
      company: 'Sunrise Construction',
      location: 'Kathmandu',
      type: 'Full-time',
      salary: 'Negotiable',
      description:
        'We are hiring experienced site welders for a residential project in Budhanilkantha. Must be comfortable with structural steel and site safety.',
      requirements: '2+ years site welding experience. Safety training preferred.',
    },
    {
      title: 'Electrician',
      company: 'Himalayan Builders',
      location: 'Lalitpur',
      type: 'Full-time',
      salary: 'Negotiable',
      description:
        'Looking for a licensed electrician to handle wiring, maintenance and inspections across three residential sites.',
      requirements: 'Licensed electrician. Own tools. Valid driving licence.',
    },
    {
      title: 'Plumber',
      company: 'FixIt Nepal',
      location: 'Pokhara',
      type: 'Contract',
      salary: 'Negotiable',
      description:
        'Contract role for an experienced plumber. Installations, leak repairs and bathroom fittings for boutique hotels.',
      requirements: '3+ years experience. Available on weekends.',
    },
    {
      title: 'Secondary English Teacher',
      company: 'Little Buddha School',
      location: 'Bhaktapur',
      type: 'Full-time',
      salary: 'NPR 25,000 – 35,000',
      description:
        'Teach English to grades 8–10 in a progressive school. Small classes, supportive faculty and room to grow.',
      requirements: 'Bachelor’s degree in English or Education. Teaching experience preferred.',
    },
    {
      title: 'Graphic Designer',
      company: 'Sathi',
      location: 'Kathmandu',
      type: 'Full-time',
      salary: 'Negotiable',
      description:
        'Design campaign assets, creator toolkits and in-app visuals for Sathi. You will work with product and marketing.',
      requirements: 'Strong Figma portfolio. Motion design is a plus.',
    },
    {
      title: 'Flutter Developer',
      company: 'Sathi',
      location: 'Remote',
      type: 'Contract',
      salary: 'NPR 80,000 – 120,000',
      description:
        'Build and ship mobile features for Sathi across Android and iOS. Work directly with the founding team.',
      requirements: '2+ years Flutter. Published apps. Clean architecture habits.',
    },
    {
      title: 'Content Writer',
      company: 'Katha Media',
      location: 'Remote',
      type: 'Part-time',
      salary: 'NPR 30,000 – 45,000',
      description:
        'Write stories about Nepali culture, travel and creators for a growing digital publication.',
      requirements: 'Excellent English and Nepali. Portfolio of published work.',
    },
    {
      title: 'Wedding Photographer',
      company: 'Himalayan Weddings',
      location: 'Pokhara',
      type: 'Freelance',
      salary: 'NPR 15,000 per event',
      description:
        'Shoot candid weddings across Pokhara and surrounding districts. Editing support provided.',
      requirements: 'Own camera and lenses. Strong candid portfolio.',
    },
  ];
  const jobs: any[] = [];
  for (const [index, job] of jobSeeds.entries()) {
    const created = await prisma.job.create({
      data: {
        ...job,
        posterId: index < 4 ? users.demo.id : rabin.id,
        createdAt: daysAgo(index + 1),
      },
    });
    jobs.push(created);
  }
  await prisma.jobApplication.createMany({
    data: [
      { jobId: jobs[4].id, userId: users.sita.id, coverLetter: 'I would love to design for Sathi.', status: 'shortlisted' },
      { jobId: jobs[5].id, userId: users.nirajan.id, coverLetter: 'I have shipped 6 Flutter apps.', status: 'pending' },
      { jobId: jobs[5].id, userId: users.bishal.id, coverLetter: 'Flutter is my daily driver.', status: 'pending' },
    ],
  });

  // ─── Gigs ────────────────────────────────────────────────────────────────
  const gigSeeds = [
    {
      user: 'rabin',
      title: 'Cinematic travel video edit',
      description:
        'Send me your raw travel footage and I will turn it into a 3–5 minute cinematic edit with colour grade, sound design and captions.',
      price: 5000,
      deliveryDays: 3,
      skills: 'Premiere Pro,Color grading,Sound design',
      media: '/media/seed/camera.jpg',
    },
    {
      user: 'rabin',
      title: 'YouTube thumbnail pack',
      description: 'Five scroll-stopping thumbnails designed for your channel, delivered in 48 hours.',
      price: 1500,
      deliveryDays: 2,
      skills: 'Photoshop,Thumbnails,Branding',
      media: '/media/seed/coding.jpg',
    },
    {
      user: 'nirajan',
      title: 'AI chatbot for your business',
      description:
        'A custom AI assistant trained on your documents, with a clean chat interface and analytics.',
      price: 25000,
      deliveryDays: 10,
      skills: 'Python,LangChain,OpenAI',
      media: '/media/seed/coding.jpg',
    },
    {
      user: 'nirajan',
      title: 'Data dashboard with insights',
      description: 'Turn your spreadsheets into a live dashboard with the metrics that matter.',
      price: 12000,
      deliveryDays: 7,
      skills: 'Python,SQL,Visualization',
      media: '/media/seed/laptop.jpg',
    },
    {
      user: 'prince',
      title: 'Business website in 7 days',
      description:
        'A fast, responsive website for your business with CMS, contact forms and basic SEO.',
      price: 15000,
      deliveryDays: 7,
      skills: 'React,Next.js,Tailwind',
      media: '/media/seed/laptop.jpg',
    },
    {
      user: 'prince',
      title: 'Landing page design + build',
      description: 'One high-converting landing page, designed and built in Figma and React.',
      price: 6000,
      deliveryDays: 4,
      skills: 'Figma,React,Copywriting',
      media: '/media/seed/coding.jpg',
    },
    {
      user: 'sita',
      title: 'Brand identity package',
      description:
        'Logo, colour system, typography and a brand guide for your new venture.',
      price: 15000,
      deliveryDays: 10,
      skills: 'Brand identity,Figma,Illustration',
      media: '/media/seed/team.jpg',
    },
    {
      user: 'sita',
      title: 'Social media starter kit',
      description: 'Templates for posts, stories and reels covers, matched to your brand.',
      price: 6000,
      deliveryDays: 5,
      skills: 'Figma,Social media,Branding',
      media: '/media/seed/coding.jpg',
    },
    {
      user: 'bishal',
      title: 'Flutter app MVP',
      description: 'Ship a polished cross-platform MVP with authentication, payments and push notifications.',
      price: 45000,
      deliveryDays: 21,
      skills: 'Flutter,Dart,Firebase',
      media: '/media/seed/laptop.jpg',
    },
    {
      user: 'bishal',
      title: 'Bug fixing sprint',
      description: 'A focused week of bug fixes and performance improvements for your Flutter app.',
      price: 8000,
      deliveryDays: 7,
      skills: 'Flutter,Debugging,Performance',
      media: '/media/seed/coding.jpg',
    },
    {
      user: 'maya',
      title: 'Product photography — 10 shots',
      description: 'Ten clean, warm product photos with basic retouching for your online store.',
      price: 5000,
      deliveryDays: 3,
      skills: 'Product photography,Lighting,Retouching',
      media: '/media/seed/camera.jpg',
    },
  ];
  for (const [index, gig] of gigSeeds.entries()) {
    await prisma.gig.create({
      data: {
        userId: users[gig.user].id,
        title: gig.title,
        description: gig.description,
        price: gig.price,
        deliveryDays: gig.deliveryDays,
        skills: gig.skills,
        media: gig.media,
        status: 'published',
        createdAt: daysAgo(index + 2),
      },
    });
  }

  // ─── Agencies ────────────────────────────────────────────────────────────
  const sathiCreators = await prisma.agency.create({
    data: {
      name: 'Sathi Creators',
      description: 'A creator-led agency building the next wave of Nepali digital storytellers.',
      logo: '/media/seed/team.jpg',
      ownerId: rabin.id,
      verified: true,
      points: 70,
      membersCount: 6,
      createdAt: daysAgo(90),
    },
  });
  const agencyMembers = [
    { user: 'rabin', role: 'owner', status: 'completed' },
    { user: 'kismat', role: 'member', status: 'completed' },
    { user: 'nirajan', role: 'member', status: 'completed' },
    { user: 'prince', role: 'member', status: 'pending' },
    { user: 'tej', role: 'member', status: 'pending' },
    { user: 'sita', role: 'member', status: 'pending' },
  ];
  for (const member of agencyMembers) {
    await prisma.agencyMember.create({
      data: {
        agencyId: sathiCreators.id,
        userId: users[member.user].id,
        role: member.role,
        status: member.status,
      },
    });
  }
  await prisma.user.update({
    where: { id: rabin.id },
    data: { agencyId: sathiCreators.id, agencyRole: 'owner' },
  });
  await prisma.user.update({
    where: { id: users.kismat.id },
    data: { agencyId: sathiCreators.id, agencyRole: 'member' },
  });
  await prisma.user.update({
    where: { id: users.nirajan.id },
    data: { agencyId: sathiCreators.id, agencyRole: 'member' },
  });

  const himalayan = await prisma.agency.create({
    data: {
      name: 'Himalayan Media',
      description: 'Full-service creator agency. Campaigns, production and talent management.',
      logo: '/media/seed/mountains.jpg',
      ownerId: users.chandra.id,
      verified: true,
      points: 1200,
      membersCount: 3,
      createdAt: daysAgo(120),
    },
  });
  await prisma.agencyMember.create({
    data: { agencyId: himalayan.id, userId: users.chandra.id, role: 'owner', status: 'completed' },
  });
  await prisma.agencyMember.create({
    data: { agencyId: himalayan.id, userId: users.anisha.id, role: 'member', status: 'completed' },
  });
  await prisma.agencyMember.create({
    data: { agencyId: himalayan.id, userId: users.maya.id, role: 'member', status: 'pending' },
  });
  await prisma.user.update({
    where: { id: users.chandra.id },
    data: { agencyId: himalayan.id, agencyRole: 'owner' },
  });
  await prisma.user.update({
    where: { id: users.anisha.id },
    data: { agencyId: himalayan.id, agencyRole: 'member' },
  });

  await prisma.agency.create({
    data: {
      name: 'Kathmandu Collective',
      description: 'Photographers and filmmakers documenting the valley, one frame at a time.',
      logo: '/media/seed/kathmandu.jpg',
      ownerId: users.anisha.id,
      verified: false,
      points: 340,
      membersCount: 1,
      createdAt: daysAgo(45),
    },
  });

  // Agency task claims for this week
  const currentWeek = weekStart();
  const claimedTasks = ['shorts2', 'video1', 'gifting100', 'gifted100'];
  for (const taskKey of claimedTasks) {
    await prisma.agencyTaskClaim.create({
      data: { userId: rabin.id, taskKey, weekStart: currentWeek, points: 2 },
    });
  }

  // ─── Monetization ────────────────────────────────────────────────────────
  await prisma.monetizationApplication.create({
    data: {
      userId: rabin.id,
      tier: 'professional',
      status: 'approved',
      note: 'Verified creator with a consistent publishing history.',
      createdAt: daysAgo(60),
    },
  });

  // ─── Gifts ───────────────────────────────────────────────────────────────
  const giftSeeds = [
    { key: 'maya', name: 'Maya', emoji: '❤️', price: 5, order: 1 },
    { key: 'gulab', name: 'Gulab', emoji: '🌹', price: 10, order: 2 },
    { key: 'cha', name: 'Cha', emoji: '☕', price: 20, order: 3 },
    { key: 'sanchai', name: 'Sanchai', emoji: '🫶', price: 5, order: 4 },
    { key: 'chumma', name: 'Chumma', emoji: '😘', price: 50, order: 5 },
    { key: 'custom', name: 'Custom gift', emoji: '🎁', price: 10, order: 6 },
    { key: 'dalbhat', name: 'Dalbhat', emoji: '🍛', price: 120, order: 7 },
    { key: 'momo', name: 'Momo', emoji: '🥟', price: 160, order: 8 },
    { key: 'chauchau', name: 'Chauchau', emoji: '🍜', price: 80, order: 9 },
    { key: 'roti', name: 'Roti', emoji: '🫓', price: 100, order: 10 },
  ];
  const gifts: Record<string, any> = {};
  for (const gift of giftSeeds) {
    gifts[gift.key] = await prisma.gift.create({ data: gift });
  }

  const giftTxSeeds = [
    { gift: 'momo', sender: 'kismat', receiver: 'rabin', coins: 160, postId: posts[0].id, hours: 2 },
    { gift: 'cha', sender: 'prince', receiver: 'rabin', coins: 20, postId: posts[3].id, hours: 3 },
    { gift: 'gulab', sender: 'anisha', receiver: 'rabin', coins: 10, postId: posts[0].id, hours: 26 },
    { gift: 'dalbhat', sender: 'sita', receiver: 'rabin', coins: 120, postId: posts[5].id, hours: 30 },
    { gift: 'dalbhat', sender: 'rabin', receiver: 'nirajan', coins: 120, hours: 5 },
    { gift: 'cha', sender: 'rabin', receiver: 'kismat', coins: 20, hours: 8 },
    { gift: 'maya', sender: 'rabin', receiver: 'prince', coins: 10, hours: 9 },
    { gift: 'gulab', sender: 'rabin', receiver: 'sita', coins: 10, hours: 12 },
    { gift: 'momo', sender: 'nirajan', receiver: 'kismat', coins: 160, hours: 15 },
    { gift: 'chauchau', sender: 'kismat', receiver: 'nirajan', coins: 80, hours: 18 },
  ];
  for (const tx of giftTxSeeds) {
    await prisma.giftTransaction.create({
      data: {
        giftId: gifts[tx.gift].id,
        senderId: users[tx.sender].id,
        receiverId: users[tx.receiver].id,
        postId: tx.postId,
        coins: tx.coins,
        createdAt: hoursAgo(tx.hours),
      },
    });
  }

  // ─── Wallet & coins ──────────────────────────────────────────────────────
  const walletSeeds = [
    { type: 'video', title: 'Video earnings — June', amount: 800, status: 'completed', days: 12 },
    { type: 'membership', title: 'Membership — Anisha Karki', amount: 300, status: 'completed', days: 5 },
    { type: 'tip', title: 'Tip from Prince', amount: 200, status: 'completed', days: 3 },
    { type: 'gift', title: 'Gift from @kismat', amount: 112, status: 'completed', hours: 2 },
    { type: 'gift', title: 'Gift from @prince', amount: 14, status: 'completed', hours: 3 },
    { type: 'gift', title: 'Gift from @anisha', amount: 7, status: 'completed', hours: 26 },
    { type: 'gift', title: 'Gift from @sita', amount: 84, status: 'completed', hours: 30 },
    { type: 'withdrawal', title: 'Withdrawal to bank account', amount: -1500, status: 'completed', days: 10 },
    { type: 'video', title: 'Video earnings — May', amount: 980, status: 'completed', days: 40 },
    { type: 'membership', title: 'Membership — Kismat Oli', amount: 300, status: 'completed', days: 25 },
  ];
  for (const wallet of walletSeeds) {
    await prisma.walletTransaction.create({
      data: {
        userId: rabin.id,
        type: wallet.type,
        title: wallet.title,
        amount: wallet.amount,
        status: wallet.status,
        createdAt: wallet.hours ? hoursAgo(wallet.hours) : daysAgo(wallet.days || 1),
      },
    });
  }
  await prisma.withdrawal.create({
    data: {
      userId: rabin.id,
      amount: 1500,
      status: 'completed',
      method: 'bank',
      account: 'Nabil Bank · 0123456789012',
      createdAt: daysAgo(10),
    },
  });

  await prisma.coinTransaction.createMany({
    data: [
      { userId: rabin.id, amount: 1200, type: 'recharge', note: 'Received 1,200 coins from a money loader', createdAt: daysAgo(15) },
      { userId: rabin.id, amount: -160, type: 'gift_sent', note: 'Sent Momo to @nirajan', createdAt: hoursAgo(5) },
      { userId: rabin.id, amount: -20, type: 'gift_sent', note: 'Sent Cha to @kismat', createdAt: hoursAgo(8) },
      { userId: rabin.id, amount: -10, type: 'gift_sent', note: 'Sent Maya to @prince', createdAt: hoursAgo(9) },
      { userId: rabin.id, amount: -10, type: 'gift_sent', note: 'Sent Gulab to @sita', createdAt: hoursAgo(12) },
    ],
  });

  // ─── Marketplace ─────────────────────────────────────────────────────────
  const productSeeds = [
    { seller: 'prince', title: 'Sony Alpha A6400 camera', description: 'Barely used mirrorless camera with 16–50mm kit lens. 8,400 shutter count. Includes two batteries and a bag.', price: 95000, category: 'Electronics', condition: 'Like new', image: '/media/seed/camera.jpg', location: 'Pokhara' },
    { seller: 'tej', title: 'Nike Air Zoom Pegasus 40', description: 'Size 42. Worn twice, too small for me. Original box included.', price: 12500, category: 'Sports', condition: 'Like new', image: '/media/seed/shoes.jpg', location: 'Pokhara' },
    { seller: 'kismat', title: 'Apple Watch SE (2nd gen)', description: '44mm GPS model. Battery health 96%. Comes with charger and extra band.', price: 32000, category: 'Electronics', condition: 'Used', image: '/media/seed/watch.jpg', location: 'Kathmandu' },
    { seller: 'maya', title: 'Handwoven Dhaka topi', description: 'Traditional Dhaka topi, handwoven in Bhaktapur. One size. A perfect Dashain gift.', price: 2500, category: 'Fashion', condition: 'New', image: '/media/seed/store.jpg', location: 'Bhaktapur' },
    { seller: 'nirajan', title: 'Solid wood study desk', description: '1.2m walnut-finish desk with two drawers. Pickup from Lalitpur only.', price: 8000, category: 'Home & Living', condition: 'Used', image: '/media/seed/chair.jpg', location: 'Lalitpur' },
    { seller: 'prince', title: 'Business book bundle (5)', description: 'Zero to One, Atomic Habits, Deep Work, The Lean Startup, and Shoe Dog. Great condition.', price: 1800, category: 'Books', condition: 'Used', image: '/media/seed/books.jpg', location: 'Kathmandu' },
    { seller: 'tej', title: 'Adjustable dumbbells 20kg', description: 'Pair of adjustable dumbbells with plates. Selling because I am moving.', price: 6500, category: 'Sports', condition: 'Used', image: '/media/seed/gym.jpg', location: 'Pokhara' },
    { seller: 'bishal', title: 'Sony 50mm f/1.8 lens', description: 'E-mount prime lens. Sharp, fast and perfect for portraits. Minor cosmetic wear.', price: 18000, category: 'Electronics', condition: 'Used', image: '/media/seed/camera.jpg', location: 'Chitwan' },
  ];
  for (const [index, product] of productSeeds.entries()) {
    await prisma.product.create({
      data: {
        sellerId: users[product.seller].id,
        title: product.title,
        description: product.description,
        price: product.price,
        priceCoins: Math.max(1, Math.round(product.price / 1.2)),
        category: product.category,
        condition: product.condition,
        image: product.image,
        location: product.location,
        createdAt: daysAgo(index + 1),
      },
    });
  }

  // ─── Conversations ───────────────────────────────────────────────────────
  async function createConversation(options: {
    type: string;
    title?: string;
    avatar?: string;
    memberKeys: string[];
    messages: { sender: string; content: string; minutesAgo: number }[];
  }) {
    const conversation = await prisma.conversation.create({
      data: {
        type: options.type,
        title: options.title,
        avatar: options.avatar,
        members: { create: options.memberKeys.map((key) => ({ userId: users[key].id })) },
        createdAt: hoursAgo(48),
      },
    });
    for (const message of options.messages) {
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderId: users[message.sender].id,
          content: message.content,
          createdAt: minutesAgo(message.minutesAgo),
          readAt: message.minutesAgo > 200 ? minutesAgo(message.minutesAgo - 5) : null,
        },
      });
    }
    const last = options.messages[options.messages.length - 1];
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessage: last?.content || 'Say hi 👋',
        lastMessageAt: last ? minutesAgo(last.minutesAgo) : hoursAgo(2),
      },
    });
    return conversation;
  }

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'nirajan'],
    messages: [
      { sender: 'nirajan', content: 'Good Morning Dude', minutesAgo: 90 },
      { sender: 'nirajan', content: 'Whats going on', minutesAgo: 89 },
      { sender: 'rabin', content: 'Yes good morning', minutesAgo: 85 },
      { sender: 'rabin', content: 'Just doing my projects', minutesAgo: 84 },
      { sender: 'nirajan', content: 'Ohh god', minutesAgo: 80 },
      { sender: 'nirajan', content: 'I am still using Sathi', minutesAgo: 79 },
      { sender: 'nirajan', content: 'what a joke', minutesAgo: 78 },
      { sender: 'nirajan', content: 'Its too disgusting', minutesAgo: 77 },
      { sender: 'rabin', content: 'Its not a joke i am still using sathi its was too good and how you doing this way fast dont forget to sent to me', minutesAgo: 70 },
      { sender: 'nirajan', content: 'what a joke', minutesAgo: 68 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'kismat'],
    messages: [
      { sender: 'kismat', content: 'Hey when you are comming', minutesAgo: 220 },
      { sender: 'rabin', content: 'Around 6 — stuck in traffic at Kalanki 😅', minutesAgo: 200 },
      { sender: 'kismat', content: 'No rush. Chiya is ready ☕', minutesAgo: 195 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'chandra'],
    messages: [
      { sender: 'chandra', content: 'Lets compete together', minutesAgo: 400 },
      { sender: 'rabin', content: 'I am in. Let’s plan the campaign this week.', minutesAgo: 390 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'prince'],
    messages: [
      { sender: 'prince', content: 'Come on', minutesAgo: 300 },
      { sender: 'rabin', content: 'On my way 🏃', minutesAgo: 280 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'tej'],
    messages: [
      { sender: 'tej', content: 'I am okay', minutesAgo: 500 },
      { sender: 'tej', content: 'Futsal tomorrow?', minutesAgo: 40 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'sita'],
    messages: [
      { sender: 'sita', content: 'Should you done projects ??', minutesAgo: 30 },
      { sender: 'sita', content: 'I have a brand shoot next week — want to edit it?', minutesAgo: 12 },
    ],
  });

  await createConversation({
    type: 'community',
    title: 'Sathi Community',
    avatar: '/media/seed/team.jpg',
    memberKeys: ['rabin', 'kismat', 'nirajan', 'prince', 'sita', 'anisha', 'maya', 'bishal', 'tej', 'chandra', 'demo'],
    messages: [
      { sender: 'demo', content: 'Welcome to the Sathi Community! 👋 Introduce yourself and share what you create.', minutesAgo: 1440 },
      { sender: 'kismat', content: 'Rider and storyteller from Kathmandu 🏍️', minutesAgo: 1400 },
      { sender: 'sita', content: 'Brand designer here. Happy to give feedback on portfolios!', minutesAgo: 1380 },
      { sender: 'rabin', content: 'Let’s build something great together 🇳🇵', minutesAgo: 1200 },
      { sender: 'demo', content: 'Community guidelines are in Help & About. Be kind, be original.', minutesAgo: 600 },
    ],
  });

  await createConversation({
    type: 'direct',
    memberKeys: ['rabin', 'demo'],
    messages: [
      { sender: 'demo', content: 'Hi Rabin! I’m the Sathi support team. How can we help today?', minutesAgo: 60 },
      { sender: 'rabin', content: 'Hi! Testing the new coin top-up — looks good so far.', minutesAgo: 50 },
      { sender: 'demo', content: 'Great. Buy coins from an approved money loader with cash.', minutesAgo: 45 },
    ],
  });

  // ─── Notifications ───────────────────────────────────────────────────────
  const notificationSeeds = [
    { actor: 'kismat', type: 'like', text: 'liked your post', link: `/post/${posts[0].id}`, minutes: 10, read: false },
    { actor: 'anisha', type: 'follow', text: 'started following you', link: '/u/anisha', minutes: 30, read: false },
    { actor: 'prince', type: 'gift', text: 'sent you a Cha ☕', link: `/post/${posts[3].id}`, minutes: 60, read: false },
    { actor: 'sita', type: 'comment', text: 'commented on your post', link: `/post/${posts[0].id}`, minutes: 95, read: false },
    { actor: null, type: 'challenge', text: 'New challenge unlocked: 7-day creator sprint', link: '/monetization', minutes: 180, read: false },
    { actor: 'sita', type: 'friend_request', text: 'sent you a friend request', link: '/friends', minutes: 300, read: false },
    { actor: 'nirajan', type: 'like', text: 'liked your post', link: `/post/${posts[5].id}`, minutes: 1500, read: true },
    { actor: 'anisha', type: 'friend_request', text: 'sent you a friend request', link: '/friends', minutes: 1600, read: true },
    { actor: null, type: 'verification', text: 'Your profile verification is active.', link: '/settings/verification', minutes: 2000, read: true },
    { actor: 'demo', type: 'system', text: 'Welcome to Sathi. Complete your profile to get started.', link: '/settings/edit', minutes: 4000, read: true },
  ];
  for (const notification of notificationSeeds) {
    await prisma.notification.create({
      data: {
        userId: rabin.id,
        actorId: notification.actor ? users[notification.actor].id : null,
        type: notification.type,
        text: notification.text,
        link: notification.link,
        read: notification.read,
        createdAt: minutesAgo(notification.minutes),
      },
    });
  }

  // ─── Money loaders ──────────────────────────────────────────────────────
  await prisma.loaderOrder.createMany({
    data: [
      {
        loaderId: rabin.id,
        coins: 5000,
        amountNpr: 5000,
        status: 'delivered',
        note: 'Opening stock',
        createdAt: daysAgo(20),
      },
      {
        loaderId: rabin.id,
        coins: 2000,
        amountNpr: 2000,
        status: 'paid',
        note: 'Restock order',
        createdAt: daysAgo(5),
      },
    ],
  });

  await prisma.coinSale.createMany({
    data: [
      {
        loaderId: rabin.id,
        buyerId: users.kismat.id,
        coins: 500,
        amountNpr: 600,
        status: 'completed',
        note: 'Cash at store',
        createdAt: daysAgo(3),
      },
      {
        loaderId: rabin.id,
        buyerId: users.sita.id,
        coins: 1000,
        amountNpr: 1200,
        status: 'completed',
        note: 'Bank transfer',
        createdAt: daysAgo(2),
      },
      {
        loaderId: rabin.id,
        buyerId: users.prince.id,
        coins: 200,
        amountNpr: 240,
        status: 'pending',
        note: 'Paying tomorrow',
        createdAt: hoursAgo(6),
      },
    ],
  });

  await prisma.loaderSettlement.create({
    data: {
      loaderId: rabin.id,
      direction: 'loader_to_owner',
      amountNpr: 5000,
      note: 'Opening stock settlement',
      createdAt: daysAgo(18),
    },
  });

  // ─── Admin demo notifications ────────────────────────────────────────────
  await prisma.notification.create({
    data: {
      userId: users.demo.id,
      actorId: users.sita.id,
      type: 'monetization',
      text: 'submitted a monetization application',
      link: '/admin',
      read: false,
      createdAt: hoursAgo(6),
    },
  });
  await prisma.monetizationApplication.create({
    data: {
      userId: users.sita.id,
      tier: 'rising',
      status: 'pending',
      note: 'Brand designer with a growing audience.',
      createdAt: hoursAgo(6),
    },
  });

  const counts = await Promise.all([
    prisma.user.count(),
    prisma.post.count(),
    prisma.gift.count(),
    prisma.job.count(),
    prisma.gig.count(),
    prisma.product.count(),
  ]);
  console.log('Seed complete:', {
    users: counts[0],
    posts: counts[1],
    gifts: counts[2],
    jobs: counts[3],
    gigs: counts[4],
    products: counts[5],
  });
  console.log('\nStarter logins (save these now, they are not stored in the repo)');
  console.log(`  Creator : rabin@sathi.app / ${starterPassword}`);
  console.log(`  Admin   : admin@sathi.app / ${adminPassword}`);
  console.log(`  Member  : sita@sathi.app / ${starterPassword}`);
  console.log('\nRabins posts for agency tasks:', rabinPosts.length);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
