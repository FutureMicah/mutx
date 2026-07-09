import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Lightweight round-trip probe — echoes client timestamp + adds server time.
 *  Used by the LatencyMonitor to compute real end-to-end delay. */
export const pingLatency = createServerFn({ method: "POST" })
  .inputValidator(z.object({ clientSentAt: z.number() }))
  .handler(async ({ data }) => {
    return { clientSentAt: data.clientSentAt, serverAt: Date.now() };
  });
