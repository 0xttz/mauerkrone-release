// Sammelt die Arbeitsplaetze aller Modellpakete.
import { SPOTS as land } from './land.js';
import { SPOTS as werk } from './werk.js';
import { SPOTS as stadt } from './stadt.js';
import { SPOTS as burg } from './burg.js';
export const SPOTS = { ...land, ...werk, ...stadt, ...burg };
