import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping the fetch. Cards will use sample data.');
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join('; '));
  return json.data;
}

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const login = config.username;

try {
  const base = await gql(`query($login:String!){ user(login:$login){
    createdAt
    followers{totalCount}
    pullRequests{totalCount}
    issues{totalCount}
    repositories(ownerAffiliations:OWNER){totalCount}
    contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } } }
  } }`, { login });
  const u = base.user;

  // commits: one request per calendar year since the account was created
  const startYear = new Date(u.createdAt).getUTCFullYear();
  const nowYear = new Date().getUTCFullYear();
  let aliases = '';
  for (let y = startYear; y <= nowYear; y++) {
    aliases += `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${y}-12-31T23:59:59Z"){ totalCommitContributions restrictedContributionsCount }\n`;
  }
  const years = await gql(`query($login:String!){ user(login:$login){ ${aliases} } }`, { login });
  let commits = 0;
  for (const v of Object.values(years.user)) commits += v.totalCommitContributions + v.restrictedContributionsCount;

  // repositories: stars and language sizes (own, non-fork), paginated
  let stars = 0;
  const langs = new Map();
  let cursor = null;
  for (;;) {
    const page = await gql(`query($login:String!,$cursor:String){ user(login:$login){
      repositories(ownerAffiliations:OWNER, isFork:false, first:50, after:$cursor){
        pageInfo{hasNextPage endCursor}
        nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
      } } }`, { login, cursor });
    const r = page.user.repositories;
    for (const n of r.nodes) {
      stars += n.stargazerCount;
      for (const e of n.languages.edges) {
        const cur = langs.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
        cur.size += e.size;
        langs.set(e.node.name, cur);
      }
    }
    if (!r.pageInfo.hasNextPage) break;
    cursor = r.pageInfo.endCursor;
  }

  const cal = u.contributionsCollection.contributionCalendar;
  const data = {
    login,
    fetchedAt: new Date().toISOString(),
    calendar: {
      total: cal.totalContributions,
      weeks: cal.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVELS[d.contributionLevel] ?? 0 }))),
    },
    totals: { commits, prs: u.pullRequests.totalCount, issues: u.issues.totalCount, stars, repos: u.repositories.totalCount, followers: u.followers.totalCount },
    languages: [...langs.values()].sort((a, b) => b.size - a.size),
  };
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data', 'github.json'), JSON.stringify(data));
  console.log(`Saved profile/data/github.json (${commits} commits, ${data.languages.length} languages)`);
} catch (err) {
  console.error('Fetch failed:', err.message);
  process.exit(1);
}
