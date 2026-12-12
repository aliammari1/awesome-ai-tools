/** Plain-language selection rule per curated collection, mirroring the match() function. */
export const collectionRules: Record<string, string> = {
  'open-source-coding':
    'Every entry recorded as open source in Code Generation & Development, AI Agents or Data Science & Analytics.',
  'open-source-all': 'Every entry recorded as open source, in any domain.',
  'ai-agents-and-workflows': 'Every entry recorded under AI Agents.',
  'research-and-search': 'Every entry recorded under AI Search & Research or Research & Education.',
  'creative-media-studio':
    'Every entry recorded under Creativity & Design, Video & Media or Audio & Music.',
  'recent-community-additions':
    'Every entry added through a community pull request or issue, newest first.',
};
