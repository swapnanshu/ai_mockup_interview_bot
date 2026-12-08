import type { EvidenceQuote, Turn } from "@/lib/schemas/scoring";

export interface ZoneWithQuotes {
  evidenceQuotes: EvidenceQuote[];
}

export interface QuoteVerificationResult<T extends ZoneWithQuotes> {
  verifiedZones: T[];
  unverifiedQuotesDropped: number;
}

const ORDERED_TOKEN_MATCH_THRESHOLD = 0.8;

/**
 * Normalizes text for deterministic comparison by lowercasing,
 * stripping punctuation, and collapsing whitespace.
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Computes the fraction of quote tokens that appear in order within turn tokens.
 */
function orderedTokenMatchRatio(
  quoteTokens: string[],
  turnTokens: string[]
): number {
  if (quoteTokens.length === 0 || turnTokens.length === 0) {
    return 0;
  }

  let qIdx = 0;
  for (let tIdx = 0; tIdx < turnTokens.length && qIdx < quoteTokens.length; tIdx++) {
    if (turnTokens[tIdx] === quoteTokens[qIdx]) {
      qIdx++;
    }
  }

  return qIdx / quoteTokens.length;
}

function isQuoteVerifiedAgainstTurn(quote: string, turnContent: string): boolean {
  const normalizedQuote = normalizeText(quote);
  const normalizedTurn = normalizeText(turnContent);

  if (!normalizedQuote || !normalizedTurn) {
    return false;
  }

  if (normalizedTurn.includes(normalizedQuote)) {
    return true;
  }

  const quoteTokens = normalizedQuote.split(" ").filter(Boolean);
  const turnTokens = normalizedTurn.split(" ").filter(Boolean);

  return (
    orderedTokenMatchRatio(quoteTokens, turnTokens) >=
    ORDERED_TOKEN_MATCH_THRESHOLD
  );
}

/**
 * Verifies every EvidenceQuote against persisted candidate (`user`) turns (ADR 0009).
 * Drops quotes with nonexistent turnIds, assistant-turn misattributions, or fabricated text.
 */
export function verifyEvidenceQuotes<T extends ZoneWithQuotes>(
  zones: T[],
  transcript: Array<Pick<Turn, "turnId" | "role" | "content">>
): QuoteVerificationResult<T> {
  const userTurnsById = new Map<string, string>();
  for (const turn of transcript) {
    if (turn.role === "user") {
      userTurnsById.set(turn.turnId, turn.content);
    }
  }

  let unverifiedQuotesDropped = 0;

  const verifiedZones = zones.map((zone) => {
    const verifiedQuotes = zone.evidenceQuotes.filter((eq) => {
      const turnContent = userTurnsById.get(eq.turnId);
      if (turnContent === undefined) {
        unverifiedQuotesDropped++;
        return false;
      }

      const valid = isQuoteVerifiedAgainstTurn(eq.quote, turnContent);
      if (!valid) {
        unverifiedQuotesDropped++;
      }
      return valid;
    });

    return {
      ...zone,
      evidenceQuotes: verifiedQuotes,
    };
  });

  return {
    verifiedZones,
    unverifiedQuotesDropped,
  };
}
