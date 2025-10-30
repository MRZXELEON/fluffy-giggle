import { db } from "~/server/db";
import { setRealtimeStore, upload } from "~/server/actions";

// Fixed in-code accounts (registration disabled)
const ACCOUNTS = [
  { login: "София", password: "40237", admin: false },
  { login: "степа", password: "04847849", admin: false },
  { login: "егор", password: "6687430", admin: false },
  { login: "леонид", password: "ораш864", admin: true },
  { login: "бабушка", password: "баб8901", admin: true },
  { login: "деда", password: "0987654321", admin: false },
] as const;

const GLOBAL_CHANNEL = "sportliga-global";
const CHAT_CHANNEL = "sportliga-chat";
const GALLERY_CHANNEL = "sportliga-gallery";
const POLL_CHANNEL = "sportliga-poll";
const COMP_CHANNEL = "sportliga-competition";

type GlobalStore = {
  activePollId?: string | null;
  bigScreen?: {
    mode: "pre" | "running" | "stopped";
    countdownTo?: string | null; // ISO string
    startedAt?: string | null; // ISO string
    competitionId?: string | null;
  };
  lastEventAt?: string; // ISO
};

// Helpers
function normalizeLogin(input: string) {
  return input.trim();
}
function isAdminLogin(login: string) {
  const acc = ACCOUNTS.find(
    (a) => normalizeLogin(a.login) === normalizeLogin(login),
  );
  return acc?.admin ?? false;
}
function isKnownLogin(login: string) {
  return ACCOUNTS.some(
    (a) => normalizeLogin(a.login) === normalizeLogin(login),
  );
}

// Auth-like endpoint (custom, no Adaptive auth)
export async function loginFixedAccount(input: {
  login: string;
  password: string;
}) {
  const { login, password } = input;
  const acc = ACCOUNTS.find(
    (a) =>
      normalizeLogin(a.login) === normalizeLogin(login) &&
      a.password === password,
  );
  if (!acc) {
    throw new Error("Неверные данные входа");
  }
  return { login: acc.login, isAdmin: acc.admin };
}

// Feed: posts (admin only)
export async function listPosts() {
  return await db.post.findMany({ orderBy: { createdAt: "desc" } });
}
export async function createPost(input: { text: string; actorLogin: string }) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут публиковать");
  const post = await db.post.create({
    data: { text: input.text, authorLogin: input.actorLogin },
  });
  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: { lastEventAt: new Date().toISOString() },
  });
  return post;
}

export async function deletePost(input: { id: string; actorLogin: string }) {
  const post = await db.post.findUnique({ where: { id: input.id } });
  if (!post) throw new Error("Пост не найден");
  const isAdmin = isAdminLogin(input.actorLogin);
  if (
    !isAdmin &&
    normalizeLogin(post.authorLogin) !== normalizeLogin(input.actorLogin)
  )
    throw new Error("Можно удалять только свои посты");
  await db.post.delete({ where: { id: input.id } });
  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: { lastEventAt: new Date().toISOString() },
  });
  return { ok: true };
}

// Polls
export async function getActivePoll() {
  const poll = await db.poll.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "desc" },
  });
  if (!poll) return null;
  const options = await db.pollOption.findMany({ where: { pollId: poll.id } });
  return { ...poll, options };
}

export async function getPollById(input: { pollId: string }) {
  const poll = await db.poll.findUnique({ where: { id: input.pollId } });
  if (!poll) return null;
  const options = await db.pollOption.findMany({ where: { pollId: poll.id } });
  return { ...poll, options };
}

