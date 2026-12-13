import { DueMeasurement, Measurement, MeasurementDefinition, MeasurementEntry, MeasurementSlot, MeasurementValue } from '../models/Measurement';
import API_HOST from './api.constants';
import { deleteResource, getJson, postJsonForResult, putJsonForResult } from './http';
import { timezoneOffsetHours } from './overdueDoses.service';

const DEFINITIONS_URL = API_HOST + '/measurementDefinition';
const MEASUREMENTS_URL = API_HOST + '/measurement';
const ENTRIES_URL = API_HOST + '/measurementEntry';

type Dto<T, K extends keyof T> = Omit<T, K> & { [P in K]: string };
type SlotDTO = Omit<MeasurementSlot, 'nextDate' | 'endDate' | 'startDate'> & { nextDate: string; endDate: string | null; startDate?: string | null };
type MeasurementDTO = Omit<Measurement, 'slots'> & { slots: SlotDTO[] };

function slotFromDTO(s: SlotDTO): MeasurementSlot {
    return { ...s, nextDate: new Date(s.nextDate), endDate: s.endDate ? new Date(s.endDate) : null, startDate: s.startDate ? new Date(s.startDate) : null };
}

function measurementFromDTO(m: MeasurementDTO): Measurement {
    return { id: m.id, definitionId: m.definitionId, slots: m.slots.map(slotFromDTO) };
}

function entryFromDTO(e: Dto<MeasurementEntry, 'measuredAt'>): MeasurementEntry {
    return { ...e, measuredAt: new Date(e.measuredAt) };
}

// ---- Definicje (zmiany tylko administrator) ----

export function fetchMeasurementDefinitions(): Promise<MeasurementDefinition[]> {
    return getJson<MeasurementDefinition[]>(DEFINITIONS_URL);
}

export function createMeasurementDefinition(definition: Omit<MeasurementDefinition, 'id'>): Promise<MeasurementDefinition> {
    return postJsonForResult<Omit<MeasurementDefinition, 'id'>, MeasurementDefinition>(DEFINITIONS_URL, definition);
}

export function updateMeasurementDefinition(definition: MeasurementDefinition): Promise<MeasurementDefinition> {
    return putJsonForResult<MeasurementDefinition, MeasurementDefinition>(`${DEFINITIONS_URL}/${encodeURIComponent(definition.id)}`, definition);
}

export function deleteMeasurementDefinition(id: string): Promise<void> {
    return deleteResource(`${DEFINITIONS_URL}/${encodeURIComponent(id)}`);
}

// ---- Harmonogramy użytkownika ----

export async function fetchMeasurements(): Promise<Measurement[]> {
    return (await getJson<MeasurementDTO[]>(MEASUREMENTS_URL)).map(measurementFromDTO);
}

export async function createMeasurement(definitionId: string): Promise<Measurement> {
    return measurementFromDTO(await postJsonForResult<{ definitionId: string; slots: [] }, MeasurementDTO>(
        MEASUREMENTS_URL, { definitionId, slots: [] }));
}

export async function updateMeasurement(measurement: Measurement): Promise<Measurement> {
    return measurementFromDTO(await putJsonForResult<Measurement, MeasurementDTO>(MEASUREMENTS_URL, measurement));
}

export function deleteMeasurement(id: string): Promise<void> {
    return deleteResource(`${MEASUREMENTS_URL}/${encodeURIComponent(id)}`);
}

/** Pomiary zaplanowane na dziś (zaległe z poprzednich dni API przenosi na dziś). */
export async function fetchDueMeasurements(): Promise<DueMeasurement[]> {
    const data = await getJson<Dto<DueMeasurement, 'date'>[]>(`${MEASUREMENTS_URL}/due/${timezoneOffsetHours()}`);
    return data.map(d => ({ ...d, date: new Date(d.date) }));
}

// ---- Wpisy ----

export async function fetchMeasurementEntries(months: number): Promise<MeasurementEntry[]> {
    const data = await getJson<Dto<MeasurementEntry, 'measuredAt'>[]>(`${ENTRIES_URL}?months=${months}`);
    return data.map(entryFromDTO);
}

/**
 * Zapisuje wpis. Ze slotem (karta na Status) API przesuwa ten slot; bez slotu - najbliższy zaplanowany na dziś
 * pomiar tej definicji (jeśli wpis jest z dzisiaj).
 */
export async function addMeasurementEntry(
    definitionId: string, values: MeasurementValue[], measuredAt: Date, slotId?: string,
): Promise<MeasurementEntry> {
    const body = { definitionId, values, measuredAt: measuredAt.toISOString(), slotId, timezoneOffsetInHours: timezoneOffsetHours() };
    return entryFromDTO(await postJsonForResult<typeof body, Dto<MeasurementEntry, 'measuredAt'>>(ENTRIES_URL, body));
}

export function deleteMeasurementEntry(id: string): Promise<void> {
    return deleteResource(`${ENTRIES_URL}/${encodeURIComponent(id)}`);
}
