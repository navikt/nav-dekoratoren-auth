import { idnr } from '@navikt/fnrvalidator';
import type { IdentType } from '../metrics.ts';

/**
 * Masks the last 5 digits of any valid Norwegian identity-number.
 *
 * If the fnrvalidator library says the number is invalid, we just set it to an empty string. (Shouldn't really ever happen).
 */
export const masked = (ident: string): { name: string; type: IdentType } => {
	const result = idnr(ident);
	if (result.status !== 'valid') {
		return { name: '', type: 'invalid' };
	}
	return { name: `${ident.slice(0, 6)} *****`, type: result.type };
};
