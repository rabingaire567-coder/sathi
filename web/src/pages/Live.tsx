import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  RoomEvent,
  Room as LiveKitRoom,
  Track,
  createLocalVideoTrack,
  type LocalTrackPublication,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import {
  ArrowLeft,
  Camera,
  CameraOff,
  Copy,
  Eye,
  Mic,
  MicOff,
  Radio,
  Send,
  SwitchCamera,
  Users,
  ShieldAlert,
  X,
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
  Spinner,
  VerifiedBadge,
} from '../components/ui';
import {
  useEndLive,
  useJoinLive,
  useLiveEligibility,
  useLiveRoom,
  useLiveRooms,
  useStartLive,
} from '../lib/queries';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import { cn, timeAgo } from '../lib/utils';

const CHAT_TOPIC = 'sathi-live-chat';

interface ChatLine {
  id: string;
  name: string;
  text: string;
  self?: boolean;
  at: number;
}

function viewersLabel(count: number) {
  const viewers = Math.max(0, count - 1);
  return `${viewers} ${viewers === 1 ? 'viewer' : 'viewers'}`;
}

function formatClock(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hours, minutes, secs]
    .filter((_, index) => hours > 0 || index > 0)
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

/* ── Live directory ───────────────────────────────────────────────────── */

export function Live() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const { data, isLoading } = useLiveRooms();
  const eligibility = useLiveEligibility();
  const startLive = useStartLive();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const rooms = data?.rooms || [];
  const configured = data?.livekitConfigured !== false;
  const eligibilityKnown = Boolean(eligibility.data);
  const allowed = Boolean(eligibility.data?.allowed);
  const livekitReady = eligibility.data ? eligibility.data.livekitConfigured : configured;
  const canGoLive = configured && eligibilityKnown && allowed;
  const blockedReason = eligibility.data && !eligibility.data.allowed ? eligibility.data.reason : '';
  const myRoom = rooms.find((room) => room.isHost);

  const openGoLive = () => {
    if (!configured) {
      toast.error('Live video is not switched on for this server yet.');
      return;
    }
    if (eligibilityKnown && !allowed) {
      toast.error(blockedReason || 'Live is available for Rising Creator members.');
      return;
    }
    setOpen(true);
  };

  const goLive = async () => {
    const trimmed = title.trim();
    if (trimmed.length < 3) {
      toast.error('Give your live a short title first.');
      return;
    }
    try {
      const result = await startLive.mutateAsync(trimmed);
      setOpen(false);
      navigate(`/live/${result.room.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Sathi Live"
        subtitle="Go live with your audience, in real time."
        action={
          <Button size="sm" icon={<Radio size={15} />} onClick={openGoLive} disabled={!livekitReady}>
            Go live
          </Button>
        }
      />

      <GlassCard strong className="overflow-hidden">
        <div className="relative flex flex-col justify-between gap-4 bg-gradient-to-br from-[#3e916a] via-[#1f6b4a] to-[#0b2318] p-5 sm:flex-row sm:items-center">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_25%,#ffd27d_0,transparent_38%),radial-gradient(circle_at_80%_70%,#ff6b6b_0,transparent_34%)]" />
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-widest text-white backdrop-blur">
              <span className={cn('h-1.5 w-1.5 rounded-full', configured ? 'live-dot bg-[#ff6b6b]' : 'bg-white/50')} />
              {configured ? 'Live' : 'Setting up'}
            </span>
            <h2 className="mt-2 font-display text-[1.45rem] font-extrabold leading-tight text-white">
              Your camera, your people.
            </h2>
            <p className="mt-1 max-w-sm text-[0.78rem] leading-snug text-white/75">
              Broadcast from your phone or laptop, chat with viewers and see everyone who joins as they
              arrive.
            </p>
          </div>
          <div className="relative flex flex-none flex-wrap gap-2">
            {myRoom ? (
              <Button variant="white" icon={<Radio size={15} />} onClick={() => navigate(`/live/${myRoom.id}`)}>
                Rejoin your live
              </Button>
            ) : (
              <Button
                variant="white"
                icon={<Radio size={15} />}
                onClick={openGoLive}
                disabled={!livekitReady}
              >
                Start a live
              </Button>
            )}
          </div>
        </div>
      </GlassCard>

      {!configured && (
        <InfoBanner tone="warning" className="mt-3">
          Live video is not configured on this server yet. Add the LiveKit keys to enable broadcasts.
        </InfoBanner>
      )}

      {eligibility.data && !eligibility.data.allowed && (
        <GlassCard className="mt-3 border-[#e0a51c]/35 p-3.5">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#e0a51c]/18 text-[#8a5a00]">
              <ShieldAlert size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.82rem] font-bold">Live opens for Rising Creator members</p>
              <p className="mt-0.5 text-[0.7rem] leading-snug text-[var(--ink-muted)]">
                {eligibility.data.reason ||
                  'Apply for creator monetization, or ask Sathi support to unlock your Live.'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link to="/monetization" className="btn btn-primary !px-3 !py-1.5 !text-[0.7rem]">
                  Apply for Rising Creator
                </Link>
                <Link to="/help" className="btn btn-soft !px-3 !py-1.5 !text-[0.7rem]">
                  Contact support
                </Link>
              </div>
            </div>
          </div>
        </GlassCard>
      )}

      {eligibility.data?.allowed && eligibility.data.liveUnlocked && (
        <InfoBanner tone="success" className="mt-3">
          <span className="font-semibold">Live has been unlocked for your account by Sathi.</span>
        </InfoBanner>
      )}

      <div className="mb-2 mt-5 flex items-center justify-between">
        <h2 className="section-title text-[1.05rem]">Live now</h2>
        <span className="text-[0.7rem] font-semibold text-[var(--ink-muted)]">
          {rooms.length ? `${rooms.length} ${rooms.length === 1 ? 'broadcast' : 'broadcasts'}` : 'Waiting for hosts'}
        </span>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : rooms.length === 0 ? (
        <EmptyState
          icon={<Radio size={24} />}
          title="No one is live right now"
          description={
            canGoLive
              ? 'Be the first one on air — tap Go live, give your room a title and start broadcasting.'
              : 'Check back soon for broadcasts from Rising Creator hosts across Nepal.'
          }
          action={
            canGoLive ? (
              <Button size="sm" icon={<Radio size={15} />} onClick={openGoLive}>
                Go live
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {rooms.map((room) => (
            <Link
              key={room.id}
              to={`/live/${room.id}`}
              className="glass group overflow-hidden rounded-[22px] transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <div className="relative flex h-32 items-center justify-center bg-gradient-to-br from-[#2e7a57] via-[#1a5a3d] to-[#0b2318]">
                <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_30%_20%,#ffd27d_0,transparent_40%),radial-gradient(circle_at_75%_75%,#a14fd0_0,transparent_35%)]" />
                <Avatar
                  src={room.host.avatar}
                  name={room.host.name}
                  size="2xl"
                  ring
                  className="relative"
                />
                <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-[#ff4d4d] px-2 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-widest text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" /> Live
                </span>
                <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[0.6rem] font-bold text-white backdrop-blur">
                  <Eye size={11} /> {Math.max(0, room.viewerCount - 1)}
                </span>
                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/35 px-2 py-0.5 text-[0.58rem] font-bold text-white/90 backdrop-blur">
                  {timeAgo(room.startedAt)}
                </span>
              </div>
              <div className="p-3">
                <p className="truncate text-[0.86rem] font-bold text-[var(--ink)]">{room.title}</p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-[0.7rem] text-[var(--ink-muted)]">
                  {room.host.name}
                  {room.host.verified && <VerifiedBadge />}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      <GlassCard className="mt-5 p-4">
        <h2 className="section-title text-[1rem]">How Live works</h2>
        <div className="mt-2 space-y-2 text-[0.78rem] leading-snug text-[var(--ink-soft)]">
          {[
            'Your camera and microphone stream straight from your device — nothing is uploaded as a video file.',
            'Anyone signed in to Sathi can join your room, watch and chat while you are on air.',
            'Hosts can end the broadcast at any time; viewers drop back to this page automatically.',
          ].map((line) => (
            <p key={line} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-[#2f8b5e]" /> {line}
            </p>
          ))}
        </div>
      </GlassCard>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Start a live"
        description={`You are broadcasting as ${user?.name || 'yourself'}. Give the room a title people will tap.`}
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" full onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              full
              icon={<Radio size={15} />}
              loading={startLive.isPending}
              onClick={goLive}
              disabled={!configured}
            >
              Go live
            </Button>
          </div>
        }
      >
        <Field label="Live title" hint="Up to 80 characters. Keep it short and clear.">
          <input
            className="input"
            value={title}
            maxLength={80}
            placeholder="Evening chai chat from Pokhara"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#0b2318]/6 px-3 py-2.5 text-[0.72rem] leading-snug text-[var(--ink-soft)]">
          <Camera size={15} className="mt-0.5 flex-none" />
          <span>
            Sathi will ask for camera and microphone access when the room opens. You can switch either
            one off during the broadcast.
          </span>
        </div>
      </Modal>
    </div>
  );
}

/* ── Live room ────────────────────────────────────────────────────────── */

type StageState = 'connecting' | 'live' | 'ended' | 'failed';

export function LiveRoomPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const { data, isLoading, error } = useLiveRoom(id);
  const joinLive = useJoinLive();
  const endLive = useEndLive();

  const roomRef = useRef<LiveKitRoom | null>(null);
  const joinedRef = useRef(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const audioElsRef = useRef<HTMLMediaElement[]>([]);
  const facingRef = useRef<'user' | 'environment'>('user');
  const endedRef = useRef(false);

  const [stage, setStage] = useState<StageState>('connecting');
  const [failure, setFailure] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [participants, setParticipants] = useState(1);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);

  const roomInfo = data?.room;
  const startedAt = roomInfo?.startedAt;
  const livekitConfigured = data?.livekitConfigured !== false;

  /* Timer */
  useEffect(() => {
    if (!startedAt || stage !== 'live') return;
    const start = new Date(startedAt).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, stage]);

  /* Connect to the room */
  useEffect(() => {
    const room = roomInfo;
    if (!room) return;
    if (room.status !== 'live') {
      setStage('ended');
      return;
    }
    if (joinedRef.current) return;
    joinedRef.current = true;

    let cancelled = false;
    const lkRoom = new LiveKitRoom({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: { resolution: { width: 1280, height: 720 } },
    });
    roomRef.current = lkRoom;

    const addChat = (line: ChatLine) =>
      setChat((lines) => [...lines.slice(-120), line]);

    const attachLocal = (publication: LocalTrackPublication) => {
      const track = publication.track;
      if (!track || track.kind !== Track.Kind.Video) return;
      const element = localVideoRef.current;
      if (element) track.attach(element);
    };

    const onTrackSubscribed = (
      track: RemoteTrack,
      _publication: RemoteTrackPublication,
      participant: RemoteParticipant,
    ) => {
      if (track.kind === Track.Kind.Video) {
        const element = mainVideoRef.current;
        if (element) track.attach(element);
        setHasRemoteVideo(true);
      } else if (track.kind === Track.Kind.Audio) {
        const element = track.attach();
        audioElsRef.current.push(element);
      }
      if (participant.identity !== user?.id) {
        setParticipants(lkRoom.numParticipants);
      }
    };

    const onTrackUnsubscribed = (track: RemoteTrack) => {
      track.detach().forEach((element) => element.remove());
      if (track.kind === Track.Kind.Video) setHasRemoteVideo(false);
    };

    const onLocalTrackPublished = (publication: LocalTrackPublication) => {
      attachLocal(publication);
      setCamOn(Boolean(lkRoom.localParticipant.isCameraEnabled));
      setMicOn(Boolean(lkRoom.localParticipant.isMicrophoneEnabled));
    };

    const onDataReceived = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      if (topic && topic !== CHAT_TOPIC) return;
      try {
        const text = new TextDecoder().decode(payload);
        const parsed = JSON.parse(text) as { id?: string; name?: string; text?: string };
        if (!parsed.text) return;
        addChat({
          id: parsed.id || `${Date.now()}-${Math.random()}`,
          name: parsed.name || participant?.name || 'Viewer',
          text: String(parsed.text).slice(0, 240),
          at: Date.now(),
        });
      } catch {
        // Ignore malformed packets from other clients.
      }
    };

    const syncParticipants = () => setParticipants(lkRoom.numParticipants);
    const syncAudio = () => setAudioBlocked(!lkRoom.canPlaybackAudio);

    lkRoom
      .on(RoomEvent.TrackSubscribed, onTrackSubscribed)
      .on(RoomEvent.TrackUnsubscribed, onTrackUnsubscribed)
      .on(RoomEvent.LocalTrackPublished, onLocalTrackPublished)
      .on(RoomEvent.ParticipantConnected, syncParticipants)
      .on(RoomEvent.ParticipantDisconnected, syncParticipants)
      .on(RoomEvent.DataReceived, onDataReceived)
      .on(RoomEvent.AudioPlaybackStatusChanged, syncAudio)
      .on(RoomEvent.Disconnected, () => {
        if (!cancelled && !endedRef.current) setStage('ended');
      });

    (async () => {
      try {
        const info = await joinLive.mutateAsync(id);
        if (cancelled) return;
        setIsHost(info.isHost);
        await lkRoom.connect(info.url, info.token);
        if (cancelled) {
          lkRoom.disconnect();
          return;
        }
        setParticipants(lkRoom.numParticipants);
        setAudioBlocked(!lkRoom.canPlaybackAudio);
        setStage('live');

        if (info.isHost) {
          try {
            await lkRoom.localParticipant.setCameraEnabled(true);
          } catch {
            setCamOn(false);
            toast.error('Camera access was blocked. Allow camera permission to show video.');
          }
          try {
            await lkRoom.localParticipant.setMicrophoneEnabled(true);
          } catch {
            setMicOn(false);
            toast.error('Microphone access was blocked. Allow microphone permission to be heard.');
          }
        }
      } catch (connectError) {
        if (cancelled) return;
        setFailure((connectError as Error).message || 'Could not join this live.');
        setStage('failed');
      }
    })();

    return () => {
      cancelled = true;
      joinedRef.current = false;
      lkRoom.disconnect();
      audioElsRef.current.forEach((element) => element.remove());
      audioElsRef.current = [];
      if (roomRef.current === lkRoom) roomRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomInfo?.id, roomInfo?.status, id]);

  const viewerCount = Math.max(0, participants - 1);

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !room.localParticipant.isMicrophoneEnabled;
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
    } catch {
      toast.error('Could not switch the microphone.');
    }
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !room.localParticipant.isCameraEnabled;
      await room.localParticipant.setCameraEnabled(next);
      setCamOn(next);
    } catch {
      toast.error('Could not switch the camera.');
    }
  };

  const flipCamera = async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
      if (publication?.track) {
        await room.localParticipant.unpublishTrack(publication.track, true);
      }
      const next = facingRef.current === 'user' ? 'environment' : 'user';
      facingRef.current = next;
      const track = await createLocalVideoTrack({ facingMode: next });
      await room.localParticipant.publishTrack(track);
      setCamOn(true);
    } catch {
      toast.error('Could not flip the camera on this device.');
    }
  };

  const startAudio = async () => {
    try {
      await roomRef.current?.startAudio();
      setAudioBlocked(false);
    } catch {
      toast.error('Tap again to enable sound.');
    }
  };

  const sendChat = async () => {
    const text = draft.trim();
    const room = roomRef.current;
    if (!text || !room) return;
    const packet = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: user?.name || 'Sathi user',
      text: text.slice(0, 240),
      at: Date.now(),
    };
    try {
      await room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(packet)), {
        reliable: true,
        topic: CHAT_TOPIC,
      });
    } catch {
      // The message still shows locally; LiveKit retries reliable packets.
    }
    setChat((lines) => [
      ...lines.slice(-120),
      { id: packet.id, name: packet.name, text: packet.text, at: packet.at, self: true },
    ]);
    setDraft('');
  };

  const leave = () => {
    roomRef.current?.disconnect();
    navigate('/live');
  };

  const endBroadcast = async () => {
    setEnding(true);
    endedRef.current = true;
    try {
      await endLive.mutateAsync(id);
    } catch {
      // The room may already be gone; leaving is still the right action.
    }
    roomRef.current?.disconnect();
    setEnding(false);
    navigate('/live', { replace: true });
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/live/${id}`;
    try {
      if (navigator.share && /android|iphone|ipad/i.test(navigator.userAgent)) {
        await navigator.share({ title: roomInfo?.title || 'Sathi Live', url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Live link copied.');
      }
    } catch {
      // Sharing was cancelled.
    }
  };

  const header = (
    <PageHeader
      title={roomInfo?.title || 'Sathi Live'}
      subtitle={roomInfo ? `${roomInfo.host.name} · started ${timeAgo(roomInfo.startedAt)}` : undefined}
      back
      onBack={leave}
      action={
        <button onClick={copyLink} className="icon-btn h-9 w-9" aria-label="Share live">
          <Copy size={16} />
        </button>
      }
    />
  );

  if (isLoading) {
    return (
      <div>
        {header}
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </div>
    );
  }

  if (error || !roomInfo) {
    return (
      <div>
        {header}
        <EmptyState
          icon={<Radio size={24} />}
          title="This live is not available"
          description={(error as Error)?.message || 'The broadcast may have ended or the link is wrong.'}
          action={
            <Link to="/live" className="btn btn-primary">
              <ArrowLeft size={15} /> All live rooms
            </Link>
          }
        />
      </div>
    );
  }

  if (!livekitConfigured) {
    return (
      <div>
        {header}
        <InfoBanner tone="warning">
          Live video has not been switched on for this server yet. Ask an admin to add the LiveKit
          credentials.
        </InfoBanner>
      </div>
    );
  }

  if (stage === 'ended' || stage === 'failed') {
    return (
      <div>
        {header}
        <EmptyState
          icon={<Radio size={24} />}
          title={stage === 'ended' ? 'This live has ended' : 'Could not join the live'}
          description={
            stage === 'ended'
              ? 'The host stopped broadcasting. Catch the next one from the Live page.'
              : failure || 'Check your connection and try again.'
          }
          action={
            <div className="flex gap-2">
              {stage === 'failed' && (
                <Button
                  variant="soft"
                  onClick={() => {
                    setFailure('');
                    setStage('connecting');
                    joinedRef.current = false;
                    // Re-running the effect needs a fresh mount of the data; reload is the clean path.
                    window.location.reload();
                  }}
                >
                  Try again
                </Button>
              )}
              <Link to="/live" className="btn btn-primary">
                <ArrowLeft size={15} /> All live rooms
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      {header}

      <div className="relative overflow-hidden rounded-[26px] bg-black shadow-[0_18px_50px_-18px_rgba(5,33,23,0.55)]">
        <div className="relative aspect-[9/13] w-full sm:aspect-video sm:max-h-[62vh]">
          {/* Viewer sees the host; the host sees a mirrored self-preview. */}
          <video
            ref={mainVideoRef}
            autoPlay
            playsInline
            className={cn('h-full w-full object-cover', isHost && 'hidden')}
          />
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className={cn('h-full w-full -scale-x-100 object-cover', !isHost && 'hidden')}
          />

          {stage === 'connecting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 text-white">
              <Spinner size={26} />
              <p className="text-xs font-semibold text-white/80">Connecting to the live room…</p>
            </div>
          )}

          {stage === 'live' && !isHost && !hasRemoteVideo && (
            <div className="absolute inset-0 flex items-center justify-center text-white/70">
              <p className="text-xs">Waiting for the host to start the camera…</p>
            </div>
          )}

          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/60 to-transparent p-3">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 rounded-full bg-[#ff4d4d] px-2 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-widest text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white" /> Live
              </span>
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[0.6rem] font-bold tabular-nums text-white backdrop-blur">
                {formatClock(elapsed)}
              </span>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[0.62rem] font-bold text-white backdrop-blur">
              <Eye size={11} /> {viewerCount}
            </span>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-3 pb-3.5">
            <div className="flex items-center gap-2">
              <Avatar src={roomInfo.host.avatar} name={roomInfo.host.name} size="sm" verified={roomInfo.host.verified} />
              <div className="min-w-0">
                <p className="truncate text-[0.76rem] font-bold text-white">{roomInfo.host.name}</p>
                <p className="flex items-center gap-1 text-[0.62rem] text-white/70">
                  <Users size={10} /> {viewersLabel(participants)}
                </p>
              </div>
              {audioBlocked && !isHost && (
                <button
                  onClick={startAudio}
                  className="ml-auto rounded-full bg-white/15 px-2.5 py-1 text-[0.62rem] font-bold text-white backdrop-blur"
                >
                  Tap for sound
                </button>
              )}
            </div>

            {isHost && (
              <div className="mt-3 flex items-center justify-center gap-2">
                <button
                  onClick={toggleMic}
                  aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full text-white backdrop-blur transition',
                    micOn ? 'bg-white/18 hover:bg-white/25' : 'bg-[#ff4d4d]',
                  )}
                >
                  {micOn ? <Mic size={18} /> : <MicOff size={18} />}
                </button>
                <button
                  onClick={toggleCam}
                  aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-full text-white backdrop-blur transition',
                    camOn ? 'bg-white/18 hover:bg-white/25' : 'bg-[#ff4d4d]',
                  )}
                >
                  {camOn ? <Camera size={18} /> : <CameraOff size={18} />}
                </button>
                <button
                  onClick={flipCamera}
                  aria-label="Flip camera"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/25"
                >
                  <SwitchCamera size={18} />
                </button>
                <Button
                  variant="danger"
                  size="sm"
                  className="h-11 rounded-full px-4"
                  onClick={() => setConfirmEnd(true)}
                  loading={ending}
                >
                  End
                </Button>
              </div>
            )}

            {!isHost && (
              <div className="mt-3 flex items-center justify-center">
                <button
                  onClick={leave}
                  className="rounded-full bg-white/15 px-4 py-1.5 text-[0.7rem] font-bold text-white backdrop-blur transition hover:bg-white/25"
                >
                  Leave live
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <GlassCard strong className="mt-3 flex h-[42vh] min-h-[260px] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#0b2318]/8 px-3.5 py-2.5">
          <p className="text-[0.78rem] font-bold">Live chat</p>
          <span className="flex items-center gap-1 text-[0.64rem] font-semibold text-[var(--ink-muted)]">
            <Users size={12} /> {participants}
          </span>
        </div>
        <div className="thin-scroll flex-1 space-y-2 overflow-y-auto px-3.5 py-3">
          {chat.length === 0 ? (
            <p className="py-8 text-center text-[0.72rem] text-[var(--ink-muted)]">
              Say hello — messages here are live and disappear when the broadcast ends.
            </p>
          ) : (
            chat.map((line) => (
              <div key={line.id} className={cn('flex flex-col', line.self && 'items-end')}>
                <span className="text-[0.6rem] font-bold text-[var(--ink-muted)]">
                  {line.self ? 'You' : line.name}
                </span>
                <span
                  className={cn(
                    'mt-0.5 max-w-[85%] rounded-2xl px-2.5 py-1.5 text-[0.76rem] leading-snug',
                    line.self
                      ? 'rounded-br-md bg-[#2f8b5e] text-white'
                      : 'rounded-bl-md bg-[#0b2318]/7 text-[var(--ink)]',
                  )}
                >
                  {line.text}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-[#0b2318]/8 px-3 py-2.5">
          <input
            className="input flex-1"
            placeholder={stage === 'live' ? 'Write to the room…' : 'Chat opens when you are connected'}
            value={draft}
            maxLength={240}
            disabled={stage !== 'live'}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void sendChat();
              }
            }}
          />
          <button
            onClick={() => void sendChat()}
            aria-label="Send message"
            disabled={stage !== 'live' || !draft.trim()}
            className="icon-btn h-10 w-10 bg-[#2f8b5e] text-white disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </div>
      </GlassCard>

      <Modal
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        title="End this live?"
        description="Everyone watching will be disconnected. You can start a new live at any time."
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" full onClick={() => setConfirmEnd(false)}>
              Keep streaming
            </Button>
            <Button variant="danger" full loading={ending} onClick={endBroadcast}>
              End live
            </Button>
          </div>
        }
      >
        <div className="flex items-center gap-3 rounded-2xl bg-[#0b2318]/6 px-3 py-3">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#ff4d4d]/12 text-[#c22d2d]">
            <X size={18} />
          </span>
          <p className="text-[0.76rem] leading-snug text-[var(--ink-soft)]">
            {viewerCount} {viewerCount === 1 ? 'person is' : 'people are'} watching right now.
          </p>
        </div>
      </Modal>
    </div>
  );
}
