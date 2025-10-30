import React, { useEffect, useRef, useState } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  NavLink,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  useQuery,
  useMutation,
  useQueryClient,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { apiClient } from "~/client/api";
import {
  useRealtimeStore,
  getBaseUrl,
  encodeFileAsBase64DataURL,
  useToast,
} from "~/client/utils";
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
  Badge,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Switch,
  Separator,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  Tooltip,
  TooltipProvider,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui";
import {
  Check,
  Send,
  Plus,
  Settings,
  Play,
  StopCircle,
  TimerReset,
  Upload,
  MessageSquareText,
  Vote,
  Tv2,
  ChevronRight,
  Music,
  Volume2,
  DoorOpen,
  Trash2,
  PauseCircle,
  RotateCcw,
  Mic,
  Square,
  Users,
  UserPlus,
} from "lucide-react";
import { jsPDF } from "jspdf";

import debounce from "lodash/debounce";

// Types

// Simple in-app session (no registration, fixed accounts)
type Session = { login: string; isAdmin: boolean } | null;

// Global channel data for realtime banners and big screen state
type GlobalStore = {
  activePollId?: string | null;
  bigScreen?: {
    mode: "pre" | "running" | "stopped";
    countdownTo?: string | null;
    startedAt?: string | null;
    competitionId?: string | null;
  };
  lastEventAt?: string;
};

const GLOBAL_CHANNEL = "sportliga-global";
const CHAT_CHANNEL = "sportliga-chat";
const GALLERY_CHANNEL = "sportliga-gallery";
const POLL_CHANNEL = "sportliga-poll";
const COMP_CHANNEL = "sportliga-competition";
const PRESENCE_CHANNEL = "sportliga-presence";

// Session storage in memory (kept simple)
function useLocalSession(): [Session, (s: Session) => void] {
  const [s, setS] = useState<Session>(() => {
    const raw =
      typeof window !== "undefined"
        ? window.sessionStorage.getItem("sportliga-session")
        : null;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Session;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (s)
      window.sessionStorage.setItem("sportliga-session", JSON.stringify(s));
    else window.sessionStorage.removeItem("sportliga-session");
  }, [s]);
  return [s, setS];
}

