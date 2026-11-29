const functions = require('firebase-functions/v1');
const {db} = require('../../config/firebase');
const {
  createBrightDataSearchCache,
  isBrightDataEnabled,
} = require('./brightDataSearchCache');

exports.refreshBrightDataSearchCache = functions
    .runWith({
      timeoutSeconds: 120,
      memory: '512MB',
      secrets: ['BRIGHTDATA_API_KEY'],
    })
    .pubsub.schedule('every 1 minutes')
    .onRun(async () => {
      if (!isBrightDataEnabled()) {
        return null;
      }
      const summary = await createBrightDataSearchCache({db}).pollPending();
      console.info('brightdata_cache_poll', summary);
      return null;
    });
