import { Link } from "react-router-dom";
import logoUrl from "../assets/logo-mark.svg";

/** Marque graphique seule (favicon-like). */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return <img src={logoUrl} alt="" aria-hidden="true" className={className} />;
}

/** Logo + wordmark « LevelDev » (« Level » en texte, « Dev » en accent). */
export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className="h-7 w-7" />
      <span className="text-base font-bold tracking-tight">
        Level<span className="text-primary">Dev</span>
      </span>
    </Link>
  );
}
