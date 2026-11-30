# Cloud Functions configuration

## Optional Bright Data Google Shopping search

Bright Data is disabled by default. It uses the official keyword-search dataset
(`gd_m31f2k0d2m1bah4f3b`), starts a background scrape on a cache miss, and
serves completed results from Firestore for 24 hours. The first search can show
results from existing providers while Bright Data prepares its result; a
scheduled function checks pending snapshots once per minute.

The integration requests at most 10 records per search query. Bright Data's
public pricing currently includes 5,000 records/month in its free tier; further
usage may be billed. Review the current Bright Data plan and set account spend
limits before enabling it.

1. Store the API token as a Firebase Functions secret:

   ```sh
   firebase functions:secrets:set BRIGHTDATA_API_KEY
   ```

   Never put the token in source control, `.env`, or chat.
2. Set `BRIGHTDATA_ENABLED=true` in the project-specific Functions dotenv file,
   for example `functions/.env.dream-closet-4d254`. Keep it `false` until the
   token, dataset access, Firestore indexes/TTL policy, and spend limits are
   verified.
3. Deploy the Firestore indexes and Functions:

   ```sh
   firebase deploy --only firestore:indexes,functions
   ```

The documented keyword-search dataset returns Google Shopping product URLs, not
guaranteed retailer-direct URLs. If a seller URL is present, the product card
uses it; otherwise it links to the Google Shopping listing. These marketplace
results are not counted as direct retailer sources. Bright Data results are
supplemental; ASOS and the existing marketplace provider remain active if
Bright Data is disabled or unavailable.

## Search personalization

Registered-user searches may use onboarding categories and brands plus up to
five recent saved items and five recent saved searches to influence relevance ordering.
Search wording remains the primary signal, explicit sort choices are preserved,
and personalization never filters out otherwise relevant products. Anonymous
searches do not load profile or saved data. If personalization data cannot be
loaded, search continues with standard relevance ranking and returns a warning.
