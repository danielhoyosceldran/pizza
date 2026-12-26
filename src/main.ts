import { registerServiceWorker } from './pwa/register';
import { setupCook } from './ui/cook';
import { setupDone } from './ui/done';
import { setupIdeas } from './ui/ideas';
import { setupPlace } from './ui/place';
import { setupSettings } from './ui/settings';
import { setupSteps } from './ui/steps';

setupSettings();
setupDone();
setupCook();
setupPlace();
setupSteps();
setupIdeas();
registerServiceWorker();

const root = document.documentElement;
/** Past this, the still of the hero takes the place of a dough that has not arrived. */
const PATIENCE = 6000;

/** The 3D comes after the page is painted and quiet: the text never waits for it. */
function tellStory(): void {
  if (root.dataset['mode'] !== 'story') return void import('./story').then(({ stopStory }) => stopStory(), () => {});
  const begin = (): void => {
    setTimeout(() => { if (root.dataset['stage'] !== 'live') root.dataset['late'] = ''; }, PATIENCE);
    import('./story').then(({ startStory }) => { if (root.dataset['mode'] === 'story') startStory(); }, () => { root.dataset['late'] = ''; });
  };
  const rest = (): void => void ('requestIdleCallback' in window ? requestIdleCallback(begin, { timeout: 2000 }) : setTimeout(begin, 200));
  if (document.readyState === 'complete') rest();
  else addEventListener('load', rest, { once: true });
}
if (root.dataset['mode'] === 'story') tellStory();
addEventListener('story', tellStory);