export async function createPoll(input: {
  question: string;
  options: string[];
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут создавать опросы");
  if (input.options.length < 2)
    throw new Error("Необходимо минимум 2 варианта");

  // Deактивируем предыдущие
  await db.poll.updateMany({
    data: { isActive: false },
    where: { isActive: true },
  });

  const poll = await db.poll.create({
    data: { question: input.question, isActive: true },
  });

  await db.pollOption.createMany({
    data: input.options.map((text) => ({ text, pollId: poll.id })),
  });

  const active = await getPollById({ pollId: poll.id });

  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: { activePollId: poll.id, lastEventAt: new Date().toISOString() },
  });
  await setRealtimeStore({
    channelId: POLL_CHANNEL,
    data: { pollId: poll.id },
  });

  return active;
}

export async function deletePoll(input: {
  pollId: string;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Удалять опросы могут только администраторы");
  const poll = await db.poll.findUnique({ where: { id: input.pollId } });
  if (!poll) throw new Error("Опрос не найден");
  await db.pollVote.deleteMany({ where: { pollId: input.pollId } });
  await db.pollOption.deleteMany({ where: { pollId: input.pollId } });
  await db.poll.delete({ where: { id: input.pollId } });
  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: { activePollId: null, lastEventAt: new Date().toISOString() },
  });
  await setRealtimeStore({ channelId: POLL_CHANNEL, data: { pollId: null } });
  return { ok: true };
}

export async function votePoll(input: {
  pollId: string;
  optionId: string;
  voterLogin: string;
}) {
  if (!isKnownLogin(input.voterLogin))
    throw new Error("Неизвестный пользователь");

  const poll = await db.poll.findUnique({ where: { id: input.pollId } });
  if (!poll || !poll.isActive)
    throw new Error("Опрос не найден или не активен");

  // one vote per user
  const existing = await db.pollVote.findFirst({
    where: { pollId: input.pollId, voterLogin: input.voterLogin },
  });
  if (existing) throw new Error("Вы уже проголосовали");

  await db.pollVote.create({
    data: {
      pollId: input.pollId,
      optionId: input.optionId,
      voterLogin: input.voterLogin,
    },
  });

  // update denormalized count
  const count = await db.pollVote.count({
    where: { optionId: input.optionId },
  });
  await db.pollOption.update({
    where: { id: input.optionId },
    data: { votes: count },
  });

  await setRealtimeStore({
    channelId: POLL_CHANNEL,
    data: { pollId: input.pollId },
  });
  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: { lastEventAt: new Date().toISOString() },
  });

  return await getPollById({ pollId: input.pollId });
}

// Accounts helper
export async function listAccounts() {
  return [
    { login: "София", admin: false },
    { login: "степа", admin: false },
    { login: "егор", admin: false },
    { login: "леонид", admin: true },
    { login: "бабушка", admin: true },
    { login: "деда", admin: false },
  ] as { login: string; admin: boolean }[];
}

// Messenger (group chat)
export async function listMessages() {
  return await db.message.findMany({
    where: { isDirect: false },
    orderBy: { createdAt: "asc" },
  });
}
export async function sendMessage(input: { text: string; actorLogin: string }) {
  if (!isKnownLogin(input.actorLogin))
    throw new Error("Неизвестный пользователь");
  const msg = await db.message.create({
    data: { text: input.text, authorLogin: input.actorLogin, isDirect: false },
  });
  await setRealtimeStore({
    channelId: CHAT_CHANNEL,
    data: { bump: Date.now() },
  });
  return msg;
}

export async function deleteMessage(input: { id: string; actorLogin: string }) {
  const msg = await db.message.findUnique({ where: { id: input.id } });
  if (!msg) throw new Error("Сообщение не найдено");
  const isAdmin = isAdminLogin(input.actorLogin);
  if (
    !isAdmin &&
    normalizeLogin(msg.authorLogin) !== normalizeLogin(input.actorLogin)
  )
    throw new Error("Можно удалять только свои сообщения");
  await db.message.delete({ where: { id: input.id } });
  const channelId =
    msg.isDirect && msg.toLogin
      ? dmChannel(msg.authorLogin, msg.toLogin)
      : CHAT_CHANNEL;
  await setRealtimeStore({ channelId, data: { bump: Date.now() } });
  return { ok: true };
}

