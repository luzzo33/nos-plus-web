import alphaModal from './en/alphaModal.json';
import analysis from './en/analysis.json';
import apiKeys from './en/apiKeys.json';
import auth from './en/auth.json';
import common from './en/common.json';
import dashboard from './en/dashboard.json';
import docs from './en/docs.json';
import footer from './en/footer.json';
import holders from './en/holders.json';
import legal from './en/legal.json';
import monitor from './en/monitor.json';
import maintenance from './en/maintenance.json';
import nav from './en/nav.json';
import blog from './en/blog.json';
import openapi from './en/openapi.json';
import price from './en/price.json';
import raydium from './en/raydium.json';
import seo from './en/seo.json';
import settings from './en/settings.json';
import sentiment from './en/sentiment.json';
import stakersUnstakers from './en/stakersUnstakers.json';
import stakingDapp from './en/stakingDapp.json';
import stakingDetails from './en/stakingDetails.json';
import stakingAnalysis from './en/stakingAnalysis.json';
import status from './en/status.json';
import volume from './en/volume.json';
import widgets from './en/widgets.json';
import tokenomics from './en/tokenomics.json';

const navWithChangelog = {
  ...nav,
  changelog: nav.changelog ?? 'Changelog',
  descriptions: {
    ...nav.descriptions,
    changelog: nav.descriptions?.changelog ?? 'Review recent NOS.plus releases and updates',
  },
};

const footerWithChangelogLink = {
  ...footer,
  links: {
    ...footer.links,
    changelog: footer.links?.changelog ?? 'Changelog',
  },
};

const commonWithChangelogIntro = {
  ...common,
  changelogIntro:
    common.changelogIntro ??
    'Keep up with the latest NOS.plus releases, fixes, and feature drops.',
};

const en = {
  alphaModal,
  analysis,
  apiKeys,
  auth,
  common: commonWithChangelogIntro,
  dashboard,
  docs,
  footer: footerWithChangelogLink,
  holders,
  legal,
  monitor,
  maintenance,
  nav: navWithChangelog,
  blog,
  openapi,
  price,
  raydium,
  seo,
  settings,
  sentiment,
  stakersUnstakers,
  stakingDapp,
  stakingDetails,
  stakingAnalysis,
  status,
  volume,
  widgets,
  tokenomics,
};

export default en;
