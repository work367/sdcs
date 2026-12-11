import { getCountries } from 'libphonenumber-js';

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** Sorted English display names of every ISO country, for the datalist. */
export const countries = getCountries()
  .map((c) => countryNames.of(c) || c)
  .sort();
