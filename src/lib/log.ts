import pino from "pino";

// One JSON object per line on stdout. Every cloud container service ships
// stdout to its log console, so no log files or agents are needed (R-25).
// Never log secrets or emails (G-05, D-30): redact the usual suspects.
export const log = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "team-data-hub" },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: ["email", "*.email", "token", "*.token", "authorization", "*.authorization", "cookie", "*.cookie"],
    censor: "[redacted]",
  },
});
