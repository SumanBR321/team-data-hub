export type Health = {
  status: "ok";
  service: "team-data-hub";
  time: string;
};

// Pure function so it can be tested without a server (R-05).
// Step 3.3 adds a database ping here.
export function getHealth(now: Date = new Date()): Health {
  return { status: "ok", service: "team-data-hub", time: now.toISOString() };
}
