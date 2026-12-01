import { forwardRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
} from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "destructive" | "success" | "warning";
}

export function Button({ children, variant = "primary", className = "", ...props }: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2.5 text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const variants = {
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "border border-border bg-card hover:bg-muted",
    ghost: "hover:bg-muted",
    destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
    success: "bg-success text-success-foreground hover:opacity-90",
    warning: "bg-warning text-warning-foreground hover:opacity-90",
  } as const;
  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...props }, ref: Ref<HTMLInputElement>) {
    return (
      <input
        ref={ref}
        className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${className}`}
        {...props}
      />
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = "", ...props }, ref: Ref<HTMLSelectElement>) {
    return (
      <select
        ref={ref}
        className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${className}`}
        {...props}
      />
    );
  },
);

interface PasswordInputProps extends InputHTMLAttributes<HTMLInputElement> {
  showLabel?: string | undefined;
  hideLabel?: string | undefined;
}

/** Champ mot de passe avec bascule œil. */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    { className = "", showLabel = "Show password", hideLabel = "Hide password", ...props },
    ref,
  ) {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          className={`pr-10 ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => {
            setVisible((v) => !v);
          }}
          aria-label={visible ? hideLabel : showLabel}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  },
);

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error ? <span className="block text-xs text-destructive">{error}</span> : null}
    </label>
  );
}

export function Alert({
  kind,
  children,
}: {
  kind: "error" | "success" | "info" | "warning";
  children: ReactNode;
}) {
  const styles = {
    error: "border-destructive/40 bg-destructive/10 text-destructive",
    success: "border-success/40 bg-success/10 text-success",
    warning: "border-warning/40 bg-warning/15 text-warning",
    info: "border-info/40 bg-info/10 text-info",
  } as const;
  return <div className={`rounded-md border px-3 py-2 text-sm ${styles[kind]}`}>{children}</div>;
}

export function Card({
  children,
  className = "",
  padded = true,
  id,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rounded-xl border border-border bg-card ${padded ? "p-5" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

interface ProgressBarProps {
  /** Progression 0–100. */
  value: number;
  className?: string;
  /** Couleur de la barre (classes Tailwind bg-*). */
  barClassName?: string;
}

export function ProgressBar({
  value,
  className = "",
  barClassName = "bg-gradient-to-r from-primary to-info",
}: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-1.5 w-full overflow-hidden rounded-full bg-muted ${className}`}
    >
      <div
        className={`h-full rounded-full transition-all ${barClassName}`}
        style={{ width: `${String(pct)}%` }}
      />
    </div>
  );
}

export type StatusTone = "success" | "warning" | "danger" | "muted" | "primary";

export function StatusPill({
  tone,
  children,
  className = "",
}: {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  const styles: Record<StatusTone, string> = {
    success: "bg-success/10 text-success border-success/30",
    warning: "bg-warning/15 text-warning border-warning/40",
    danger: "bg-destructive/10 text-destructive border-destructive/30",
    muted: "bg-muted text-muted-foreground border-border",
    primary: "bg-primary/10 text-primary border-primary/30",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Badge({
  children,
  className = "",
  locked = false,
}: {
  children: ReactNode;
  className?: string;
  locked?: boolean;
}) {
  if (locked) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-0.5 text-xs font-medium text-muted-foreground ${className}`}
      >
        <Lock className="h-3 w-3" aria-hidden="true" />
        {children}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-3 py-0.5 text-xs font-medium text-warning ${className}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  command = "start",
  className = "",
}: {
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  /** Commande affichée dans la ligne « terminal » décorative. */
  command?: string | undefined;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center ${className}`}
    >
      <p className="terminal-line text-sm text-muted-foreground" aria-hidden="true">
        <span className="text-primary">$</span> leveldev {command}
        <span className="terminal-cursor" />
      </p>
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bloc de code : coloration légère (commentaires, chaînes, mots-clés, */
/* nombres, appels de fonction) via les variables --code-* du thème.   */
/* ------------------------------------------------------------------ */

const CODE_TOKEN_RE =
  /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(?:import|export|from|default|const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|delete|typeof|instanceof|in|of|try|catch|finally|throw|async|await|yield|class|extends|super|this|static|get|set|interface|type|enum|implements|public|private|protected|readonly|abstract|as|satisfies|keyof|infer|never|unknown|any|void|null|undefined|true|false)\b|\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b|[A-Za-z_$][\w$]*(?=\s*\()/g;

function tokenizeCode(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of code.matchAll(CODE_TOKEN_RE)) {
    const idx = m.index;
    if (idx > last) out.push(code.slice(last, idx));
    const cls = m[1]
      ? "code-comment"
      : m[2]
        ? "code-string"
        : m[3]
          ? "code-keyword"
          : m[4]
            ? "code-number"
            : "code-function";
    out.push(
      <span key={key++} className={cls}>
        {m[0]}
      </span>,
    );
    last = idx + m[0].length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function CodeBlock({
  code,
  className = "",
  label,
}: {
  code: string;
  className?: string;
  /** Petite étiquette discrète (ex. langage). */
  label?: string | undefined;
}) {
  return (
    <pre
      className={`overflow-x-auto rounded-lg border border-border bg-muted p-4 font-mono text-sm leading-relaxed ${className}`}
    >
      {label ? (
        <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
      ) : null}
      <code>{tokenizeCode(code)}</code>
    </pre>
  );
}

export function BackLink({ to, className = "" }: { to: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {t("common.back")}
    </Link>
  );
}

/**
 * Anneau de niveau SVG : arc de progression XP (0–100) autour du niveau.
 * `pct` = progression dans le niveau courant.
 */
export function LevelRing({
  level,
  pct,
  size = 112,
  className = "",
  label,
}: {
  level: number;
  pct: number;
  size?: number;
  className?: string;
  label?: string;
}) {
  const stroke = 9;
  const r = (size - stroke) / 2 - 4;
  const c = 2 * Math.PI * r;
  const filled = (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <div
      className={`relative shrink-0 ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `Niveau ${String(level)}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
          strokeDasharray={c}
          strokeDashoffset={c - filled}
          transform={`rotate(-90 ${String(size / 2)} ${String(size / 2)})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold font-mono leading-none text-foreground">{level}</span>
        <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          XP
        </span>
      </div>
    </div>
  );
}

/**
 * Couleur discrète stable par slug de techno (utilise les variables
 * --techno-1…6 définies dans index.css).
 */
export function technoStyle(slug: string): CSSProperties {
  let h = 0;
  for (let i = 0; i < slug.length; i++) {
    h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  }
  const v = `var(--techno-${String((h % 6) + 1)})`;
  return {
    color: `hsl(${v})`,
    backgroundColor: `hsl(${v} / 0.12)`,
    borderColor: `hsl(${v} / 0.35)`,
    fontFamily: "ui-monospace, Menlo, Consolas, monospace",
  };
}
