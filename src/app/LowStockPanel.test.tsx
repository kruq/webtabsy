import React from 'react';
import { render, screen } from '@testing-library/react';
import IMedicine from '../models/IMedicine';
import LowStockPanel from './LowStockPanel';
import { formatDate } from '../utils/dateFormat';

/** Lek doraźny bez zapasu - zawsze trafia do kończących się. */
function med(name: string, extra: Partial<IMedicine> = {}): IMedicine {
    return { id: name, name, meal: '', description: '', count: 0, asNeeded: true, isVisible: true, hideWhenEmpty: false, doses: [], purchases: [], ...extra };
}

function renderPanel(medicines: IMedicine[]) {
    render(<LowStockPanel medicines={medicines} prescriptionEntries={new Map()} onOpenPrescriptions={jest.fn()} />);
}

describe('LowStockPanel', () => {
    it('shows the missing prescription on the same line as the name', () => {
        renderPanel([med('Apap')]);

        // Wiersz leku: nazwa, stan zapasu i brak recepty w jednym elemencie, bez osobnej linii pod spodem.
        const line = screen.getByText((_, element) => element?.tagName === 'SMALL' && /^Apap — .* · brak recepty$/.test(element.textContent ?? ''));
        expect(line).toBeInTheDocument();
    });

    it('shows no missing prescription for a medicine available without one', () => {
        renderPanel([med('Apap', { noPrescriptionNeeded: true })]);

        expect(screen.getByText('Apap')).toBeInTheDocument();
        expect(screen.queryByText(/brak recepty/)).toBeNull();
    });

    it('shows the owned amount and until when it lasts', () => {
        const now = new Date();
        const dose = { id: 'd', time: '08:00', amount: 1, numberOfDays: 1, nextDoseDate: now, endDate: null };
        renderPanel([med('Metformina', { asNeeded: false, count: 3, doses: [dose] })]);
        const lastDay = new Date(now);
        lastDay.setDate(lastDay.getDate() + 2);

        expect(screen.getByText((_, element) => element?.tagName === 'SMALL' && (element.textContent ?? '').startsWith('Metformina — masz 3 tab. · brak recepty'))).toBeInTheDocument();
        // Data w osobnym (wciętym) wierszu.
        expect(screen.getByText(`wystarczy do ${formatDate(lastDay)} (2 dni)`)).toHaveClass('ms-3');
    });
});