// Direct messages
function dmChannel(loginA: string, loginB: string) {
  const a = loginA.trim();
  const b = loginB.trim();
  const [x, y] = [a, b].sort((p, q) => p.localeCompare(q));
  return `sportliga-dm-${x}__${y}`;
}

export async function listDirectMessages(input: {
  peer: string;
  actorLogin: string;
}) {
  if (!isKnownLogin(input.actorLogin) || !isKnownLogin(input.peer))
    throw new Error("Неизвестный пользователь");
  return await db.message.findMany({
    where: {
      isDirect: true,
      OR: [
        { authorLogin: input.actorLogin, toLogin: input.peer },
        { authorLogin: input.peer, toLogin: input.actorLogin },
      ],
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function sendDirectMessage(input: {
  text: string;
  peer: string;
  actorLogin: string;
}) {
  if (!isKnownLogin(input.actorLogin) || !isKnownLogin(input.peer))
    throw new Error("Неизвестный пользователь");
  const msg = await db.message.create({
    data: {
      text: input.text,
      authorLogin: input.actorLogin,
      toLogin: input.peer,
      isDirect: true,
    },
  });
  await setRealtimeStore({
    channelId: dmChannel(input.actorLogin, input.peer),
    data: { bump: Date.now() },
  });
  return msg;
}

export async function sendVoiceMessage(input: {
  base64: string;
  mime?: string;
  peer?: string | null;
  actorLogin: string;
}) {
  if (!isKnownLogin(input.actorLogin))
    throw new Error("Неизвестный пользователь");
  const ext = input.mime?.includes("webm")
    ? "webm"
    : input.mime?.includes("wav")
      ? "wav"
      : "mp3";
  const fileName = `voice-${Date.now()}.${ext}`;
  const url = await upload({ bufferOrBase64: input.base64, fileName });
  const isDirect = !!input.peer;
  const msg = await db.message.create({
    data: {
      authorLogin: input.actorLogin,
      toLogin: input.peer ?? null,
      isDirect,
      audioUrl: url,
      text: "",
    },
  });
  const channelId =
    isDirect && input.peer
      ? dmChannel(input.actorLogin, input.peer)
      : CHAT_CHANNEL;
  await setRealtimeStore({ channelId, data: { bump: Date.now() } });
  return msg;
}

// Gallery (admin-only upload)
export async function listMedia() {
  return await db.mediaItem.findMany({ orderBy: { createdAt: "desc" } });
}
export async function addMedia(input: {
  base64: string;
  title?: string;
  mediaType: "image" | "video";
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Загружать медиа могут только администраторы");

  const fileName = `sportliga-media-${Date.now()}.${input.mediaType === "image" ? "png" : "mp4"}`;
  const url = await upload({ bufferOrBase64: input.base64, fileName });

  const item = await db.mediaItem.create({
    data: {
      url,
      mediaType: input.mediaType,
      title: input.title ?? null,
      authorLogin: input.actorLogin,
    },
  });
  await setRealtimeStore({
    channelId: GALLERY_CHANNEL,
    data: { bump: Date.now() },
  });
  return item;
}

export async function deleteMedia(input: { id: string; actorLogin: string }) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Удалять медиа могут только администраторы");
  try {
    await db.mediaItem.delete({ where: { id: input.id } });
  } catch {
    throw new Error("Медиа не найдено");
  }
  await setRealtimeStore({
    channelId: GALLERY_CHANNEL,
    data: { bump: Date.now() },
  });
  return { ok: true };
}

// Norms
export async function listAgeGroups() {
  const groups = await db.ageGroup.findMany({
    orderBy: { sortOrder: "asc" },
    include: { norms: true },
  });
  return groups;
}
export async function updateNorms(input: {
  ageGroupId: string;
  run100mSecTarget: number;
  longJumpCmTarget: number;
  pushUpsTarget: number;
  squatsTarget: number;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут изменять нормативы");
  const {
    ageGroupId,
    run100mSecTarget,
    longJumpCmTarget,
    pushUpsTarget,
    squatsTarget,
  } = input;
  const norm = await db.norm.upsert({
    where: { ageGroupId },
    create: {
      ageGroupId,
      run100mSecTarget,
      longJumpCmTarget,
      pushUpsTarget,
      squatsTarget,
    },
    update: { run100mSecTarget, longJumpCmTarget, pushUpsTarget, squatsTarget },
  });
  return norm;
}

// Competition helpers
async function computeParticipantScores(competitionId: string) {
  const comp = await db.competition.findUnique({
    where: { id: competitionId },
    include: {
      ageGroup: { include: { norms: true } },
      participants: { include: { results: true } },
    },
  });
  if (!comp || !comp.ageGroup.norms) return [];

  const n = comp.ageGroup.norms;

  function scoreRun(sec?: number | null) {
    if (sec == null) return 0;
    const ratio = n.run100mSecTarget / sec;
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }
  function scoreUp(actual?: number | null, target?: number) {
    if (actual == null) return 0;
    const ratio = (actual ?? 0) / (target ?? 1);
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }

  const rows = comp.participants.map((p) => {
    const r = p.results;
    const s100 = scoreRun(r?.time100mSec ?? null);
    const sjump = scoreUp(r?.longJumpCm ?? null, n.longJumpCmTarget);
    const spush = scoreUp(r?.pushUps ?? null, n.pushUpsTarget);
    const ssquat = scoreUp(r?.squats ?? null, n.squatsTarget);
    const total = s100 + sjump + spush + ssquat;
    return {
      participantId: p.id,
      name: p.name,
      scores: { s100, sjump, spush, ssquat, total },
      results: {
        time100mSec: r?.time100mSec ?? null,
        longJumpCm: r?.longJumpCm ?? null,
        pushUps: r?.pushUps ?? null,
        squats: r?.squats ?? null,
      },
    };
  });

  rows.sort((a, b) => b.scores.total - a.scores.total);
  return rows;
}

// Competitions
export async function listCompetitions() {
  return await db.competition.findMany({
    orderBy: { createdAt: "desc" },
    include: { ageGroup: true, participants: true },
  });
}

export async function createCompetition(input: {
  name: string;
  ageGroupId: string;
  participants: string[];
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут создавать соревнования");
  const comp = await db.competition.create({
    data: {
      name: input.name,
      ageGroupId: input.ageGroupId,
      status: "pre",
    },
  });

  if (input.participants.length) {
    await db.participant.createMany({
      data: input.participants.map((nm) => ({
        name: nm,
        competitionId: comp.id,
      })),
    });
  }

  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: { competitionId: comp.id, bump: Date.now() },
  });
  return await db.competition.findUnique({
    where: { id: comp.id },
    include: { participants: true, ageGroup: true },
  });
}

export async function getCompetition(input: { id: string }) {
  const comp = await db.competition.findUnique({
    where: { id: input.id },
    include: {
      participants: { include: { results: true } },
      ageGroup: { include: { norms: true } },
    },
  });
  if (!comp) return null;
  const table = await computeParticipantScores(comp.id);
  return { ...comp, table };
}

export async function upsertResult(input: {
  competitionId: string;
  participantId: string;
  actorLogin: string;
  time100mSec?: number | null;
  longJumpCm?: number | null;
  pushUps?: number | null;
  squats?: number | null;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут изменять результаты");

  const {
    competitionId,
    participantId,
    time100mSec,
    longJumpCm,
    pushUps,
    squats,
  } = input;
  const vals = { time100mSec, longJumpCm, pushUps, squats };

  const existing = await db.participantResult.findUnique({
    where: { participantId },
  });

  if (existing) {
    await db.participantResult.update({
      where: { participantId },
      data: { ...vals },
    });
  } else {
    await db.participantResult.create({
      data: { participantId, ...vals },
    });
  }
  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: { competitionId, bump: Date.now() },
  });
  return await getCompetition({ id: competitionId });
}

export async function startCompetition(input: {
  competitionId: string;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут управлять стартом");
  const now = new Date();
  await db.competition.update({
    where: { id: input.competitionId },
    data: { status: "running", startedAt: now },
  });

  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: {
      bigScreen: {
        mode: "running",
        startedAt: now.toISOString(),
        countdownTo: null,
        competitionId: input.competitionId,
      },
      lastEventAt: now.toISOString(),
    },
  });
  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: { competitionId: input.competitionId, started: true },
  });

  return await getCompetition({ id: input.competitionId });
}

