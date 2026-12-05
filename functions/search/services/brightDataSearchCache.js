const {createHash, randomUUID} = require('node:crypto');
const axios = require('axios');
const {
  normalizeBrightDataProduct,
} = require('../normalization/normalizeBrightDataProduct');
const {buildSearchQuery} = require('../utils/buildSearchQuery');
const {providerError} = require('./providerExecution');

const BRIGHTDATA_DATASET_ID = 'gd_m31f2k0d2m1bah4f3b';
const BRIGHTDATA_API_URL = 'https://api.brightdata.com/datasets/v3';
const CACHE_COLLECTION = 'brightDataSearchCache';
const MAX_RESULTS_PER_QUERY = 10;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PENDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SNAPSHOT_POLL_INTERVAL_MS = 60 * 1000;
const TRIGGER_RECOVERY_MS = 5 * 60 * 1000;
const RETRY_DELAY_MS = 5 * 60 * 1000;
const MAX_POLL_ATTEMPTS = 20;
const MAX_JOBS_PER_POLL = 4;
const MAX_CACHE_BYTES = 500000;

const isBrightDataEnabled = (env = process.env) =>
  env.BRIGHTDATA_ENABLED === 'true';

const getApiKey = (env = process.env) => {
  const value = typeof env.BRIGHTDATA_API_KEY === 'string' ?
    env.BRIGHTDATA_API_KEY.trim() :
    '';
  if (!value) {
    throw providerError('PROVIDER_CONFIGURATION');
  }
  return value;
};

const buildShoppingUrl = (query) => {
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('udm', '28');
  url.searchParams.set('q', query);
  url.searchParams.set('hl', 'en');
  url.searchParams.set('gl', 'us');
  return url.href;
};

const cacheKeyFor = (query, datasetId = BRIGHTDATA_DATASET_ID) =>
  createHash('sha256')
      .update(`${datasetId}|US|${query.normalize('NFKC').toLowerCase().trim()}`)
      .digest('hex');

