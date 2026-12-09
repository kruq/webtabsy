import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Dose from '../models/Dose';
import DoseDialog from './DoseDialog';

const dose: Dose = { id: 'd', time: '08:00', amount: 2, numberOfDays: 1, nextDoseDate: new Date(), endDate: null };

describe('DoseDialog - Co ile dni', () => {
    it('can be cleared and retyped; an empty value blocks saving', async () => {
        const onSave = jest.fn();
        render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={onSave} onCancel={jest.fn()} />);
        const days = screen.getByDisplayValue('1');
        const save = screen.getByRole('button', { name: 'Dodaj dawkę' });

        fireEvent.change(days, { target: { value: '' } });
        expect(days).toHaveValue('');
        expect(save).toBeDisabled();

        fireEvent.change(days, { target: { value: '14' } });
        expect(save).toBeEnabled();
        fireEvent.click(save);

        await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ numberOfDays: 14 })));
    });

    it('rejects zero and fractions', () => {
        render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);
        const days = screen.getByDisplayValue('1');
        const save = screen.getByRole('button', { name: 'Dodaj dawkę' });

        fireEvent.change(days, { target: { value: '0' } });
        expect(save).toBeDisabled();
        fireEvent.change(days, { target: { value: '1.5' } });
        expect(save).toBeDisabled();
    });
});

describe('DoseDialog - Do kiedy', () => {
    it('shows an empty end date for the next new dose instead of the one typed before', () => {
        const { rerender } = render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);
        const end = screen.getByLabelText('Do kiedy');
        fireEvent.change(end, { target: { value: '2027-01-31' } });
        expect(end).toHaveValue('2027-01-31');

        // Okno zamknięte i otwarte dla kolejnej nowej dawki (bez daty końcowej).
        rerender(<DoseDialog visible={false} initialDose={dose} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);
        rerender(<DoseDialog visible initialDose={{ ...dose, id: 'next' }} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);

        expect(screen.getByLabelText('Do kiedy')).toHaveValue('');
    });
});
