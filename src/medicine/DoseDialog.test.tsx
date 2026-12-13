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

describe('DoseDialog - Koniec', () => {
    it('starts the next new dose without an end, even after a date was chosen for the previous one', () => {
        const { rerender } = render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);
        fireEvent.change(screen.getByLabelText('Koniec'), { target: { value: 'date' } });
        fireEvent.change(screen.getByLabelText('Do kiedy'), { target: { value: '2027-01-31' } });
        expect(screen.getByLabelText('Do kiedy')).toHaveValue('2027-01-31');

        rerender(<DoseDialog visible={false} initialDose={dose} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);
        rerender(<DoseDialog visible initialDose={{ ...dose, id: 'next' }} isEdit={false} onSave={jest.fn()} onCancel={jest.fn()} />);

        expect(screen.getByLabelText('Koniec')).toHaveValue('none');
        expect(screen.queryByLabelText('Do kiedy')).toBeNull();
    });

    it('turns "for N days" into an end date counted from the start', async () => {
        const onSave = jest.fn();
        render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={onSave} onCancel={jest.fn()} />);
        fireEvent.change(screen.getByLabelText('Od kiedy'), { target: { value: '2030-03-01' } });
        fireEvent.change(screen.getByLabelText('Koniec'), { target: { value: 'days' } });
        fireEvent.change(screen.getByLabelText('Liczba dni'), { target: { value: '30' } });
        expect(screen.getByText('do 30.03.30')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Dodaj dawkę' }));

        await waitFor(() => expect(onSave).toHaveBeenCalled());
        const saved = onSave.mock.calls[0][0];
        expect(saved.startDate).toEqual(new Date(2030, 2, 1));
        expect(saved.endDate.getDate()).toBe(30);
        expect(saved.endDate.getMonth()).toBe(2);
    });
});

describe('DoseDialog - Powtarzanie', () => {
    it('saves a cycle and starts on the first day of it', async () => {
        const onSave = jest.fn();
        render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={onSave} onCancel={jest.fn()} />);
        fireEvent.change(screen.getByLabelText('Od kiedy'), { target: { value: '2030-03-01' } });
        fireEvent.change(screen.getByLabelText('Powtarzanie'), { target: { value: 'cycle' } });
        fireEvent.change(screen.getByLabelText('Dni przyjmowania'), { target: { value: '21' } });
        fireEvent.change(screen.getByLabelText('Dni przerwy'), { target: { value: '7' } });

        fireEvent.click(screen.getByRole('button', { name: 'Dodaj dawkę' }));

        await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
            recurrence: 'cycle', cycleOnDays: 21, cycleOffDays: 7, weekdays: null,
        })));
        expect(onSave.mock.calls[0][0].nextDoseDate).toEqual(new Date(2030, 2, 1, 8, 0));
    });

    it('needs at least one weekday and starts on the first chosen one', async () => {
        const onSave = jest.fn();
        render(<DoseDialog visible initialDose={dose} isEdit={false} onSave={onSave} onCancel={jest.fn()} />);
        // 1 marca 2030 to piątek - pierwszy wtorek to 5 marca.
        fireEvent.change(screen.getByLabelText('Od kiedy'), { target: { value: '2030-03-01' } });
        fireEvent.change(screen.getByLabelText('Powtarzanie'), { target: { value: 'weekdays' } });
        const save = screen.getByRole('button', { name: 'Dodaj dawkę' });
        expect(save).toBeDisabled();

        fireEvent.click(screen.getByRole('button', { name: 'cz' }));
        fireEvent.click(screen.getByRole('button', { name: 'wt' }));
        expect(screen.getByRole('button', { name: 'wt' })).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(save);

        await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ recurrence: 'weekdays', weekdays: [2, 4] })));
        expect(onSave.mock.calls[0][0].nextDoseDate).toEqual(new Date(2030, 2, 5, 8, 0));
    });
});
