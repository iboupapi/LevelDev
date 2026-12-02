import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Flame, Share2 } from "lucide-react";
import type { PublicProfileDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import {
  Alert,
  BackLink,
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  StatusPill,
  technoStyle,
} from "../components/ui.js";
import { AppShell, PublicShell } from "../components/AppShell.js";
import type { StatusTone } from "../components/ui.js";

function scoreTone(score: number): StatusTone {
  if (score >= 70) return "success";
  if (score >= 40) return "warning";
  return "danger";
}

function roleKey(role: string): string {
  return role === "CANDIDATE" ? "auth.roleCandidate" : "auth.roleRecruiter";
}

/** Score moyen par techno depuis les scoreBreakdown des tentatives. */
function masteryRows(profile: PublicProfileDto) {
  const levels = new Map(profile.gamification.perTechno.map((tp) => [tp.technoSlug, tp.level]));
  const stats = new Map<string, { sum: number; count: number }>();
  for (const a of profile.attempts) {
    if (!a.scoreBreakdown) continue;
    for (const b of a.scoreBreakdown) {
      const cur = stats.get(b.technoSlug) ?? { sum: 0, count: 0 };
      cur.sum += b.score;
      cur.count += 1;
      stats.set(b.technoSlug, cur);
    }
  }
  return [...stats.entries()]
    .map(([slug, s]) => ({
      slug,
      avg: Math.round(s.sum / s.count),
      level: levels.get(slug) ?? 1,
    }))
    .sort((a, b) => b.avg - a.avg || b.level - a.level)
    .slice(0, 8);
}

function ProfileView({ profile, isSelf }: { profile: PublicProfileDto; isSelf: boolean }) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState(false);
  const g = profile.gamification;
  const rows = useMemo(() => masteryRows(profile), [profile]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/profile/${profile.id}`);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Identité */}
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/10 text-2xl font-bold text-primary"
            aria-hidden="true"
          >
            {profile.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-bold">{profile.name}</h1>
              <StatusPill tone="primary">{t(roleKey(profile.role))}</StatusPill>
              <StatusPill tone="muted">
                {t("profile.levelShort")} {g.level}
              </StatusPill>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("profile.memberSince", {
                date: new Date(profile.createdAt).toLocaleDateString(i18n.language),
              })}
            </p>
          </div>
          {isSelf ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => void share()}>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {copied ? t("profile.linkCopied") : t("profile.share")}
              </Button>
              <Link to="/settings">
                <Button variant="ghost">{t("profile.edit")}</Button>
              </Link>
            </div>
          ) : null}
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card padded>
          <div className="text-xs text-muted-foreground">{t("gamif.level")}</div>
          <div className="mt-1 font-mono text-2xl font-bold">{g.level}</div>
          <div className="font-mono text-xs text-muted-foreground">{g.totalXp} XP</div>
        </Card>
        <Card padded>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            {t("gamif.streak")}
          </div>
          <div className="mt-1 text-2xl font-bold">{g.streak}</div>
        </Card>
        <Card padded>
          <div className="text-xs text-muted-foreground">{t("gamif.gradedTests")}</div>
          <div className="mt-1 text-2xl font-bold">{g.gradedAttempts}</div>
        </Card>
        <Card padded>
          <div className="text-xs text-muted-foreground">{t("gamif.badges")}</div>
          <div className="mt-1 text-2xl font-bold">{g.badges.length}</div>
        </Card>
      </div>

      {/* Badges */}
      {g.badges.length > 0 ? (
        <Card>
          <h2 className="font-semibold">{t("gamif.badges")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {g.badges.map((b) => (
              <Badge key={b.badge}>{t(`badgeNames.${b.badge}`)}</Badge>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Maîtrise par technologie */}
      <Card>
        <h2 className="font-semibold">{t("profile.mastery")}</h2>
        {rows.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("profile.masteryEmpty")}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {rows.map((r) => (
              <li key={r.slug}>
                <div className="mb-1 flex items-center gap-2">
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-medium"
                    style={technoStyle(r.slug)}
                  >
                    {r.slug}
                  </span>
                  <StatusPill tone="primary" className="font-mono">
                    {t("gamif.level")} {r.level}
                  </StatusPill>
                  <span className="ml-auto w-10 text-right font-mono text-xs font-semibold">
                    {r.avg} %
                  </span>
                </div>
                <ProgressBar value={r.avg} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Derniers résultats */}
      <Card>
        <h2 className="font-semibold">{t("profile.recentResults")}</h2>
        {profile.attempts.length === 0 ? (
          <EmptyState className="mt-4" title={t("profile.noResults")} />
        ) : (
          <ul className="mt-3 space-y-1 border-t border-border/60 pt-3 text-sm">
            {profile.attempts.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 border-b border-border/40 py-1.5 last:border-0"
              >
                <span className="min-w-0 truncate">
                  {isSelf ? (
                    <Link to={`/attempts/${a.id}/result`} className="hover:underline">
                      {a.testTitle}
                    </Link>
                  ) : (
                    a.testTitle
                  )}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(a.createdAt).toLocaleDateString(i18n.language)}
                </span>
                <StatusPill
                  tone={a.scorePercent === null ? "muted" : scoreTone(a.scorePercent)}
                  className="font-mono"
                >
                  {a.scorePercent ?? "—"} %
                </StatusPill>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* CTA public */}
      {!isSelf ? (
        <Card className="border-primary/25 bg-primary/5 text-center">
          <h2 className="font-semibold">{t("profile.publicCtaTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("profile.publicCtaDesc")}</p>
          <Link to="/register" className="mt-4 inline-block">
            <Button>{t("auth.register")}</Button>
          </Link>
        </Card>
      ) : null}
    </div>
  );
}

function useProfile(userId: string) {
  return useQuery({
    queryKey: ["public-profile", userId],
    queryFn: () => apiFetch<PublicProfileDto>(`/public/profiles/${userId}`),
    enabled: userId.length > 0,
    retry: false,
  });
}

/** /profile — profil de l'utilisateur connecté (avec partage). */
export function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, error } = useProfile(user?.id ?? "");

  if (error) {
    return (
      <AppShell>
        <Alert kind="error">{t("common.error")}</Alert>
      </AppShell>
    );
  }
  if (!data) {
    return (
      <AppShell>
        <p className="text-center text-muted-foreground">{t("common.loading")}</p>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="mb-6 text-2xl font-bold">{t("profile.title")}</h1>
      <ProfileView profile={data} isSelf />
    </AppShell>
  );
}

/** /profile/:id — vue publique du profil (partageable). */
export function PublicProfilePage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const { data, error } = useProfile(id);

  return (
    <PublicShell>
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <BackLink to="/" className="mb-4" />
        {error ? (
          <Alert kind="error">{t("profile.notFound")}</Alert>
        ) : !data ? (
          <p className="text-center text-muted-foreground">{t("common.loading")}</p>
        ) : (
          <>
            <h1 className="mb-6 text-2xl font-bold">{t("profile.title")}</h1>
            <ProfileView profile={data} isSelf={false} />
          </>
        )}
      </main>
    </PublicShell>
  );
}
