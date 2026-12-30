import { useState } from "react";
import { apiRequest } from "../services/gameApi";

export type Profile = {
  username: string; bio: string; rating: number;
  wins: number; losses: number; draws: number;
};

export default function Account({ profile, change }: {
  profile: Profile | null; change: (profile: Profile | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submit(action: string, body: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<Profile>("/account/" + action, {
        method: "POST", body: JSON.stringify(body),
      });
      change(action === "logout" ? null : result);
      if (action === "profile") setNotice("Profile saved.");
      else setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update account.");
    } finally { setBusy(false); }
  }

  return <>
    <button className="account-toggle" aria-expanded={open}
      onClick={() => { setOpen(!open); setError(""); setNotice(""); }}>
      {profile ? profile.username + " / " + profile.rating + " Elo" : "Sign in"}
    </button>
    {open && <section className="panel account">
      {profile ? <>
        <h2>{profile.username}</h2>
        <div className="stats">{[["Elo",profile.rating],["Wins",profile.wins],["Losses",profile.losses],["Draws",profile.draws]].map(([label,value]) =>
          <div key={label}><strong>{value}</strong>{label}</div>)}</div>
        <p>Only games between two signed-in players count toward these stats. Ratings start at 1200.</p>
        <form onSubmit={e => {
          e.preventDefault();
          void submit("profile", { bio: new FormData(e.currentTarget).get("bio") });
        }}>
          <label>About me<input name="bio" maxLength={160} defaultValue={profile.bio} /></label>
          <button className="primary" disabled={busy}>Save profile</button>
          <button type="button" disabled={busy} onClick={() => void submit("logout", {})}>Sign out</button>
        </form>
      </> : <>
        <h2>{register ? "Create your account" : "Welcome back"}</h2>
        <p>Sign in to play rated games and access your history across devices.</p>
        <form key={String(register)} onSubmit={e => {
          e.preventDefault();
          void submit(register ? "register" : "login", Object.fromEntries(new FormData(e.currentTarget)));
        }}>
          <label>Username<input name="username" autoComplete="username" required pattern="[a-zA-Z0-9_]{3,24}"
            title="3 to 24 letters, numbers or underscores" maxLength={24} /></label>
          <label>Password<input type="password" name="password" required minLength={12} maxLength={128}
            autoComplete={register ? "new-password" : "current-password"} /></label>
          <button disabled={busy} className="primary">{register ? "Register" : "Continue"}</button>
        </form>
        {register && <p>Use 3 to 24 letters, numbers or underscores for your username and at least 12 characters for your password.</p>}
        <button className="account-switch" disabled={busy} onClick={() => { setRegister(!register); setError(""); }}>
          {register ? "Already registered? Sign in" : "Create account"}
        </button>
      </>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>}
  </>;
}
