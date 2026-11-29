/**
 * Nettoie une entrée utilisateur avant injection dans un prompt :
 * supprime les caractères de contrôle, borne la longueur.
 * Le contenu reste dans des balises délimitées et est traité comme donnée.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

export function sanitizeUserInput(text: string | null | undefined, maxLength: number): string {
  if (!text) return "";
  const cleaned = text.replace(CONTROL_CHARS, " ").trim();
  return cleaned.slice(0, maxLength);
}

/** Échappe les balises délimitées pour éviter qu'une entrée sorte de son cadre. */
export function neutralizeDelimiters(text: string): string {
  return text.replace(
    /<\/?(question|reponse_candidat|instructions|deja_posees|technologies|batch|contexte|resultats)/gi,
    "",
  );
}
