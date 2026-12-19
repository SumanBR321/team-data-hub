import { redirect } from "next/navigation";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { decideSignIn, findUserForSignIn, loadSessionUser, logDenied, recordSignIn, type SessionUser } from "@/lib/signin";

// Google sign-in through Auth.js (R-09, D-19). Settings come from .env, never from code (G-05):
//   AUTH_SECRET (signs the session cookie), AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
// The session cookie holds only our user id (D-27); role and team are loaded fresh on every request.

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  callbacks: {
    // Runs when Google sends the user back. Returning a path sends them there instead of signing in.
    async signIn({ profile }) {
      const email = typeof profile?.email === "string" ? profile.email : "";
      const row = email ? await findUserForSignIn(email) : null;
      const decision = decideSignIn(row, profile?.email_verified === true);
      if (decision !== "allow") {
        logDenied(decision);
        return "/not-invited";
      }
      await recordSignIn(row!.id);
      return true;
    },
    // Put only our user id into the (encrypted) session cookie.
    async jwt({ token, profile }) {
      if (profile?.email) {
        const row = await findUserForSignIn(profile.email);
        if (row) token.uid = row.id;
      }
      return { uid: token.uid, sub: token.sub, iat: token.iat, exp: token.exp, jti: token.jti };
    },
    async session({ session, token }) {
      return { ...session, uid: typeof token.uid === "number" ? token.uid : undefined };
    },
  },
});

// The signed-in user, freshly loaded from the database, or null.
export async function currentUser(): Promise<SessionUser | null> {
  const session = (await auth()) as { uid?: number } | null;
  return session?.uid ? loadSessionUser(session.uid) : null;
}

// For pages that need someone signed in: sends everyone else to the sign-in page.
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/signin");
  return user;
}
