import type { ComponentType } from "react";
import { clockTime, newsKindLabel } from "../format";
import type { NewsItem, NewsKind } from "../types";
import { BoltIcon, ClockIcon, MegaphoneIcon, WarningIcon } from "./ui";

const KIND_ICON: Record<NewsKind, ComponentType> = {
  announcement: MegaphoneIcon,
  schedule_change: ClockIcon,
  flash_offer: () => <BoltIcon />,
  safety: WarningIcon,
};

/** The strip under the header: what every phone is seeing right now. Pauses on hover. */
export function NewsTicker({ news }: { news: NewsItem[] }) {
  if (!news.length) return null;
  const items = news.slice(0, 6);
  return (
    <div className="surface ticker">
      <span className="chip flex items-center gap-2">
        <span className="dot" />
        On every phone
      </span>
      <div className="track">
        <div className="belt">
          {[0, 1].map((copy) =>
            items.map((n) => (
              <span key={`${copy}-${n.id}`} aria-hidden={copy === 1 ? true : undefined}>
                <em className="num">{clockTime(n.created_at)}</em>
                <b>{n.title}</b>
                {n.body ? ` — ${n.body}` : ""}
              </span>
            )),
          )}
        </div>
      </div>
    </div>
  );
}

export function NewsList({ news }: { news: NewsItem[] }) {
  return (
    <section className="surface card">
      <h2>Latest news</h2>
      <div className="flex flex-col">
        {news.map((n, i) => {
          const Icon = KIND_ICON[n.kind];
          return (
            <div key={n.id} className="news-item">
              <div>
                <div className={`flex gap-3 py-2.5 ${i ? "border-t border-hairline" : "pt-0"}`}>
                  <span className={`news-tag ${n.kind}`}>
                    <Icon />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3">
                      <span className="font-bold text-[0.9rem] truncate">{n.title}</span>
                      <span className="num text-xs text-muted shrink-0">{clockTime(n.created_at)}</span>
                    </div>
                    {n.body && <div className="text-[0.8rem] text-muted mt-0.5">{n.body}</div>}
                    <div className="label mt-1" style={{ fontSize: "0.62rem" }}>
                      {newsKindLabel[n.kind]}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
