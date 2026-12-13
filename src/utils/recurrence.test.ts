import { isDueOn, nextDueAfter, nextDueOnOrAfter, previousDueBefore, Recurring, recurrenceText } from './recurrence';

const day = (d: number, month = 2) => new Date(2030, month, d);
const base: Recurring = { numberOfDays: 1, endDate: null };

describe('isDueOn', () => {
    it('keeps "every N days" anchored at the given day (as before cycles)', () => {
        const rule = { ...base, numberOfDays: 3 };
        expect([1, 2, 3, 4, 7].map(d => isDueOn(rule, day(1), day(d)))).toEqual([true, false, false, true, true]);
        expect(isDueOn(rule, day(5), day(4))).toBe(false);
    });

    it('takes a cycle from the start date: days on, then days off', () => {
        const rule: Recurring = { ...base, recurrence: 'cycle', cycleOnDays: 3, cycleOffDays: 2, startDate: day(1) };
        expect([1, 2, 3, 4, 5, 6, 8, 9].map(d => isDueOn(rule, day(20), day(d)))).toEqual([true, true, true, false, false, true, true, false]);
        expect(isDueOn(rule, day(1), day(0, 2))).toBe(false);
    });

    it('matches chosen weekdays (1 March 2030 is a Friday)', () => {
        const rule: Recurring = { ...base, recurrence: 'weekdays', weekdays: [2, 4] };
        expect([4, 5, 6, 7, 8].map(d => isDueOn(rule, day(1), day(d)))).toEqual([false, true, false, true, false]);
    });

    it('stops after the end date and before the start date', () => {
        const rule: Recurring = { ...base, startDate: day(3), endDate: new Date(2030, 2, 5, 23, 59) };
        expect([2, 3, 5, 6].map(d => isDueOn(rule, day(3), day(d)))).toEqual([false, true, true, false]);
    });
});

describe('next and previous due day', () => {
    const cycle: Recurring = { ...base, recurrence: 'cycle', cycleOnDays: 2, cycleOffDays: 3, startDate: day(1) };

    it('skips the break of a cycle', () => {
        expect(nextDueAfter(cycle, day(2))).toEqual(day(6));
        expect(nextDueOnOrAfter(cycle, day(4))).toEqual(day(6));
        expect(nextDueOnOrAfter(cycle, day(6))).toEqual(day(6));
    });

    it('counts "every N days" from the given day', () => {
        expect(nextDueAfter({ ...base, numberOfDays: 7 }, day(1))).toEqual(day(8));
    });

    it('returns nothing after the end', () => {
        expect(nextDueAfter({ ...base, endDate: new Date(2030, 2, 2, 23, 59) }, day(2))).toBeUndefined();
    });

    it('finds the last due day before a day', () => {
        const weekdays: Recurring = { ...base, recurrence: 'weekdays', weekdays: [2] };
        expect(previousDueBefore(weekdays, day(1), day(14))).toEqual(day(12));
        expect(previousDueBefore(weekdays, day(1), day(5))).toBeUndefined();
    });
});

describe('recurrenceText', () => {
    it('describes each kind', () => {
        expect(recurrenceText({ ...base, numberOfDays: 2 })).toBe('co 2 dni');
        expect(recurrenceText({ ...base, recurrence: 'cycle', cycleOnDays: 21, cycleOffDays: 7 })).toBe('21 dni / 7 dni przerwy');
        expect(recurrenceText({ ...base, recurrence: 'weekdays', weekdays: [0, 2, 4] })).toBe('wt, cz, nd');
    });
});
