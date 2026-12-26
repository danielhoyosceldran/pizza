import { registerServiceWorker } from './pwa/register';
import { setupCook } from './ui/cook';
import { setupDone } from './ui/done';
import { setupPlace } from './ui/place';
import { setupSettings } from './ui/settings';

setupSettings();
setupDone();
setupCook();
setupPlace();
registerServiceWorker();
