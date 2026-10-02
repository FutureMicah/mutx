/**
 * Maps raw provider/API error text to plain-language messages the user can act on.
 */
export function friendlyVoiceError(e: unknown, fallback = "Something went wrong"): string {
  const raw = e instanceof Error ? e.message : String(e ?? "");
  const m = raw.toLowerCase();

  if (m.includes("insufficient") && (m.includes("credit") || m.includes("balance") || m.includes("quota")))
    return "The voice provider account is out of credit. Top it up (fish.audio → Developers, or elevenlabs.io) and try again.";
  if (m.includes("402") || m.includes("payment required"))
    return "The voice provider says payment is required — the account needs credit before this can run.";
  if (m.includes("401") || m.includes("unauthorized") || m.includes("invalid api key") || m.includes("authentication"))
    return "The API key was rejected. Check the saved key in project secrets and try again.";
  if (m.includes("403") || m.includes("forbidden") || m.includes("not allowed") || m.includes("permission"))
    return "The provider plan doesn't allow this action (e.g. voice cloning). Upgrade the plan or use a provider that supports it.";
  if (m.includes("429") || m.includes("rate limit") || m.includes("too many"))
    return "Too many requests — the provider rate-limited us. Wait a moment and try again.";
  if (m.includes("api key missing"))
    return raw; // already plain
  if (m.includes("network") || m.includes("failed to fetch") || m.includes("econnrefused") || m.includes("timeout"))
    return "Couldn't reach the voice provider. Check your connection and try again.";
  if (m.includes("model_not_found") || m.includes("voice_not_found") || m.includes("no model id"))
    return "That voice identity wasn't found at the provider — it may have been deleted. Pick or train another one.";

  return raw || fallback;
}