export async function stopCompetition(input: {
  competitionId: string;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут останавливать");
  const now = new Date();
  await db.competition.update({
    where: { id: input.competitionId },
    data: { status: "stopped" },
  });

  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: {
      bigScreen: {
        mode: "stopped",
        startedAt: null,
        countdownTo: null,
        competitionId: input.competitionId,
      },
      lastEventAt: now.toISOString(),
    },
  });
  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: { competitionId: input.competitionId, stopped: true },
  });

  return await getCompetition({ id: input.competitionId });
}

export async function beginEventCountdown(input: {
  competitionId: string;
  seconds: number;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут начинать обратный отчёт");
  const target = new Date(Date.now() + Math.max(0, input.seconds) * 1000);
  await db.competition.update({
    where: { id: input.competitionId },
    data: { status: "pre" },
  });

  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: {
      bigScreen: {
        mode: "pre",
        countdownTo: target.toISOString(),
        startedAt: null,
        competitionId: input.competitionId,
      },
      lastEventAt: new Date().toISOString(),
    },
  });
  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: {
      competitionId: input.competitionId,
      countdownTo: target.toISOString(),
    },
  });
  return { ok: true, countdownTo: target.toISOString() };
}

export async function endCompetition(input: {
  competitionId: string;
  actorLogin: string;
}) {
  if (!isAdminLogin(input.actorLogin))
    throw new Error("Только администраторы могут завершать соревнования");
  const now = new Date();
  await db.competition.update({
    where: { id: input.competitionId },
    data: { status: "ended", endedAt: now },
  });

  await setRealtimeStore<GlobalStore>({
    channelId: GLOBAL_CHANNEL,
    data: {
      bigScreen: {
        mode: "stopped",
        startedAt: null,
        countdownTo: null,
        competitionId: input.competitionId,
      },
      lastEventAt: now.toISOString(),
    },
  });
  await setRealtimeStore({
    channelId: COMP_CHANNEL,
    data: { competitionId: input.competitionId, ended: true },
  });
  return await getCompetition({ id: input.competitionId });
}

// Seeding initial age groups and norms
export async function _seedInitialNorms() {
  const existing = await db.ageGroup.findMany();
  if (existing.length > 0) return { skipped: true };

  await db.ageGroup.createMany({
    data: [
      { name: "7–10", sortOrder: 1 },
      { name: "11–14", sortOrder: 2 },
      { name: "15+", sortOrder: 3 },
    ],
  });

  const created = await db.ageGroup.findMany();
  const mapByName: Record<string, string> = {};
  created.forEach((g) => (mapByName[g.name] = g.id));

  await db.norm.createMany({
    data: [
      {
        ageGroupId: mapByName["7–10"]!,
        run100mSecTarget: 22.0,
        longJumpCmTarget: 120,
        pushUpsTarget: 10,
        squatsTarget: 20,
      },
      {
        ageGroupId: mapByName["11–14"]!,
        run100mSecTarget: 18.0,
        longJumpCmTarget: 160,
        pushUpsTarget: 20,
        squatsTarget: 35,
      },
      {
        ageGroupId: mapByName["15+"]!,
        run100mSecTarget: 15.0,
        longJumpCmTarget: 200,
        pushUpsTarget: 30,
        squatsTarget: 50,
      },
    ],
  });

  return { ok: true };
}