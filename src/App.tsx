import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Background } from './components/Background';
import { ProjectCard } from './components/ProjectCard';
import { SocialLinks } from './components/SocialLinks';
import { SITE, type Theme } from './data/site';
import { loadAllProjects, type ResolvedProject } from './lib/repos';

function readInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [projects, setProjects] = useState<ResolvedProject[] | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Storage blocked
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    loadAllProjects().then((items) => {
      if (active) setProjects(items);
    });
    return () => {
      active = false;
    };
  }, []);

  const isDark = theme === 'dark';
  const toggleLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <div className="relative flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--bg)]"
      >
        Skip to main content
      </a>

      <Background theme={theme} />

      <div className="relative z-20 flex justify-end px-5 pt-4 sm:px-7 sm:pt-5">
        <button
          type="button"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="surface-card surface-interactive flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text)]"
        >
          <Sun
            className={`absolute h-[18px] w-[18px] transition-opacity duration-[320ms] ease-in-out ${
              isDark ? 'opacity-0' : 'opacity-100'
            }`}
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <Moon
            className={`absolute h-[18px] w-[18px] transition-opacity duration-[320ms] ease-in-out ${
              isDark ? 'opacity-100' : 'opacity-0'
            }`}
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </button>
      </div>

      <main
        id="main-content"
        className="relative z-10 mx-auto flex w-full max-w-[650px] flex-1 flex-col justify-center px-5 pb-6 pt-2 sm:px-6 sm:pb-8 sm:pt-3"
      >
        <header className="mb-8 text-center sm:mb-9">
          <h1 className="font-display title-sheen text-balance text-[clamp(2.25rem,5.5vw,3.2rem)] font-bold leading-[1.08] tracking-[-0.035em]">
            {SITE.handle}
          </h1>
          <p
            className="animate-reveal mt-1.5 text-[16px] text-[var(--text-muted)]"
            style={{ animationDelay: '60ms' }}
          >
            {SITE.role}
          </p>
        </header>

        <div className="flex flex-col gap-7 sm:gap-8">
          <SocialLinks />

          <section
            aria-labelledby="projects-heading"
            className="animate-reveal"
            style={{ animationDelay: '170ms' }}
          >
            <h2
              id="projects-heading"
              className="mb-3 pl-0.5 text-[13px] font-medium text-[var(--text-muted)]"
            >
              Projects
            </h2>
            <div className="flex flex-col gap-3">
              {projects
                ? projects.map((project, index) => (
                    <ProjectCard
                      key={project.name}
                      name={project.name}
                      project={project}
                      index={index}
                    />
                  ))
                : SITE.projects.map((p, index) => (
                    <ProjectCard key={p.name} name={p.name} index={index} />
                  ))}
            </div>
          </section>
        </div>
      </main>

      <footer
        className="animate-reveal relative z-10 pb-5 pt-2 text-center text-[13px] text-[var(--text-muted)]"
        style={{ animationDelay: '320ms' }}
      >
        <span className="opacity-75">
          &copy; {new Date().getFullYear()} {SITE.handle}
        </span>
      </footer>
    </div>
  );
}
