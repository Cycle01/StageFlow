import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, api } from "../api";
import type { SocialKind, SocialPost, SocialSource } from "../types";
import { ArrowIcon, Segmented } from "./ui";

const ACCOUNTS: Record<SocialSource, string[]> = {
  instagram: ["nibiru.universe", "beachpleasefestival"],
  tiktok: ["nibiru", "beachpleasefestival"],
  facebook: ["nibiru.universe", "beachpleasefestival"],
  website: ["nibiru.net", "beachplease.ro"],
  organizer: ["StageFlow"],
};

const KIND_LABEL: Record<SocialKind, string> = {
  photo: "Photo",
  video: "Video",
  artist_announcement: "Artist",
  news: "News",
};

type Notify = (kind: "ok" | "error", text: string) => void;

/** Organizer-curated social feed: pick posts from the official accounts and they appear in the app's News tab. */
export function SocialPanel({ notify }: { notify: Notify }) {
  const [posts, setPosts] = useState<SocialPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<SocialSource>("instagram");
  const [account, setAccount] = useState(ACCOUNTS.instagram[0]);
  const [kind, setKind] = useState<SocialKind>("photo");
  const [caption, setCaption] = useState("");
  const [artist, setArtist] = useState("");
  const [url, setUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPosts(await api.social());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load posts.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await action();
      notify("ok", ok);
      await load();
      return true;
    } catch (err) {
      notify("error", err instanceof ApiError ? err.message : "Action failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const { image_url } = await api.upload(file);
      setImageUrl(image_url);
      notify("ok", "Image uploaded.");
    } catch (err) {
      notify("error", err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const done = await act(
      () =>
        api.createSocial({
          source,
          account: account.trim(),
          kind,
          caption: caption.trim(),
          artist_name: kind === "artist_announcement" ? artist.trim() || null : null,
          url: url.trim() || null,
          image_url: imageUrl.trim() || null,
          is_pinned: pinned,
        }),
      "Post published to the app.",
    );
    if (done) {
      setCaption("");
      setArtist("");
      setUrl("");
      setImageUrl("");
      setPinned(false);
    }
  }

  return (
    <div className="grid grid-cols-[25rem_minmax(0,1fr)] gap-5 items-start">
      <form onSubmit={submit} className="surface card sticky top-3">
        <h2>Add a post</h2>
        <Segmented<SocialSource>
          label="Source"
          value={source}
          onChange={(v) => {
            setSource(v);
            setAccount(ACCOUNTS[v][0]);
          }}
          options={[
            { value: "instagram", label: "Insta" },
            { value: "tiktok", label: "TikTok" },
            { value: "website", label: "Site" },
            { value: "organizer", label: "Us" },
          ]}
        />
        <div className="field">
          <label htmlFor="so-account">Account</label>
          <input id="so-account" className="input" list="so-accounts" value={account} onChange={(e) => setAccount(e.target.value)} maxLength={60} />
          <datalist id="so-accounts">
            {ACCOUNTS[source].map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </div>
        <Segmented<SocialKind>
          label="Post type"
          value={kind}
          onChange={setKind}
          options={(Object.keys(KIND_LABEL) as SocialKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        />
        {kind === "artist_announcement" && (
          <div className="field">
            <label htmlFor="so-artist">Artist</label>
            <input id="so-artist" className="input" value={artist} onChange={(e) => setArtist(e.target.value)} maxLength={80} />
          </div>
        )}
        <div className="field">
          <label htmlFor="so-caption">Caption</label>
          <textarea id="so-caption" className="input" rows={3} maxLength={600} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="so-url">Link to the original post</label>
          <input id="so-url" className="input" type="url" placeholder="https://www.instagram.com/p/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="so-image">Image</label>
          <input id="so-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
          <input className="input" type="url" placeholder="…or paste an image URL" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
          {imageUrl && <img src={imageUrl} alt="" className="social-preview" />}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to the top
        </label>
        <button type="submit" className="btn-pink" disabled={busy || !account.trim() || (!caption.trim() && !imageUrl.trim())}>
          Publish to the app <ArrowIcon />
        </button>
      </form>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="m-0">In the app ({posts?.filter((p) => !p.is_hidden).length ?? 0})</h2>
          <button type="button" className="ghost" onClick={load}>
            Refresh
          </button>
        </div>
        {error && <div className="surface p-6 text-crimson">{error}</div>}
        {!posts && !error && <div className="surface p-6 text-muted">Loading…</div>}
        {posts?.length === 0 && <div className="surface p-6 text-muted">No posts yet. Add the first one on the left.</div>}
        <div className="social-grid">
          {posts?.map((p) => (
            <article key={p.id} className={`surface social-card${p.is_hidden ? " hidden-post" : ""}`}>
              {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <div className="social-noimg">{KIND_LABEL[p.kind]}</div>}
              <div className="p-3 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="chip">{p.source}</span>
                  <span className="chip cyan">{KIND_LABEL[p.kind]}</span>
                  {p.is_pinned && <span className="chip amber">Pinned</span>}
                  {p.is_hidden && <span className="chip">Hidden</span>}
                </div>
                <b className="text-sm">@{p.account}{p.artist_name ? ` · ${p.artist_name}` : ""}</b>
                <p className="m-0 text-sm text-muted line-clamp-3">{p.caption}</p>
                <div className="flex gap-1.5 flex-wrap mt-1">
                  <button type="button" className="mini" disabled={busy} onClick={() => act(() => api.updateSocial(p.id, { is_pinned: !p.is_pinned }), p.is_pinned ? "Unpinned." : "Pinned.")}>
                    {p.is_pinned ? "Unpin" : "Pin"}
                  </button>
                  <button type="button" className="mini" disabled={busy} onClick={() => act(() => api.updateSocial(p.id, { is_hidden: !p.is_hidden }), p.is_hidden ? "Visible in the app." : "Hidden from the app.")}>
                    {p.is_hidden ? "Show" : "Hide"}
                  </button>
                  <button type="button" className="mini danger" disabled={busy} onClick={() => act(() => api.deleteSocial(p.id), "Post deleted.")}>
                    Delete
                  </button>
                  {p.url && (
                    <a className="mini" href={p.url} target="_blank" rel="noreferrer">
                      Open
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