function AppShell({
  children,
  session,
  onOpenSettings,
}: {
  children: React.ReactNode;
  session: Session;
  onOpenSettings: () => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 backdrop-blur bg-background/80 border-b">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/chat")}
              aria-label="Перейти в мессенджер"
            >
              <MessageSquareText className="h-5 w-5" />
            </Button>
            <NavLink to="/feed" className="text-base font-semibold">
              СпортЛига
            </NavLink>
          </div>
          <nav className="hidden md:flex items-center gap-1">
            <NavLink
              className={({ isActive }) =>
                `px-3 py-2 rounded-md ${isActive ? "bg-secondary" : ""}`
              }
              to="/feed"
            >
              Лента
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-2 rounded-md ${isActive ? "bg-secondary" : ""}`
              }
              to="/competitions"
            >
              Соревнования
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-2 rounded-md ${isActive ? "bg-secondary" : ""}`
              }
              to="/norms"
            >
              Нормативы
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-2 rounded-md ${isActive ? "bg-secondary" : ""}`
              }
              to="/gallery"
            >
              Галерея
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-2 rounded-md ${isActive ? "bg-secondary" : ""}`
              }
              to="/display"
            >
              Большие экраны
            </NavLink>
          </nav>
          <div className="flex items-center gap-2">
            {session ? (
              <Badge variant="secondary" className="hidden sm:flex">
                {session.login}
                {session.isAdmin ? " • админ" : ""}
              </Badge>
            ) : (
              <Badge variant="secondary" className="hidden sm:flex">
                Гость
              </Badge>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onOpenSettings}
              aria-label="Открыть настройки"
            >
              <Settings className="h-5 w-5" />
            </Button>
          </div>
        </div>
        <div className="md:hidden border-t">
          <div className="container mx-auto px-4 py-2 flex gap-2 overflow-x-auto">
            <NavLink
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full whitespace-nowrap ${isActive ? "bg-secondary" : "bg-muted"}`
              }
              to="/feed"
            >
              Лента
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full whitespace-nowrap ${isActive ? "bg-secondary" : "bg-muted"}`
              }
              to="/competitions"
            >
              Соревнования
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full whitespace-nowrap ${isActive ? "bg-secondary" : "bg-muted"}`
              }
              to="/norms"
            >
              Нормативы
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full whitespace-nowrap ${isActive ? "bg-secondary" : "bg-muted"}`
              }
              to="/gallery"
            >
              Галерея
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-full whitespace-nowrap ${isActive ? "bg-secondary" : "bg-muted"}`
              }
              to="/display"
            >
              Табло
            </NavLink>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}

function ActivePollBanner({ session }: { session: Session }) {
  const [globalStore] = useRealtimeStore<GlobalStore>(GLOBAL_CHANNEL, {
    activePollId: null,
    bigScreen: {
      mode: "pre",
      countdownTo: null,
      startedAt: null,
      competitionId: null,
    },
    lastEventAt: undefined,
  });
  const activeId = globalStore?.activePollId;

  const { data: activePoll } = useQuery(
    ["activePoll", activeId],
    () => apiClient.getActivePoll(),
    {
      enabled: true,
      staleTime: 5_000,
    },
  );

  // Also refresh when POLL_CHANNEL bumps
  useRealtimeStore<any>(POLL_CHANNEL, { pollId: undefined });

  if (!activePoll) return null;

  return (
    <div className="sticky top-14 z-20 bg-accent text-primary-foreground">
      <div className="container mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="font-medium">Опрос: {activePoll.question}</div>
        <div className="flex flex-wrap gap-2">
          {activePoll.options?.map((opt) => (
            <VoteButton
              key={opt.id}
              pollId={activePoll.id}
              optionId={opt.id}
              text={opt.text}
              disabled={!session}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function VoteButton({
  pollId,
  optionId,
  text,
  disabled,
}: {
  pollId: string;
  optionId: string;
  text: string;
  disabled: boolean;
}) {
  const [session] = useLocalSession();
  const queryClient = useQueryClient();
  const voteMutation = useMutation(apiClient.votePoll, {
    onSuccess: () => {
      queryClient.invalidateQueries(["activePoll"]);
    },
  });
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={disabled || voteMutation.isLoading}
      onClick={() => {
        if (!session) return;
        voteMutation.mutate({ pollId, optionId, voterLogin: session.login });
      }}
    >
      <Vote className="h-4 w-4 mr-1" /> {text}
    </Button>
  );
}

// Login
function LoginScreen({ onLoggedIn }: { onLoggedIn: (s: Session) => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();
  const loginMutation = useMutation(apiClient.loginFixedAccount, {
    onSuccess: (data) => {
      onLoggedIn(data);
      navigate("/feed");
    },
    onError: (e: any) =>
      toast({
        title: "Ошибка входа",
        description: e?.message ?? "Проверьте данные",
      }),
  });

  const presets = [
    { login: "София", password: "40237" },
    { login: "степа", password: "04847849" },
    { login: "егор", password: "6687430" },
    { login: "леонид", password: "ораш864" },
    { login: "бабушка", password: "баб8901" },
    { login: "деда", password: "0987654321" },
  ];

  const base = getBaseUrl();

  return (
    <div className="min-h-screen hero-gradient text-primary-foreground flex items-center justify-center p-4">
      <Card className="w-full max-w-md bg-card text-card-foreground">
        <CardHeader>
          <CardTitle className="text-xl">Вход в СпортЛигу</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Логин</Label>
            <Input
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="логин"
            />
          </div>
          <div>
            <Label>Пароль</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="пароль"
            />
          </div>
          <Button
            className="w-full"
            onClick={() => loginMutation.mutate({ login, password })}
            disabled={loginMutation.isLoading}
          >
            Войти
          </Button>
          <Separator />
          <div className="space-y-2">
            <Label className="text-muted-foreground text-xs">
              Быстрый выбор аккаунта
            </Label>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p) => (
                <Button
                  key={p.login}
                  variant="secondary"
                  onClick={() => setLogin(p.login)}
                >
                  {p.login}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p) => (
                <Button
                  key={p.password}
                  variant="outline"
                  onClick={() => setPassword(p.password)}
                >
                  •••••
                </Button>
              ))}
            </div>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">Большие экраны</div>
            <Button asChild variant="secondary" size="sm">
              <a
                href={new URL("/display", base).toString()}
                target="_blank"
                rel="noreferrer"
              >
                Открыть табло
              </a>
            </Button>
          </div>
        </CardContent>
        <CardFooter className="text-xs text-muted-foreground">
          Регистрации нет — используются предзаданные аккаунты
        </CardFooter>
      </Card>
    </div>
  );
}

// Feed
function FeedScreen({ session }: { session: Session }) {
  const queryClient = useQueryClient();
  const { data: posts } = useQuery(["posts"], () => apiClient.listPosts());
  // Auto-refresh feed and poll widgets when global events happen
  const [globalRealtime] = useRealtimeStore<GlobalStore>(GLOBAL_CHANNEL, {
    activePollId: null,
    bigScreen: {
      mode: "pre",
      countdownTo: null,
      startedAt: null,
      competitionId: null,
    },
    lastEventAt: undefined,
  });
  useEffect(() => {
    const refetch = debounce(() => {
      queryClient.invalidateQueries(["posts"]);
      queryClient.invalidateQueries(["activePoll"]);
    }, 200);
    refetch();
    return () => refetch.cancel();
  }, [globalRealtime?.lastEventAt, globalRealtime?.activePollId, queryClient]);
  const createPost = useMutation(apiClient.createPost, {
    onSuccess: () => queryClient.invalidateQueries(["posts"]),
  });
  const deletePost = useMutation(apiClient.deletePost, {
    onSuccess: () => queryClient.invalidateQueries(["posts"]),
  });
  const deletePoll = useMutation(apiClient.deletePoll, {
    onSuccess: () => {
      queryClient.invalidateQueries(["activePoll"]);
    },
  });
  const [text, setText] = useState("");
  return (
    <div className="container mx-auto px-4 py-4">
      <ActivePollBanner session={session} />
      <div className="flex flex-col md:flex-row gap-6">
        <div className="md:w-2/3 space-y-4">
          {session?.isAdmin && (
            <Card>
              <CardHeader>
                <CardTitle>Пост администратора</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Объявление или новость..."
                />
                <div className="flex gap-2">
                  <Button
                    disabled={!text.trim() || createPost.isLoading}
                    onClick={() => {
                      createPost.mutate({ text, actorLogin: session.login });
                      setText("");
                    }}
                  >
                    <Send className="h-4 w-4 mr-2" /> Опубликовать
                  </Button>
                  <CreatePollDialog session={session} />
                </div>
              </CardContent>
            </Card>
          )}
          {(posts ?? []).map((p) => (
            <Card key={p.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{p.authorLogin}</CardTitle>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {new Date(
                      p.createdAt as unknown as string,
                    ).toLocaleString()}
                  </span>
                  {session &&
                    (session.isAdmin || session.login === p.authorLogin) && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          deletePost.mutate({
                            id: p.id,
                            actorLogin: session.login,
                          })
                        }
                      >
                        Удалить
                      </Button>
                    )}
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap">{p.text}</p>
              </CardContent>
            </Card>
          ))}
          {(posts?.length ?? 0) === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                Пока нет публикаций
              </CardContent>
            </Card>
          )}
        </div>
        <div className="md:w-1/3 space-y-4">
          <PollWidget />
          {session?.isAdmin && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Управление опросом</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button
                  variant="destructive"
                  onClick={() =>
                    deletePoll.mutate({
                      pollId: (window as any).currentActivePollId ?? "",
                      actorLogin: session.login,
                    })
                  }
                  disabled={deletePoll.isLoading}
                >
                  Удалить активный опрос
                </Button>
                <div className="text-xs text-muted-foreground">
                  Удаление доступно только администраторам
                </div>
              </CardContent>
            </Card>
          )}
          <QuickLinks />
        </div>
      </div>
    </div>
  );
}

function CreatePollDialog({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState<string[]>(["", ""]);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const createPoll = useMutation(apiClient.createPoll, {
    onSuccess: () => {
      queryClient.invalidateQueries(["activePoll"]);
      setOpen(false);
      setQ("");
      setOpts(["", ""]);
      toast({ title: "Опрос опубликован" });
    },
    onError: (e: any) =>
      toast({
        title: "Ошибка",
        description: e?.message ?? "Не удалось создать опрос",
      }),
  });
  if (!session?.isAdmin) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <Plus className="h-4 w-4 mr-1" /> Опрос
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новый опрос</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            placeholder="Вопрос"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="space-y-2">
            {opts.map((o, idx) => (
              <Input
                key={idx}
                placeholder={`Вариант ${idx + 1}`}
                value={o}
                onChange={(e) => {
                  setOpts((prev) =>
                    prev.map((p, i) => (i === idx ? e.target.value : p)),
                  );
                }}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => setOpts((prev) => [...prev, ""])}
            >
              Добавить вариант
            </Button>
            <Button
              disabled={!q.trim() || opts.filter((x) => x.trim()).length < 2}
              onClick={() => {
                createPoll.mutate({
                  question: q,
                  options: opts.filter((x) => x.trim()),
                  actorLogin: session.login,
                });
              }}
            >
              Опубликовать
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PollWidget() {
  const [session] = useLocalSession();
  const queryClient = useQueryClient();
  // Subscribe to poll channel for auto-refresh
  const [pollRealtime] = useRealtimeStore<any>(POLL_CHANNEL, {
    pollId: undefined,
  });
  useEffect(() => {
    const refetch = debounce(
      () => queryClient.invalidateQueries(["activePoll"]),
      200,
    );
    refetch();
    return () => refetch.cancel();
  }, [pollRealtime, queryClient]);
  const { data: poll } = useQuery(["activePoll"], () =>
    apiClient.getActivePoll(),
  );
  const deletePoll = useMutation(apiClient.deletePoll, {
    onSuccess: () => queryClient.invalidateQueries(["activePoll"]),
  });
  if (!poll)
    return (
      <Card>
        <CardContent className="py-6 text-center text-muted-foreground">
          Активных опросов нет
        </CardContent>
      </Card>
    );
  const total = (poll.options ?? []).reduce((a, b) => a + (b.votes ?? 0), 0);
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base">Опрос: {poll.question}</CardTitle>
        {session?.isAdmin && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() =>
              deletePoll.mutate({ pollId: poll.id, actorLogin: session.login })
            }
          >
            Удалить
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {poll.options?.map((o) => {
          const percent = total > 0 ? Math.round((o.votes / total) * 100) : 0;
          return (
            <div key={o.id} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span>{o.text}</span>
                <span className="text-muted-foreground">
                  {o.votes} • {percent}%
                </span>
              </div>
              <div className="h-2 rounded bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function QuickLinks() {
  const base = getBaseUrl();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Быстрые ссылки</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <a
          className="text-primary hover:underline inline-flex items-center gap-1"
          href={new URL("/display", base).toString()}
          target="_blank"
          rel="noreferrer"
        >
          <Tv2 className="h-4 w-4" /> Открыть табло
        </a>
      </CardContent>
    </Card>
  );
}

// Competitions list and create
function CompetitionsScreen({ session }: { session: Session }) {
  const { data: comps } = useQuery(["comps"], () =>
    apiClient.listCompetitions(),
  );
  const { data: groups } = useQuery(["ageGroups"], () =>
    apiClient.listAgeGroups(),
  );
  const queryClient = useQueryClient();
  const createComp = useMutation(apiClient.createCompetition, {
    onSuccess: () => queryClient.invalidateQueries(["comps"]),
  });

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [ageGroupId, setAgeGroupId] = useState<string | null>(null);
  const [participantsText, setParticipantsText] = useState("");

  return (
    <div className="container mx-auto px-4 py-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Соревнования</h2>
        {session?.isAdmin && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-1" /> Создать
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Новое соревнование</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Input
                  placeholder="Название"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <div className="space-y-1">
                  <Label>Возрастная группа</Label>
                  <select
                    className="w-full border rounded-md px-3 py-2 bg-background"
                    value={ageGroupId ?? ""}
                    onChange={(e) => setAgeGroupId(e.target.value)}
                  >
                    <option value="" disabled>
                      Выберите группу
                    </option>
                    {(groups ?? []).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Участники (по одному в строке)</Label>
                  <Textarea
                    rows={5}
                    value={participantsText}
                    onChange={(e) => setParticipantsText(e.target.value)}
                    placeholder="Иван\nМария\n..."
                  />
                </div>
                <DialogFooter>
                  <Button
                    disabled={!name.trim() || !ageGroupId}
                    onClick={() => {
                      createComp.mutate({
                        name,
                        ageGroupId: ageGroupId!,
                        participants: participantsText
                          .split("\n")
                          .map((s) => s.trim())
                          .filter(Boolean),
                        actorLogin: session?.login ?? "",
                      });
                      setOpen(false);
                      setName("");
                      setAgeGroupId(null);
                      setParticipantsText("");
                    }}
                  >
                    Создать
                  </Button>
                </DialogFooter>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(comps ?? []).map((c) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{c.name}</CardTitle>
              <Badge variant="secondary">{c.ageGroup?.name}</Badge>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-muted-foreground">
                Участников: {c.participants.length}
              </div>
            </CardContent>
            <CardFooter className="justify-end">
              <NavLink to={`/competitions/${c.id}`}>
                <Button variant="secondary" size="sm">
                  Открыть <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </NavLink>
            </CardFooter>
          </Card>
        ))}
        {(comps?.length ?? 0) === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Соревнований пока нет
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function CompetitionDetailScreen({ session }: { session: Session }) {
  const params = useParams();
  const id = params.id!;
  const queryClient = useQueryClient();

  // Keep in sync with realtime comp channel
  useRealtimeStore<any>(COMP_CHANNEL, {});

  const { data: comp } = useQuery(
    ["comp", id],
    () => apiClient.getCompetition({ id }),
    { refetchOnWindowFocus: true },
  );

  const start = useMutation(apiClient.startCompetition, {
    onSuccess: () => queryClient.invalidateQueries(["comp", id]),
  });
  const stop = useMutation(apiClient.stopCompetition, {
    onSuccess: () => queryClient.invalidateQueries(["comp", id]),
  });
  const beginCountdown = useMutation(apiClient.beginEventCountdown, {
    onSuccess: () => queryClient.invalidateQueries(["comp", id]),
  });
  const end = useMutation(apiClient.endCompetition, {
    onSuccess: () => queryClient.invalidateQueries(["comp", id]),
  });
  const upsert = useMutation(apiClient.upsertResult, {
    onSuccess: () => queryClient.invalidateQueries(["comp", id]),
  });

  const [countdown, setCountdown] = useState(10);
  const [editRow, setEditRow] = useState<{
    participantId: string;
    name: string;
  } | null>(null);
  const [values, setValues] = useState({
    time100mSec: "",
    longJumpCm: "",
    pushUps: "",
    squats: "",
  });

  if (!comp)
    return <div className="container mx-auto px-4 py-6">Загрузка...</div>;

  const isAdmin = !!session?.isAdmin;

  const exportCertificates = () => {
    const ORG_NAME = "СпортЛига"; // можно поменять при необходимости
    const top = [...(comp.table ?? [])].slice(0, 3);
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });

    top.forEach((row, idx) => {
      if (idx > 0) doc.addPage();

      // Фон и рамка
      doc.setFillColor(245, 248, 255);
      doc.rect(0, 0, 842, 595, "F");
      doc.setDrawColor(45, 120, 255);
      doc.setLineWidth(6);
      doc.rect(24, 24, 842 - 48, 595 - 48);

      // Заголовок
      doc.setTextColor(45, 120, 255);
      doc.setFontSize(36);
      doc.text("ГРАМОТА", 421, 120, { align: "center" });

      // Организация
      doc.setFontSize(14);
      doc.setTextColor(60, 60, 60);
      doc.text(`Организация: ${ORG_NAME}`, 421, 150, { align: "center" });

      // Место и имя
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(20);
      doc.text(`${idx + 1} место`, 421, 195, { align: "center" });
      doc.setFontSize(28);
      doc.text(`${row.name}`, 421, 235, { align: "center" });

      // Соревнование
      doc.setFontSize(16);
      doc.setTextColor(80, 80, 80);
      doc.text(`${comp.name} — ${comp.ageGroup.name}`, 421, 270, {
        align: "center",
      });
      doc.text(`Сумма очков: ${row.scores.total}`, 421, 295, {
        align: "center",
      });

      // Дата
      doc.setFontSize(12);
      doc.text(new Date().toLocaleDateString(), 421, 330, { align: "center" });

      // «Печать» (круглая)
      const sealX = 842 - 140;
      const sealY = 595 - 120;
      const r = 60;
      doc.setDrawColor(45, 120, 255);
      doc.setLineWidth(3);
      // внешнее кольцо
      doc.circle(sealX, sealY, r);
      // внутреннее
      doc.circle(sealX, sealY, r - 8);
      doc.setTextColor(45, 120, 255);
      doc.setFontSize(12);
      doc.text("СПОРТЛИГА", sealX, sealY - 5, { align: "center" });
      doc.setFontSize(10);
      doc.text("ОФИЦИАЛЬНО", sealX, sealY + 12, { align: "center" });

      // подпись
      doc.setDrawColor(150);
      doc.setLineWidth(1);
      doc.line(84, 595 - 110, 84 + 200, 595 - 110);
      doc.setTextColor(120);
      doc.text("Подпись", 84 + 100, 595 - 90, { align: "center" });
    });

    doc.save(`Грамоты_${comp.name}.pdf`);
  };

  return (
    <div className="container mx-auto px-4 py-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">{comp.name}</h2>
          <Badge variant="secondary">{comp.ageGroup.name}</Badge>
          <Badge>{comp.status}</Badge>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      beginCountdown.mutate({
                        competitionId: comp.id,
                        seconds: countdown,
                        actorLogin: session!.login,
                      })
                    }
                  >
                    <TimerReset className="h-4 w-4 mr-1" /> Начало (обратный
                    отчёт)
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Задаёт обратный отсчёт на табло</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Input
              className="w-20"
              type="number"
              min={3}
              value={countdown}
              onChange={(e) => setCountdown(parseInt(e.target.value || "10"))}
            />
            <Button
              onClick={() =>
                start.mutate({
                  competitionId: comp.id,
                  actorLogin: session!.login,
                })
              }
            >
              <Play className="h-4 w-4 mr-1" /> Старт
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                stop.mutate({
                  competitionId: comp.id,
                  actorLogin: session!.login,
                })
              }
            >
              <StopCircle className="h-4 w-4 mr-1" /> Стоп
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                end.mutate({
                  competitionId: comp.id,
                  actorLogin: session!.login,
                })
              }
            >
              Конец
            </Button>
            <Button variant="outline" onClick={exportCertificates}>
              <Check className="h-4 w-4 mr-1" /> Грамоты PDF
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Таблица</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Участник</TableHead>
                <TableHead>100 м (сек)</TableHead>
                <TableHead>Прыжки в длину (см)</TableHead>
                <TableHead>Отжимания</TableHead>
                <TableHead>Приседания</TableHead>
                <TableHead>Очки</TableHead>
                {isAdmin && <TableHead></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(comp.table ?? []).map((row) => (
                <TableRow key={row.participantId}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>{row.results.time100mSec ?? "-"}</TableCell>
                  <TableCell>{row.results.longJumpCm ?? "-"}</TableCell>
                  <TableCell>{row.results.pushUps ?? "-"}</TableCell>
                  <TableCell>{row.results.squats ?? "-"}</TableCell>
                  <TableCell className="font-semibold">
                    {row.scores.total}
                  </TableCell>
                  {isAdmin && (
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditRow({
                            participantId: row.participantId,
                            name: row.name,
                          });
                          setValues({
                            time100mSec:
                              row.results.time100mSec?.toString() ?? "",
                            longJumpCm:
                              row.results.longJumpCm?.toString() ?? "",
                            pushUps: row.results.pushUps?.toString() ?? "",
                            squats: row.results.squats?.toString() ?? "",
                          });
                        }}
                      >
                        Изменить
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!editRow} onOpenChange={(v) => !v && setEditRow(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Результаты — {editRow?.name}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>100 м (сек)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  step="0.01"
                  value={values.time100mSec}
                  onChange={(e) =>
                    setValues((p) => ({ ...p, time100mSec: e.target.value }))
                  }
                />
                <InlineStopwatch
                  onStop={(secs) =>
                    setValues((p) => ({ ...p, time100mSec: String(secs) }))
                  }
                />
              </div>
            </div>
            <div>
              <Label>Прыжок (см)</Label>
              <Input
                type="number"
                value={values.longJumpCm}
                onChange={(e) =>
                  setValues((p) => ({ ...p, longJumpCm: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Отжимания</Label>
              <Input
                type="number"
                value={values.pushUps}
                onChange={(e) =>
                  setValues((p) => ({ ...p, pushUps: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Приседания</Label>
              <Input
                type="number"
                value={values.squats}
                onChange={(e) =>
                  setValues((p) => ({ ...p, squats: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                if (!editRow || !session) return;
                upsert.mutate({
                  competitionId: comp.id,
                  participantId: editRow.participantId,
                  actorLogin: session.login,
                  time100mSec: values.time100mSec
                    ? parseFloat(values.time100mSec)
                    : null,
                  longJumpCm: values.longJumpCm
                    ? parseInt(values.longJumpCm)
                    : null,
                  pushUps: values.pushUps ? parseInt(values.pushUps) : null,
                  squats: values.squats ? parseInt(values.squats) : null,
                });
                setEditRow(null);
              }}
            >
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Norms screen
function NormsScreen({ session }: { session: Session }) {
  const { data: groups } = useQuery(["ageGroups"], () =>
    apiClient.listAgeGroups(),
  );
  const queryClient = useQueryClient();
  const upd = useMutation(apiClient.updateNorms, {
    onSuccess: () => queryClient.invalidateQueries(["ageGroups"]),
  });

  const [edit, setEdit] = useState<any | null>(null);
  const [form, setForm] = useState({
    run100mSecTarget: "",
    longJumpCmTarget: "",
    pushUpsTarget: "",
    squatsTarget: "",
  });

  return (
    <div className="container mx-auto px-4 py-4 space-y-4">
      <h2 className="text-xl font-semibold">Нормативы по возрастам</h2>
      <div className="grid md:grid-cols-3 gap-4">
        {(groups ?? []).map((g) => (
          <Card key={g.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{g.name}</CardTitle>
              {session?.isAdmin && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEdit(g);
                    setForm({
                      run100mSecTarget:
                        g.norms?.run100mSecTarget?.toString() ?? "",
                      longJumpCmTarget:
                        g.norms?.longJumpCmTarget?.toString() ?? "",
                      pushUpsTarget: g.norms?.pushUpsTarget?.toString() ?? "",
                      squatsTarget: g.norms?.squatsTarget?.toString() ?? "",
                    });
                  }}
                >
                  Изменить
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div>
                100 м (сек): <b>{g.norms?.run100mSecTarget ?? "-"}</b>
              </div>
              <div>
                Прыжки в длину (см): <b>{g.norms?.longJumpCmTarget ?? "-"}</b>
              </div>
              <div>
                Отжимания: <b>{g.norms?.pushUpsTarget ?? "-"}</b>
              </div>
              <div>
                Приседания: <b>{g.norms?.squatsTarget ?? "-"}</b>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Изменить нормативы — {edit?.name}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>100 м (сек)</Label>
              <Input
                type="number"
                step="0.01"
                value={form.run100mSecTarget}
                onChange={(e) =>
                  setForm((p) => ({ ...p, run100mSecTarget: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Прыжки (см)</Label>
              <Input
                type="number"
                value={form.longJumpCmTarget}
                onChange={(e) =>
                  setForm((p) => ({ ...p, longJumpCmTarget: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Отжимания</Label>
              <Input
                type="number"
                value={form.pushUpsTarget}
                onChange={(e) =>
                  setForm((p) => ({ ...p, pushUpsTarget: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>Приседания</Label>
              <Input
                type="number"
                value={form.squatsTarget}
                onChange={(e) =>
                  setForm((p) => ({ ...p, squatsTarget: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                if (!edit || !session?.isAdmin) return;
                upd.mutate({
                  ageGroupId: edit.id,
                  run100mSecTarget: parseFloat(form.run100mSecTarget),
                  longJumpCmTarget: parseInt(form.longJumpCmTarget),
                  pushUpsTarget: parseInt(form.pushUpsTarget),
                  squatsTarget: parseInt(form.squatsTarget),
                  actorLogin: session.login,
                });
                setEdit(null);
              }}
            >
              Сохранить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Messenger
function ChatScreen({ session }: { session: Session }) {
  const queryClient = useQueryClient();
  const { data: messages } = useQuery(["messages"], () =>
    apiClient.listMessages(),
  );

  // Realtime updates
  const [chatRealtime] = useRealtimeStore<any>(CHAT_CHANNEL, { bump: 0 });
  useEffect(() => {
    const refetch = debounce(
      () => queryClient.invalidateQueries(["messages"]),
      150,
    );
    refetch();
    return () => refetch.cancel();
  }, [chatRealtime, queryClient]);

  // Presence: shared realtime store with heartbeats { [login]: number }
  const [presence, setPresence] = useRealtimeStore<Record<string, number>>(
    PRESENCE_CHANNEL,
    {},
  );
  useEffect(() => {
    if (!session?.login) return;
    const beat = () =>
      setPresence({ ...(presence ?? {}), [session.login]: Date.now() });
    beat();
    const t = setInterval(beat, 15000);
    return () => clearInterval(t);
  }, [session?.login, setPresence]);

  const { data: accounts } = useQuery(["accounts"], () =>
    apiClient.listAccounts(),
  );
  const online = new Set(
    Object.entries(presence ?? {})
      .filter((entry) => {
        const ts = entry[1] as number | undefined;
        return Date.now() - (ts ?? 0) < 30000;
      })
      .map((entry) => entry[0]),
  );

  const send = useMutation(apiClient.sendMessage, {
    onSuccess: () => queryClient.invalidateQueries(["messages"]),
  });
  const delMsg = useMutation(apiClient.deleteMessage, {
    onSuccess: () => queryClient.invalidateQueries(["messages"]),
  });

  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      rec.ondataavailable = (e) =>
        e.data.size && chunksRef.current.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const base64 = await blobToDataURL(blob);
        await apiClient.sendVoiceMessage({
          base64,
          mime: blob.type,
          peer: null,
          actorLogin: session!.login,
        });
        queryClient.invalidateQueries(["messages"]);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecording(true);
    } catch {
      // ignore
    }
  }
  function stopRecording() {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    setRecording(false);
  }

  function blobToDataURL(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // Long press handling per-message
  const [longPressedId, setLongPressedId] = useState<string | null>(null);

  return (
    <div className="container mx-auto px-4 py-4 flex flex-col h-[calc(100vh-4rem)]">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Мессенджер</h2>
          <Badge variant="secondary">Групповой чат</Badge>
        </div>
        <div className="flex items-center gap-2">
          <NavLink to="/chat/dm/new">
            <Button size="sm" variant="secondary">
              <UserPlus className="h-4 w-4 mr-1" />
              Новый чат
            </Button>
          </NavLink>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                  <Users className="h-4 w-4" /> Онлайн:{" "}
                  {accounts
                    ? accounts.filter((a) => online.has(a.login)).length
                    : 0}
                  /{accounts?.length ?? 0}
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <div className="text-sm">
                  {(accounts ?? []).map((a) => (
                    <div key={a.login} className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${online.has(a.login) ? "bg-green-500" : "bg-gray-400"}`}
                      />
                      {a.login}
                    </div>
                  ))}
                </div>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
      <Card className="flex-1 flex flex-col">
        <CardContent className="flex-1 overflow-y-auto space-y-3 py-4">
          {(messages ?? []).map((m) => {
            const mine = m.authorLogin === session?.login;
            return (
              <div
                key={m.id}
                className={`max-w-[80%] ${mine ? "ml-auto" : ""}`}
                onPointerDown={() => {
                  setLongPressedId(null);
                  const id = m.id;
                  const t = setTimeout(() => setLongPressedId(id), 600);
                  const clear = () => {
                    clearTimeout(t);
                    window.removeEventListener("pointerup", clear);
                    window.removeEventListener("pointercancel", clear);
                  };
                  window.addEventListener("pointerup", clear);
                  window.addEventListener("pointercancel", clear);
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="text-xs text-muted-foreground">
                    {m.authorLogin} •{" "}
                    {new Date(
                      m.createdAt as unknown as string,
                    ).toLocaleTimeString()}
                  </div>
                  {(session?.isAdmin || mine) && longPressedId === m.id && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        delMsg.mutate({ id: m.id, actorLogin: session!.login })
                      }
                    >
                      Удалить
                    </Button>
                  )}
                </div>
                <div
                  className={`rounded-lg px-3 py-2 ${mine ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                >
                  {m.audioUrl ? (
                    <audio
                      src={m.audioUrl}
                      controls
                      className="max-w-full"
                      onError={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        (e.currentTarget as HTMLAudioElement).style.display =
                          "none";
                      }}
                    />
                  ) : (
                    m.text
                  )}
                </div>
              </div>
            );
          })}
          {(messages?.length ?? 0) === 0 && (
            <div className="text-center text-muted-foreground">Чат пуст</div>
          )}
          <div ref={endRef} />
        </CardContent>
        <CardFooter className="gap-2">
          <Input
            placeholder={"Сообщение..."}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && text.trim() && !send.isLoading) {
                send.mutate({ text, actorLogin: session!.login });
                setText("");
              }
            }}
          />
          <Button
            disabled={!text.trim() || send.isLoading}
            onClick={() => {
              send.mutate({ text, actorLogin: session!.login });
              setText("");
            }}
          >
            <Send className="h-4 w-4" />
          </Button>
          {!recording ? (
            <Button
              variant="secondary"
              onClick={startRecording}
              title="Голосовое"
            >
              <Mic className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={stopRecording}
              title="Стоп запись"
            >
              <Square className="h-4 w-4" />
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

// Direct Message screen
function DMScreen({ session }: { session: Session }) {
  const params = useParams();
  const peer = params.peer!;
  const queryClient = useQueryClient();

  // Subscribe to per-DM channel
  const channelId = React.useMemo(() => {
    const a = (session?.login ?? "").trim();
    const b = (peer ?? "").trim();
    const [x, y] = [a, b].sort((p, q) => p.localeCompare(q));
    return `sportliga-dm-${x}__${y}`;
  }, [session?.login, peer]);
  useRealtimeStore<any>(channelId, { bump: 0 });

  const { data: msgs } = useQuery(["dm", peer], () =>
    apiClient.listDirectMessages({ peer, actorLogin: session!.login }),
  );

  const send = useMutation(apiClient.sendDirectMessage, {
    onSuccess: () => queryClient.invalidateQueries(["dm", peer]),
  });
  const delMsg = useMutation(apiClient.deleteMessage, {
    onSuccess: () => queryClient.invalidateQueries(["dm", peer]),
  });

  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      rec.ondataavailable = (e) =>
        e.data.size && chunksRef.current.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const base64 = await blobToDataURL(blob);
        await apiClient.sendVoiceMessage({
          base64,
          mime: blob.type,
          peer,
          actorLogin: session!.login,
        });
        queryClient.invalidateQueries(["dm", peer]);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setRecording(true);
    } catch {}
  }
  function stopRecording() {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    setRecording(false);
  }
  function blobToDataURL(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  const [longPressedId, setLongPressedId] = useState<string | null>(null);

  return (
    <div className="container mx-auto px-4 py-4 flex flex-col h-[calc(100vh-4rem)]">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Чат с {peer}</h2>
          <Badge variant="secondary">Личный чат</Badge>
        </div>
      </div>
      <Card className="flex-1 flex flex-col">
        <CardContent className="flex-1 overflow-y-auto space-y-3 py-4">
          {(msgs ?? []).map((m) => {
            const mine = m.authorLogin === session?.login;
            return (
              <div
                key={m.id}
                className={`max-w-[80%] ${mine ? "ml-auto" : ""}`}
                onPointerDown={() => {
                  setLongPressedId(null);
                  const id = m.id;
                  const t = setTimeout(() => setLongPressedId(id), 600);
                  const clear = () => {
                    clearTimeout(t);
                    window.removeEventListener("pointerup", clear);
                    window.removeEventListener("pointercancel", clear);
                  };
                  window.addEventListener("pointerup", clear);
                  window.addEventListener("pointercancel", clear);
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="text-xs text-muted-foreground">
                    {m.authorLogin} •{" "}
                    {new Date(
                      m.createdAt as unknown as string,
                    ).toLocaleTimeString()}
                  </div>
                  {(session?.isAdmin || mine) && longPressedId === m.id && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        delMsg.mutate({ id: m.id, actorLogin: session!.login })
                      }
                    >
                      Удалить
                    </Button>
                  )}
                </div>
                <div
                  className={`rounded-lg px-3 py-2 ${mine ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
                >
                  {m.audioUrl ? (
                    <audio
                      src={m.audioUrl}
                      controls
                      className="max-w-full"
                      onError={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        (e.currentTarget as HTMLAudioElement).style.display =
                          "none";
                      }}
                    />
                  ) : (
                    m.text
                  )}
                </div>
              </div>
            );
          })}
          {(msgs?.length ?? 0) === 0 && (
            <div className="text-center text-muted-foreground">
              Начните разговор
            </div>
          )}
          <div ref={endRef} />
        </CardContent>
        <CardFooter className="gap-2">
          <Input
            placeholder={"Сообщение..."}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && text.trim() && !send.isLoading) {
                send.mutate({ text, peer, actorLogin: session!.login });
                setText("");
              }
            }}
          />
          <Button
            disabled={!text.trim() || send.isLoading}
            onClick={() => {
              send.mutate({ text, peer, actorLogin: session!.login });
              setText("");
            }}
          >
            <Send className="h-4 w-4" />
          </Button>
          {!recording ? (
            <Button
              variant="secondary"
              onClick={startRecording}
              title="Голосовое"
            >
              <Mic className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={stopRecording}
              title="Стоп запись"
            >
              <Square className="h-4 w-4" />
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

// Gallery
function GalleryScreen({ session }: { session: Session }) {
  const { data: media } = useQuery(["media"], () => apiClient.listMedia());
  const queryClient = useQueryClient();
  useRealtimeStore<any>(GALLERY_CHANNEL, { bump: 0 });
  const add = useMutation(apiClient.addMedia, {
    onSuccess: () => queryClient.invalidateQueries(["media"]),
  });
  const del = useMutation(apiClient.deleteMedia, {
    onSuccess: () => queryClient.invalidateQueries(["media"]),
  });
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<"image" | "video">("image");
  const [title, setTitle] = useState("");

  return (
    <div className="container mx-auto px-4 py-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Галерея</h2>
        {session?.isAdmin && (
          <div className="flex gap-2">
            <select
              className="border rounded px-2 py-1"
              value={type}
              onChange={(e) => setType(e.target.value as any)}
            >
              <option value="image">Фото</option>
              <option value="video">Видео</option>
            </select>
            <Input
              type="file"
              accept={type === "image" ? "image/*" : "video/*"}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <Input
              placeholder="Название (необязательно)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Button
              disabled={!file || add.isLoading}
              onClick={async () => {
                if (!file || !session) return;
                const base64 = await encodeFileAsBase64DataURL(file);
                if (!base64) return;
                add.mutate({
                  base64,
                  mediaType: type,
                  title,
                  actorLogin: session.login,
                });
                setFile(null);
                setTitle("");
              }}
            >
              <Upload className="h-4 w-4 mr-1" /> Загрузить
            </Button>
          </div>
        )}
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {(media ?? []).map((m) => (
          <Card key={m.id} className="overflow-hidden">
            <div className="relative aspect-video bg-muted flex items-center justify-center">
              {/* Media preview */}
              {m.mediaType === "image" ? (
                <img
                  src={m.url}
                  alt={m.title ?? ""}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    // Hide broken media to avoid bubbling errors
                    (e.currentTarget as HTMLImageElement).style.display =
                      "none";
                  }}
                />
              ) : (
                <video
                  src={m.url}
                  controls
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    (e.currentTarget as HTMLVideoElement).style.display =
                      "none";
                  }}
                />
              )}
              {/* Delete button for admins */}
              {session?.isAdmin && (
                <div className="absolute top-2 right-2">
                  <Button
                    size="icon"
                    variant="destructive"
                    className="h-8 w-8"
                    onClick={() => {
                      if (!session) return;
                      if (!confirm("Удалить этот медиафайл?")) return;
                      del.mutate({ id: m.id, actorLogin: session.login });
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            <CardContent className="py-2">
              <div className="text-sm font-medium truncate">
                {m.title ?? (m.mediaType === "image" ? "Фото" : "Видео")}
              </div>
              <div className="text-xs text-muted-foreground">
                {m.authorLogin} •{" "}
                {new Date(
                  m.createdAt as unknown as string,
                ).toLocaleDateString()}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {(media?.length ?? 0) === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Здесь появятся фото и видео
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Display (big screens)
function DisplayScreen() {
  const [global] = useRealtimeStore<GlobalStore>(GLOBAL_CHANNEL, {
    activePollId: null,
    bigScreen: {
      mode: "pre",
      countdownTo: null,
      startedAt: null,
      competitionId: null,
    },
    lastEventAt: undefined,
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [canPlay, setCanPlay] = useState(false);
  const [muted, setMuted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  const { data: poll } = useQuery(
    ["activePoll"],
    () => apiClient.getActivePoll(),
    {
      refetchInterval: 5000,
    },
  );

  const compId = global?.bigScreen?.competitionId ?? null;
  useRealtimeStore<any>(COMP_CHANNEL, { bump: 0 });
  const { data: displayComp } = useQuery(
    ["displayComp", compId],
    () => apiClient.getCompetition({ id: compId as string }),
    { enabled: !!compId, staleTime: 2000, refetchInterval: 4000 },
  );

  // Handle audio play/pause depending on state; browsers require gesture → show button to enable
  useEffect(() => {
    if (!audioRef.current) return;
    if (!canPlay) return;
    const mode = global?.bigScreen?.mode ?? "pre";
    if (mode === "pre" || mode === "stopped") {
      audioRef.current.loop = true;
      audioRef.current.muted = muted;
      audioRef.current.play().catch(() => {
        return;
      });
    } else {
      audioRef.current.pause();
    }
  }, [global?.bigScreen?.mode, canPlay, muted]);

  // Countdown
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const countdownTo = global?.bigScreen?.countdownTo
    ? new Date(global.bigScreen.countdownTo).getTime()
    : null;
  const diff = countdownTo
    ? Math.max(0, Math.floor((countdownTo - now) / 1000))
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="flex-1 container mx-auto px-4 py-6">
        <div className="mx-auto max-w-5xl">
          <div className="rounded-2xl border bg-card p-6 mb-4">
            <div className="flex items-center justify-between">
              <div className="text-2xl font-bold">Табло</div>
              <Badge>{global?.bigScreen?.mode ?? "pre"}</Badge>
            </div>
            <div className="mt-4 grid md:grid-cols-3 gap-4">
              <div className="col-span-2">
                {diff !== null && diff > 0 ? (
                  <div className="text-6xl md:text-8xl font-black text-center">
                    {diff}
                  </div>
                ) : global?.bigScreen?.mode === "running" ? (
                  <RunningTimer
                    startedAtIso={global.bigScreen?.startedAt ?? null}
                  />
                ) : (
                  <div className="text-center text-muted-foreground">
                    Ожидание старта…
                  </div>
                )}
              </div>
              <div className="flex flex-col items-center justify-center gap-2">
                {!canPlay ? (
                  <Button size="lg" onClick={() => setCanPlay(true)}>
                    <Music className="h-5 w-5 mr-2" />
                    Включить музыку
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => setMuted((m) => !m)}
                    >
                      <Volume2 className="h-5 w-5 mr-2" />
                      {muted ? "Включить звук" : "Выключить звук"}
                    </Button>
                    {!audioReady && (
                      <span className="text-xs text-muted-foreground">
                        Загрузка...
                      </span>
                    )}
                  </div>
                )}
                <audio
                  ref={audioRef}
                  preload="none"
                  src={
                    canPlay
                      ? "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3"
                      : undefined
                  }
                  onCanPlay={() => setAudioReady(true)}
                  onError={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setCanPlay(false);
                    setAudioReady(false);
                  }}
                />
              </div>
            </div>
          </div>
          <div className="rounded-2xl border bg-card p-6">
            <div className="text-xl font-semibold mb-3">Активный опрос</div>
            {poll ? (
              <div>
                <div className="font-medium">{poll.question}</div>
                <div className="grid md:grid-cols-2 gap-3 mt-3">
                  {poll.options?.map((o) => {
                    const total = (poll.options ?? []).reduce(
                      (a, b) => a + (b.votes ?? 0),
                      0,
                    );
                    const percent =
                      total > 0 ? Math.round((o.votes / total) * 100) : 0;
                    return (
                      <div key={o.id} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span>{o.text}</span>
                          <span className="text-muted-foreground">
                            {o.votes} • {percent}%
                          </span>
                        </div>
                        <div className="h-3 rounded bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-muted-foreground">Опросов нет</div>
            )}
          </div>

          <div className="rounded-2xl border bg-card p-6 mt-4">
            <div className="text-xl font-semibold mb-3">
              Статистика соревнований
            </div>
            {!compId ? (
              <div className="text-muted-foreground">
                Нет активного соревнования
              </div>
            ) : !displayComp ? (
              <div className="text-muted-foreground">Загрузка…</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="py-2 pr-3">Место</th>
                      <th className="py-2 pr-3">Участник</th>
                      <th className="py-2 pr-3">Очки</th>
                      <th className="py-2 pr-3 hidden md:table-cell">100м</th>
                      <th className="py-2 pr-3 hidden md:table-cell">Прыжок</th>
                      <th className="py-2 pr-3 hidden md:table-cell">Отж</th>
                      <th className="py-2 pr-3 hidden md:table-cell">Прис</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(displayComp.table ?? [])
                      .slice(0, 10)
                      .map((row: any, idx: number) => (
                        <tr
                          key={row.participantId}
                          className={idx < 3 ? "bg-secondary/40" : ""}
                        >
                          <td className="py-2 pr-3 font-medium">{idx + 1}</td>
                          <td className="py-2 pr-3">{row.name}</td>
                          <td className="py-2 pr-3 font-semibold">
                            {row.scores.total}
                          </td>
                          <td className="py-2 pr-3 hidden md:table-cell">
                            {row.results.time100mSec ?? "-"}
                          </td>
                          <td className="py-2 pr-3 hidden md:table-cell">
                            {row.results.longJumpCm ?? "-"}
                          </td>
                          <td className="py-2 pr-3 hidden md:table-cell">
                            {row.results.pushUps ?? "-"}
                          </td>
                          <td className="py-2 pr-3 hidden md:table-cell">
                            {row.results.squats ?? "-"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RunningTimer({ startedAtIso }: { startedAtIso: string | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  if (!startedAtIso)
    return <div className="text-center text-muted-foreground">—</div>;
  const start = new Date(startedAtIso).getTime();
  const ms = Math.max(0, now - start);
  const secs = Math.floor(ms / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const ds = Math.floor((ms % 1000) / 100);
  return (
    <div className="text-6xl md:text-8xl font-black text-center tabular-nums">
      {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}.{ds}
    </div>
  );
}

// Inline stopwatch for quick timing in result dialogs
function InlineStopwatch({ onStop }: { onStop: (seconds: number) => void }) {
  const [running, setRunning] = useState(false);
  const [startTs, setStartTs] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    let t: any;
    if (running && startTs) {
      t = setInterval(() => setElapsed(Date.now() - startTs), 50);
    }
    return () => t && clearInterval(t);
  }, [running, startTs]);

  const totalSeconds = Math.round(elapsed / 10) / 100; // 2 decimals

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-[72px] tabular-nums text-sm text-muted-foreground text-right">
        {totalSeconds.toFixed(2)}s
      </div>
      {!running ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setStartTs(Date.now());
            setElapsed(0);
            setRunning(true);
          }}
        >
          <Play className="h-4 w-4 mr-1" /> Старт
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setRunning(false);
            onStop(Math.round((elapsed / 1000) * 100) / 100);
          }}
        >
          <PauseCircle className="h-4 w-4 mr-1" /> Стоп
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setRunning(false);
          setElapsed(0);
          setStartTs(null);
        }}
      >
        <RotateCcw className="h-4 w-4 mr-1" /> Сброс
      </Button>
    </div>
  );
}

// Settings
function SettingsOverlay({
  open,
  onOpenChange,
  onExit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onExit: () => void;
}) {
  const base = getBaseUrl();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Настройки</SheetTitle>
        </SheetHeader>
        <div className="py-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Большие экраны</div>
              <div className="text-sm text-muted-foreground">
                Откройте табло в новой вкладке
              </div>
            </div>
            <Button asChild variant="secondary" size="sm">
              <a
                href={new URL("/display", base).toString()}
                target="_blank"
                rel="noreferrer"
              >
                <Tv2 className="h-4 w-4 mr-1" /> Открыть табло
              </a>
            </Button>
          </div>
          <Separator />
          <div>
            <div className="font-medium mb-2">Оформление</div>
            <div className="flex items-center justify-between py-2">
              <div>
                <div>Крупные элементы</div>
                <div className="text-sm text-muted-foreground">
                  Удобнее для проектора
                </div>
              </div>
              <Switch disabled />
            </div>
            <div className="flex items-center justify-between py-2">
              <div>
                <div>Тема</div>
                <div className="text-sm text-muted-foreground">Системная</div>
              </div>
              <Switch disabled />
            </div>
          </div>
        </div>
        <Separator />
        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium">Аккаунт</div>
            <div className="text-sm text-muted-foreground">Завершить сеанс</div>
          </div>
          <Button variant="destructive" size="sm" onClick={onExit}>
            <DoorOpen className="h-4 w-4 mr-1" /> Выйти
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// Route guards
function RequireLogin({
  session,
  children,
}: {
  session: Session;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!session) navigate("/login");
  }, [session, navigate]);
  if (!session) return null;
  return <>{children}</>;
}

// Root
const queryClient = new QueryClient();

function HomeRedirect() {
  const [session] = useLocalSession();
  const navigate = useNavigate();
  useEffect(() => {
    navigate(session ? "/feed" : "/login", { replace: true });
  }, [session, navigate]);
  return null;
}

function AppRoutes() {
  const [session, setSession] = useLocalSession();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const navigate = useNavigate();

  // Seed note intentionally left as-is

  return (
    <>
      <SettingsOverlay
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onExit={() => {
          setSession(null);
          setSettingsOpen(false);
          navigate("/login", { replace: true });
        }}
      />
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route
          path="/login"
          element={<LoginScreen onLoggedIn={setSession} />}
        />
        <Route path="/display" element={<DisplayScreen />} />
        <Route
          path="/*"
          element={
            <AppShell
              session={session}
              onOpenSettings={() => setSettingsOpen(true)}
            >
              <Routes>
                <Route
                  path="/feed"
                  element={
                    <RequireLogin session={session}>
                      <FeedScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/competitions"
                  element={
                    <RequireLogin session={session}>
                      <CompetitionsScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/competitions/:id"
                  element={
                    <RequireLogin session={session}>
                      <CompetitionDetailScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/norms"
                  element={
                    <RequireLogin session={session}>
                      <NormsScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/chat"
                  element={
                    <RequireLogin session={session}>
                      <ChatScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/chat/dm/:peer"
                  element={
                    <RequireLogin session={session}>
                      <DMScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/chat/dm/new"
                  element={
                    <RequireLogin session={session}>
                      <NewDMRouteComponent session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="/gallery"
                  element={
                    <RequireLogin session={session}>
                      <GalleryScreen session={session} />
                    </RequireLogin>
                  }
                />
                <Route
                  path="*"
                  element={
                    <RequireLogin session={session}>
                      <FeedScreen session={session} />
                    </RequireLogin>
                  }
                />
              </Routes>
            </AppShell>
          }
        />
      </Routes>
    </>
  );
}

function NewDMRouteComponent({ session }: { session: Session }) {
  const navigate = useNavigate();
  const [peer, setPeer] = useState("");
  const { data: accounts } = useQuery(["accounts"], () =>
    apiClient.listAccounts(),
  );

  return (
    <div className="container mx-auto px-4 py-6 max-w-md">
      <h2 className="text-xl font-semibold mb-4">Новый личный чат</h2>
      <div className="space-y-3">
        <Label>Логин собеседника</Label>
        <Input
          list="accounts-list"
          value={peer}
          onChange={(e) => setPeer(e.target.value)}
          placeholder="например: София"
        />
        <datalist id="accounts-list">
          {(accounts ?? [])
            .filter((a) => a.login !== session?.login)
            .map((a) => (
              <option key={a.login} value={a.login} />
            ))}
        </datalist>
        <Button
          disabled={!peer.trim()}
          onClick={() =>
            navigate(`/chat/dm/${encodeURIComponent(peer.trim())}`)
          }
        >
          Открыть чат
        </Button>
      </div>
    </div>
  );
}

function GlobalErrorSuppressor() {
  useEffect(() => {
    const onWindowOrDocumentError = (event: Event) => {
      const anyEvent = event as any;
      const target = anyEvent?.target as EventTarget | null;
      const maybeErrorEvent = event as unknown as ErrorEvent;
      const isErrorEvent =
        typeof (maybeErrorEvent as any)?.message === "string";

      // 1) Suppress common, non-fatal resource errors (no message, element targets)
      if (!isErrorEvent && target) {
        if (
          target instanceof HTMLImageElement ||
          target instanceof HTMLVideoElement ||
          target instanceof HTMLAudioElement ||
          target instanceof HTMLSourceElement ||
          target instanceof HTMLLinkElement ||
          target instanceof Document ||
          target instanceof Element
        ) {
          event.preventDefault?.();
          // @ts-ignore
          event.stopPropagation?.();
          // @ts-ignore
          event.stopImmediatePropagation?.();
          return;
        }
      }

      // 2) Filter noisy runtime warnings that surface as window error events
      const msg = (maybeErrorEvent && (maybeErrorEvent as any).message) as
        | string
        | undefined;
      if (
        msg &&
        (msg.includes("ResizeObserver loop") ||
          msg.includes("Script error") ||
          msg.includes("The operation is not allowed") ||
          msg.includes("NotAllowedError") ||
          msg.includes("play()"))
      ) {
        event.preventDefault?.();
        // @ts-ignore
        event.stopPropagation?.();
        // @ts-ignore
        event.stopImmediatePropagation?.();
        return;
      }
    };

    const onUnhandled = (event: PromiseRejectionEvent) => {
      const reason = event.reason as any;
      const msg = typeof reason === "string" ? reason : reason?.message;
      // Ignore autoplay and similar non-fatal media errors and user-aborted ops
      if (
        msg?.includes("play()") ||
        msg?.includes("NotAllowedError") ||
        msg?.includes("The operation is not allowed") ||
        msg?.includes("AbortError") ||
        msg?.includes("The user aborted a request")
      ) {
        event.preventDefault();
      }
    };

    // Capture resource errors at the earliest phase
    window.addEventListener("error", onWindowOrDocumentError, true);
    document.addEventListener("error", onWindowOrDocumentError, true);
    window.addEventListener("unhandledrejection", onUnhandled);

    return () => {
      window.removeEventListener("error", onWindowOrDocumentError, true);
      document.removeEventListener("error", onWindowOrDocumentError, true);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, []);
  return null;
}

function HeadInjections() {
  useEffect(() => {
    // Ensure an inline favicon to avoid 404-driven error events
    if (!document.querySelector("link[rel='icon']")) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/svg+xml";
      link.href =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%232d78ff'/%3E%3Ctext x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-family='Arial' font-size='28' fill='white'%3ESL%3C/text%3E%3C/svg%3E";
      document.head.appendChild(link);
    }
    if (!document.querySelector("link[rel='apple-touch-icon']")) {
      const apple = document.createElement("link");
      apple.rel = "apple-touch-icon";
      // 1x1 transparent PNG
      apple.href =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGMAAQAABQABDQottgAAAABJRU5ErkJggg==";
      document.head.appendChild(apple);
    }
  }, []);
  return null;
}

export default function App() {
  return (
    <Router>
      <QueryClientProvider client={queryClient}>
        <GlobalErrorSuppressor />
        <HeadInjections />
        <AppRoutes />
      </QueryClientProvider>
    </Router>
  );
}
