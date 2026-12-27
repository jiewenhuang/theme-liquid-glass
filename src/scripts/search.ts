import type {
  CategoryVoList,
  ListedPostVoList,
  SearchOption,
  SearchResult,
  TagVoList,
} from "@halo-dev/api-client";
import type { GlassSearchItem } from "../components/liquid-glass/glass-search";

const contentApi = "/apis/api.content.halo.run/v1alpha1";
const indexApi = "/apis/api.halo.run/v1alpha1/indices/-/search";

async function request<T>(
  url: string,
  signal: AbortSignal,
  query?: SearchOption,
): Promise<T> {
  const response = await fetch(url, {
    signal,
    ...(query && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(query),
    }),
  });
  if (!response.ok) throw new Error("Halo search: " + response.status);
  return response.json();
}

// A search engine may supply highlighted fragments, or even a slice of the
// original article HTML. Only pass text to GlassSearch, never rendered markup.
function plain(text = "") {
  if (!text) return "";
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&(?:amp|lt|gt|quot|#39|nbsp);/g,
      (entity) =>
        ({
          "&amp;": "&",
          "&lt;": "<",
          "&gt;": ">",
          "&quot;": '"',
          "&#39;": "'",
          "&nbsp;": " ",
        })[entity]!,
    )
    .replace(/\s+/g, " ")
    .trim();
}

function result(
  permalink?: string,
  title?: string,
  summary?: string,
): GlassSearchItem[] {
  const label = plain(title);
  if (!permalink || !label) return [];
  let url: URL;
  try {
    url = new URL(permalink, location.origin);
  } catch {
    return [];
  }
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol))
    return [];
  const description = plain(summary).slice(0, 180);
  return [{ value: url.href, label, description }];
}

export async function searchContent(query: string, signal: AbortSignal) {
  const keyword = query.trim();
  if (!keyword) {
    // Opening the content droplet with no query shows the latest public posts.
    const posts = await request<ListedPostVoList>(
      contentApi + "/posts?size=8&sort=spec.publishTime,desc",
      signal,
    );
    return posts.items.flatMap(({ spec, status }) =>
      result(status?.permalink, spec?.title, status?.excerpt),
    );
  }
  const results = await request<SearchResult>(indexApi, signal, {
    keyword,
    limit: 20,
    highlightPreTag: "",
    highlightPostTag: "",
  });
  return (results.hits ?? []).flatMap((hit) =>
    result(hit.permalink, hit.title, hit.description || hit.content),
  );
}

// Categories and tags are small, public catalogs. Fetch once per opening,
// and let GlassSearch match both their display names and slugs locally.
export async function loadTerms(
  kind: "categories" | "tags",
  signal: AbortSignal,
) {
  const items: GlassSearchItem[] = [];
  for (let page = 1; ; page++) {
    const batch = await request<CategoryVoList | TagVoList>(
      `${contentApi}/${kind}?page=${page}&size=200`,
      signal,
    );
    for (const { spec, status, postCount } of batch.items) {
      if (kind === "tags" && postCount === 0) continue;
      if (!spec || ("hideFromList" in spec && spec.hideFromList)) continue;
      for (const item of result(status?.permalink, spec.displayName)) {
        if (spec.slug) item.keywords = [spec.slug];
        items.push(item);
      }
    }
    if (!batch.hasNext || !batch.items.length) return items;
  }
}
