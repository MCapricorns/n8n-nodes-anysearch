import type { CapabilityRuleMap, FieldRule } from './parameterRules';
import {
	booleanValue,
	choice,
	choiceInsensitive,
	commaSeparated,
	dateValue,
	format,
	integer,
	providerDate,
} from './parameterRules';

const statsYearValue = dateValue('YYYY');
const statsYearList = commaSeparated(statsYearValue);
const statsYear: FieldRule = {
	matches: (value, params) =>
		(typeof value === 'number' && statsYearValue.matches(value, params)) ||
		statsYearList.matches(value, params),
	expected: 'a four-digit year or comma-separated years',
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
		const trimmed = value.trim();
		if (trimmed === '') return false;
		// Treat numeric-only inputs (including multi-coordinate lists joined by separators)
		// as coordinate attempts. Live only accepts a single ASCII-comma "lat,lng" pair.
		const groups = trimmed
			.split(/;|；|、|\s*和\s*|\s+and\s+/i)
			.map((part) => part.trim())
			.filter(Boolean);
		const numericOnly =
			/^[\d\s,，;；、.+-]+$/.test(trimmed) ||
			(groups.length > 0 && groups.every((part) => /^[\d\s,，.+-]+$/.test(part)));
		if (!numericOnly) return true;
		const coordinate = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
		const parts = trimmed.split(/\s*,\s*/);
		if (parts.length !== 2) return false;
		const [lat, lng] = parts;
		return (
			coordinate.test(lat) &&
			coordinate.test(lng) &&
			Math.abs(Number(lat)) <= 90 &&
			Math.abs(Number(lng)) <= 180
		);
	},
	expected:
		'place names or a single "lat,lng" coordinate pair, at most 120 characters without control characters',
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
			year: statsYear,
		},
	},
	'business.company': {
		fields: { type: choice('ChineseEnterprise', 'GlobalLEI', 'USFilings') },
	},
	'business.jobs': {
		fields: {
			salary_min: integer(0),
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
	'resource.image': { fields: { type: choiceInsensitive('asset', 'discover') } },
	'health.drug': {
		fields: { type: choice('name', 'ndc', 'upc') },
	},
	'ip.global': {
		fields: { date_start: providerDate, type: choice('GlobalPatent') },
	},
};