const createBrightDataSearchCache = ({
  db,
  axiosInstance = axios,
  env = process.env,
  clock = Date.now,
  datasetId = BRIGHTDATA_DATASET_ID,
} = {}) => {
  if (!db || typeof db.collection !== 'function' ||
      typeof db.runTransaction !== 'function') {
    throw new TypeError('Firestore is required for the Bright Data cache.');
  }

  const collection = db.collection(CACHE_COLLECTION);

  const search = async ({query, gender = '', page = 1, signal}) => {
    const searchQuery = buildSearchQuery(query, gender);
    if (!searchQuery || Number(page) > 1) {
      return {products: [], pending: false};
    }

    const apiKey = getApiKey(env);
    const now = clock();
    const cacheRef = collection.doc(cacheKeyFor(searchQuery, datasetId));
    const claim = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(cacheRef);
      const cached = snapshot.exists ? snapshot.data() : {};
      const products = Array.isArray(cached.products) ? cached.products : [];

      if (cached.status === 'ready' &&
          Number.isSafeInteger(cached.expiresAtMs) &&
          cached.expiresAtMs > now) {
        return {products, pending: false};
      }

      if (cached.status === 'pending') {
        return {products, pending: true};
      }

      if (cached.status === 'triggering' &&
          Number.isSafeInteger(cached.triggerStartedAtMs) &&
          now - cached.triggerStartedAtMs < TRIGGER_RECOVERY_MS) {
        return {products, pending: true};
      }

      if (cached.status === 'failed' &&
          Number.isSafeInteger(cached.retryAtMs) &&
          cached.retryAtMs > now) {
        return {failed: true};
      }

      const requestId = randomUUID();
      transaction.set(cacheRef, {
        version: 1,
        status: 'triggering',
        requestId,
        triggerStartedAtMs: now,
        updatedAtMs: now,
        expiresAt: new Date(now + PENDING_TTL_MS),
        products,
      }, {merge: true});
      return {products, pending: true, requestId, shouldTrigger: true};
    });

    if (claim.failed) {
      throw providerError('PROVIDER_UPSTREAM');
    }

    if (!claim.shouldTrigger) {
      return {products: claim.products, pending: claim.pending};
    }

    try {
      const response = await axiosInstance.post(
          `${BRIGHTDATA_API_URL}/trigger`,
          {
            input: [{url: buildShoppingUrl(searchQuery)}],
            limit_per_input: MAX_RESULTS_PER_QUERY,
          },
          {
            params: {
              dataset_id: datasetId,
              format: 'json',
              notify: false,
              include_errors: true,
            },
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 8000,
            signal,
          },
      );
      const snapshotId = response.data?.snapshot_id;
      if (typeof snapshotId !== 'string' || !snapshotId.trim()) {
        throw providerError('PROVIDER_RESPONSE_INVALID');
      }

      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(cacheRef);
        const current = snapshot.exists ? snapshot.data() : {};
        if (current.requestId === claim.requestId &&
            current.status === 'triggering') {
          transaction.update(cacheRef, {
            status: 'pending',
            snapshotId: snapshotId.trim(),
            nextPollAtMs: clock(),
            updatedAtMs: clock(),
          });
        }
      });
    } catch (error) {
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(cacheRef);
        const current = snapshot.exists ? snapshot.data() : {};
        if (current.requestId === claim.requestId &&
            current.status === 'triggering') {
          const failedAt = clock();
          transaction.update(cacheRef, {
            status: 'failed',
            retryAtMs: failedAt + RETRY_DELAY_MS,
            updatedAtMs: failedAt,
            lastFailure: error?.code === 'PROVIDER_RESPONSE_INVALID' ?
              'invalid_trigger_response' :
              'trigger_failed',
            expiresAt: new Date(failedAt + PENDING_TTL_MS),
          });
        }
      });
      throw error;
    }

    return {products: claim.products, pending: true};
  };

  const pollPending = async () => {
    const apiKey = getApiKey(env);
    const now = clock();
    const due = await collection
        .where('status', '==', 'pending')
        .where('nextPollAtMs', '<=', now)
        .limit(MAX_JOBS_PER_POLL)
        .get();
    const summary = {checked: 0, pending: 0, ready: 0, failed: 0};

    for (const document of due.docs) {
      const cacheRef = collection.doc(document.id);
      const leaseId = randomUUID();
      const lease = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(cacheRef);
        const cached = snapshot.exists ? snapshot.data() : {};
        if (cached.status !== 'pending' ||
            !Number.isSafeInteger(cached.nextPollAtMs) ||
            cached.nextPollAtMs > clock() ||
            (Number.isSafeInteger(cached.pollLeaseUntilMs) &&
              cached.pollLeaseUntilMs > clock())) {
          return null;
        }
        transaction.update(cacheRef, {
          pollLeaseId: leaseId,
          pollLeaseUntilMs: clock() + 30000,
        });
        return {snapshotId: cached.snapshotId, attempts: cached.pollAttempts || 0};
      });
      if (!lease || typeof lease.snapshotId !== 'string' ||
          !lease.snapshotId.trim()) {
        continue;
      }

      summary.checked += 1;
      try {
        const requestConfig = {
          headers: {Authorization: `Bearer ${apiKey}`},
          timeout: 8000,
        };
        const progress = await axiosInstance.get(
            `${BRIGHTDATA_API_URL}/progress/${encodeURIComponent(lease.snapshotId)}`,
            requestConfig,
        );
        const state = typeof progress.data?.status === 'string' ?
          progress.data.status.toLowerCase() :
          '';

        if (state === 'failed' || state === 'canceled') {
          await markPollFailure({
            db,
            cacheRef,
            leaseId,
            now: clock(),
            failure: `snapshot_${state}`,
            force: true,
          });
          summary.failed += 1;
          continue;
        }

        if (state !== 'ready') {
          const attempts = lease.attempts + 1;
          if (attempts >= MAX_POLL_ATTEMPTS) {
            await markPollFailure({
              db, cacheRef, leaseId, now: clock(),
              failure: 'snapshot_timeout',
            });
            summary.failed += 1;
          } else {
            const checkedAt = clock();
            await db.runTransaction(async (transaction) => {
              const currentSnapshot = await transaction.get(cacheRef);
              const current = currentSnapshot.exists ?
                currentSnapshot.data() :
                {};
              if (current.pollLeaseId === leaseId) {
                transaction.update(cacheRef, {
                  nextPollAtMs: checkedAt + SNAPSHOT_POLL_INTERVAL_MS,
                  pollAttempts: attempts,
                  pollLeaseId: null,
                  pollLeaseUntilMs: 0,
                  updatedAtMs: checkedAt,
                });
              }
            });
            summary.pending += 1;
          }
          continue;
        }

        const response = await axiosInstance.get(
            `${BRIGHTDATA_API_URL}/snapshot/${encodeURIComponent(lease.snapshotId)}`,
            {...requestConfig, params: {format: 'json'}},
        );
        if (!Array.isArray(response.data)) {
          throw providerError('PROVIDER_RESPONSE_INVALID');
        }
        const products = response.data.map(normalizeBrightDataProduct)
            .filter(Boolean)
            .slice(0, MAX_RESULTS_PER_QUERY);
        if (response.data.length && !products.length) {
          throw providerError('PROVIDER_DATA_INVALID');
        }
        if (Buffer.byteLength(JSON.stringify(products), 'utf8') >
            MAX_CACHE_BYTES) {
          throw providerError('PROVIDER_DATA_INVALID');
        }
        const finishedAt = clock();
        await db.runTransaction(async (transaction) => {
          const currentSnapshot = await transaction.get(cacheRef);
          const current = currentSnapshot.exists ?
            currentSnapshot.data() :
            {};
          if (current.pollLeaseId === leaseId) {
            transaction.update(cacheRef, {
              status: 'ready',
              products,
              expiresAtMs: finishedAt + CACHE_TTL_MS,
              expiresAt: new Date(finishedAt + CACHE_TTL_MS),
              nextPollAtMs: 0,
              pollAttempts: 0,
              pollLeaseId: null,
              pollLeaseUntilMs: 0,
              updatedAtMs: finishedAt,
              lastFailure: null,
            });
          }
        });
        summary.ready += 1;
      } catch (error) {
        const invalidResponse =
          error?.code === 'PROVIDER_RESPONSE_INVALID' ||
          error?.code === 'PROVIDER_DATA_INVALID';
        await markPollFailure({
          db,
          cacheRef,
          leaseId,
          now: clock(),
          failure: invalidResponse ?
            'invalid_snapshot_response' :
            'snapshot_fetch_failed',
          force: invalidResponse,
        });
        summary.failed += 1;
      }
    }
    return summary;
  };

  return {search, pollPending};
};

