export type Health = {
  status: "ok" | "degraded";
  service: "team-data-hub";
  database: "up" | "down";
  time: string;
};

// Pure function so it can be tested without a server or database (R-05):
// the caller passes in whether the database answered.
export function getHealth(databaseUp: boolean, now: Date = new Date()): Health {
  return {
    status: databaseUp ? "ok" : "degraded",
    service: "team-data-hub",
    database: databaseUp ? "up" : "down",
    time: now.toISOString(),
  };
}
