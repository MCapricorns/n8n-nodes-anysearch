import type { CapabilityRuleMap, FieldRule } from './parameterRules';
import { booleanValue, choice, dateValue, format, providerDate } from './parameterRules';

const annualSalary: FieldRule = {
	expected: 'a numeric annual salary in USD',
	matches(value) {
		if (typeof value === 'number') return Number.isFinite(value);
		return typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value);
	},
};

// 'One or more place names (max 3; extra names are ignored) or "lat,lng" coordinates. Separate
// names with comma, semicolon, 、, ；, "and", or 和. Invalid coordinates (out of range, elevation,
// a lone number, or a numeric-only list), inputs over 120 characters, or control characters return
// PARAM_INVALID. A numeric token mixed with a name (e.g. "Beijing;38.9") is treated as an extra
// location ... and is not searched.'
const aqiLocation: FieldRule = {
	matches(value) {
		if (typeof value !== 'string' || [...value].length > 120 || /\p{Cc}/u.test(value)) {
			return false;
		}
		// A comma separates names, but also latitude and longitude inside one pair.
		const groups = value
			.split(/;|；|、|\s*和\s*|\s+and\s+/i)
			.map((part) => part.trim())
			.filter(Boolean);
		// The provider resolves names itself; extra names are ignored, not rejected.
		if (groups.some((part) => !/^[\d\s,.+-]+$/.test(part))) return true;
		if (groups.length === 0) return false;
		const coordinate = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
		return groups.every((part) => {
			const [lat, lng, extra] = part.split(/\s*,\s*/);
			return (
				extra === undefined &&
				lat !== undefined &&
				lng !== undefined &&
				coordinate.test(lat) &&
				coordinate.test(lng) &&
				Math.abs(Number(lat)) <= 90 &&
				Math.abs(Number(lng)) <= 180
			);
		});
	},
	expected:
		'place names or "lat,lng" coordinates, at most 120 characters without control characters',
};

export const domainParameterRules: CapabilityRuleMap = {
	'agriculture.stats': {
		fields: {
			domain: choice(
				'production',
				'trade',
				'prices',
				'inputs',
				'land',
				'emissions',
				'food_security',
				'population',
				'investment',
				'forestry',
				'census',
				'other',
			),
			// "Year or comma-separated years."
			year: format(/^\d{4}(?:,\d{4})*$/, 'a four-digit year or comma-separated years'),
		},
	},
	'business.company': {
		fields: { type: choice('ChineseEnterprise', 'GlobalLEI', 'USFilings') },
	},
	'business.jobs': {
		fields: {
			salary_min: annualSalary,
			type: choice('GeneralJobs', 'RemoteJobs', 'USFederalJobs'),
		},
	},
	'business.people': {
		fields: { type: choice('PeopleSearch', 'EmailLookup') },
	},
	'business.trade': {
		fields: {
			date_start: dateValue('YYYY'),
			flow: choice('export', 'import', 'both'),
			hs_code: format(/^(?:\d{2}|\d{4}|\d{6}|\d{10})$/, 'an HS code with 2, 4, 6, or 10 digits'),
			type: choice('GlobalBilateralTrade', 'USImportExport'),
		},
	},
	'code.snippet': {
		fields: { regex: booleanValue },
	},
	'energy.electricity': {
		fields: {
			date_start: providerDate,
			date_end: providerDate,
			metric: choice('price', 'generation', 'emissions', 'demand', 'capacity'),
			type: choice('EUElectricity', 'AustralianElectricity', 'USEnergyData', 'GlobalElectricity'),
		},
	},
	'energy.production': {
		fields: {
			date_start: providerDate,
			frequency: choice('monthly', 'annual', 'quarterly'),
			type: choice('USEnergyData'),
		},
	},
	'environment.aqi': { fields: { location: aqiLocation } },
	// "Enum values: asset, discover."
	'resource.image': { fields: { type: choice('asset', 'discover') } },
	'health.drug': {
		fields: { type: choice('name', 'ndc', 'upc') },
	},
	'ip.global': {
		fields: { date_start: providerDate, type: choice('GlobalPatent') },
	},
};
