import {regulations} from './regulation-data.js';
import {regulationDetails} from './regulation-details.js';
import {regulationJdih} from './regulation-jdih.js';
import {regulationSupplement} from './regulation-supplement.js';
import {prepareRegulations} from './regulation-filters.js';

export const regulationCatalog=prepareRegulations(regulations,[...regulationDetails,...regulationJdih,...regulationSupplement]);
