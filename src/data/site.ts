export type Theme = 'dark' | 'light';

export type ProjectLinkKind = 'github' | 'website' | 'modrinth' | 'curseforge' | 'releases';

export interface ProjectLink {
  kind: ProjectLinkKind;
  label: string;
  href: string;
}

export interface RepoData {
  name: string;
  description: string | null;
  homepage: string | null;
  stargazers_count: number;
  language: string | null;
  pushed_at: string | null;
  updated_at: string | null;
}

export interface ProjectEntry {
  name: string;
  links: ProjectLink[];
  fallback: RepoData;
}

export const SITE = {
  handle: 'bottledpepsi',
  role: 'developer',
  githubUsername: 'bottledpepsi',
  cacheTtlMs: 30 * 60 * 1000,
  socialLinks: [
    {
      id: 'github',
      label: 'GitHub',
      href: 'https://github.com/bottledpepsi',
      ariaLabel: 'GitHub profile (opens in new tab)',
    },
    {
      id: 'x',
      label: 'X',
      href: 'https://x.com/bottledpepsi',
      ariaLabel: 'X (Twitter) profile (opens in new tab)',
    },
    {
      id: 'discord',
      label: 'Discord',
      href: 'https://discord.com/users/527724050160549918',
      ariaLabel: 'Discord profile (opens in new tab)',
    },
  ],
  languageColors: {
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    HTML: '#e34c26',
    CSS: '#563d7c',
    Python: '#3572A5',
    Java: '#b07219',
    'C++': '#f34b7d',
    C: '#6e7681',
    Go: '#00ADD8',
    Rust: '#dea584',
  } as Record<string, string>,
  projects: [
    {
      name: 'C-Chess',
      links: [
        { kind: 'github', label: 'GitHub', href: 'https://github.com/bottledpepsi/C-Chess' },
        { kind: 'website', label: 'Website', href: 'https://bottledpepsi.github.io/C-Chess/' },
      ],
      fallback: {
        name: 'C-Chess',
        description:
          'C-Chess is a port of Python-Chess, written in modern C++20 and rendered with SFML.',
        homepage: 'https://bottledpepsi.github.io/C-Chess/',
        stargazers_count: 0,
        language: 'C++',
        pushed_at: '2026-12-14T08:18:17Z',
        updated_at: '2026-12-14T08:25:37Z',
      },
    },
    {
      name: 'Python-Chess',
      links: [
        { kind: 'github', label: 'GitHub', href: 'https://github.com/bottledpepsi/Python-Chess' },
        { kind: 'website', label: 'Website', href: 'https://bottledpepsi.github.io/Python-Chess/' },
        {
          kind: 'releases',
          label: 'Releases',
          href: 'https://github.com/bottledpepsi/Python-Chess/releases',
        },
      ],
      fallback: {
        name: 'Python-Chess',
        description: 'A desktop chess game built with Python and pygame.',
        homepage: 'https://bottledpepsi.github.io/Python-Chess/',
        stargazers_count: 0,
        language: 'Python',
        pushed_at: '2026-12-08T09:49:23Z',
        updated_at: '2026-08-20T14:44:02Z',
      },
    },
    {
      name: 'MineTuner-HUD',
      links: [
        { kind: 'github', label: 'GitHub', href: 'https://github.com/bottledpepsi/MineTuner-HUD' },
        { kind: 'website', label: 'Website', href: 'https://bottledpepsi.github.io/MineTuner-HUD/' },
        { kind: 'modrinth', label: 'Modrinth', href: 'https://modrinth.com/mod/minetuner' },
        {
          kind: 'curseforge',
          label: 'CurseForge',
          href: 'https://www.curseforge.com/minecraft/mc-mods/minetuner',
        },
      ],
      fallback: {
        name: 'MineTuner-HUD',
        description: 'Highly customizable performance HUD for Minecraft.',
        homepage: 'https://bottledpepsi.github.io/MineTuner-HUD/',
        stargazers_count: 0,
        language: 'Java',
        pushed_at: '2026-10-24T11:45:43Z',
        updated_at: '2026-10-24T11:41:15Z',
      },
    },
  ] satisfies ProjectEntry[],
} as const;
