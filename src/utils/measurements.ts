import { DueMeasurement, MeasurementDefinition, MeasurementValue, MeasurementValueDefinition, MeasurementValueKind } from '../models/Measurement';
import OverdueDoseGroup from '../models/OverdueDosesGroup';

const INTEGER_PATTERN = /^-?\d+$/;
const DECIMAL_PATTERN = /^-?\d+([.,]\d+)?$/;

/** Wpisana wartość: przecinek albo kropka; dla liczby całkowitej tylko cyfry. Pusta albo błędna = undefined. */
export function parseMeasurementValue(text: string, kind: MeasurementValueKind): number | undefined {
    const trimmed = text.trim();
    const pattern = kind === 'integer' ? INTEGER_PATTERN : DECIMAL_PATTERN;
    if (!pattern.test(trimmed)) return undefined;
    return Number(trimmed.replace(',', '.'));
}

/** Liczba po polsku: przecinek dziesiętny, bez odstępów tysięcy (82,5; 120). */
export function formatMeasurementNumber(value: number): string {
    return value.toLocaleString('pl-PL', { maximumFractionDigits: 3, useGrouping: false });
}

/** Podpis pola wartości: „Waga (kg)” przy jednej wartości, „Skurczowe (mmHg)” przy kilku. */
export function valueLabel(definition: MeasurementDefinition, value: MeasurementValueDefinition): string {
    const name = definition.values.length > 1 ? value.name : definition.name;
    return `${name} (${value.unit})`;
}

/** Kolejne części o tej samej jednostce łączone ukośnikiem, różne jednostki - przecinkiem. */
function joinByUnit(parts: { text: string; unit: string }[]): string {
    const groups: { texts: string[]; unit: string }[] = [];
    for (const part of parts) {
        const last = groups[groups.length - 1];
        if (last && last.unit === part.unit) last.texts.push(part.text);
        else groups.push({ texts: [part.text], unit: part.unit });
    }
    return groups.map(g => `${g.texts.join('/')} ${g.unit}`).join(', ');
}

/** Wartości wpisu: „120/80 mmHg, 72 ud./min”, „82,5 kg”. Brakująca wartość (np. usunięta z definicji) - „?”. */
export function formatMeasurementValues(definition: MeasurementDefinition, values: MeasurementValue[]): string {
    return joinByUnit(definition.values.map(v => {
        const found = values.find(x => x.valueId === v.id);
        return { text: found ? formatMeasurementNumber(found.value) : '?', unit: v.unit };
    }));
}

/** Nazwy wartości w tym samym układzie (podpowiedź): „Skurczowe/Rozkurczowe mmHg, Tętno ud./min”; przy jednej - brak. */
export function valueNamesHint(definition: MeasurementDefinition): string | undefined {
    if (definition.values.length < 2) return undefined;
    return joinByUnit(definition.values.map(v => ({ text: v.name ?? '', unit: v.unit })));
}

/**
 * Dokłada zaplanowane na dziś pomiary do grup zaległych dawek o tej samej dacie i godzinie; gdy o tej godzinie nie
 * ma dawek, tworzy nową grupę. Grupy pozostają posortowane po dacie.
 */
export function withDueMeasurements(groups: OverdueDoseGroup[], due: DueMeasurement[]): OverdueDoseGroup[] {
    const result = groups.map(g => new OverdueDoseGroup({ time: g.date, doses: g.doses, measurements: [] }));
    for (const measurement of due) {
        const group = result.find(g => g.date.getTime() === measurement.date.getTime());
        if (group) group.measurements.push(measurement);
        else result.push(new OverdueDoseGroup({ time: measurement.date, doses: [], measurements: [measurement] }));
    }
    return result.sort((a, b) => a.date.getTime() - b.date.getTime());
}
