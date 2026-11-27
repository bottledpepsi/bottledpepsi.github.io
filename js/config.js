/* config.js — site settings (data only), exposed as window.BP_CONFIG */

window.BP_CONFIG = {
  githubUsername: 'bottledpepsi',

  /** Repositories shown in the Projects section. */
  projectNames: [
    'MineTuner-HUD',
    'Python-Chess',
    'C-Chess'
  ],

  /** Language name → dot colour (matches GitHub's palette). */
  languageColors: {
    JavaScript: '#f1e05a',
    TypeScript: '#3178c6',
    HTML:       '#e34c26',
    CSS:        '#563d7c',
    Python:     '#3572A5',
    Java:       '#b07219',
    'C++':      '#f34b7d',
    C:          '#555555',
    Go:         '#00ADD8',
    Rust:       '#dea584',
    Ruby:       '#701516',
    PHP:        '#4F5D95',
    Swift:      '#F05138',
    Kotlin:     '#A97BFF',
  },

  /** How long cached repo data counts as fresh (ms). */
  cacheTtlMs: 30 * 60 * 1000,
};
