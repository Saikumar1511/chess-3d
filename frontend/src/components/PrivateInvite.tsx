import { useState } from "react";

export default function PrivateInvite({ id }: { id: number }) {
  const [copied, setCopied] = useState(false);
  const code = localStorage.getItem("chess.invite." + id);
  if (!code) return <p>Open the original browser to copy this invitation.</p>;
  const link = location.href.split("#")[0] + "#invite=" + id + "." + code;
  return <>
    <p>Share this single-use link with your opponent. Only the players can view this game.</p>
    {["127.0.0.1", "localhost", "[::1]"].includes(location.hostname) &&
      <p>This link only works on this computer. For another device, open the app using a shared network address first.</p>}
    <div className="private-link">
      <input readOnly aria-label="Private invitation link" value={link} onFocus={e => e.target.select()} />
      <button onClick={async event => {
        const input = event.currentTarget.previousElementSibling as HTMLInputElement;
        try {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        } catch { input.focus(); input.select(); }
      }}>{copied ? "Copied" : "Copy link"}</button>
    </div>
  </>;
}
