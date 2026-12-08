import { DueMeasurement, MeasurementDefinition } from '../models/Measurement';
import OverdueDose from '../models/OverdueDoses';
import OverdueDoseGroup from '../models/OverdueDosesGroup';
import { formatMeasurementValues, parseMeasurementValue, valueLabel, valueNamesHint, withDueMeasurements } from './measurements';

const weight: MeasurementDefinition = { id: 'w', name: 'Waga', values: [{ id: 'kg', unit: 'kg', kind: 'decimal' }] };
const pressure: MeasurementDefinition = {
    id: 'p',
    name: 'Ciśnienie',
    values: [
        { id: 'sys', name: 'Skurczowe', unit: 'mmHg', kind: 'integer' },
        { id: 'dia', name: 'Rozkurczowe', unit: 'mmHg', kind: 'integer' },
        { id: 'pulse', name: 'Tętno', unit: 'ud./min', kind: 'integer' },
    ],
};

describe('parseMeasurementValue', () => {
    it('accepts a comma or a dot for decimals', () => {
        expect(parseMeasurementValue('82,5', 'decimal')).toBe(82.5);
        expect(parseMeasurementValue(' 82.5 ', 'decimal')).toBe(82.5);
        expect(parseMeasurementValue('82', 'decimal')).toBe(82);
    });

    it('accepts only whole numbers for integers', () => {
        expect(parseMeasurementValue('120', 'integer')).toBe(120);
        expect(parseMeasurementValue('120,5', 'integer')).toBeUndefined();
    });

    it('rejects empty and non-numeric text', () => {
        expect(parseMeasurementValue('', 'decimal')).toBeUndefined();
        expect(parseMeasurementValue('abc', 'decimal')).toBeUndefined();
        expect(parseMeasurementValue('1,2,3', 'decimal')).toBeUndefined();
    });
});

describe('formatting', () => {
    it('labels a single value with the measurement name and several with their own names', () => {
        expect(valueLabel(weight, weight.values[0])).toBe('Waga (kg)');
        expect(valueLabel(pressure, pressure.values[0])).toBe('Skurczowe (mmHg)');
    });

    it('joins values of the same unit with a slash and different units with a comma', () => {
        expect(formatMeasurementValues(pressure, [
            { valueId: 'sys', value: 120 }, { valueId: 'dia', value: 80 }, { valueId: 'pulse', value: 72 },
        ])).toBe('120/80 mmHg, 72 ud./min');
        expect(formatMeasurementValues(weight, [{ valueId: 'kg', value: 82.5 }])).toBe('82,5 kg');
    });

    it('describes value names only for several values', () => {
        expect(valueNamesHint(pressure)).toBe('Skurczowe/Rozkurczowe mmHg, Tętno ud./min');
        expect(valueNamesHint(weight)).toBeUndefined();
    });
});

describe('withDueMeasurements', () => {
    const at = (hour: number) => new Date(2026, 11, 8, hour, 0);
    const due = (slotId: string, hour: number): DueMeasurement =>
        ({ measurementId: 'm', slotId, definitionId: 'p', name: 'Ciśnienie', time: `${hour}:00`, date: at(hour) });
    const dose = new OverdueDose({ id: 'd', amount: 1, numberOfDays: 1, nextDoseDate: at(9), medicineName: 'Apap', meal: '', time: '09:00', endDate: null });

    it('adds a measurement to the dose group of the same time and creates groups for other times, in order', () => {
        const groups = withDueMeasurements([new OverdueDoseGroup({ time: at(9), doses: [dose] })], [due('a', 19), due('b', 9), due('c', 7)]);

        expect(groups.map(g => g.date.getHours())).toEqual([7, 9, 19]);
        expect(groups[1].doses).toEqual([dose]);
        expect(groups[1].measurements.map(m => m.slotId)).toEqual(['b']);
        expect(groups[0].doses).toEqual([]);
    });
});