const markPollFailure = async ({db, cacheRef, leaseId, now, failure, force = false}) => {
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(cacheRef);
    const cached = snapshot.exists ? snapshot.data() : {};
    if (cached.pollLeaseId !== leaseId) {
      return;
    }
    const attempts = (cached.pollAttempts || 0) + 1;
    const exhausted = force || attempts >= MAX_POLL_ATTEMPTS;
    transaction.update(cacheRef, {
      status: exhausted ? 'failed' : 'pending',
      retryAtMs: exhausted ? now + RETRY_DELAY_MS : null,
      nextPollAtMs: exhausted ? 0 : now + SNAPSHOT_POLL_INTERVAL_MS,
      pollAttempts: attempts,
      pollLeaseId: null,
      pollLeaseUntilMs: 0,
      updatedAtMs: now,
      lastFailure: failure,
      expiresAt: new Date(now + PENDING_TTL_MS),
    });
  });
};

module.exports = {
  BRIGHTDATA_DATASET_ID,
  CACHE_COLLECTION,
  MAX_RESULTS_PER_QUERY,
  CACHE_TTL_MS,
  SNAPSHOT_POLL_INTERVAL_MS,
  MAX_JOBS_PER_POLL,
  isBrightDataEnabled,
  getApiKey,
  buildShoppingUrl,
  cacheKeyFor,
  createBrightDataSearchCache,
};
