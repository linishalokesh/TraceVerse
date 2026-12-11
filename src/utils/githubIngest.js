import { parseProject, supportedPath, tryBackend } from "./codeParser";
export function parseRepoUrl(value) {
  const url = new URL(
    value.includes("://") ? value.trim() : "https://github.com/" + value.trim(),
  );
  const [owner, repo, tree, ...branch] = url.pathname
    .split("/")
    .filter(Boolean);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    ![owner, repo].every((v) => v && /^[\w.-]+$/.test(v)) ||
    (tree && (tree !== "tree" || !branch.length))
  )
    throw Error("Enter a GitHub owner/repository or repository URL.");
  return {
    owner,
    repo: repo.replace(/\.git$/, ""),
    ref: branch.map(decodeURIComponent).join("/") || "HEAD",
  };
}
export function selectTree(tree) {
  return tree
    .filter(
      (e) =>
        e.type === "blob" && supportedPath(e.path) && (e.size ?? 0) <= 500000,
    )
    .slice(0, 40);
}
export async function ingestGitHubRepo(url, api, onProgress) {
  const { owner, repo, ref } = parseRepoUrl(url),
    backend = await tryBackend(api, {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repoUrl: url }),
    });
  if (backend) return backend;
  async function get(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok)
      throw Error(
        [403, 429].includes(r.status)
          ? "GitHub rate limit or access restriction. Try a local ZIP."
          : r.status === 404
            ? "Repository or branch unavailable. Check the URL and public access."
            : "GitHub request failed (" + r.status + ").",
      );
    return r;
  }
  onProgress("Reading repository tree…");
  const tree = await (
    await get(
      "https://api.github.com/repos/" +
        owner +
        "/" +
        repo +
        "/git/trees/" +
        encodeURIComponent(ref) +
        "?recursive=1",
    )
  ).json();
  const entries = selectTree(tree.tree),
    files = {};
  for (const entry of entries) {
    onProgress(
      "Reading " +
        (Object.keys(files).length + 1) +
        " / " +
        entries.length +
        " · " +
        entry.path,
    );
    files[entry.path] = await (
      await get(
        "https://raw.githubusercontent.com/" +
          owner +
          "/" +
          repo +
          "/" +
          tree.sha +
          "/" +
          entry.path.split("/").map(encodeURIComponent).join("/"),
      )
    ).text();
  }
  return parseProject(repo, files);
}
