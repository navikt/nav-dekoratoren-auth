import { Counter, Gauge, Registry } from '@prometheus-io/client';

export const metricsRegistry = new Registry();

export const routes = ['auth', 'summary', 'identity'] as const;
export type Route = (typeof routes)[number];

// What a request turned out to be
// authenticated  - a token Texas vouches for, with a fødselsnummer and a level we know
// anonymous      - no token: nobody is logged in
// invalid_token  - a token Texas doesn't vouch for (expired, wrong audience, not a token)
// unusable_token - a token Texas vouches for, but without a fødselsnummer or with a level we don't know
// error          - Texas couldn't say (5xx)
export const outcomes = ['authenticated', 'anonymous', 'invalid_token', 'unusable_token', 'error'] as const;
export type Outcome = (typeof outcomes)[number];

const requestsCounter = new Counter({
	name: 'nav_dekoratoren_auth_requests_total',
	help: 'Requests answered, by route and by what the request turned out to be',
	// Not `endpoint`: the scrape sets that label to the port's name, and renames the app's own to exported_endpoint
	labelNames: ['route', 'outcome'] as const,
	registers: [metricsRegistry],
});

// Initialize all label combinations to 0, so rate()/increase() work from the first scrape
for (const route of routes) {
	for (const outcome of outcomes) {
		requestsCounter.inc({ route, outcome }, 0);
	}
}

export const countRequest = (route: Route, outcome: Outcome) => {
	requestsCounter.inc({ route, outcome });
};

// Where a logged-in user's name came from
// cached  - this pod had it
// shared  - another request for the same user was already asking PDL, and this one waited for its answer
// found   - PDL had it
// missing - PDL answered, without a name for the user
// failed  - PDL or its token failed, or took too long
export const nameSources = ['cached', 'shared', 'found', 'missing', 'failed'] as const;
export type NameSource = (typeof nameSources)[number];

const namesCounter = new Counter({
	name: 'nav_dekoratoren_auth_names_total',
	help: "Names looked up for /auth and /identity, by where the name came from. found, missing and failed are requests to PDL; cached and shared aren't",
	labelNames: ['source'] as const,
	registers: [metricsRegistry],
});

for (const source of nameSources) {
	namesCounter.inc({ source }, 0);
}

export const countName = (source: NameSource) => {
	namesCounter.inc({ source });
};

// What kind of number was masked as the name, when PDL had none. The kinds are @navikt/fnrvalidator's.
// fnr         - fødselsnummer
// dnr         - D-nummer
// hnr         - H-nummer, which ID-porten doesn't issue. Nav's synthetic test users (Dolly) look like one too
// tnr         - Test Norge's synthetic number, only in dev
// dnr-and-hnr - a synthetic D-nummer (Dolly), only in dev
// dnr-and-tnr - a synthetic D-nummer (Test Norge), only in dev
// invalid     - not a number fnrvalidator accepts, so the name is empty
export const identTypes = ['fnr', 'dnr', 'hnr', 'tnr', 'dnr-and-hnr', 'dnr-and-tnr', 'invalid'] as const;
export type IdentType = (typeof identTypes)[number];

// The routes with a name in them. /summary has none.
const namedRoutes = ['auth', 'identity'] as const satisfies readonly Route[];
export type NamedRoute = (typeof namedRoutes)[number];

const nameFallbacksCounter = new Counter({
	name: 'nav_dekoratoren_auth_name_fallbacks_total',
	help: 'Names answered with the masked fødselsnummer because PDL had none, by route and by the kind of number. invalid is answered with an empty name',
	labelNames: ['route', 'type'] as const,
	registers: [metricsRegistry],
});

for (const route of namedRoutes) {
	for (const type of identTypes) {
		nameFallbacksCounter.inc({ route, type }, 0);
	}
}

export const countNameFallback = (route: NamedRoute, type: IdentType) => {
	nameFallbacksCounter.inc({ route, type });
};

// Counted when the metrics are read. server/names/names.ts, which has the cache, says how.
export const observeNameCacheEntries = (count: () => number) =>
	new Gauge({
		name: 'nav_dekoratoren_auth_name_cache_entries',
		help: "Names this pod keeps that haven't expired, and the lookups in progress, as of the scrape",
		registers: [metricsRegistry],
		collect() {
			this.set(count());
		},
	});

const nameCacheEvictionsCounter = new Counter({
	name: 'nav_dekoratoren_auth_name_cache_evictions_total',
	help: 'Names dropped before they expired, to make room for a new one. More than a few means the cache is too small',
	registers: [metricsRegistry],
});

nameCacheEvictionsCounter.inc(0);

export const countNameCacheEviction = () => {
	nameCacheEvictionsCounter.inc();
};

// PDL GraphQL error-codes.
const pdlErrorCodes = new Set(['unauthenticated', 'unauthorized', 'not_found', 'bad_request', 'server_error']);

const pdlErrorsCounter = new Counter({
	name: 'nav_dekoratoren_auth_pdl_errors_total',
	help: "GraphQL errors in PDL's answers, by PDL's error code. PDL reports some failures on HTTP 200",
	labelNames: ['code'] as const,
	registers: [metricsRegistry],
});

for (const code of [...pdlErrorCodes, 'other']) {
	pdlErrorsCounter.inc({ code }, 0);
}

export const recordPdlErrors = (codes: string[]) => {
	for (const code of codes) {
		pdlErrorsCounter.inc({ code: pdlErrorCodes.has(code) ? code : 'other' });
	}
};
